-- Desfaz 20261221120000_cartao_app_cliente.sql. Antes, desligue o cartão no app (segredo MP_CARTAO_APP_DESLIGADO=true).
-- Os cartões continuam guardados no Mercado Pago; sem o mp_customer_id o app deixa de mostrá-los.
alter table public.clientes_app drop column if exists mp_customer_id;
alter table public.integracoes_pagamento_dados drop column if exists public_key;
