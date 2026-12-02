-- "Últimas unidades" no app do cliente, por loja (Painel › App do cliente):
-- o selo aparece quando o estoque da loja está entre 1 e ultimas_unidades. 0 = nunca mostra.
-- Padrão 3 (o critério que já valia para todas as lojas).
-- Para voltar atrás: alter table public.locais drop column if exists ultimas_unidades;
alter table public.locais add column if not exists ultimas_unidades integer not null default 3;
do $$ begin
  alter table public.locais add constraint locais_ultimas_unidades_chk check (ultimas_unidades between 0 and 99);
exception when duplicate_object then null; end $$;
