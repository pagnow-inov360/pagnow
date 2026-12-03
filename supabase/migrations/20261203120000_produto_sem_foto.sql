-- Aviso de produto sem foto (pedido de Tom em 03/12).
-- A cada 30 minutos, das 8h às 20h de Fortaleza, o servidor (função avisos, ação "sem_foto"):
--   1) procura a foto dos produtos ativos novos sem foto pelo código de barras (Cosmos e Open Food Facts) e, se achar, já grava;
--   2) avisa no celular, num aviso só por empresa, quais continuam sem foto e quais ganharam foto sozinhos (para conferir).
-- Cada produto é procurado e avisado uma vez só (tabela fotos_pendentes). O resumo das 8h também conta os sem foto.
-- ADITIVO: uma tabela nova, uma função de leitura e um agendamento.
--
-- Para voltar atrás:
--   select cron.unschedule('produtos-sem-foto');
--   drop function if exists public.produtos_sem_foto();
--   drop table if exists public.fotos_pendentes;

create table if not exists public.fotos_pendentes (
  produto_id uuid primary key references public.produtos(id) on delete cascade,
  empresa_id uuid not null,
  busca_em timestamptz,          -- quando o servidor procurou a foto pelo código de barras
  achou_em timestamptz,          -- quando achou e gravou sozinho (aparece no aviso para conferir)
  avisado_em timestamptz         -- quando o aviso saiu
);
-- só o servidor lê e grava (sem policy = ninguém de fora)
alter table public.fotos_pendentes enable row level security;

-- produtos ativos sem foto principal, com os códigos de barras de venda (quantidade 1)
create or replace function public.produtos_sem_foto()
returns table (id uuid, empresa_id uuid, nome text, ean text, codigos text[])
language sql stable security definer set search_path to 'public' as $$
  select p.id, p.empresa_id, p.nome, p.ean,
         coalesce((select array_agg(c.ean) from produto_codigos c where c.produto_id = p.id and coalesce(c.quantidade, 1) = 1 and c.ean is not null), '{}')
  from produtos p
  where p.ativo
    and not exists (select 1 from produto_fotos f where f.produto_id = p.id and f.principal)
$$;
revoke all on function public.produtos_sem_foto() from public, anon, authenticated;
grant execute on function public.produtos_sem_foto() to service_role;

select cron.unschedule(jobid) from cron.job where jobname = 'produtos-sem-foto';
select cron.schedule('produtos-sem-foto', '5,35 11-23 * * *', $$select public.avisos_chamar('sem_foto')$$);
