-- Quebra de estoque (04/12/2026): produto que sumiu da prateleira sem passar no caixa.
-- Registrada pelo dono/gerente (Conferência de estoque no app do abastecedor ou Painel › Estoque › Quebras).
-- Baixa o saldo como 'perda' pelo custo, guarda motivo, quanto o sistema dizia e quanto havia.
-- Desfaz pelo mesmo desfazer_movimentacao (linhas contrárias, nada é apagado).
-- Para voltar atrás no banco: tirar 'quebra' do check de tipo e da função (os registros antigos ficam).

alter table public.movimentacoes drop constraint if exists movimentacoes_tipo_check;
alter table public.movimentacoes add constraint movimentacoes_tipo_check
  check (tipo = any (array['abastecimento','retorno','transferencia','vencido','avariado','consumo','zerar','contagem','quebra']));
alter table public.movimentacoes add column if not exists motivo text;
alter table public.movimentacoes drop constraint if exists movimentacoes_motivo_check;
alter table public.movimentacoes add constraint movimentacoes_motivo_check
  check (motivo is null or motivo in ('furto','consumo','avaria','erro_contagem','outro'));

CREATE OR REPLACE FUNCTION public.registrar_movimentacao(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_id uuid; v_tipo text; v_ori public.locais; v_des public.locais; v_col public.colaboradores;
  v_ja public.movimentacoes; v_itens jsonb; v_n int; v_custo bigint; v_venda bigint; v_cobrar bigint;
  v_desc numeric := 0; v_email text; v_obs text; v_mov_tipo tipo_mov; v_feito timestamptz; v_motivo text;
begin
  if v_uid is null then raise exception 'Entre de novo no app'; end if;
  begin v_id := (p->>'id')::uuid; exception when others then raise exception 'Movimentação sem identificação'; end;
  if v_id is null then raise exception 'Movimentação sem identificação'; end if;
  select * into v_ja from movimentacoes where id = v_id;
  if found then
    return jsonb_build_object('ok', true, 'repetida', true, 'id', v_ja.id, 'qtd_produtos', v_ja.qtd_produtos, 'valor_custo', v_ja.valor_custo, 'valor_cobrar', v_ja.valor_cobrar);
  end if;
  v_tipo := p->>'tipo';
  if v_tipo is null or v_tipo not in ('abastecimento','retorno','transferencia','vencido','avariado','consumo','quebra') then raise exception 'Tipo de movimentação inválido'; end if;
  select * into v_ori from locais where id = (p->>'origem_id')::uuid and ativo;
  if not found then raise exception 'Local de origem não encontrado'; end if;
  if not app_acessa_local(v_ori.empresa_id, v_ori.id, '{dono,gerente,repositor}'::papel_membro[]) then raise exception 'Sem acesso a %', v_ori.nome; end if;

  if v_tipo = 'quebra' then
    if not app_eh_membro(v_ori.empresa_id, '{dono,gerente}'::papel_membro[]) then raise exception 'Só dono ou gerente registra quebra de estoque'; end if;
    v_motivo := coalesce(nullif(p->>'motivo',''), 'furto');
    if v_motivo not in ('furto','consumo','avaria','erro_contagem','outro') then raise exception 'Motivo da quebra inválido'; end if;
  end if;

  if v_tipo in ('abastecimento','retorno','transferencia') then
    if v_tipo = 'retorno' and nullif(p->>'destino_id','') is null then
      select * into v_des from locais where empresa_id = v_ori.empresa_id and tipo = 'cd' and ativo order by nome limit 1;
    else
      select * into v_des from locais where id = (p->>'destino_id')::uuid and ativo and empresa_id = v_ori.empresa_id;
    end if;
    if v_des.id is null then raise exception 'Escolha para onde o produto vai'; end if;
    if v_des.id = v_ori.id then raise exception 'Origem e destino são o mesmo local'; end if;
    if not app_acessa_local(v_ori.empresa_id, v_des.id, '{dono,gerente,repositor}'::papel_membro[]) then raise exception 'Sem acesso a %', v_des.nome; end if;
    if v_tipo = 'abastecimento' and (v_ori.tipo <> 'cd' or v_des.tipo <> 'loja') then raise exception 'Abastecimento sai do CD e entra numa loja'; end if;
    if v_tipo = 'retorno' and (v_ori.tipo <> 'loja' or v_des.tipo <> 'cd') then raise exception 'Retorno sai da loja e volta para o CD'; end if;
    if v_tipo = 'transferencia' and (v_ori.tipo <> 'loja' or v_des.tipo <> 'loja') then raise exception 'Troca de loja é de uma loja para outra'; end if;
  end if;

  if v_tipo = 'consumo' then
    select * into v_col from colaboradores where id = (p->>'colaborador_id')::uuid and empresa_id = v_ori.empresa_id and ativo;
    if not found then raise exception 'Escolha quem consumiu'; end if;
    v_desc := coalesce(v_col.desconto_pct, 0);
  end if;

  v_obs := nullif(left(btrim(coalesce(p->>'obs','')), 300), '');
  begin v_feito := (p->>'feito_em')::timestamptz; exception when others then v_feito := null; end;
  if v_feito is null or v_feito > now() + interval '10 minutes' or v_feito < now() - interval '30 days' then v_feito := now(); end if;

  with brutos as (
    select (x->>'produto_id')::uuid pid, (x->>'qtd')::numeric q,
      case when v_tipo = 'quebra' then nullif(x->>'sistema','')::numeric end sis,
      case when v_tipo = 'quebra' then nullif(x->>'contado','')::numeric end cont
    from jsonb_array_elements(coalesce(p->'itens','[]'::jsonb)) x
  ), agg as (
    select pid, sum(q) q, max(sis) sis, max(cont) cont from brutos where pid is not null group by pid
  ), det as (
    select a.pid, a.q, a.sis, a.cont, pr.nome,
      coalesce(nullif(pr.custo_medio,0), nullif(pr.custo,0), 0) custo,
      coalesce((select pl.preco from precos_local pl where pl.produto_id = a.pid and pl.local_id = v_ori.id and pl.preco > 0),
               (select max(pl.preco) from precos_local pl where pl.produto_id = a.pid and pl.empresa_id = v_ori.empresa_id and pl.preco > 0), 0) preco
    from agg a join produtos pr on pr.id = a.pid and pr.empresa_id = v_ori.empresa_id
  )
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('produto_id', pid, 'nome', nome, 'qtd', q, 'custo_unit', custo, 'preco_unit', preco, 'sistema', sis, 'contado', cont)) order by nome),
         count(*), coalesce(sum(round(q * custo)),0), coalesce(sum(round(q * preco)),0)
    into v_itens, v_n, v_custo, v_venda
  from det;
  if coalesce(v_n,0) = 0 then raise exception 'Bipe ou escolha pelo menos um produto'; end if;
  if v_n > 400 then raise exception 'No máximo 400 produtos por movimentação'; end if;
  if exists (select 1 from jsonb_array_elements(v_itens) x where (x->>'qtd')::numeric <= 0 or (x->>'qtd')::numeric > 100000) then
    raise exception 'Quantidade inválida';
  end if;
  if (select count(*) from jsonb_array_elements(coalesce(p->'itens','[]'::jsonb)) x where (x->>'produto_id') is not null) >
     (select count(*) from jsonb_array_elements(coalesce(p->'itens','[]'::jsonb)) x join produtos pr on pr.id = (x->>'produto_id')::uuid and pr.empresa_id = v_ori.empresa_id) then
    raise exception 'Produto de outra empresa ou não cadastrado';
  end if;

  v_cobrar := case when v_tipo = 'consumo' then round(v_venda * (100 - v_desc) / 100) else 0 end;
  select email into v_email from auth.users where id = v_uid;

  insert into movimentacoes (id, empresa_id, tipo, origem_id, destino_id, colaborador_id, colaborador_nome, desconto_pct, itens, qtd_produtos,
    valor_custo, valor_venda, valor_cobrar, obs, usuario_id, usuario_email, feito_em, motivo)
  values (v_id, v_ori.empresa_id, v_tipo, v_ori.id, v_des.id, v_col.id, v_col.nome, case when v_tipo = 'consumo' then v_desc end, v_itens, v_n,
    v_custo, v_venda, v_cobrar, v_obs, v_uid, v_email, v_feito, v_motivo);

  if v_tipo in ('abastecimento','retorno','transferencia') then
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id, criado_em)
    select v_ori.empresa_id, v_ori.id, (x->>'produto_id')::uuid, 'transferencia_saida'::tipo_mov, -(x->>'qtd')::numeric, nullif((x->>'custo_unit')::int,0), v_id, v_uid, v_feito from jsonb_array_elements(v_itens) x
    union all
    select v_ori.empresa_id, v_des.id, (x->>'produto_id')::uuid, 'transferencia_entrada'::tipo_mov, (x->>'qtd')::numeric, nullif((x->>'custo_unit')::int,0), v_id, v_uid, v_feito from jsonb_array_elements(v_itens) x;
  else
    v_mov_tipo := case v_tipo when 'vencido' then 'vencido'::tipo_mov when 'avariado' then 'perda'::tipo_mov when 'quebra' then 'perda'::tipo_mov else 'consumo'::tipo_mov end;
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id, criado_em)
    select v_ori.empresa_id, v_ori.id, (x->>'produto_id')::uuid, v_mov_tipo, -(x->>'qtd')::numeric, nullif((x->>'custo_unit')::int,0), v_id, v_uid, v_feito from jsonb_array_elements(v_itens) x;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id, 'tipo', v_tipo, 'qtd_produtos', v_n, 'valor_custo', v_custo, 'valor_venda', v_venda,
    'valor_cobrar', v_cobrar, 'desconto_pct', case when v_tipo = 'consumo' then v_desc end, 'destino', v_des.nome, 'origem', v_ori.nome, 'motivo', v_motivo);
end $function$;
