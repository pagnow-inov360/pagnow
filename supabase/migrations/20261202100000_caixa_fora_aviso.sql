-- Aviso no celular quando um caixa da loja fica sem sinal (app fechado, tablet desligado ou sem internet) e quando volta.
-- Tudo aqui é ADITIVO: uma coluna nova, uma função nova e um agendamento a cada minuto.
-- Nada é alterado nem apagado nas vendas, no estoque ou nos produtos.
--
-- Para voltar atrás:
--   select cron.unschedule(jobid) from cron.job where jobname = 'caixas-alerta';
--   drop function if exists public.caixas_alerta();
--   alter table public.dispositivos drop column if exists alerta_fora_desde;

-- quando preenchida: o caixa está fora do ar desde esta hora (último sinal recebido) e o aviso já saiu
alter table public.dispositivos add column if not exists alerta_fora_desde timestamptz;

-- Roda a cada minuto. O caixa manda sinal a cada 30 s; sem sinal por 3 minutos = fora do ar.
-- Só caixas ativos, de loja ativa que não é de teste, e que deram sinal nas últimas 24 h
-- (aparelho de teste esquecido numa gaveta não gera aviso).
create or replace function public.caixas_alerta()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare r record; n integer := 0;
begin
  -- saiu do ar
  for r in
    select d.id, d.ultimo_sinal from dispositivos d join locais l on l.id = d.local_id
     where d.ativo and l.ativo and l.tipo = 'loja' and not coalesce(l.teste, false)
       and d.alerta_fora_desde is null
       and d.ultimo_sinal < now() - interval '3 minutes' and d.ultimo_sinal > now() - interval '24 hours'
  loop
    update dispositivos set alerta_fora_desde = r.ultimo_sinal where id = r.id and alerta_fora_desde is null;
    perform public.avisos_caixa(r.id, 'fora', r.ultimo_sinal);
    n := n + 1;
  end loop;
  -- voltou (ou foi desativado: só limpa, sem aviso)
  for r in
    select d.id, d.alerta_fora_desde, d.ativo, d.ultimo_sinal from dispositivos d where d.alerta_fora_desde is not null
       and (not d.ativo or d.ultimo_sinal > now() - interval '90 seconds')
  loop
    update dispositivos set alerta_fora_desde = null where id = r.id;
    if r.ativo then perform public.avisos_caixa(r.id, 'voltou', r.alerta_fora_desde); n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.caixas_alerta() from public, anon, authenticated;
grant execute on function public.caixas_alerta() to service_role;

-- Chama a função de avisos do servidor para um caixa (mesma chave interna dos outros avisos).
create or replace function public.avisos_caixa(p_disp uuid, p_evento text, p_desde timestamptz)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform net.http_post(
    url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/avisos',
    body := jsonb_build_object('acao', 'caixa', 'dispositivo', p_disp, 'evento', p_evento, 'desde', p_desde),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()),
    timeout_milliseconds := 30000);
end $$;
revoke all on function public.avisos_caixa(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.avisos_caixa(uuid, text, timestamptz) to service_role;

select cron.unschedule(jobid) from cron.job where jobname = 'caixas-alerta';
--   drop function if exists public.caixas_alerta();
--   alter table public.dispositivos drop column if exists alerta_fora_desde;

-- quando preenchida: o caixa está fora do ar desde esta hora (último sinal recebido) e o aviso já saiu
alter table public.dispositivos add column if not exists alerta_fora_desde timestamptz;

-- Roda a cada minuto. O caixa manda sinal a cada 30 s; sem sinal por 3 minutos = fora do ar.
-- Só caixas ativos, de loja ativa que não é de teste, e que deram sinal nas últimas 24 h
-- (aparelho de teste esquecido numa gaveta não gera aviso).
create or replace function public.caixas_alerta()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare r record; n integer := 0;
begin
  -- saiu do ar
  for r in
    select d.id, d.ultimo_sinal from dispositivos d join locais l on l.id = d.local_id
     where d.ativo and l.ativo and l.tipo = 'loja' and not coalesce(l.teste, false)
       and d.alerta_fora_desde is null
       and d.ultimo_sinal < now() - interval '3 minutes' and d.ultimo_sinal > now() - interval '24 hours'
  loop
    update dispositivos set alerta_fora_desde = r.ultimo_sinal where id = r.id and alerta_fora_desde is null;
    perform public.avisos_caixa(r.id, 'fora', r.ultimo_sinal);
    n := n + 1;
  end loop;
  -- voltou (ou foi desativado: só limpa, sem aviso)
  for r in
    select d.id, d.alerta_fora_desde, d.ativo, d.ultimo_sinal from dispositivos d where d.alerta_fora_desde is not null
       and (not d.ativo or d.ultimo_sinal > now() - interval '90 seconds')
  loop
    update dispositivos set alerta_fora_desde = null where id = r.id;
    if r.ativo then perform public.avisos_caixa(r.id, 'voltou', r.alerta_fora_desde); n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.caixas_alerta() from public, anon, authenticated;
grant execute on function public.caixas_alerta() to service_role;

-- Chama a função de avisos do servidor para um caixa (mesma chave interna dos outros avisos).
create or replace function public.avisos_caixa(p_disp uuid, p_evento text, p_desde timestamptz)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform net.http_post(
    url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/avisos',
    body := jsonb_build_object('acao', 'caixa', 'dispositivo', p_disp, 'evento', p_evento, 'desde', p_desde),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()),
    timeout_milliseconds := 30000);
end $$;
revoke all on function public.avisos_caixa(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.avisos_caixa(uuid, text, timestamptz) to service_role;

-- caixas que já estão fora do ar agora não disparam um aviso velho: marca como já avisados
update public.dispositivos set alerta_fora_desde = ultimo_sinal
 where ativo and ultimo_sinal < now() - interval '3 minutes' and alerta_fora_desde is null;

select cron.unschedule(jobid) from cron.job where jobname = 'caixas-alerta';
select cron.schedule('caixas-alerta', '* * * * *', $$select public.caixas_alerta()$$);
