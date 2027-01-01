-- Avisos urgentes também por e-mail (segundo caminho, sem custo) e vigia da cópia noturna do banco.
-- Motivo (01/01/2027): nenhum celular estava cadastrado e duas lojas ficaram dias sem sinal sem ninguém saber.
-- ADITIVO: duas colunas, uma tabela, duas funções e um agendamento. A caixas_alerta não muda.
-- Publicar antes a função "avisos" nova: a antiga ignora o canal "email" e mandaria a notificação do celular de novo.
-- Desfazer: rollback/20270101120000_avisos_por_email_desfazer.sql

-- quando saiu o último e-mail de queda deste caixa, e de qual queda ele falou (vazio = já avisou a volta)
alter table public.dispositivos add column if not exists alerta_email_em timestamptz;
alter table public.dispositivos add column if not exists alerta_email_desde timestamptz;

create or replace function public.avisos_caixa_email(p_disp uuid, p_evento text, p_desde timestamptz, p_tipo text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform net.http_post(
    url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/avisos',
    body := jsonb_build_object('acao', 'caixa', 'canal', 'email', 'dispositivo', p_disp, 'evento', p_evento, 'desde', p_desde, 'tipo', p_tipo),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()),
    timeout_milliseconds := 60000);
end $$;
revoke all on function public.avisos_caixa_email(uuid, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.avisos_caixa_email(uuid, text, timestamptz, text) to service_role;

-- A cada 5 minutos: um e-mail por queda que passou de 15 minutos (queda curta fica só na notificação), no máximo um por
-- hora por caixa, e outro quando ele volta. Quedas de mais de 24 h ficam com o lembrete diário das 8h.
create or replace function public.caixas_email()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare r record; n integer := 0;
begin
  for r in
    select d.id, d.alerta_fora_desde, d.alerta_tipo, d.alerta_email_em, d.alerta_email_desde,
           (d.ativo and not d.vendedor and l.ativo and l.tipo = 'loja' and not coalesce(l.teste, false)) as vale
      from dispositivos d join locais l on l.id = d.local_id
     where d.alerta_email_desde is not null
        or (d.alerta_fora_desde < now() - interval '15 minutes' and d.alerta_fora_desde > now() - interval '24 hours')
     for update of d skip locked
  loop
    if r.alerta_email_desde is not null and (r.alerta_fora_desde is null or not r.vale) then
      update dispositivos set alerta_email_desde = null where id = r.id;
      if r.vale then perform public.avisos_caixa_email(r.id, 'voltou', r.alerta_email_desde, 'internet'); n := n + 1; end if;
    elsif r.vale and r.alerta_email_desde is null
          and r.alerta_fora_desde < now() - interval '15 minutes' and r.alerta_fora_desde > now() - interval '24 hours'
          and (r.alerta_email_em is null or r.alerta_email_em < now() - interval '1 hour') then
      update dispositivos set alerta_email_em = now(), alerta_email_desde = r.alerta_fora_desde where id = r.id;
      perform public.avisos_caixa_email(r.id, case when r.alerta_tipo = 'sistema' then 'sistema' else 'internet' end, r.alerta_fora_desde, coalesce(r.alerta_tipo, 'internet'));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.caixas_email() from public, anon, authenticated;
grant execute on function public.caixas_email() to service_role;
select cron.schedule('caixas-email', '*/5 * * * *', $$select public.caixas_email()$$);

-- Uma linha por cópia noturna que terminou bem (com a restauração conferida). Quem grava é o backup.yml do repositório de cópias.
create table if not exists public.backup_noturno (
  dia date primary key,
  feito_em timestamptz not null default now(),
  tamanho bigint,
  resumo text
);
alter table public.backup_noturno enable row level security;
revoke all on public.backup_noturno from public, anon, authenticated;
grant select, insert, update on public.backup_noturno to service_role;
-- a cópia de 01/01/2027 terminou às 11h14 UTC, antes desta tabela existir
insert into public.backup_noturno (dia, feito_em, resumo) values ('2027-01-01', '2027-01-01 11:14:31+00', 'registro inicial') on conflict (dia) do nothing;

-- confere todo dia às 15h30 de Brasília se a cópia da madrugada existe (chama a função "avisos", ação "backup")
-- 15h30 porque o GitHub atrasa: nas últimas 2 semanas a cópia terminou entre 9h40 e 14h31.
create or replace function public.avisos_backup() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/avisos', body := '{"acao":"backup"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()), timeout_milliseconds := 60000);
end $$;
revoke all on function public.avisos_backup() from public, anon, authenticated;
grant execute on function public.avisos_backup() to service_role;
select cron.schedule('avisos-backup', '30 18 * * *', $$select public.avisos_backup()$$);
