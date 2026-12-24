-- Volta a aceitar imagens de todas as empresas no servidor. As colunas ficam (não atrapalham e guardam a escolha do cliente).
-- Só rodar com decisão de Tom: a regra é não guardar imagens de clientes.
update public.empresas set imagens_servidor = true;
alter table public.empresas alter column imagens_servidor set default true;
drop function if exists public.imagens_ligar(uuid, text);
drop function if exists public.imagens_resposta(uuid);
drop table if exists public.imagens_ponte;
