-- Cartão salvo no app do cliente (Mercado Pago, Checkout Transparente pela API Orders).
-- public_key: chave pública da conta Mercado Pago da empresa. Não é segredo (vai para o celular para gerar o token do cartão).
-- mp_customer_id: id do cliente no Mercado Pago. Os cartões ficam guardados lá; aqui não fica número, validade nem código.
alter table public.integracoes_pagamento_dados add column if not exists public_key text
  check (public_key is null or public_key ~ '^APP_USR-[0-9a-fA-F-]{36}$');
alter table public.clientes_app add column if not exists mp_customer_id text
  check (mp_customer_id is null or mp_customer_id ~ '^[A-Za-z0-9-]{1,40}$');
