-- Restaurar UMA empresa a partir de uma cópia guardada (schema backup_*), sem mexer nas outras (02/12/2026).
-- Uso (SQL Editor, só o dono do banco):
--   select * from manutencao.restaurar_empresa('backup_v1_20261202', '<empresa_id>');        -- só mostra
--   select * from manutencao.restaurar_empresa('backup_v1_20261202', '<empresa_id>', true);  -- aplica
-- Para desfazer esta migration: drop schema manutencao cascade;
create schema if not exists manutencao;
revoke all on schema manutencao from public, anon, authenticated;

create or replace function manutencao.restaurar_empresa(p_copia text, p_empresa uuid, p_aplicar boolean default false)
returns table(tabela text, linhas_hoje bigint, linhas_na_copia bigint)
language plpgsql
set search_path = ''
as $$
declare r record; cols text; n_hoje bigint; n_copia bigint;
begin
  if p_aplicar then
    set local session_replication_role = replica;
  end if;
  for r in
    select c.table_name::text t from information_schema.columns c
    join information_schema.tables tt on tt.table_schema = c.table_schema and tt.table_name = c.table_name and tt.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'empresa_id'
      and exists (select 1 from information_schema.columns x where x.table_schema = p_copia and x.table_name = c.table_name and x.column_name = 'empresa_id')
    union all select 'empresas'
    order by 1
  loop
    select string_agg(format('%I', a.column_name), ',' order by a.ordinal_position) into cols
      from information_schema.columns a
      where a.table_schema = 'public' and a.table_name = r.t
        and exists (select 1 from information_schema.columns b where b.table_schema = p_copia and b.table_name = r.t and b.column_name = a.column_name)
        and a.is_generated = 'NEVER';
    if r.t = 'empresas' then
      execute 'select count(*) from public.empresas where id = $1' into n_hoje using p_empresa;
      execute format('select count(*) from %I.empresas where id = $1', p_copia) into n_copia using p_empresa;
      if p_aplicar then
        execute 'delete from public.empresas where id = $1' using p_empresa;
        execute format('insert into public.empresas (%s) overriding system value select %s from %I.empresas where id = $1', cols, cols, p_copia) using p_empresa;
      end if;
    else
      execute format('select count(*) from public.%I where empresa_id = $1', r.t) into n_hoje using p_empresa;
      execute format('select count(*) from %I.%I where empresa_id = $1', p_copia, r.t) into n_copia using p_empresa;
      if p_aplicar then
        execute format('delete from public.%I where empresa_id = $1', r.t) using p_empresa;
        execute format('insert into public.%I (%s) overriding system value select %s from %I.%I where empresa_id = $1', r.t, cols, cols, p_copia, r.t) using p_empresa;
      end if;
    end if;
    tabela := r.t; linhas_hoje := n_hoje; linhas_na_copia := n_copia;
    return next;
  end loop;
end $$;
revoke all on function manutencao.restaurar_empresa(text, uuid, boolean) from public, anon, authenticated;
