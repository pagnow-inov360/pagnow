-- Dois avisos diferentes para o caixa da loja (pedido de Tom em 02/12):
--   "Loja sem internet": o caixa parou de mandar sinal por 3 minutos (internet, tablet desligado ou app fechado).
--   "Sistema fora do ar": o PagNow saiu da tela e o tablet ficou liberado (o próprio caixa avisa na hora em que sai).
-- ADITIVO: duas colunas novas, uma função nova (caixa_tela) e a troca da função caixas_alerta.
--
-- Para voltar atrás:
--   drop function if exists public.caixa_tela(text, text, jsonb);
--   drop function if exists public.avisos_caixa2(uuid, text, timestamptz, text, boolean);
--   alter table public.dispositivos drop column if exists alerta_tipo, drop column if exists tela;
--   (e reaplicar 20261202100000_caixa_fora_aviso.sql para a versão anterior de caixas_alerta)

-- tipo do aviso aberto: 'internet' ou 'sistema' (vazio = sem aviso aberto)
alter table public.dispositivos add column if not exists alerta_tipo text;
-- o que o caixa disse da tela: {"estado": "abriu" | "na_tela" | "fora", "em": hora}
alter table public.dispositivos add column if not exists tela jsonb;

-- O caixa avisa quando o PagNow abre, sai da tela ou volta para a tela, e conta como está (versão do app,
-- modo quiosque, bateria) para a conferência diária. Só com o token do próprio caixa.
create or replace function public.caixa_tela(p_token text, p_estado text, p_info jsonb default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  if p_token is null or length(p_token) < 40 or length(p_token) > 200 or p_estado not in ('abriu', 'na_tela', 'fora')
     or (p_info is not null and (jsonb_typeof(p_info) <> 'object' or length(p_info::text) > 2000)) then
    return jsonb_build_object('ok', false);
  end if;
  update dispositivos set
         tela = jsonb_build_object('estado', p_estado, 'em', now(), 'info', coalesce(p_info, tela->'info'), 'info_em', case when p_info is null then tela->'info_em' else to_jsonb(now()) end),
         ultimo_sinal = case when p_estado = 'fora' then ultimo_sinal else now() end
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and ativo
   returning id into v_id;
  return jsonb_build_object('ok', v_id is not null);
end $$;
revoke all on function public.caixa_tela(text, text, jsonb) from public;
grant execute on function public.caixa_tela(text, text, jsonb) to anon, authenticated;

-- Chama a função de avisos do servidor para um caixa.
create or replace function public.avisos_caixa2(p_disp uuid, p_evento text, p_desde timestamptz, p_tipo text, p_reaberto boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform net.http_post(
    url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/avisos',
    body := jsonb_build_object('acao', 'caixa', 'dispositivo', p_disp, 'evento', p_evento, 'desde', p_desde, 'tipo', p_tipo, 'reaberto', p_reaberto),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()),
    timeout_milliseconds := 30000);
end $$;
revoke all on function public.avisos_caixa2(uuid, text, timestamptz, text, boolean) from public, anon, authenticated;
grant execute on function public.avisos_caixa2(uuid, text, timestamptz, text, boolean) to service_role;

-- Roda a cada minuto. Só caixas ativos, de loja ativa que não é de teste, com sinal nas últimas 24 h.
create or replace function public.caixas_alerta()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare r record; n integer := 0; v_tela_em timestamptz; v_sistema boolean; v_internet boolean; v_reaberto boolean;
begin
  for r in
    select d.id, d.ativo, d.ultimo_sinal, d.alerta_fora_desde, d.alerta_tipo, d.tela,
           (l.ativo and l.tipo = 'loja' and not coalesce(l.teste, false)) as vale
      from dispositivos d join locais l on l.id = d.local_id
     where d.alerta_tipo is not null or d.alerta_fora_desde is not null
        or (d.ativo and d.ultimo_sinal > now() - interval '24 hours')
  loop
    v_tela_em := nullif(r.tela->>'em', '')::timestamptz;
    v_sistema := coalesce(r.ativo and r.vale and r.tela->>'estado' = 'fora' and v_tela_em < now() - interval '60 seconds'
                 and r.ultimo_sinal > now() - interval '24 hours', false);
    v_internet := coalesce(r.ativo and r.vale and not v_sistema
                  and r.ultimo_sinal < now() - interval '3 minutes' and r.ultimo_sinal > now() - interval '24 hours', false);
    if v_sistema and r.alerta_tipo is distinct from 'sistema' then
      update dispositivos set alerta_tipo = 'sistema', alerta_fora_desde = v_tela_em where id = r.id;
      perform public.avisos_caixa2(r.id, 'sistema', v_tela_em, 'sistema', false); n := n + 1;
    elsif v_internet and r.alerta_tipo is null then
      update dispositivos set alerta_tipo = 'internet', alerta_fora_desde = r.ultimo_sinal where id = r.id;
      perform public.avisos_caixa2(r.id, 'internet', r.ultimo_sinal, 'internet', false); n := n + 1;
    elsif (r.alerta_tipo is not null or r.alerta_fora_desde is not null) and not v_sistema
          and (not r.ativo or not coalesce(r.vale, false) or r.ultimo_sinal > now() - interval '90 seconds') then
      update dispositivos set alerta_tipo = null, alerta_fora_desde = null where id = r.id;
      if r.ativo and coalesce(r.vale, false) and r.alerta_fora_desde is not null then
        -- o PagNow abriu de novo durante a queda: o app estava fechado ou o tablet reiniciou
        v_reaberto := coalesce(r.tela->>'estado' = 'abriu' and v_tela_em > r.alerta_fora_desde, false);
        perform public.avisos_caixa2(r.id, 'voltou', r.alerta_fora_desde, coalesce(r.alerta_tipo, 'internet'), v_reaberto); n := n + 1;
      end if;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.caixas_alerta() from public, anon, authenticated;
grant execute on function public.caixas_alerta() to service_role;

-- o aviso que já estiver aberto agora fica como "internet"
update public.dispositivos set alerta_tipo = 'internet' where alerta_fora_desde is not null and alerta_tipo is null;
