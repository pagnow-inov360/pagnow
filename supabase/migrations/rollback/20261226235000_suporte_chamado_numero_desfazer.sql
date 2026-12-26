-- Volte antes a função suporte para o commit anterior. Os chamados ficam; some só o número.
drop trigger if exists suporte_numerar on public.suporte_registros;
drop function if exists public.suporte_numerar();
alter table public.suporte_registros drop column if exists numero;
drop sequence if exists public.suporte_chamado_numero;
