-- Suporte automatizado do PagNow (Caio e Téo no INOV Chat) · etapa 1: consultas.
-- - Chave dos atendentes de suporte: é do PagNow (equipe), não de uma empresa. Só quem está em kit_admins cria e desliga.
--   A chave aparece uma vez só; aqui fica só o hash.
-- - Contatos do suporte: cada empresa cadastra no Painel (Configurações › Suporte) os WhatsApps de quem pode
--   pedir suporte em nome dela (dono ou gerente). O atendente só enxerga a empresa do número que está conversando.
-- - Registro: toda consulta e todo chamado ficam em suporte_registros (a empresa vê os dela no Painel).
-- Como voltar atrás: desligar a chave no Painel corta o suporte na hora. As tabelas são novas e não mudam nada do que existe.

-- ---------- chaves dos atendentes de suporte ----------
create table if not exists public.suporte_chaves (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(nome) between 1 and 40),   -- Caio, Téo
  token_hash text not null unique,
  fim text not null,
  nivel_max smallint not null default 0 check (nivel_max between 0 and 2), -- 0 = só consulta
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  criado_por uuid,
  ultimo_uso_em timestamptz,
  desligada_em timestamptz
);
alter table public.suporte_chaves enable row level security;
drop policy if exists suporte_chaves_ler on public.suporte_chaves;
create policy suporte_chaves_ler on public.suporte_chaves for select using (exists (select 1 from kit_admins a where a.user_id = (select auth.uid())));

create or replace function public.suporte_chave_criar(p_nome text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_tok text; v_id uuid;
begin
  if not exists (select 1 from kit_admins where user_id = auth.uid()) then raise exception 'só a equipe PagNow cria a chave do suporte'; end if;
  if (select count(*) from suporte_chaves where ativo) >= 6 then raise exception 'limite de 6 chaves ativas: desligue uma antes'; end if;
  v_tok := 'pns_' || encode(gen_random_bytes(24), 'hex');
  insert into suporte_chaves (nome, token_hash, fim, criado_por)
  values (left(coalesce(nullif(trim(p_nome), ''), 'Suporte'), 40), encode(digest(v_tok, 'sha256'), 'hex'), right(v_tok, 4), auth.uid())
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'chave', v_tok);
end $$;
revoke all on function public.suporte_chave_criar(text) from public, anon;
grant execute on function public.suporte_chave_criar(text) to authenticated;

create or replace function public.suporte_chave_desligar(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from kit_admins where user_id = auth.uid()) then raise exception 'sem permissão'; end if;
  update suporte_chaves set ativo = false, desligada_em = coalesce(desligada_em, now()) where id = p_id;
end $$;
revoke all on function public.suporte_chave_desligar(uuid) from public, anon;
grant execute on function public.suporte_chave_desligar(uuid) to authenticated;

-- ---------- contatos autorizados de cada empresa ----------
-- tel_chave = DDD + últimos 8 dígitos: casa o número com ou sem 55 e com ou sem o 9 do celular.
create or replace function public.suporte_tel_chave(p text)
returns text language sql immutable as $$
  select case when length(d) >= 10 then left(d, 2) || right(d, 8) end
  from (select case when length(x) >= 12 and left(x, 2) = '55' then substr(x, 3) else x end d
        from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') x) a) b
$$;

create table if not exists public.suporte_contatos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id),
  nome text not null check (length(nome) between 1 and 60),
  telefone text not null check (length(telefone) between 10 and 20),
  tel_chave text not null,
  papel text not null default 'gerente' check (papel in ('dono', 'gerente')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  criado_por uuid
);
create unique index if not exists suporte_contatos_um_por_empresa on public.suporte_contatos (empresa_id, tel_chave) where ativo;
create index if not exists suporte_contatos_tel on public.suporte_contatos (tel_chave) where ativo;
alter table public.suporte_contatos enable row level security;
drop policy if exists suporte_contatos_ler on public.suporte_contatos;
create policy suporte_contatos_ler on public.suporte_contatos for select using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));

create or replace function public.suporte_contato_salvar(p_empresa uuid, p_nome text, p_telefone text, p_papel text default 'gerente')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_chave text := suporte_tel_chave(p_telefone); v_id uuid;
begin
  if not app_eh_membro(p_empresa, '{dono}') then raise exception 'só o dono cadastra quem pode pedir suporte'; end if;
  if v_chave is null then raise exception 'WhatsApp inválido: use DDD + número'; end if;
  if p_papel not in ('dono', 'gerente') then raise exception 'papel inválido'; end if;
  if (select count(*) from suporte_contatos where empresa_id = p_empresa and ativo) >= 20 then raise exception 'limite de 20 contatos'; end if;
  update suporte_contatos set ativo = false where empresa_id = p_empresa and tel_chave = v_chave and ativo;
  insert into suporte_contatos (empresa_id, nome, telefone, tel_chave, papel, criado_por)
  values (p_empresa, left(trim(p_nome), 60), regexp_replace(p_telefone, '\D', '', 'g'), v_chave, p_papel, auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.suporte_contato_salvar(uuid, text, text, text) from public, anon;
grant execute on function public.suporte_contato_salvar(uuid, text, text, text) to authenticated;

create or replace function public.suporte_contato_tirar(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_emp uuid;
begin
  select empresa_id into v_emp from suporte_contatos where id = p_id;
  if v_emp is null or not app_eh_membro(v_emp, '{dono}') then raise exception 'sem permissão'; end if;
  update suporte_contatos set ativo = false where id = p_id;
end $$;
revoke all on function public.suporte_contato_tirar(uuid) from public, anon;
grant execute on function public.suporte_contato_tirar(uuid) to authenticated;

-- ---------- registro de cada atendimento ----------
create table if not exists public.suporte_registros (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references public.empresas(id),   -- nulo = número desconhecido
  chave_id uuid references public.suporte_chaves(id),
  atendente text,
  telefone text,
  acao text not null,
  nivel smallint not null default 0,
  entrada jsonb,
  resultado jsonb,
  ok boolean not null default true,
  chamado boolean not null default false,            -- pedido para a equipe PagNow (Tom)
  tipo_chamado text,
  resolvido_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists suporte_registros_empresa on public.suporte_registros (empresa_id, criado_em desc);
create index if not exists suporte_registros_chamados on public.suporte_registros (criado_em desc) where chamado and resolvido_em is null;
alter table public.suporte_registros enable row level security;
drop policy if exists suporte_registros_ler on public.suporte_registros;
create policy suporte_registros_ler on public.suporte_registros for select using (
  app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]) or exists (select 1 from kit_admins a where a.user_id = (select auth.uid())));

create or replace function public.suporte_chamado_resolver(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from kit_admins where user_id = auth.uid()) then raise exception 'sem permissão'; end if;
  update suporte_registros set resolvido_em = now() where id = p_id and chamado;
end $$;
revoke all on function public.suporte_chamado_resolver(uuid) from public, anon;
grant execute on function public.suporte_chamado_resolver(uuid) to authenticated;
