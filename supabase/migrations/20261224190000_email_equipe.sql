-- E-mail da equipe PagNow (suporte@inov360.com.br): o servidor envia o código do contrato, sem abrir o Outlook de ninguém.
-- A senha fica no Vault e só a função `email` (service_role) lê.
-- Voltar atrás: rollback/20261224190000_email_equipe_desfazer.sql
create table if not exists public.email_config (
  id boolean primary key default true check (id),
  usuario text not null default 'suporte@inov360.com.br',
  senha_cofre uuid,
  atualizado_em timestamptz,
  atualizado_por uuid
);
insert into public.email_config (id) values (true) on conflict do nothing;
alter table public.email_config enable row level security;
revoke all on public.email_config from public, anon, authenticated;
grant all on public.email_config to service_role;

create or replace function public.email_segredo()
returns table(usuario text, senha text) language sql stable security definer set search_path = '' as $$
  select c.usuario, (select d.decrypted_secret from vault.decrypted_secrets d where d.id = c.senha_cofre) from public.email_config c where c.id
$$;

create or replace function public.email_guardar(p_usuario text, p_senha text, p_quem uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.email_config;
begin
  select * into c from public.email_config where id for update;
  if c.senha_cofre is null then
    update public.email_config set senha_cofre = vault.create_secret(p_senha, 'email_equipe_senha', 'E-mail que envia pela equipe PagNow') where id;
  else perform vault.update_secret(c.senha_cofre, p_senha); end if;
  update public.email_config set usuario = p_usuario, atualizado_em = now(), atualizado_por = p_quem where id;
end $$;

revoke all on function public.email_segredo(), public.email_guardar(text, text, uuid) from public, anon, authenticated;
grant execute on function public.email_segredo(), public.email_guardar(text, text, uuid) to service_role;

alter table public.contratos add column if not exists codigo_enviado_em timestamptz;

-- código novo ainda não foi enviado
create or replace function public.contrato_renovar(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from kit_admins where user_id = auth.uid()) then raise exception 'sem permissão'; end if;
  update contratos set codigo = contrato_codigo_novo(), tentativas = 0, expira_em = now() + interval '30 days', codigo_enviado_em = null
  where id = p_id and cancelado_em is null;
end $$;
