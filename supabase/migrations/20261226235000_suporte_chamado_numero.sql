-- Número do chamado, para passar ao cliente. Um chamado por conversa: a função suporte abre no começo e anota tudo nele.
-- Desfazer: rollback/20261226235000_suporte_chamado_numero_desfazer.sql
alter table public.suporte_registros add column if not exists numero integer;
create sequence if not exists public.suporte_chamado_numero as integer start 1001;
revoke all on sequence public.suporte_chamado_numero from public, anon, authenticated;
do $$ declare r record; begin
  for r in select id from public.suporte_registros where chamado and numero is null order by criado_em loop
    update public.suporte_registros set numero = nextval('public.suporte_chamado_numero') where id = r.id;
  end loop;
end $$;
create unique index if not exists suporte_registros_numero on public.suporte_registros (numero) where numero is not null;
create or replace function public.suporte_numerar() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.chamado and new.numero is null then new.numero := nextval('public.suporte_chamado_numero'); end if;
  return new;
end $$;
revoke all on function public.suporte_numerar() from public, anon, authenticated;
drop trigger if exists suporte_numerar on public.suporte_registros;
create trigger suporte_numerar before insert on public.suporte_registros for each row execute function public.suporte_numerar();
