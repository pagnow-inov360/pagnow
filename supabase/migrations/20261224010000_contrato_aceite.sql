-- Contrato do PagNow com aceite por link ("Li e aceito").
-- - A equipe PagNow (kit_admins) monta o contrato no Painel › Configurações › Contratos e envia o link ao cliente.
-- - O cliente lê e aceita em /contrato/?c=<token>, com nome, CPF do representante e o código de 6 números que
--   recebe por outro canal. Ficam gravados data, hora, IP, navegador e o SHA-256 do texto.
-- - O texto é congelado ao gerar o link. Contrato aceito não muda e não é apagado (gatilho abaixo).
-- - Sem login só existem contrato_ver e contrato_aceitar, e só para quem tem o token.
-- Tabela e funções novas: nada do que existe muda. Voltar atrás: rollback/20261224010000_contrato_aceite_desfazer.sql

create table if not exists public.contratos (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  codigo text not null check (codigo ~ '^\d{6}$'),
  cliente_nome text not null check (length(cliente_nome) between 2 and 160),
  cliente_rep_cpf text not null check (cliente_rep_cpf ~ '^\d{11}$'),
  dados jsonb not null,
  texto text not null check (length(texto) between 1000 and 60000),
  texto_hash text not null,
  criado_em timestamptz not null default now(),
  criado_por uuid not null,
  expira_em timestamptz not null default now() + interval '30 days',
  visto_em timestamptz,
  tentativas smallint not null default 0,
  cancelado_em timestamptz,
  aceite_em timestamptz,
  aceite_nome text,
  aceite_cpf text,
  aceite_ip text,
  aceite_navegador text
);
create index if not exists contratos_criado on public.contratos (criado_em desc);
alter table public.contratos enable row level security;
revoke all on public.contratos from public, anon, authenticated;
grant select on public.contratos to authenticated;
drop policy if exists contratos_ler on public.contratos;
create policy contratos_ler on public.contratos for select to authenticated
  using (exists (select 1 from kit_admins a where a.user_id = (select auth.uid())));

-- o que já foi assinado não muda; o texto enviado também não
create or replace function public.contratos_proteger()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.aceite_em is not null then raise exception 'contrato assinado não pode ser alterado nem apagado'; end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.texto is distinct from old.texto or new.texto_hash is distinct from old.texto_hash or new.dados is distinct from old.dados
    or new.token is distinct from old.token or new.cliente_rep_cpf is distinct from old.cliente_rep_cpf then
    raise exception 'o texto de um contrato enviado não muda: cancele e gere outro';
  end if;
  return new;
end $$;
revoke all on function public.contratos_proteger() from public, anon, authenticated;
drop trigger if exists contratos_proteger on public.contratos;
create trigger contratos_proteger before update or delete on public.contratos for each row execute function public.contratos_proteger();

create or replace function public.contrato_codigo_novo()
returns text language sql volatile set search_path = public, extensions as $$
  select lpad(((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0')
$$;
revoke all on function public.contrato_codigo_novo() from public, anon, authenticated;

create or replace function public.contrato_cpf_ok(p text)
returns boolean language plpgsql immutable set search_path = public as $$
declare s int; r int; n int; i int;
begin
  if p is null or p !~ '^\d{11}$' or p ~ '^(\d)\1{10}$' then return false; end if;
  for n in 9..10 loop
    s := 0;
    for i in 1..n loop s := s + substr(p, i, 1)::int * (n + 2 - i); end loop;
    r := (s * 10) % 11 % 10;
    if r <> substr(p, n + 1, 1)::int then return false; end if;
  end loop;
  return true;
end $$;
revoke all on function public.contrato_cpf_ok(text) from public, anon, authenticated;

-- ---------- equipe PagNow ----------
create or replace function public.contrato_criar(p_dados jsonb, p_texto text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_cpf text := regexp_replace(coalesce(p_dados->>'cliente_rep_cpf', ''), '\D', '', 'g');
begin
  if not exists (select 1 from kit_admins where user_id = auth.uid()) then raise exception 'só a equipe PagNow gera contratos'; end if;
  if not contrato_cpf_ok(v_cpf) then raise exception 'CPF do representante do cliente inválido'; end if;
  insert into contratos (token, codigo, cliente_nome, cliente_rep_cpf, dados, texto, texto_hash, criado_por)
  values (encode(gen_random_bytes(24), 'hex'), contrato_codigo_novo(), trim(p_dados->>'cliente_nome'), v_cpf, p_dados, p_texto,
    encode(digest(convert_to(p_texto, 'UTF8'), 'sha256'), 'hex'), auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.contrato_criar(jsonb, text) from public, anon;
grant execute on function public.contrato_criar(jsonb, text) to authenticated;

create or replace function public.contrato_cancelar(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from kit_admins where user_id = auth.uid()) then raise exception 'sem permissão'; end if;
  update contratos set cancelado_em = coalesce(cancelado_em, now()) where id = p_id;
end $$;
revoke all on function public.contrato_cancelar(uuid) from public, anon;
grant execute on function public.contrato_cancelar(uuid) to authenticated;

-- novo código (o cliente errou 5 vezes ou perdeu) e mais 30 dias de prazo
create or replace function public.contrato_renovar(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from kit_admins where user_id = auth.uid()) then raise exception 'sem permissão'; end if;
  update contratos set codigo = contrato_codigo_novo(), tentativas = 0, expira_em = now() + interval '30 days'
  where id = p_id and cancelado_em is null;
end $$;
revoke all on function public.contrato_renovar(uuid) from public, anon;
grant execute on function public.contrato_renovar(uuid) to authenticated;

-- ---------- cliente, só com o token do link ----------
create or replace function public.contrato_ver(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c contratos;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('estado', 'nao_achou'); end if;
  select * into c from contratos where token = p_token;
  if c.id is null then return jsonb_build_object('estado', 'nao_achou'); end if;
  if c.aceite_em is not null then
    return jsonb_build_object('estado', 'assinado', 'cliente', c.cliente_nome, 'texto', c.texto, 'hash', c.texto_hash, 'emitido_em', c.criado_em,
      'aceite', jsonb_build_object('em', c.aceite_em, 'nome', c.aceite_nome, 'cpf', '***.' || substr(c.aceite_cpf, 4, 3) || '.' || substr(c.aceite_cpf, 7, 3) || '-**', 'ip', c.aceite_ip));
  end if;
  if c.cancelado_em is not null then return jsonb_build_object('estado', 'cancelado'); end if;
  if c.expira_em < now() then return jsonb_build_object('estado', 'vencido'); end if;
  if c.visto_em is null then update contratos set visto_em = now() where id = c.id; end if;
  return jsonb_build_object('estado', case when c.tentativas >= 5 then 'bloqueado' else 'aberto' end,
    'cliente', c.cliente_nome, 'texto', c.texto, 'hash', c.texto_hash, 'emitido_em', c.criado_em, 'expira_em', c.expira_em);
end $$;
revoke all on function public.contrato_ver(text) from public;
grant execute on function public.contrato_ver(text) to anon, authenticated;

-- devolve {ok} ou {erro}; não usa exception para a contagem de tentativas ficar gravada
create or replace function public.contrato_aceitar(p_token text, p_codigo text, p_nome text, p_cpf text, p_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c contratos; h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g'); v_nome text := regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g');
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('erro', 'Contrato não encontrado.'); end if;
  select * into c from contratos where token = p_token for update;
  if c.id is null then return jsonb_build_object('erro', 'Contrato não encontrado.'); end if;
  if c.aceite_em is not null then return jsonb_build_object('ok', true); end if;
  if c.cancelado_em is not null or c.expira_em < now() then return jsonb_build_object('erro', 'Este link não vale mais. Peça um novo ao PagNow.'); end if;
  if c.tentativas >= 5 then return jsonb_build_object('erro', 'Muitas tentativas. Peça um novo código ao PagNow.', 'bloqueado', true); end if;
  if p_hash is distinct from c.texto_hash then return jsonb_build_object('erro', 'O texto mudou. Atualize a página e leia de novo.'); end if;
  if length(v_nome) < 5 or length(v_nome) > 120 or v_nome !~ ' ' then return jsonb_build_object('erro', 'Escreva seu nome completo.'); end if;
  if not contrato_cpf_ok(v_cpf) then return jsonb_build_object('erro', 'CPF inválido. Confira os números.'); end if;
  if v_cpf <> c.cliente_rep_cpf or coalesce(p_codigo, '') <> c.codigo then
    update contratos set tentativas = tentativas + 1 where id = c.id;
    return jsonb_build_object('erro', 'O CPF ou o código não confere com o contrato. ' || case when c.tentativas >= 4 then 'O link foi bloqueado; peça um novo código.' when c.tentativas = 3 then 'Resta 1 tentativa.' else 'Restam ' || (4 - c.tentativas) || ' tentativas.' end, 'bloqueado', c.tentativas >= 4);
  end if;
  update contratos set aceite_em = now(), aceite_nome = v_nome, aceite_cpf = v_cpf,
    aceite_ip = left(coalesce(h->>'cf-connecting-ip', trim(split_part(h->>'x-forwarded-for', ',', 1)), ''), 60),
    aceite_navegador = left(coalesce(h->>'user-agent', ''), 300)
  where id = c.id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.contrato_aceitar(text, text, text, text, text) from public;
grant execute on function public.contrato_aceitar(text, text, text, text, text) to anon, authenticated;
