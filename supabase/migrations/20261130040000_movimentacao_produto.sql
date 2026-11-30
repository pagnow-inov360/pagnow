-- Movimentação de produto (app do abastecedor) e cadastro de colaboradores.
-- Toda movimentação passa por registrar_movimentacao(): ela confere o acesso, calcula custo e preço
-- no servidor e grava as linhas de estoque_mov com referencia = id da movimentação.
-- O id é gerado no aparelho: se a internet cair e o app reenviar, o servidor não grava duas vezes.
-- Nada é apagado: "desfazer" grava as linhas contrárias e marca a movimentação como desfeita.
-- Como voltar atrás: drop das funções e das tabelas movimentacoes/colaboradores (estoque_mov com
-- referencia dessas movimentações pode ser conferido e estornado antes).

alter type tipo_mov add value if not exists 'consumo';

-- ---------- colaboradores (desconto de 0 a 100% no consumo e nas compras) ----------
create table if not exists public.colaboradores (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  funcao text check (funcao is null or length(funcao) <= 60),
  telefone text check (telefone is null or length(telefone) <= 30),
  documento text check (documento is null or length(documento) <= 30),
  local_id uuid references public.locais(id),
  desconto_pct numeric(5,2) not null default 0 check (desconto_pct between 0 and 100),
  user_id uuid references auth.users(id),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists colaboradores_emp on public.colaboradores (empresa_id, ativo);
alter table public.colaboradores enable row level security;
drop policy if exists col_ler on public.colaboradores;
create policy col_ler on public.colaboradores for select using (app_eh_membro(empresa_id, '{dono,gerente,repositor}'::papel_membro[]));
drop policy if exists col_ins on public.colaboradores;
create policy col_ins on public.colaboradores for insert with check (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));
drop policy if exists col_upd on public.colaboradores;
create policy col_upd on public.colaboradores for update using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[])) with check (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));

-- ---------- movimentações ----------
create table if not exists public.movimentacoes (
  id uuid primary key,
  empresa_id uuid not null references public.empresas(id),
  tipo text not null check (tipo in ('abastecimento','retorno','transferencia','vencido','avariado','consumo')),
  origem_id uuid not null references public.locais(id),
  destino_id uuid references public.locais(id),
  colaborador_id uuid references public.colaboradores(id),
  colaborador_nome text,
  desconto_pct numeric(5,2),
  itens jsonb not null,
  qtd_produtos int not null,
  valor_custo int not null default 0,
  valor_venda int not null default 0,
  valor_cobrar int not null default 0,
  obs text check (obs is null or length(obs) <= 300),
  usuario_id uuid,
  usuario_email text,
  feito_em timestamptz,
  criado_em timestamptz not null default now(),
  descontado_em timestamptz,
  descontado_por uuid,
  desfeita_em timestamptz,
  desfeita_por uuid,
  desfeita_motivo text
);
create index if not exists mov_emp_data on public.movimentacoes (empresa_id, criado_em desc);
create index if not exists mov_colab on public.movimentacoes (colaborador_id) where colaborador_id is not null;
alter table public.movimentacoes enable row level security;
drop policy if exists mov_ler on public.movimentacoes;
create policy mov_ler on public.movimentacoes for select using (
  app_acessa_local(empresa_id, origem_id, '{dono,gerente,repositor}'::papel_membro[])
  or (destino_id is not null and app_acessa_local(empresa_id, destino_id, '{dono,gerente,repositor}'::papel_membro[])));
-- sem insert/update/delete direto: só pelas funções abaixo

create or replace function public.registrar_movimentacao(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid; v_tipo text; v_ori public.locais; v_des public.locais; v_col public.colaboradores;
  v_ja public.movimentacoes; v_itens jsonb; v_n int; v_custo bigint; v_venda bigint; v_cobrar bigint;
  v_desc numeric := 0; v_email text; v_obs text; v_mov_tipo tipo_mov; v_feito timestamptz;
begin
  if v_uid is null then raise exception 'Entre de novo no app'; end if;
  begin v_id := (p->>'id')::uuid; exception when others then raise exception 'Movimentação sem identificação'; end;
  if v_id is null then raise exception 'Movimentação sem identificação'; end if;
  select * into v_ja from movimentacoes where id = v_id;
  if found then
    return jsonb_build_object('ok', true, 'repetida', true, 'id', v_ja.id, 'qtd_produtos', v_ja.qtd_produtos, 'valor_custo', v_ja.valor_custo, 'valor_cobrar', v_ja.valor_cobrar);
  end if;
  v_tipo := p->>'tipo';
  if v_tipo is null or v_tipo not in ('abastecimento','retorno','transferencia','vencido','avariado','consumo') then raise exception 'Tipo de movimentação inválido'; end if;
  select * into v_ori from locais where id = (p->>'origem_id')::uuid and ativo;
  if not found then raise exception 'Local de origem não encontrado'; end if;
  if not app_acessa_local(v_ori.empresa_id, v_ori.id, '{dono,gerente,repositor}'::papel_membro[]) then raise exception 'Sem acesso a %', v_ori.nome; end if;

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

  -- itens: soma repetidos, confere produto da empresa e pega custo e preço no servidor
  with brutos as (
    select (x->>'produto_id')::uuid pid, (x->>'qtd')::numeric q
    from jsonb_array_elements(coalesce(p->'itens','[]'::jsonb)) x
  ), agg as (
    select pid, sum(q) q from brutos where pid is not null group by pid
  ), det as (
    select a.pid, a.q, pr.nome,
      coalesce(nullif(pr.custo_medio,0), nullif(pr.custo,0), 0) custo,
      coalesce((select pl.preco from precos_local pl where pl.produto_id = a.pid and pl.local_id = v_ori.id and pl.preco > 0),
               (select max(pl.preco) from precos_local pl where pl.produto_id = a.pid and pl.empresa_id = v_ori.empresa_id and pl.preco > 0), 0) preco
    from agg a join produtos pr on pr.id = a.pid and pr.empresa_id = v_ori.empresa_id
  )
  select jsonb_agg(jsonb_build_object('produto_id', pid, 'nome', nome, 'qtd', q, 'custo_unit', custo, 'preco_unit', preco) order by nome),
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
    valor_custo, valor_venda, valor_cobrar, obs, usuario_id, usuario_email, feito_em)
  values (v_id, v_ori.empresa_id, v_tipo, v_ori.id, v_des.id, v_col.id, v_col.nome, case when v_tipo = 'consumo' then v_desc end, v_itens, v_n,
    v_custo, v_venda, v_cobrar, v_obs, v_uid, v_email, v_feito);

  if v_tipo in ('abastecimento','retorno','transferencia') then
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id, criado_em)
    select v_ori.empresa_id, v_ori.id, (x->>'produto_id')::uuid, 'transferencia_saida'::tipo_mov, -(x->>'qtd')::numeric, nullif((x->>'custo_unit')::int,0), v_id, v_uid, v_feito from jsonb_array_elements(v_itens) x
    union all
    select v_ori.empresa_id, v_des.id, (x->>'produto_id')::uuid, 'transferencia_entrada'::tipo_mov, (x->>'qtd')::numeric, nullif((x->>'custo_unit')::int,0), v_id, v_uid, v_feito from jsonb_array_elements(v_itens) x;
  else
    v_mov_tipo := case v_tipo when 'vencido' then 'vencido'::tipo_mov when 'avariado' then 'perda'::tipo_mov else 'consumo'::tipo_mov end;
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id, criado_em)
    select v_ori.empresa_id, v_ori.id, (x->>'produto_id')::uuid, v_mov_tipo, -(x->>'qtd')::numeric, nullif((x->>'custo_unit')::int,0), v_id, v_uid, v_feito from jsonb_array_elements(v_itens) x;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id, 'tipo', v_tipo, 'qtd_produtos', v_n, 'valor_custo', v_custo, 'valor_venda', v_venda,
    'valor_cobrar', v_cobrar, 'desconto_pct', case when v_tipo = 'consumo' then v_desc end, 'destino', v_des.nome, 'origem', v_ori.nome);
end $$;

-- desfaz uma movimentação errada: grava as linhas contrárias (nada é apagado). Só dono ou gerente.
create or replace function public.desfazer_movimentacao(p_id uuid, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_m public.movimentacoes;
begin
  select * into v_m from movimentacoes where id = p_id for update;
  if not found then raise exception 'Movimentação não encontrada'; end if;
  if not app_eh_membro(v_m.empresa_id, '{dono,gerente}'::papel_membro[]) then raise exception 'Só dono ou gerente desfaz movimentação'; end if;
  if v_m.desfeita_em is not null then return jsonb_build_object('ok', true, 'ja', true); end if;
  insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id)
  select empresa_id, local_id, produto_id, tipo, -quantidade, custo_unit, referencia, auth.uid()
  from estoque_mov where referencia = p_id;
  update movimentacoes set desfeita_em = now(), desfeita_por = auth.uid(), desfeita_motivo = nullif(left(btrim(coalesce(p_motivo,'')),200),'') where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- marca (ou desmarca) consumos como já descontados do colaborador. Só dono ou gerente.
create or replace function public.marcar_consumo_descontado(p_ids uuid[], p_descontado boolean default true)
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  update movimentacoes m set descontado_em = case when p_descontado then now() end, descontado_por = case when p_descontado then auth.uid() end
  where m.id = any (p_ids) and m.tipo = 'consumo' and m.desfeita_em is null
    and app_eh_membro(m.empresa_id, '{dono,gerente}'::papel_membro[]);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- convite de uso único para um abastecedor (papel repositor), válido por 7 dias.
-- O código só sai aqui; o banco guarda o hash, como nos outros convites.
create or replace function public.criar_convite_abastecedor()
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_emp uuid; v_alf text := 'ACDEFHJKMNPRTUVWXY34679'; v_cod text := ''; v_b bytea := gen_random_bytes(8); i int; v_exp timestamptz := now() + interval '7 days';
begin
  select empresa_id into v_emp from membros where user_id = auth.uid() and ativo and papel in ('dono','gerente') limit 1;
  if v_emp is null then raise exception 'Só dono ou gerente convida abastecedor'; end if;
  for i in 0..7 loop v_cod := v_cod || substr(v_alf, (get_byte(v_b, i) % length(v_alf)) + 1, 1); end loop;
  insert into convites (empresa_id, papel, codigo_hash, expira_em, tentativas) values (v_emp, 'repositor', encode(digest(v_cod, 'sha256'), 'hex'), v_exp, 0);
  return jsonb_build_object('codigo', substr(v_cod,1,4) || '-' || substr(v_cod,5,4), 'expira_em', v_exp);
end $$;

revoke all on function public.registrar_movimentacao(jsonb) from public, anon;
revoke all on function public.desfazer_movimentacao(uuid, text) from public, anon;
revoke all on function public.marcar_consumo_descontado(uuid[], boolean) from public, anon;
revoke all on function public.criar_convite_abastecedor() from public, anon;
grant execute on function public.registrar_movimentacao(jsonb) to authenticated;
grant execute on function public.desfazer_movimentacao(uuid, text) to authenticated;
grant execute on function public.marcar_consumo_descontado(uuid[], boolean) to authenticated;
grant execute on function public.criar_convite_abastecedor() to authenticated;
