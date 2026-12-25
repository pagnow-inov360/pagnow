-- Desfaz 20261225100000_caixa_catalogo_versao.sql (o caixa volta a baixar a lista a cada 10 minutos)
drop function if exists public.caixa_catalogo_versao(text);
