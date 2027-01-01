-- E-mail do PagNow pela Microsoft: qual aplicativo envia e até quando a chave dele vale. A chave fica no Vault (email_guardar).
-- Os números do aplicativo não são segredo, mas ficam só no banco porque o repositório é público.
-- Voltar atrás: rollback/20270101170000_email_microsoft_desfazer.sql
alter table public.email_config
  add column if not exists locatario text,
  add column if not exists aplicativo text,
  add column if not exists chave_vence date;
