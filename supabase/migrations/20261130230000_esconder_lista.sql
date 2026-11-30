-- "Esconder da lista": o produto some da lista e dos cards do caixa/vendedor,
-- mas continua vendendo pelo bip e quando o cliente digita o nome na busca.
alter table public.produtos add column if not exists esconder_lista boolean not null default false;
