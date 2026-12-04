-- FILA DAS FOTOS PADRONIZADAS (04/12, noite): a fila travou das 17h às 22h25 porque uma foto muito grande
-- estourava a memória da função fotos-padrao, e a mesma foto era tentada de novo a cada minuto.
-- Agora a função reserva cada foto antes de abrir (padrao = -1), pede foto grande já reduzida ao Storage,
-- abre WebP e faz no máximo 3 por chamada. Aqui só muda o lote pedido pelo agendamento (8 -> 3).
-- padrao: null = na fila; -1 = derrubou a função ao abrir (não volta sozinha); 0 = não deu para abrir; 1 = padronizada.
-- Voltar atrás: rodar de novo o create function de 20261204160000_fotos_padrao.sql.
create or replace function public.fotos_padrao_chamar()
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from produto_fotos where principal and padrao is null) then return; end if;
  perform net.http_post(
    url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/fotos-padrao',
    body := '{"max":3}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()),
    timeout_milliseconds := 60000);
end $$;
revoke all on function public.fotos_padrao_chamar() from public, anon, authenticated;
grant execute on function public.fotos_padrao_chamar() to service_role;
