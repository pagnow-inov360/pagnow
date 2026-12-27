-- Conferência por amostragem + funcionário cadastrado pelo suporte (27/12/2026).
-- 1) O dono ou gerente pede (Painel › Estoque › Conferências) a contagem de alguns produtos de uma loja. O servidor
--    escolhe a amostra pelo critério, quem abastece conta no app SEM ver o saldo do sistema, e o Painel mostra a diferença.
--    O saldo comparado é o do momento em que cada produto foi contado (venda depois da contagem não vira diferença).
--    Nada muda no estoque até o gestor tocar em "Acertar estoque": falta vira quebra (perda), sobra vira contagem.
--    As duas aparecem em Movimentações e podem ser desfeitas lá.
-- 2) O suporte (Caio/Téo) ganha dois passos de plano autorizado: funcionario_novo e conferencia_nova, com desfazer.
-- Como voltar atrás: supabase/migrations/rollback/20261227120000_conferencia_amostra_desfazer.sql

create table if not exists public.conferencias_amostra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  local_id uuid not null references public.locais(id) on delete cascade,
  criterio text not null check (criterio in ('risco', 'aleatorio', 'mais_vendidos', 'maior_valor', 'escolhidos')),
  prazo date not null,
  observacao text check (observacao is null or length(observacao) <= 300),
  itens jsonb not null,                    -- [{produto_id, nome}] sem saldo: a contagem é às cegas
  status text not null default 'aberta' check (status in ('aberta', 'concluida', 'cancelada')),
  origem text not null default 'painel' check (origem in ('painel', 'suporte')),
  criado_por uuid,
  criado_por_nome text,
  criado_em timestamptz not null default now(),
  resultado jsonb,                         -- [{produto_id, nome, contado, sistema, dif, custo_unit, em}]
  com_diferenca int,
  valor_falta bigint,
  valor_sobra bigint,
  concluida_em timestamptz,
  concluida_por uuid,
  concluida_por_nome text,
  acertada_em timestamptz,
  acertada_por_nome text,
  mov_falta uuid,
  mov_sobra uuid
);
create index if not exists conferencias_amostra_emp on public.conferencias_amostra (empresa_id, criado_em desc);
create index if not exists conferencias_amostra_local on public.conferencias_amostra (local_id);
alter table public.conferencias_amostra enable row level security;
-- dono e gerente veem tudo; quem abastece só vê as que faltam contar (o resultado traz o saldo do sistema)
drop policy if exists conferencias_amostra_ler on public.conferencias_amostra;
create policy conferencias_amostra_ler on public.conferencias_amostra for select to authenticated using (
  app_acessa_local(empresa_id, local_id, '{dono,gerente}'::papel_membro[])
  or (status = 'aberta' and app_acessa_local(empresa_id, local_id, '{repositor}'::papel_membro[])));
revoke all on public.conferencias_amostra from anon, authenticated;
grant select on public.conferencias_amostra to authenticated;
-- gravação só pelas funções abaixo

-- monta a amostra e cria o pedido. Interna: chamam criar_conferencia_amostra (Painel) e suporte_plano_executar (suporte).
create or replace function public.conferencia_amostra_montar(p_emp uuid, p_local uuid, p_criterio text, p_qtd int, p_dias int, p_obs text, p_produtos uuid[], p_origem text, p_quem text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_itens jsonb; v_qtd int := coalesce(p_qtd, 15); v_dias int := coalesce(p_dias, 1); v_crit text := coalesce(nullif(p_criterio, ''), 'risco');
begin
  if not exists (select 1 from locais where id = p_local and empresa_id = p_emp and tipo = 'loja' and ativo) then raise exception 'Escolha uma loja ativa'; end if;
  if v_crit not in ('risco', 'aleatorio', 'mais_vendidos', 'maior_valor', 'escolhidos') then raise exception 'Critério inválido'; end if;
  if v_qtd < 1 or v_qtd > 100 then raise exception 'A amostra vai de 1 a 100 produtos'; end if;
  if v_dias < 0 or v_dias > 30 then raise exception 'O prazo vai de hoje a 30 dias'; end if;
  if (select count(*) from conferencias_amostra where local_id = p_local and status = 'aberta') >= 5 then
    raise exception 'Esta loja já tem 5 conferências esperando. Conclua ou cancele uma antes';
  end if;
  if v_crit = 'escolhidos' then
    select jsonb_agg(jsonb_build_object('produto_id', x.id, 'nome', x.nome) order by x.nome), count(*) into v_itens, v_qtd
      from (select id, nome from produtos where empresa_id = p_emp and ativo and not coalesce(nao_controla_estoque, false) and id = any (coalesce(p_produtos, '{}'))) x;
    if v_qtd > 100 then raise exception 'No máximo 100 produtos por conferência'; end if;
  else
    with base as (
      select pr.id, pr.nome, coalesce(nullif(pr.custo_medio, 0), nullif(pr.custo, 0), pl.preco * 0.6, 0) custo
        from precos_local pl join produtos pr on pr.id = pl.produto_id
       where pl.local_id = p_local and pl.empresa_id = p_emp and pl.ativo_no_mix and pr.ativo and not coalesce(pr.nao_controla_estoque, false)
    ), est as (
      select e.produto_id, sum(e.quantidade) saldo, coalesce(-sum(e.quantidade) filter (where e.tipo in ('venda', 'cancelamento_venda') and e.criado_em > now() - interval '30 days'), 0) vend
        from estoque_mov e where e.empresa_id = p_emp and e.local_id = p_local group by e.produto_id
    ), dif as (
      select (x->>'produto_id')::uuid produto_id, sum(abs((x->>'qtd')::numeric)) q
        from movimentacoes m, jsonb_array_elements(m.itens) x
       where m.empresa_id = p_emp and m.origem_id = p_local and m.tipo in ('quebra', 'contagem') and m.desfeita_em is null and m.criado_em > now() - interval '90 days'
       group by 1
    ), rec as (
      select distinct (x->>'produto_id')::uuid produto_id
        from conferencias_amostra a, jsonb_array_elements(a.itens) x
       where a.local_id = p_local and a.status <> 'cancelada' and a.criado_em > now() - interval '7 days'
    ), r as (
      select b.id, b.nome, (coalesce(e.saldo, 0) <> 0 or coalesce(e.vend, 0) > 0) tem, (rec.produto_id is not null) recente,
        coalesce(e.vend, 0) vend, greatest(coalesce(e.saldo, 0), 0) * b.custo valor, random() sorte,
        percent_rank() over (order by coalesce(d.q, 0)) * 1.5 + percent_rank() over (order by b.custo) + percent_rank() over (order by coalesce(e.vend, 0)) + random() * 0.6 risco
        from base b left join est e on e.produto_id = b.id left join dif d on d.produto_id = b.id left join rec on rec.produto_id = b.id
    ), esc as (
      -- quem tem saldo ou vendeu vem primeiro; o que já entrou em conferência nos últimos 7 dias só volta se faltar produto
      select id, nome from r
       order by tem desc, recente, case v_crit when 'risco' then risco when 'mais_vendidos' then vend::float8 when 'maior_valor' then valor::float8 else sorte end desc, sorte
       limit v_qtd
    )
    select jsonb_agg(jsonb_build_object('produto_id', id, 'nome', nome) order by nome) into v_itens from esc;
  end if;
  if v_itens is null then raise exception 'Nenhum produto para conferir nesta loja'; end if;
  insert into conferencias_amostra (empresa_id, local_id, criterio, prazo, observacao, itens, origem, criado_por, criado_por_nome)
  values (p_emp, p_local, v_crit, (now() at time zone fuso_de(p_emp, p_local))::date + v_dias, nullif(left(btrim(coalesce(p_obs, '')), 300), ''), v_itens, p_origem, auth.uid(), left(p_quem, 120))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.conferencia_amostra_montar(uuid, uuid, text, int, int, text, uuid[], text, text) from public, anon, authenticated;

create or replace function public.criar_conferencia_amostra(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_loc uuid := (p->>'local_id')::uuid; v_emp uuid; v_id uuid;
begin
  select empresa_id into v_emp from locais where id = v_loc;
  if v_emp is null then raise exception 'Escolha a loja'; end if;
  if not app_acessa_local(v_emp, v_loc, '{dono,gerente}'::papel_membro[]) then raise exception 'Só dono ou gerente pede conferência'; end if;
  v_id := conferencia_amostra_montar(v_emp, v_loc, p->>'criterio', (p->>'quantidade')::int, (p->>'prazo_dias')::int, p->>'observacao',
    (select array_agg(value::uuid) from jsonb_array_elements_text(coalesce(p->'produtos', '[]'))), 'painel', (select email from auth.users where id = auth.uid()));
  return (select jsonb_build_object('ok', true, 'id', id, 'n', jsonb_array_length(itens)) from conferencias_amostra where id = v_id);
end $$;

-- contagem feita no app. Pode chegar depois (fila sem internet) e pode chegar duas vezes: a segunda não muda nada.
create or replace function public.enviar_conferencia_amostra(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.conferencias_amostra; v_res jsonb; v_n int; v_dif int; v_falta bigint; v_sobra bigint; v_ger boolean;
begin
  select * into a from conferencias_amostra where id = (p->>'id')::uuid for update;
  if not found then raise exception 'Conferência não encontrada'; end if;
  if not app_acessa_local(a.empresa_id, a.local_id, '{dono,gerente,repositor}'::papel_membro[]) then raise exception 'Esta loja não está liberada para você'; end if;
  if a.status = 'concluida' then return jsonb_build_object('ok', true, 'ja', true); end if;
  if a.status = 'cancelada' then raise exception 'Esta conferência foi cancelada pelo gestor'; end if;
  with veio as (
    select distinct on (x->>'produto_id') (x->>'produto_id')::uuid pid, (x->>'contado')::numeric contado, (x->>'em')::timestamptz em
      from jsonb_array_elements(coalesce(p->'itens', '[]')) x where nullif(x->>'contado', '') is not null
     order by x->>'produto_id', x->>'em' desc
  ), ok as (
    -- a hora vem do aparelho: fica entre o pedido e agora
    select v.pid, i->>'nome' nome, v.contado, least(greatest(coalesce(v.em, now()), a.criado_em), now()) em
      from veio v join jsonb_array_elements(a.itens) i on (i->>'produto_id')::uuid = v.pid
     where v.contado between 0 and 100000
  ), det as (
    select ok.*, coalesce((select sum(e.quantidade) from estoque_mov e where e.empresa_id = a.empresa_id and e.local_id = a.local_id and e.produto_id = ok.pid and e.criado_em <= ok.em), 0) sistema,
      coalesce(nullif(pr.custo_medio, 0), nullif(pr.custo, 0), 0) custo
      from ok join produtos pr on pr.id = ok.pid
  )
  select jsonb_agg(jsonb_build_object('produto_id', pid, 'nome', nome, 'contado', contado, 'sistema', sistema, 'dif', contado - sistema, 'custo_unit', custo, 'em', em) order by nome),
         count(*), count(*) filter (where contado <> sistema),
         coalesce(sum(round((sistema - contado) * custo)) filter (where contado < sistema), 0), coalesce(sum(round((contado - sistema) * custo)) filter (where contado > sistema), 0)
    into v_res, v_n, v_dif, v_falta, v_sobra from det;
  if coalesce(v_n, 0) = 0 then raise exception 'Conte pelo menos um produto'; end if;
  update conferencias_amostra set status = 'concluida', resultado = v_res, com_diferenca = v_dif, valor_falta = v_falta, valor_sobra = v_sobra,
    concluida_em = now(), concluida_por = auth.uid(), concluida_por_nome = (select email from auth.users where id = auth.uid()) where id = a.id;
  v_ger := app_eh_membro(a.empresa_id, '{dono,gerente}'::papel_membro[]);
  return jsonb_build_object('ok', true, 'n', v_n) || case when v_ger then jsonb_build_object('com_diferenca', v_dif, 'valor_falta', v_falta, 'valor_sobra', v_sobra) else '{}'::jsonb end;
end $$;

create or replace function public.cancelar_conferencia_amostra(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.conferencias_amostra;
begin
  select * into a from conferencias_amostra where id = p_id for update;
  if not found then raise exception 'Conferência não encontrada'; end if;
  if not app_acessa_local(a.empresa_id, a.local_id, '{dono,gerente}'::papel_membro[]) then raise exception 'Só dono ou gerente cancela'; end if;
  if a.status = 'concluida' then raise exception 'Esta conferência já foi concluída'; end if;
  update conferencias_amostra set status = 'cancelada' where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- leva a diferença da amostra para o estoque: falta = quebra (perda pelo custo), sobra = contagem
create or replace function public.acertar_conferencia_amostra(p_id uuid, p_motivo text default 'furto') returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.conferencias_amostra; v_email text; v_f uuid; v_s uuid; v_it jsonb; v_n int; v_c bigint; v_v bigint;
begin
  select * into a from conferencias_amostra where id = p_id for update;
  if not found then raise exception 'Conferência não encontrada'; end if;
  if not app_acessa_local(a.empresa_id, a.local_id, '{dono,gerente}'::papel_membro[]) then raise exception 'Só dono ou gerente acerta o estoque'; end if;
  if a.status <> 'concluida' then raise exception 'A contagem ainda não foi feita'; end if;
  if a.acertada_em is not null then return jsonb_build_object('ok', true, 'ja', true); end if;
  if p_motivo is null or p_motivo not in ('furto', 'consumo', 'avaria', 'erro_contagem', 'outro') then raise exception 'Motivo inválido'; end if;
  select email into v_email from auth.users where id = auth.uid();

  select jsonb_agg(jsonb_build_object('produto_id', x->>'produto_id', 'nome', x->>'nome', 'qtd', -(x->>'dif')::numeric, 'sistema', (x->>'sistema')::numeric, 'contado', (x->>'contado')::numeric,
           'custo_unit', (x->>'custo_unit')::numeric, 'preco_unit', coalesce(pl.preco, 0)) order by x->>'nome'), count(*),
         coalesce(sum(round(-(x->>'dif')::numeric * (x->>'custo_unit')::numeric)), 0), coalesce(sum(round(-(x->>'dif')::numeric * coalesce(pl.preco, 0))), 0)
    into v_it, v_n, v_c, v_v
    from jsonb_array_elements(a.resultado) x left join precos_local pl on pl.produto_id = (x->>'produto_id')::uuid and pl.local_id = a.local_id
   where (x->>'dif')::numeric < 0;
  if v_n > 0 then
    v_f := gen_random_uuid();
    insert into movimentacoes (id, empresa_id, tipo, origem_id, itens, qtd_produtos, valor_custo, valor_venda, valor_cobrar, obs, usuario_id, usuario_email, feito_em, motivo)
    values (v_f, a.empresa_id, 'quebra', a.local_id, v_it, v_n, v_c, v_v, 0, 'Conferência por amostragem', auth.uid(), v_email, now(), p_motivo);
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id)
    select a.empresa_id, a.local_id, (x->>'produto_id')::uuid, 'perda'::tipo_mov, -(x->>'qtd')::numeric, nullif((x->>'custo_unit')::numeric::int, 0), v_f, auth.uid() from jsonb_array_elements(v_it) x;
  end if;

  select jsonb_agg(jsonb_build_object('produto_id', x->>'produto_id', 'nome', x->>'nome', 'qtd', (x->>'dif')::numeric, 'antes', (x->>'sistema')::numeric, 'contado', (x->>'contado')::numeric,
           'custo_unit', (x->>'custo_unit')::numeric) order by x->>'nome'), count(*), coalesce(sum(round((x->>'dif')::numeric * (x->>'custo_unit')::numeric)), 0)
    into v_it, v_n, v_c from jsonb_array_elements(a.resultado) x where (x->>'dif')::numeric > 0;
  if v_n > 0 then
    v_s := gen_random_uuid();
    insert into movimentacoes (id, empresa_id, tipo, origem_id, itens, qtd_produtos, valor_custo, valor_venda, valor_cobrar, obs, usuario_id, usuario_email, feito_em)
    values (v_s, a.empresa_id, 'contagem', a.local_id, v_it, v_n, v_c, 0, 0, 'Conferência por amostragem', auth.uid(), v_email, now());
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id)
    select a.empresa_id, a.local_id, (x->>'produto_id')::uuid, 'ajuste_inventario'::tipo_mov, (x->>'qtd')::numeric, nullif((x->>'custo_unit')::numeric::int, 0), v_s, auth.uid() from jsonb_array_elements(v_it) x;
  end if;
  if v_f is null and v_s is null then raise exception 'Não há diferença para acertar'; end if;
  update conferencias_amostra set acertada_em = now(), acertada_por_nome = v_email, mov_falta = v_f, mov_sobra = v_s where id = p_id;
  return jsonb_build_object('ok', true, 'falta', v_f is not null, 'sobra', v_s is not null);
end $$;

revoke all on function public.criar_conferencia_amostra(jsonb), public.enviar_conferencia_amostra(jsonb), public.cancelar_conferencia_amostra(uuid), public.acertar_conferencia_amostra(uuid, text) from public, anon;
grant execute on function public.criar_conferencia_amostra(jsonb), public.enviar_conferencia_amostra(jsonb), public.cancelar_conferencia_amostra(uuid), public.acertar_conferencia_amostra(uuid, text) to authenticated;

-- ---------- suporte: dois passos novos (o resto das duas funções é igual ao de 20261219120000) ----------
create or replace function public.suporte_plano_executar(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  p record; s jsonb; v_emp uuid; v_des jsonb := '[]'; v_out jsonb := '[]'; v_salvo jsonb := '[]';
  v_id uuid; v_l uuid; v_old record; v_ant jsonb; v_cod text; v_exp timestamptz; c jsonb;
begin
  select * into p from suporte_planos where id = p_id for update;
  if not found then raise exception 'plano não encontrado'; end if;
  if p.status <> 'aguardando' then raise exception 'este plano não está aguardando (situação: %)', p.status; end if;
  v_emp := p.empresa_id;
  perform set_config('app.motivo_preco', left('suporte ' || coalesce(p.atendente, ''), 60), true);

  for s in select value from jsonb_array_elements(p.passos) loop
    case s->>'tipo'
    when 'produto_novo' then
      if nullif(s->>'ean', '') is not null and (exists (select 1 from produtos where empresa_id = v_emp and ean = s->>'ean')
         or exists (select 1 from produto_codigos where empresa_id = v_emp and ean = s->>'ean')) then
        raise exception 'já existe um produto com o código de barras %', s->>'ean';
      end if;
      insert into produtos (empresa_id, nome, ean, unidade, categoria_id, idade_minima, ncm, ativo)
      values (v_emp, s->>'nome', nullif(s->>'ean', ''), coalesce(nullif(s->>'unidade', ''), 'UN'), nullif(s->>'categoria_id', '')::uuid,
              case when (s->>'maior18')::boolean then 18 end, nullif(s->>'ncm', ''), true)
      returning id into v_id;
      for v_l in select value::uuid from jsonb_array_elements_text(s->'lojas') loop
        if not exists (select 1 from locais where id = v_l and empresa_id = v_emp) then raise exception 'loja inválida'; end if;
        insert into precos_local (produto_id, local_id, empresa_id, preco, ativo_no_mix) values (v_id, v_l, v_emp, (s->>'preco')::int, true);
      end loop;
      v_des := v_des || jsonb_build_object('tipo', 'produto_novo', 'produto_id', v_id);
      v_out := v_out || jsonb_build_object('feito', s->>'descricao', 'produto_id', v_id);

    when 'produto_alterar' then
      v_id := (s->>'produto_id')::uuid; c := s->'campos';
      select nome, ean, categoria_id, ativo, idade_minima, esconder_lista into v_old from produtos where id = v_id and empresa_id = v_emp for update;
      if not found then raise exception 'produto não encontrado'; end if;
      if c ? 'ean' and nullif(c->>'ean', '') is not null and (exists (select 1 from produtos where empresa_id = v_emp and ean = c->>'ean' and id <> v_id)
         or exists (select 1 from produto_codigos where empresa_id = v_emp and ean = c->>'ean' and produto_id <> v_id)) then
        raise exception 'o código de barras % já é de outro produto', c->>'ean';
      end if;
      update produtos set
        nome = coalesce(nullif(c->>'nome', ''), nome),
        ean = case when c ? 'ean' then nullif(c->>'ean', '') else ean end,
        categoria_id = case when c ? 'categoria_id' then nullif(c->>'categoria_id', '')::uuid else categoria_id end,
        ativo = coalesce((c->>'ativo')::boolean, ativo),
        idade_minima = case when c ? 'maior18' then case when (c->>'maior18')::boolean then 18 else null end else idade_minima end,
        esconder_lista = coalesce((c->>'esconder_lista')::boolean, esconder_lista),
        atualizado_em = now()
      where id = v_id and empresa_id = v_emp;
      v_des := v_des || jsonb_build_object('tipo', 'produto_alterar', 'produto_id', v_id, 'antes', to_jsonb(v_old));
      v_out := v_out || jsonb_build_object('feito', s->>'descricao');

    when 'preco' then
      v_id := (s->>'produto_id')::uuid; v_ant := '[]';
      if not exists (select 1 from produtos where id = v_id and empresa_id = v_emp) then raise exception 'produto não encontrado'; end if;
      for v_l in select value::uuid from jsonb_array_elements_text(s->'lojas') loop
        if not exists (select 1 from locais where id = v_l and empresa_id = v_emp) then raise exception 'loja inválida'; end if;
        select preco, ativo_no_mix into v_old from precos_local where produto_id = v_id and local_id = v_l for update;
        v_ant := v_ant || jsonb_build_object('loja_id', v_l, 'preco', case when found then v_old.preco end, 'ativo_no_mix', case when found then v_old.ativo_no_mix end);
        insert into precos_local (produto_id, local_id, empresa_id, preco, ativo_no_mix) values (v_id, v_l, v_emp, (s->>'preco')::int, true)
          on conflict (produto_id, local_id) do update set preco = excluded.preco;
      end loop;
      v_des := v_des || jsonb_build_object('tipo', 'preco', 'produto_id', v_id, 'antes', v_ant);
      v_out := v_out || jsonb_build_object('feito', s->>'descricao');

    when 'vender_na_loja' then
      v_id := (s->>'produto_id')::uuid; v_ant := '[]';
      for v_l in select value::uuid from jsonb_array_elements_text(s->'lojas') loop
        select ativo_no_mix into v_old from precos_local where produto_id = v_id and local_id = v_l and empresa_id = v_emp for update;
        if not found then raise exception 'o produto não tem preço em uma das lojas: inclua um passo de preço antes'; end if;
        v_ant := v_ant || jsonb_build_object('loja_id', v_l, 'ativo_no_mix', v_old.ativo_no_mix);
        update precos_local set ativo_no_mix = (s->>'vender')::boolean where produto_id = v_id and local_id = v_l;
      end loop;
      v_des := v_des || jsonb_build_object('tipo', 'vender_na_loja', 'produto_id', v_id, 'antes', v_ant);
      v_out := v_out || jsonb_build_object('feito', s->>'descricao');

    when 'minmax' then
      v_id := (s->>'produto_id')::uuid; v_l := (s->>'loja_id')::uuid;
      select estoque_min, estoque_max, minmax_ajustado into v_old from precos_local where produto_id = v_id and local_id = v_l and empresa_id = v_emp for update;
      if not found then raise exception 'o produto não está nessa loja: inclua um passo de preço antes'; end if;
      update precos_local set estoque_min = (s->>'min')::numeric, estoque_max = (s->>'max')::numeric, minmax_ajustado = true where produto_id = v_id and local_id = v_l;
      v_des := v_des || jsonb_build_object('tipo', 'minmax', 'produto_id', v_id, 'loja_id', v_l, 'antes', to_jsonb(v_old));
      v_out := v_out || jsonb_build_object('feito', s->>'descricao');

    when 'loja_nova' then
      insert into locais (empresa_id, tipo, nome, endereco) values (v_emp, 'loja', s->>'nome', nullif(s->>'endereco', '')) returning id into v_id;
      v_des := v_des || jsonb_build_object('tipo', 'loja_nova', 'loja_id', v_id);
      v_out := v_out || jsonb_build_object('feito', s->>'descricao', 'loja_id', v_id);

    when 'codigo_caixa' then
      v_cod := suporte_codigo8(); v_exp := now() + interval '72 hours';
      insert into dispositivo_ativacoes (empresa_id, codigo_hash, expira_em) values (v_emp, encode(digest(v_cod, 'sha256'), 'hex'), v_exp) returning id into v_id;
      v_des := v_des || jsonb_build_object('tipo', 'codigo_caixa', 'ativacao_id', v_id);
      v_out := v_out || jsonb_build_object('feito', s->>'descricao', 'codigo', substr(v_cod, 1, 4) || '-' || substr(v_cod, 5, 4), 'vale_ate', v_exp);

    when 'convite' then
      if s->>'papel' not in ('gerente', 'repositor') then raise exception 'papel inválido'; end if;
      v_cod := suporte_codigo8(); v_exp := now() + interval '7 days';
      insert into convites (empresa_id, papel, codigo_hash, expira_em, tentativas) values (v_emp, (s->>'papel')::papel_membro, encode(digest(v_cod, 'sha256'), 'hex'), v_exp, 0) returning id into v_id;
      v_des := v_des || jsonb_build_object('tipo', 'convite', 'convite_id', v_id);
      v_out := v_out || jsonb_build_object('feito', s->>'descricao', 'codigo', substr(v_cod, 1, 4) || '-' || substr(v_cod, 5, 4), 'vale_ate', v_exp,
        'onde', case when s->>'papel' = 'gerente' then 'https://app.pagnow.com.br/gestao/' else 'https://app.pagnow.com.br/abastecedor/' end);

    when 'funcionario_novo' then
      if nullif(s->>'loja_id', '') is not null and not exists (select 1 from locais where id = (s->>'loja_id')::uuid and empresa_id = v_emp) then raise exception 'loja inválida'; end if;
      if exists (select 1 from colaboradores where empresa_id = v_emp and ativo and lower(btrim(nome)) = lower(btrim(s->>'nome'))) then raise exception 'já existe um colaborador ativo com o nome %', s->>'nome'; end if;
      insert into colaboradores (empresa_id, nome, funcao, telefone, local_id, desconto_pct)
      values (v_emp, s->>'nome', nullif(s->>'funcao', ''), nullif(s->>'telefone', ''), nullif(s->>'loja_id', '')::uuid, (s->>'desconto')::numeric) returning id into v_id;
      v_des := v_des || jsonb_build_object('tipo', 'funcionario_novo', 'colaborador_id', v_id);
      v_out := v_out || jsonb_build_object('feito', s->>'descricao', 'colaborador_id', v_id);

    when 'conferencia_nova' then
      v_id := conferencia_amostra_montar(v_emp, (s->>'loja_id')::uuid, s->>'criterio', (s->>'quantidade')::int, (s->>'prazo_dias')::int, s->>'observacao', null, 'suporte', coalesce(p.contato_nome, 'suporte'));
      v_des := v_des || jsonb_build_object('tipo', 'conferencia_nova', 'conferencia_id', v_id);
      v_out := v_out || jsonb_build_object('feito', s->>'descricao', 'conferencia_id', v_id);

    else raise exception 'passo desconhecido: %', s->>'tipo';
    end case;
  end loop;

  -- o que fica guardado não leva os códigos (só a resposta desta chamada leva)
  select coalesce(jsonb_agg(x - 'codigo'), '[]') into v_salvo from jsonb_array_elements(v_out) x;
  update suporte_planos set status = 'executado', executado_em = now(), desfazer = v_des, resultado = v_salvo where id = p_id;
  return v_out;
end $$;

create or replace function public.suporte_plano_desfazer(p_id uuid, p_por text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p record; d jsonb; a jsonb; v_avisos jsonb := '[]'; v_quem text; v_n int := 0;
begin
  select * into p from suporte_planos where id = p_id for update;
  if not found then raise exception 'plano não encontrado'; end if;
  if auth.uid() is not null then
    if not app_eh_membro(p.empresa_id, '{dono,gerente}'::papel_membro[]) then raise exception 'sem acesso'; end if;
    v_quem := 'Painel';
  else
    v_quem := left(coalesce(p_por, 'suporte'), 80);
  end if;
  if p.status <> 'executado' then raise exception 'só dá para desfazer um plano executado (situação: %)', p.status; end if;
  if p.executado_em < now() - interval '7 days' then raise exception 'passou de 7 dias: ajuste direto no Painel'; end if;
  perform set_config('app.motivo_preco', 'desfazer suporte', true);

  for d in select value from jsonb_array_elements(p.desfazer) with ordinality t(value, n) order by n desc loop
    case d->>'tipo'
    when 'produto_novo' then
      update produtos set ativo = false, atualizado_em = now() where id = (d->>'produto_id')::uuid and empresa_id = p.empresa_id;
      update precos_local set ativo_no_mix = false where produto_id = (d->>'produto_id')::uuid and empresa_id = p.empresa_id;
    when 'produto_alterar' then
      a := d->'antes';
      begin
        update produtos set nome = a->>'nome', ean = a->>'ean', categoria_id = (a->>'categoria_id')::uuid, ativo = (a->>'ativo')::boolean,
          idade_minima = (a->>'idade_minima')::smallint, esconder_lista = (a->>'esconder_lista')::boolean, atualizado_em = now()
        where id = (d->>'produto_id')::uuid and empresa_id = p.empresa_id;
      exception when unique_violation then
        update produtos set nome = a->>'nome', categoria_id = (a->>'categoria_id')::uuid, ativo = (a->>'ativo')::boolean,
          idade_minima = (a->>'idade_minima')::smallint, esconder_lista = (a->>'esconder_lista')::boolean, atualizado_em = now()
        where id = (d->>'produto_id')::uuid and empresa_id = p.empresa_id;
        v_avisos := v_avisos || to_jsonb('O código de barras antigo já está em outro produto; o resto voltou.'::text);
      end;
    when 'preco' then
      for a in select value from jsonb_array_elements(d->'antes') loop
        if a->>'preco' is null then
          update precos_local set ativo_no_mix = false where produto_id = (d->>'produto_id')::uuid and local_id = (a->>'loja_id')::uuid and empresa_id = p.empresa_id;
        else
          update precos_local set preco = (a->>'preco')::int, ativo_no_mix = coalesce((a->>'ativo_no_mix')::boolean, ativo_no_mix)
          where produto_id = (d->>'produto_id')::uuid and local_id = (a->>'loja_id')::uuid and empresa_id = p.empresa_id;
        end if;
      end loop;
    when 'vender_na_loja' then
      for a in select value from jsonb_array_elements(d->'antes') loop
        update precos_local set ativo_no_mix = (a->>'ativo_no_mix')::boolean
        where produto_id = (d->>'produto_id')::uuid and local_id = (a->>'loja_id')::uuid and empresa_id = p.empresa_id;
      end loop;
    when 'minmax' then
      a := d->'antes';
      update precos_local set estoque_min = (a->>'estoque_min')::numeric, estoque_max = (a->>'estoque_max')::numeric, minmax_ajustado = coalesce((a->>'minmax_ajustado')::boolean, false)
      where produto_id = (d->>'produto_id')::uuid and local_id = (d->>'loja_id')::uuid and empresa_id = p.empresa_id;
    when 'loja_nova' then
      if exists (select 1 from dispositivos where local_id = (d->>'loja_id')::uuid and ativo) then
        v_avisos := v_avisos || to_jsonb('A loja nova já tem caixa ativo, então ela continua aberta: desligue o caixa no Painel antes.'::text);
      else
        update locais set ativo = false where id = (d->>'loja_id')::uuid and empresa_id = p.empresa_id;
      end if;
    when 'codigo_caixa' then
      update dispositivo_ativacoes set expira_em = now() where id = (d->>'ativacao_id')::uuid and usado_em is null;
      if not found then v_avisos := v_avisos || to_jsonb('O código de ativação já foi usado: o caixa foi ativado. Desligue em Painel › Caixas se não for usar.'::text); end if;
    when 'convite' then
      update convites set expira_em = now() where id = (d->>'convite_id')::uuid and usado_em is null;
      if not found then v_avisos := v_avisos || to_jsonb('O convite já foi usado: o acesso foi criado. Tire a pessoa em Painel › Usuários se precisar.'::text); end if;
    when 'funcionario_novo' then
      update colaboradores set ativo = false, atualizado_em = now() where id = (d->>'colaborador_id')::uuid and empresa_id = p.empresa_id;
    when 'conferencia_nova' then
      update conferencias_amostra set status = 'cancelada' where id = (d->>'conferencia_id')::uuid and empresa_id = p.empresa_id and status = 'aberta';
      if not found then v_avisos := v_avisos || to_jsonb('A conferência já tinha sido contada ou cancelada, então ela fica no histórico.'::text); end if;
    else null;
    end case;
    v_n := v_n + 1;
  end loop;

  update suporte_planos set status = 'desfeito', desfeito_em = now(), desfeito_por = v_quem,
    resultado = coalesce(resultado, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('desfeito', v_n, 'avisos', v_avisos))
  where id = p_id;
  return jsonb_build_object('desfeitos', v_n, 'avisos', v_avisos);
end $$;

revoke all on function public.suporte_plano_executar(uuid) from public, anon, authenticated;
grant execute on function public.suporte_plano_executar(uuid) to service_role;
revoke all on function public.suporte_plano_desfazer(uuid, text) from public, anon;
grant execute on function public.suporte_plano_desfazer(uuid, text) to authenticated, service_role;
