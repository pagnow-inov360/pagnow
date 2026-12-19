-- Bateria do tablet do caixa (pedido de Tom 19/12, depois de a Villa Umbria apagar de madrugada por causa do hub).
-- O caixa manda a % e se está na tomada (caixa_bateria) quando muda, e no máximo a cada 10 min sem mudança.
-- O Painel › Caixas mostra; abaixo de 20% sem carregar, o dono e o gerente recebem um aviso no celular
-- (uma vez; avisa de novo só depois de carregar ou passar de 30%).
--
-- Como desfazer:
--   drop function if exists public.caixa_bateria(text, integer, boolean);
--   alter table public.dispositivos drop column if exists bateria;

alter table public.dispositivos add column if not exists bateria jsonb;

create or replace function public.caixa_bateria(p_token text, p_pct integer, p_carregando boolean)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_id uuid; v_ant jsonb; v_vale boolean; v_avisou boolean; v_baixa boolean;
begin
  if p_token is null or length(p_token) < 40 or length(p_token) > 200 or p_pct is null or p_pct < 0 or p_pct > 100 then
    return jsonb_build_object('ok', false);
  end if;
  select d.id, d.bateria, (d.ativo and l.ativo and l.tipo = 'loja' and not coalesce(l.teste, false) and not d.vendedor)
    into v_id, v_ant, v_vale
    from dispositivos d join locais l on l.id = d.local_id
   where d.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and d.ativo;
  if v_id is null then return jsonb_build_object('ok', false); end if;
  v_baixa := p_pct <= 20 and not coalesce(p_carregando, false);
  v_avisou := coalesce((v_ant->>'avisou')::boolean, false);
  if coalesce(p_carregando, false) or p_pct > 30 then v_avisou := false; end if;
  update dispositivos
     set bateria = jsonb_build_object('pct', p_pct, 'carregando', coalesce(p_carregando, false), 'em', now(),
                                      'avisou', v_avisou or (v_baixa and coalesce(v_vale, false)))
   where id = v_id;
  if v_baixa and not v_avisou and coalesce(v_vale, false) then
    perform public.avisos_caixa2(v_id, 'bateria', now(), 'baixa:' || p_pct, false);
  end if;
  return jsonb_build_object('ok', true);
end $function$;

revoke all on function public.caixa_bateria(text, integer, boolean) from public;
grant execute on function public.caixa_bateria(text, integer, boolean) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
