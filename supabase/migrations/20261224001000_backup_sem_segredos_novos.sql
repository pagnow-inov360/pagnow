-- Backup do cliente (função "backup"): deixa de fora o que foi criado depois de 02/12 e não deve sair do servidor:
-- referências do cofre, sal da senha, medidas do rosto (biometria) e tabelas internas de chaves, convites e ativações.
-- Desfazer: rodar de novo as duas funções de 20261202140000_backup_cliente_drive.sql.

create or replace function public.backup_tabelas()
returns text[] language sql stable security definer set search_path to '' as $$
  select coalesce(array_agg(c.relname::text order by c.relname), '{}')
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attname = 'empresa_id' and not a.attisdropped
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and c.relname not like 'backup\_%'
     and c.relname not in ('push_assinaturas', 'drive_backup', 'empresas', 'credenciais', 'convites', 'dispositivo_ativacoes',
                           'kit_seriais', 'kit_pareamentos', 'atendente_chaves', 'teste_cadastros', 'cupom_tentativas');
$$;

create or replace function public.backup_exportar_tabela(p_empresa uuid, p_tabela text, p_pagina integer default 0)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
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
     and a.attname !~ '(_hash$|_salt$|_cofre$|^access_token$|^webhook_secret$|^relatorio_token$|^senha_cod_|^descritores$|^aprendidos$)';
  execute format('select coalesce(jsonb_agg(x), ''[]''::jsonb) from (select %s from public.%I where empresa_id = $1 order by 1 limit 5000 offset $2) x', cols, p_tabela)
    into saida using p_empresa, greatest(p_pagina, 0) * 5000;
  return saida;
end $$;
