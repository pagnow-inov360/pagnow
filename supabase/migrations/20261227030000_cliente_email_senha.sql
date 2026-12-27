-- App do cliente: e-mail no cadastro, para o próprio cliente receber o código de "Esqueci minha senha".
-- O e-mail não tem leitura liberada para o Painel: só as funções cliente e cliente-senha usam.
-- senha_email_em e senha_email_qtd limitam os envios (1 por minuto, 5 por dia para cada cliente).
-- Aplicar ANTES de publicar as funções cliente e cliente-senha e o app.
-- Para voltar atrás: rollback/20261227030000_cliente_email_senha_desfazer.sql
alter table public.clientes_app
  add column if not exists email text,
  add column if not exists senha_email_em timestamptz,
  add column if not exists senha_email_qtd smallint not null default 0;
