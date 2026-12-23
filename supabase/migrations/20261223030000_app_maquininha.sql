-- App do cliente: pagar na maquininha da loja (opção por loja, Painel › App do cliente). Desligado por padrão.
-- 1) locais.app_maquininha: liga a opção na loja. Vale para todos os clientes da loja, mesmo onde o Pix pelo app não está liberado,
--    porque o cartão é passado na maquininha, dentro da loja.
-- 2) uma cobrança aberta por maquininha: o caixa e o app nunca mandam duas cobranças ao mesmo tempo para o mesmo aparelho.
--    (a trava antiga era por caixa; a cobrança do app não tem caixa, só a maquininha)
-- 3) app_perm devolve também "maquininha". Na contingência (caixa sem internet) fica falso: a maquininha costuma estar na mesma internet.
-- Para voltar atrás: supabase/migrations/rollback/20261223030000_app_maquininha_desfazer.sql
alter table public.locais add column if not exists app_maquininha boolean not null default false;

create unique index if not exists cobrancas_cartao_uma_aberta_por_maquininha on public.cobrancas_cartao (terminal_id)
  where terminal_id is not null and status in ('criando', 'aguardando', 'na_maquininha', 'verificar');

create or replace function public.app_perm(p_cliente uuid, p_caixa uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare
  c clientes_app; l locais; v_cont boolean; v_graca boolean := false; v_fim timestamptz; v_compra boolean; v_maq boolean;
  v_janela constant interval := interval '15 minutes';
begin
  select * into c from clientes_app where id = p_cliente and ativo;
  if not found then return null; end if;
  select * into l from locais where id = c.local_id and tipo = 'loja' and ativo;
  if not found then return null; end if;
  v_cont := contingencia_agora(l.id, p_caixa);
  if not v_cont and l.contingencia_auto then
    select max(fim) into v_fim from contingencias
     where local_id = l.id and fim is not null and fim > now() - interval '3 hours'
       and (dispositivo_id is null or dispositivo_id = p_caixa);
    v_graca := v_fim is not null and v_fim > now() - v_janela;
  end if;
  v_compra := l.app_compra or (l.app_selecionados and c.compra_liberada) or v_cont or v_graca;
  v_maq := l.app_maquininha and not v_cont and exists (
    select 1 from dispositivos d where d.local_id = l.id and d.ativo
      and (d.connecttef_smartpos is not null or d.mp_terminal_id is not null or d.stone_serial is not null));
  return jsonb_build_object('consulta', true, 'compra', v_compra, 'pendente', l.app_pendente or v_compra,
    'maquininha', v_maq,
    'contingencia', v_cont or v_graca, 'contingencia_auto', l.contingencia_auto,
    'graca_ate', case when v_graca then v_fim + v_janela end,
    'online_desde', case when not v_cont and not v_graca then v_fim end);
end $function$;
revoke all on function public.app_perm(uuid, uuid) from public, anon, authenticated;
grant execute on function public.app_perm(uuid, uuid) to service_role;
