-- Desfaz 20261221230000_cliente_nova_senha.sql (antes, voltar o Painel e o app, e apagar a função cliente-senha)
alter table public.clientes_app drop column if exists senha_pedida_em, drop column if exists senha_cod_hash, drop column if exists senha_cod_expira;
