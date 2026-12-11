-- Conferência de vencimento no abastecimento (11/12/2026).
-- O gestor liga por loja (Painel › Estoque › Vencimentos). Com ela ligada, o app do abastecedor pede a data de
-- vencimento de cada produto que entra na loja (lida por foto da embalagem ou digitada). A data vai junto com a
-- movimentação (itens[].validade) e vira um lote em produto_validades, que alimenta a lista de vencimentos.
-- Nada é apagado: lote resolvido só ganha resolvido_em. Lote de movimentação desfeita some da lista pelo desfeita_em.
-- Para voltar atrás no banco:
--   alter table locais drop column conferir_validade; drop table produto_validades;
--   drop function definir_conferir_validade, resolver_validade, pn_data_validade;
--   e recriar registrar_movimentacao da migração 20261204003000_quebra_estoque.sql.

alter table public.locais add column if not exists conferir_validade boolean not null default false;

create table if not exists public.produto_validades (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  local_id uuid not null references public.locais(id) on delete cascade,
  produto_id uuid not null references public.produtos(id) on delete cascade,
  validade date not null,
  qtd numeric not null default 0,
  fonte text not null default 'digitado' check (fonte in ('foto','digitado')),
  movimentacao_id uuid references public.movimentacoes(id) on delete cascade,
  criado_por uuid,
  criado_por_email text,
  criado_em timestamptz not null default now(),
  resolvido_em timestamptz,
  resolvido_por_email text,
  resolucao text check (resolucao is null or resolucao in ('vendido','retirado','conferido'))
);
create index if not exists produto_validades_emp_val on public.produto_validades (empresa_id, validade) where resolvido_em is null;
create index if not exists produto_validades_mov on public.produto_validades (movimentacao_id);
alter table public.produto_validades enable row level security;
drop policy if exists validades_ler on public.produto_validades;
create policy validades_ler on public.produto_validades for select
  using (app_acessa_local(empresa_id, local_id, '{dono,gerente,repositor}'::papel_membro[]));
-- gravação só pelas funções abaixo (security definer)

-- data da embalagem que vem do app: aceita só AAAA-MM-DD válida, de 1 ano atrás a 10 anos à frente
create or replace function public.pn_data_validade(t text) returns date
language plpgsql immutable as $$
declare d date;
begin
  if t is null or t !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  begin d := t::date; exception when others then return null; end;
  if d < date '2000-01-01' or d > date '2100-01-01' then return null; end if;
  return d;
end $$;

-- ligar/desligar a conferência numa loja (dono ou gerente)
create or replace function public.definir_conferir_validade(p_local uuid, p_ligado boolean) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare v public.locais;
begin
  select * into v from locais where id = p_local;
  if not found then raise exception 'Loja não encontrada'; end if;
  if not app_eh_membro(v.empresa_id, '{dono,gerente}'::papel_membro[]) then raise exception 'Só dono ou gerente muda esta opção'; end if;
  update locais set conferir_validade = coalesce(p_ligado, false) where id = p_local;
  return coalesce(p_ligado, false);
end $$;

-- marcar um lote como resolvido (vendido, retirado da prateleira ou conferido) ou reabrir (p_resolucao null)
create or replace function public.resolver_validade(p_id bigint, p_resolucao text) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare v public.produto_validades; v_email text;
begin
  select * into v from produto_validades where id = p_id;
  if not found then raise exception 'Registro não encontrado'; end if;
  if not app_acessa_local(v.empresa_id, v.local_id, '{dono,gerente}'::papel_membro[]) then raise exception 'Só dono ou gerente resolve vencimentos'; end if;
  if p_resolucao is not null and p_resolucao not in ('vendido','retirado','conferido') then raise exception 'Opção inválida'; end if;
  select email into v_email from auth.users where id = auth.uid();
  update produto_validades set resolucao = p_resolucao,
    resolvido_em = case when p_resolucao is null then null else now() end,
    resolvido_por_email = case when p_resolucao is null then null else v_email end
  where id = p_id;
  return true;
end $$;

grant execute on function public.definir_conferir_validade(uuid, boolean) to authenticated;
grant execute on function public.resolver_validade(bigint, text) to authenticated;
grant select on public.produto_validades to authenticated;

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
      case when v_tipo = 'quebra' then nullif(x->>'contado','')::numeric end cont,
      case when v_tipo in ('abastecimento','transferencia') then pn_data_validade(x->>'validade') end val,
      case when v_tipo in ('abastecimento','transferencia') and x->>'validade_fonte' in ('foto','digitado') then x->>'validade_fonte' end vfonte
    from jsonb_array_elements(coalesce(p->'itens','[]'::jsonb)) x
  ), agg as (
    select pid, sum(q) q, max(sis) sis, max(cont) cont, min(val) val, max(vfonte) vfonte from brutos where pid is not null group by pid
  ), det as (
    select a.pid, a.q, a.sis, a.cont, a.val, a.vfonte, pr.nome,
      coalesce(nullif(pr.custo_medio,0), nullif(pr.custo,0), 0) custo,
      coalesce((select pl.preco from precos_local pl where pl.produto_id = a.pid and pl.local_id = v_ori.id and pl.preco > 0),
               (select max(pl.preco) from precos_local pl where pl.produto_id = a.pid and pl.empresa_id = v_ori.empresa_id and pl.preco > 0), 0) preco
    from agg a join produtos pr on pr.id = a.pid and pr.empresa_id = v_ori.empresa_id
  )
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('produto_id', pid, 'nome', nome, 'qtd', q, 'custo_unit', custo, 'preco_unit', preco, 'sistema', sis, 'contado', cont, 'validade', val, 'validade_fonte', case when val is not null then vfonte end)) order by nome),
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
    -- conferência de vencimento: o lote que entrou na loja e a data da embalagem
    insert into produto_validades (empresa_id, local_id, produto_id, validade, qtd, fonte, movimentacao_id, criado_por, criado_por_email, criado_em)
    select v_ori.empresa_id, v_des.id, (x->>'produto_id')::uuid, (x->>'validade')::date, (x->>'qtd')::numeric, coalesce(x->>'validade_fonte','digitado'), v_id, v_uid, v_email, v_feito
    from jsonb_array_elements(v_itens) x where x->>'validade' is not null and v_des.tipo = 'loja';
  else
    v_mov_tipo := case v_tipo when 'vencido' then 'vencido'::tipo_mov when 'avariado' then 'perda'::tipo_mov when 'quebra' then 'perda'::tipo_mov else 'consumo'::tipo_mov end;
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id, criado_em)
    select v_ori.empresa_id, v_ori.id, (x->>'produto_id')::uuid, v_mov_tipo, -(x->>'qtd')::numeric, nullif((x->>'custo_unit')::int,0), v_id, v_uid, v_feito from jsonb_array_elements(v_itens) x;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id, 'tipo', v_tipo, 'qtd_produtos', v_n, 'valor_custo', v_custo, 'valor_venda', v_venda,
    'valor_cobrar', v_cobrar, 'desconto_pct', case when v_tipo = 'consumo' then v_desc end, 'destino', v_des.nome, 'origem', v_ori.nome, 'motivo', v_motivo);
end $function$;
