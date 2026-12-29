-- O envio à SEFAZ-SP pelo banco (extensão http) foi testado em 28/12 e não serviu: ela não aceita as raízes da ICP-Brasil.
-- Quem envia é supabase/functions/_shared/tls. Aqui só sai o que o teste deixou; nada mais usa esta extensão.
drop function if exists public.nfce_enviar_sp(text, text, text, text, text);
drop extension if exists http;
