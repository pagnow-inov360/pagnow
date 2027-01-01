-- Apaga também o histórico das liberações (a auditoria continua).
drop function if exists public.equipe_acesso_ver(uuid, uuid), public.equipe_acesso_reservar(uuid, uuid, uuid, text, text, text), public.acesso_concluir(uuid, boolean), public.acesso_contato(uuid, uuid), public.acesso_empresa_do_chamado(uuid, uuid);
drop table if exists public.acesso_recuperacoes;
