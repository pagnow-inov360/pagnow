-- Desliga o aceite por link. As funções saem e a página /contrato/ para de abrir contratos.
-- A tabela fica, porque guarda contratos assinados. Só apague com a confirmação do Tom.
drop function if exists public.contrato_aceitar(text, text, text, text, text);
drop function if exists public.contrato_ver(text);
drop function if exists public.contrato_renovar(uuid);
drop function if exists public.contrato_cancelar(uuid);
drop function if exists public.contrato_criar(jsonb, text);
