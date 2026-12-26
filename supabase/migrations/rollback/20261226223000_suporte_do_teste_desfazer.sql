-- Desfaz 20261226223000_suporte_do_teste.sql. Os contatos já criados ficam: o dono tira no Painel › Configurações › Suporte.
drop trigger if exists teste_contato_suporte on public.teste_cadastros;
drop function if exists public.teste_contato_suporte();
