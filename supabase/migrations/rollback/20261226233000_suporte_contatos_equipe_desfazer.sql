-- Tira só as funções da equipe. Os contatos cadastrados continuam valendo.
drop function if exists public.equipe_suporte_contatos(uuid);
drop function if exists public.equipe_suporte_contato_salvar(uuid, text, text, text);
drop function if exists public.equipe_suporte_contato_tirar(uuid);
