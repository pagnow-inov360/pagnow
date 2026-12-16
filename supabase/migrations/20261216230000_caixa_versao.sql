-- Versão do app (APK) e da tela (service worker) de cada caixa, para o Painel › Caixas.
-- O caixa chama caixa_versao ao abrir (e de hora em hora), com o token dele. Nada muda no caixa_sinal.
--
-- Como desfazer:
--   drop function public.caixa_versao(text, jsonb);
--   alter table public.dispositivos drop column versao;

alter table public.dispositivos add column if not exists versao jsonb;

create or replace function public.caixa_versao(p_token text, p_versao jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_ver jsonb; v_id uuid;
begin
  if p_token is null or length(p_token) < 40 or length(p_token) > 200 or jsonb_typeof(p_versao) <> 'object' then
    return jsonb_build_object('ok', false);
  end if;
  -- só dois textos curtos; qualquer outra coisa é ignorada
  v_ver := jsonb_strip_nulls(jsonb_build_object(
    'app',  left(nullif(p_versao->>'app', ''), 20),
    'tela', left(nullif(p_versao->>'tela', ''), 20)));
  if v_ver = '{}'::jsonb then return jsonb_build_object('ok', false); end if;
  update dispositivos
     set versao = case when coalesce(versao, '{}'::jsonb) - 'em' = v_ver then versao
                       else v_ver || jsonb_build_object('em', now()) end
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and ativo
   returning id into v_id;
  return jsonb_build_object('ok', v_id is not null);
end $function$;

revoke all on function public.caixa_versao(text, jsonb) from public;
grant execute on function public.caixa_versao(text, jsonb) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
