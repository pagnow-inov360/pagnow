-- Volta os avisos a saírem só no celular. Depois, publicar a versão anterior da função "avisos".
-- O backup.yml do repositório de cópias segue funcionando: sem a tabela, ele só deixa de registrar.
select cron.unschedule('caixas-email');
select cron.unschedule('avisos-backup');
drop function if exists public.avisos_backup();
drop function if exists public.caixas_email();
drop function if exists public.avisos_caixa_email(uuid, text, timestamptz, text);
alter table public.dispositivos drop column if exists alerta_email_em, drop column if exists alerta_email_desde;
drop table if exists public.backup_noturno;
