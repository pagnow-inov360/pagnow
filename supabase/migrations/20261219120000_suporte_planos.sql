-- Suporte que faz pelo cliente (etapas 2 e 3, 19/12/2026).
-- Caio/Téo montam um PLANO com passos de uma lista fechada, mandam ao dono/gerente pelo WhatsApp com um código,
-- e só executam depois que a pessoa responde "SIM <código>". Tudo ou nada (uma transação) e com Desfazer por 7 dias.
-- O plano fica aqui; o Painel › Configurações › Suporte mostra cada um com o botão Desfazer.

create table if not exists public.suporte_planos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  chave_id uuid references public.suporte_chaves(id) on delete set null,
  atendente text,
  contato_nome text,
  contato_papel text,
  telefone text,
  tel_chave text not null,
  pedido text,
  passos jsonb not null,
  resumo text not null,
  codigo text not null,
  status text not null default 'aguardando' check (status in ('aguardando', 'executado', 'desfeito', 'cancelado', 'expirado', 'falhou')),
  tentativas smallint not null default 0,
  expira_em timestamptz not null,
  autorizacao text,
  executado_em timestamptz,
  resultado jsonb,
  desfazer jsonb,
  desfeito_em timestamptz,
  desfeito_por text,
  erro text,
  criado_em timestamptz not null default now()
);
create index if not exists suporte_planos_empresa on public.suporte_planos (empresa_id, criado_em desc);
alter table public.suporte_planos enable row level security;
drop policy if exists suporte_planos_ler on public.suporte_planos;
create policy suporte_planos_ler on public.suporte_planos for select
  using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]) or exists (select 1 from kit_admins a where a.user_id = (select auth.uid())));
revoke all on public.suporte_planos from anon, authenticated;
grant select on public.suporte_planos to authenticated;

-- código curto de uso único (mesmo alfabeto dos códigos de ativação)
create or replace function public.suporte_codigo8() returns text language plpgsql set search_path = public, extensions as $$
declare v_alf text := 'ACDEFHJKMNPRTUVWXY34679'; v_b bytea := gen_random_bytes(8); v text := ''; i int;
begin
  for i in 0..7 loop v := v || substr(v_alf, (get_byte(v_b, i) % length(v_alf)) + 1, 1); end loop;
  return v;
end $$;
revoke all on function public.suporte_codigo8() from public, anon, authenticated;

-- Executa um plano autorizado. Só a função suporte (service_role) chama. Qualquer erro desfaz tudo.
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

    else raise exception 'passo desconhecido: %', s->>'tipo';
    end case;
  end loop;

  -- o que fica guardado não leva os códigos (só a resposta desta chamada leva)
  select coalesce(jsonb_agg(x - 'codigo'), '[]') into v_salvo from jsonb_array_elements(v_out) x;
  update suporte_planos set status = 'executado', executado_em = now(), desfazer = v_des, resultado = v_salvo where id = p_id;
  return v_out;
end $$;
revoke all on function public.suporte_plano_executar(uuid) from public, anon, authenticated;
grant execute on function public.suporte_plano_executar(uuid) to service_role;

-- Desfaz um plano executado (até 7 dias). Chamam: a função suporte (service_role) ou o dono/gerente no Painel.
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
    else null;
    end case;
    v_n := v_n + 1;
  end loop;

  update suporte_planos set status = 'desfeito', desfeito_em = now(), desfeito_por = v_quem,
    resultado = coalesce(resultado, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('desfeito', v_n, 'avisos', v_avisos))
  where id = p_id;
  return jsonb_build_object('desfeitos', v_n, 'avisos', v_avisos);
end $$;
revoke all on function public.suporte_plano_desfazer(uuid, text) from public, anon;
grant execute on function public.suporte_plano_desfazer(uuid, text) to authenticated, service_role;
