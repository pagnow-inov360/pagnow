-- Produtos sem estoque no caixa (tablet) e no app do cliente, por loja (Painel › Caixas):
--   'apagado'   o produto continua na tela, apagado e com "Sem estoque" (padrão, como antes no app do cliente)
--   'esconder'  o produto sai da tela do caixa e do app até o estoque entrar
-- Em qualquer modo o bipe do código de barras continua vendendo (o estoque pode estar errado).
-- Loja que ainda não tem estoque lançado (menos de 30% dos produtos com saldo) mostra tudo normal.
-- Para voltar atrás:
--   alter table public.locais drop column if exists sem_estoque;
alter table public.locais add column if not exists sem_estoque text not null default 'apagado';
do $$ begin
  alter table public.locais add constraint locais_sem_estoque_chk check (sem_estoque in ('apagado','esconder'));
exception when duplicate_object then null; end $$;
