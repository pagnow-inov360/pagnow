-- Desfaz a venda pelo site. Antes: cancele no Mercado Pago as assinaturas de cartão ativas (senão ele continua cobrando).
-- ATENÇÃO: apaga o registro de assinaturas e faturas. Contratos assinados e empresas abertas ficam.
-- backup_tabelas() pode ficar como está: só ignora uma tabela que deixou de existir.
select cron.unschedule(jobid) from cron.job where jobname = 'assinaturas';
drop function if exists public.assinaturas_chamar(), public.assinatura_minha(), public.assinaturas_rotina(), public.assinatura_cancelar(uuid), public.assinatura_reservar_conta(uuid),
  public.assinatura_pagar(uuid, text, text), public.assinatura_gerar(uuid), public.licenca_suspender(uuid), public.assinatura_primeiro_valor(integer, date),
  public.assinatura_preco(), public.assinatura_hoje(), public.assinatura_guardar(text, text), public.assinatura_segredos();
delete from vault.secrets where name in ('assinatura_mp_token', 'assinatura_mp_webhook');
drop table if exists public.assinatura_faturas, public.assinaturas, public.assinatura_config;
