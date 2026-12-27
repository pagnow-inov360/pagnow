-- Desfaz 20261227030000_cliente_email_senha.sql (antes, voltar o app e as funções cliente e cliente-senha). Apaga os e-mails cadastrados.
alter table public.clientes_app drop column if exists email, drop column if exists senha_email_em, drop column if exists senha_email_qtd;
