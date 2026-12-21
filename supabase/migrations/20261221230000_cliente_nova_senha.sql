-- App do cliente: "Esqueci minha senha" com código liberado pelo Painel (dono ou gerente da loja).
-- O código tem 6 números, vale 24 h e uma vez só; aqui fica apenas o hash, que ninguém lê pelo Painel.
-- Aplicar ANTES de publicar a função cliente-senha, o app e o Painel.
-- Para voltar atrás: rollback/20261221230000_cliente_nova_senha_desfazer.sql
alter table public.clientes_app
  add column if not exists senha_pedida_em timestamptz,
  add column if not exists senha_cod_hash text,
  add column if not exists senha_cod_expira timestamptz;
-- o Painel só vê que o cliente pediu; o código não tem leitura liberada
grant select (senha_pedida_em) on public.clientes_app to authenticated;
