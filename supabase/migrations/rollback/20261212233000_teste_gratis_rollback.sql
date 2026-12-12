-- Desfaz o teste grátis (não apaga empresas criadas pelo teste; para isso, apagar pela empresa_id em teste_cadastros).
do $$ begin if exists (select 1 from pg_extension where extname='pg_cron') then perform cron.unschedule(jobid) from cron.job where jobname='licencas_vencer'; end if; end $$;
drop function if exists licencas_vencer();
drop function if exists teste_semear(uuid, uuid, text, boolean, int);
drop table if exists catalogo_modelo;
drop table if exists teste_cadastros;
drop trigger if exists empresas_protege_licenca on empresas;
drop function if exists empresas_protege_licenca();
drop function if exists empresa_liberada(uuid);
alter table empresas drop column if exists teste_modo, drop column if exists teste_ate, drop column if exists licenca;
drop function if exists licenca_ativar(uuid, int);
alter table dispositivos drop column if exists pausado_licenca;
alter table locais drop column if exists pausa_licenca;
