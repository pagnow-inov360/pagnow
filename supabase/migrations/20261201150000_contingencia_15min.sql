-- Contingência: mais 15 minutos de compra pelo celular depois que o caixa volta (pedido de Tom em 01/12).
--
-- Antes: assim que o caixa mandava o primeiro sinal, o app do cliente fechava a compra na hora, mesmo com
-- gente no meio da compra. Agora, quando a contingência termina (caixa voltou), o app continua liberado por
-- 15 minutos e depois fecha, avisando que a loja voltou a ficar online e que as compras são no totem.
--
-- app_perm passa a devolver também:
--   graca_ate    -> até quando a compra pelo celular continua liberada depois que o caixa voltou
--   online_desde -> quando o caixa voltou (só depois que os 15 min acabaram; o app mostra o aviso)
--
-- Para voltar atrás: rodar de novo o app_perm de 20261126130000_contingencia_por_caixa.sql. Nada é apagado.

create or replace function public.app_perm(p_cliente uuid, p_caixa uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  c clientes_app; l locais; v_cont boolean; v_graca boolean := false; v_fim timestamptz; v_compra boolean;
  v_janela constant interval := interval '15 minutes';
begin
  select * into c from clientes_app where id = p_cliente and ativo;
  if not found then return null; end if;
  select * into l from locais where id = c.local_id and tipo = 'loja' and ativo;
  if not found then return null; end if;
  v_cont := contingencia_agora(l.id, p_caixa);
  if not v_cont and l.contingencia_auto then
    -- última contingência desta loja (ou do caixa por onde o cliente entrou) que terminou nas últimas 3 h
    select max(fim) into v_fim from contingencias
     where local_id = l.id and fim is not null and fim > now() - interval '3 hours'
       and (dispositivo_id is null or dispositivo_id = p_caixa);
    v_graca := v_fim is not null and v_fim > now() - v_janela;
  end if;
  v_compra := l.app_compra or (l.app_selecionados and c.compra_liberada) or v_cont or v_graca;
  return jsonb_build_object('consulta', true, 'compra', v_compra, 'pendente', l.app_pendente or v_compra,
    'contingencia', v_cont or v_graca, 'contingencia_auto', l.contingencia_auto,
    'graca_ate', case when v_graca then v_fim + v_janela end,
    'online_desde', case when not v_cont and not v_graca then v_fim end);
end $$;

revoke all on function public.app_perm(uuid, uuid) from public, anon, authenticated;
grant execute on function public.app_perm(uuid, uuid) to service_role;
