-- Desfaz 20261216160000_maquininha_connecttef.sql. Antes, volte os caixas em 'connecttef' para outra maquininha.
update public.dispositivos set maquininha_principal = 'mercadopago' where maquininha_principal = 'connecttef';
alter table public.dispositivos drop constraint if exists dispositivos_maquininha_principal_check;
alter table public.dispositivos add constraint dispositivos_maquininha_principal_check
  check (maquininha_principal in ('mercadopago', 'stone', 'pagbank'));
drop index if exists public.dispositivos_connecttef_smartpos_unico;
alter table public.dispositivos drop constraint if exists dispositivos_connecttef_smartpos_check;
alter table public.dispositivos drop column if exists connecttef_smartpos;
