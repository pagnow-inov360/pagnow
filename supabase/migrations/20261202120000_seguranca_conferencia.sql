-- Conferência diária de segurança (02/12/2026)
-- Só leitura do catálogo: não muda dado nem regra. Devolve uma linha por pendência; vazio = tudo certo.
-- Usada pelo aviso das 8h (função avisos, ação "diario"). Só o servidor (service_role) chama.
-- Para desfazer: drop function public.seguranca_conferencia();
create or replace function public.seguranca_conferencia()
returns setof text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  -- funções que o caixa chama sem login, de propósito
  liberadas_anon constant text[] := array['caixa_sinal', 'caixa_tela'];
  -- buckets públicos de propósito
  buckets_publicos constant text[] := array['mascotes'];
  r record;
begin
  for r in
    select c.relname from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity order by 1
  loop
    return next 'Tabela sem regra de acesso (RLS desligado): ' || r.relname;
  end loop;

  for r in
    select p.proname from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and pg_catalog.has_function_privilege('anon', p.oid, 'execute')
      and not (p.proname = any(liberadas_anon))
    order by 1
  loop
    return next 'Função com poder total liberada para quem não fez login: ' || r.proname;
  end loop;

  for r in
    select p.proname from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg where cfg like 'search_path=%')
    order by 1
  loop
    return next 'Função com poder total sem search_path fixo: ' || r.proname;
  end loop;

  for r in
    select c.relname from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
      and not coalesce('security_invoker=true' = any(c.reloptions), false)
    order by 1
  loop
    return next 'Visão que ignora as regras de acesso (sem security_invoker): ' || r.relname;
  end loop;

  for r in
    select tablename, policyname from pg_catalog.pg_policies
    where schemaname = 'public' and cmd in ('INSERT','UPDATE','DELETE','ALL')
      and ('anon' = any(roles) or 'public' = any(roles))
      and (coalesce(qual, '') = 'true' or coalesce(with_check, '') = 'true')
    order by 1, 2
  loop
    return next 'Regra que deixa qualquer um gravar: ' || r.tablename || ' (' || r.policyname || ')';
  end loop;

  for r in
    select id from storage.buckets where public and not (id = any(buckets_publicos)) order by 1
  loop
    return next 'Pasta de arquivos aberta ao público: ' || r.id;
  end loop;

  return;
end;
$$;

revoke all on function public.seguranca_conferencia() from public, anon, authenticated;
grant execute on function public.seguranca_conferencia() to service_role;
