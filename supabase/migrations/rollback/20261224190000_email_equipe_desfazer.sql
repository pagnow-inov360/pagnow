create or replace function public.contrato_renovar(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from kit_admins where user_id = auth.uid()) then raise exception 'sem permissão'; end if;
  update contratos set codigo = contrato_codigo_novo(), tentativas = 0, expira_em = now() + interval '30 days'
  where id = p_id and cancelado_em is null;
end $$;
alter table public.contratos drop column if exists codigo_enviado_em;
drop function if exists public.email_guardar(text, text, uuid);
drop function if exists public.email_segredo();
delete from vault.secrets where id in (select senha_cofre from public.email_config);
drop table if exists public.email_config;
