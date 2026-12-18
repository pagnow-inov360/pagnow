-- Atualizar o app dos tablets pelo Painel (Painel › Caixas › Atualizar app).
-- O dono marca a versão que cada caixa deve ter (app_alvo = número da versão, ex. 41 = 0.1.41).
-- O caixa recebe o pedido no caixa_sinal (a cada 30 s) e, parado e sem venda, baixa e instala sozinho.
-- O caixa conta como foi (instalando, falta tocar em Instalar, falhou) pelo caixa_versao, campo "auto".
--
-- Como desfazer:
--   alter table public.dispositivos drop column app_alvo, drop column app_alvo_em;
--   e rodar de novo as funções caixa_sinal e caixa_versao das migrations 20261216230000 e anteriores.

alter table public.dispositivos add column if not exists app_alvo integer;
alter table public.dispositivos add column if not exists app_alvo_em timestamptz;

create or replace function public.caixa_sinal(p_token text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_id uuid; v_local uuid; v_emp uuid; v_auto boolean; v_est timestamptz; v_rosto timestamptz; v_alvo integer;
begin
  if p_token is null or length(p_token) < 40 or length(p_token) > 200 then return jsonb_build_object('ok', false); end if;
  update dispositivos set ultimo_sinal = now()
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and ativo
   returning id, local_id, empresa_id, app_alvo into v_id, v_local, v_emp, v_alvo;
  if v_id is null then return jsonb_build_object('ok', false); end if;
  update contingencias set fim = now() where dispositivo_id = v_id and fim is null;
  perform loja_contingencia(v_local);
  select contingencia_auto into v_auto from locais where id = v_local;
  select em into v_est from loja_estoque_versao where local_id = v_local;
  select em into v_rosto from rosto_versao where empresa_id = v_emp;
  return jsonb_build_object('ok', true, 'contingencia', coalesce(v_auto, false), 'caixa', v_id, 'estoque_em', v_est,
    'loja', v_local, 'rosto_em', v_rosto, 'app_alvo', v_alvo);
end $function$;

create or replace function public.caixa_versao(p_token text, p_versao jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_ver jsonb; v_id uuid;
begin
  if p_token is null or length(p_token) < 40 or length(p_token) > 200 or jsonb_typeof(p_versao) <> 'object' then
    return jsonb_build_object('ok', false);
  end if;
  -- só textos curtos; qualquer outra coisa é ignorada
  v_ver := jsonb_strip_nulls(jsonb_build_object(
    'app',  left(nullif(p_versao->>'app', ''), 20),
    'tela', left(nullif(p_versao->>'tela', ''), 20),
    'auto', left(nullif(p_versao->>'auto', ''), 120)));
  if v_ver = '{}'::jsonb then return jsonb_build_object('ok', false); end if;
  update dispositivos
     set versao = case when coalesce(versao, '{}'::jsonb) - 'em' = v_ver then versao
                       else v_ver || jsonb_build_object('em', now()) end
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and ativo
   returning id into v_id;
  return jsonb_build_object('ok', v_id is not null);
end $function$;

revoke all on function public.caixa_sinal(text) from public;
grant execute on function public.caixa_sinal(text) to anon, authenticated, service_role;
revoke all on function public.caixa_versao(text, jsonb) from public;
grant execute on function public.caixa_versao(text, jsonb) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
