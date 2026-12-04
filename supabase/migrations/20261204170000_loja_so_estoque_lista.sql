-- Loja nova ou pequena (Tríade): "Só o que tem estoque" vale desde o primeiro produto lançado (sem a regra dos 30%),
-- e o caixa pode mostrar uma lista única por mais vendidos, sem categorias.
alter table public.locais drop constraint if exists locais_sem_estoque_chk;
alter table public.locais add constraint locais_sem_estoque_chk check (sem_estoque in ('apagado','esconder','so_estoque'));
alter table public.locais add column if not exists caixa_sem_categorias boolean not null default false;
