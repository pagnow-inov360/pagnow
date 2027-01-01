-- "Esqueci minha senha" do Painel: o e-mail sai com a marca PagNow por suporte@inov360.com.br (função painel-senha),
-- no lugar do e-mail padrão do Supabase. Aqui fica só o limite de envios: 1 por minuto e 5 por dia para cada login.
-- Só recebe quem é dono(a) ou gerente de alguma empresa, ou da equipe PagNow.
-- Voltar atrás: rollback/20270101140000_painel_senha_desfazer.sql (o Painel volta sozinho ao e-mail do Supabase).
create table if not exists public.painel_senha_pedidos (
  user_id uuid primary key references auth.users (id) on delete cascade,
  em timestamptz,
  dia timestamptz not null default now(),
  qtd smallint not null default 0
);
alter table public.painel_senha_pedidos enable row level security;
revoke all on public.painel_senha_pedidos from public, anon, authenticated;
grant all on public.painel_senha_pedidos to service_role;

-- reserva a vez antes de enviar: dois toques não mandam dois e-mails. Devolve o login só quando é para enviar.
create or replace function public.painel_senha_reservar(p_email text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid; vez uuid;
begin
  select a.id into u from auth.users a where lower(a.email) = lower(trim(p_email)) and a.deleted_at is null and not a.is_sso_user
    and (exists (select 1 from public.membros m where m.user_id = a.id and m.ativo and m.papel in ('dono', 'gerente'))
      or exists (select 1 from public.kit_admins k where k.user_id = a.id));
  if u is null then return null; end if;
  insert into public.painel_senha_pedidos as p (user_id, em, dia, qtd) values (u, now(), now(), 1)
  on conflict (user_id) do update set em = now(),
      dia = case when p.dia < now() - interval '1 day' then now() else p.dia end,
      qtd = case when p.dia < now() - interval '1 day' then 1 else p.qtd + 1 end
    where (p.em is null or p.em < now() - interval '1 minute') and (p.qtd < 5 or p.dia < now() - interval '1 day')
  returning p.user_id into vez;
  return vez;
end $$;
revoke all on function public.painel_senha_reservar(text) from public, anon, authenticated;
grant execute on function public.painel_senha_reservar(text) to service_role;
