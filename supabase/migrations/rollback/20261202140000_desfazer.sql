-- Desfaz 20261202140000_backup_cliente_drive.sql (não mexe nos dados das empresas).
select cron.unschedule(jobid) from cron.job where jobname = 'drive-backup';
delete from vault.secrets where name like 'drive\_%';
drop function if exists public.drive_backup_chamar();
drop function if exists public.drive_apagar(uuid);
drop function if exists public.drive_guardar(uuid, text);
drop function if exists public.drive_segredo(text);
drop function if exists public.backup_exportar_empresa(uuid);
drop function if exists public.backup_exportar_tabela(uuid, text, int);
drop function if exists public.backup_tabelas();
drop table if exists public.drive_backup;
