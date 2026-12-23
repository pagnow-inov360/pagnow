-- Backup dos dados de cada cliente (02/12/2026).
-- 1) O dono baixa pelo Painel uma cópia dos dados da empresa dele (Configurações › Backup).
-- 2) Se ele conectar o Google Drive, o servidor grava a cópia toda madrugada numa pasta do Drive dele
--    (permissão drive.file: o PagNow só enxerga os arquivos que ele mesmo criou). Guarda as 30 últimas.
-- O acesso ao Drive (refresh token) fica no cofre do banco; a tabela guarda só o estado para a tela.
-- Para desfazer: supabase/migrations/rollback/20261202140000_desfazer.sql

create table if not exists public.drive_backup (
  empresa_id uuid primary key references public.empresas(id) on delete cascade,
  email text,
  pasta_id text,
  pasta_nome text,
  conectado_em timestamptz,
  conectado_por uuid,
  ativo boolean not null default true,
  ultimo_envio_em timestamptz,
  ultimo_arquivo text,
  ultimo_tamanho bigint,
  ultimo_erro text,
  ultimo_erro_em timestamptz
);
alter table public.drive_backup enable row level security;
revoke all on public.drive_backup from public, anon, authenticated;
grant all on public.drive_backup to service_role;

-- Dados da empresa em JSON: todas as tabelas com empresa_id, sem chaves de acesso nem códigos (hashes).
-- A função "backup" pede tabela por tabela, em páginas de 5.000 linhas (cada chamada fica rápida, mesmo com muitas vendas).
create or replace function public.backup_tabelas()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(c.relname::text order by c.relname), '{}')
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attname = 'empresa_id' and not a.attisdropped
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and c.relname not like 'backup\_%' and c.relname not in ('push_assinaturas', 'drive_backup', 'empresas');
$$;

create or replace function public.backup_exportar_tabela(p_empresa uuid, p_tabela text, p_pagina int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare cols text; saida jsonb;
begin
  if p_tabela = 'empresas' then
    select jsonb_agg(to_jsonb(e)) into saida from public.empresas e where e.id = p_empresa;
    return coalesce(saida, '[]'::jsonb);
  end if;
  if not (p_tabela = any (public.backup_tabelas())) then raise exception 'tabela fora do backup: %', p_tabela; end if;
  select string_agg(format('%I', a.attname), ',' order by a.attnum) into cols
    from pg_catalog.pg_attribute a
   where a.attrelid = format('public.%I', p_tabela)::regclass and a.attnum > 0 and not a.attisdropped
     and a.attname !~ '(_hash$|^access_token$|^webhook_secret$|^relatorio_token$)';
  execute format('select coalesce(jsonb_agg(x), ''[]''::jsonb) from (select %s from public.%I where empresa_id = $1 order by 1 limit 5000 offset $2) x', cols, p_tabela)
    into saida using p_empresa, greatest(p_pagina, 0) * 5000;
  return saida;
end $$;

-- Tudo de uma vez (para uso no SQL Editor; o Painel usa a função "backup", que pede por partes).
create or replace function public.backup_exportar_empresa(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t text; partes jsonb[] := '{}'; tab jsonb; parte jsonb; pg int;
begin
  parte := public.backup_exportar_tabela(p_empresa, 'empresas');
  if jsonb_array_length(parte) = 0 then raise exception 'empresa não encontrada'; end if;
  partes := partes || jsonb_build_object('empresas', parte);
  foreach t in array public.backup_tabelas() loop
    pg := 0; tab := '[]'::jsonb;
    loop
      parte := public.backup_exportar_tabela(p_empresa, t, pg);
      tab := tab || parte;
      exit when jsonb_array_length(parte) < 5000;
      pg := pg + 1;
    end loop;
    partes := partes || jsonb_build_object(t, tab);
  end loop;
  return (select jsonb_object_agg(k, v) from unnest(partes) p, jsonb_each(p) e(k, v));
end $$;

-- Cofre: credencial do app Google (cadastrada uma vez pela plataforma) e acesso ao Drive de cada empresa.
create or replace function public.drive_segredo(p_nome text)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if p_nome !~ '^(google_client_id|google_client_secret|drive_[0-9a-f-]{36})$' then raise exception 'nome inválido'; end if;
  return (select decrypted_secret from vault.decrypted_secrets where name = p_nome limit 1);
end $$;

create or replace function public.drive_guardar(p_empresa uuid, p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_nome text := 'drive_' || p_empresa::text; v_id uuid;
begin
  select id into v_id from vault.secrets where name = v_nome;
  if v_id is null then perform vault.create_secret(p_token, v_nome, 'Google Drive do backup');
  else perform vault.update_secret(v_id, p_token); end if;
end $$;

create or replace function public.drive_apagar(p_empresa uuid)
returns void language sql security definer set search_path = '' as $$
  delete from vault.secrets where name = 'drive_' || p_empresa::text;
$$;

-- Madrugada: o banco chama a função "backup" (mesma chave interna das outras chamadas do servidor).
create or replace function public.drive_backup_chamar()
returns void language plpgsql security definer set search_path = 'public' as $$
begin
  if not exists (select 1 from public.drive_backup where ativo and pasta_id is not null
                  and (ultimo_envio_em is null or ultimo_envio_em < now() - interval '20 hours')) then return; end if;
  perform net.http_post(
    url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/backup',
    body := jsonb_build_object('acao', 'noturno'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()),
    timeout_milliseconds := 140000);
end $$;

revoke all on function public.backup_exportar_empresa(uuid) from public, anon, authenticated;
revoke all on function public.backup_tabelas() from public, anon, authenticated;
revoke all on function public.backup_exportar_tabela(uuid, text, int) from public, anon, authenticated;
revoke all on function public.drive_segredo(text) from public, anon, authenticated;
revoke all on function public.drive_guardar(uuid, text) from public, anon, authenticated;
revoke all on function public.drive_apagar(uuid) from public, anon, authenticated;
revoke all on function public.drive_backup_chamar() from public, anon, authenticated;
grant execute on function public.backup_exportar_empresa(uuid) to service_role;
grant execute on function public.backup_tabelas() to service_role;
grant execute on function public.backup_exportar_tabela(uuid, text, int) to service_role;
grant execute on function public.drive_segredo(text) to service_role;
grant execute on function public.drive_guardar(uuid, text) to service_role;
grant execute on function public.drive_apagar(uuid) to service_role;
grant execute on function public.drive_backup_chamar() to service_role;

-- 03h a 05h45 de Fortaleza, a cada 15 min: cada chamada envia algumas empresas (as que ainda não foram hoje).
select cron.unschedule(jobid) from cron.job where jobname = 'drive-backup';
select cron.schedule('drive-backup', '*/15 6-8 * * *', $$select public.drive_backup_chamar()$$);
