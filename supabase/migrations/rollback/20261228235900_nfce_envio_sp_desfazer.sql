-- Tira o envio à SEFAZ-SP pelo banco (as lojas de SP param de emitir; os outros estados não usam isto).
drop function if exists public.nfce_enviar_sp(text, text, text, text, text);
drop extension if exists http;
drop schema if exists http_interno;
