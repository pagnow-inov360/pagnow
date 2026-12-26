-- Tira o CRM. ATENÇÃO: apaga os contatos cadastrados à mão e as anotações. Testes, contratos e assinaturas ficam como estão.
drop function if exists public.equipe_crm_acao(uuid, text, jsonb), public.equipe_crm_salvar(uuid, jsonb), public.equipe_crm_historico(uuid), public.equipe_crm(), public.crm_sincronizar(), public.crm_achar(text, text, text);
drop table if exists public.crm_historico, public.crm_contratos, public.crm_negocios;
