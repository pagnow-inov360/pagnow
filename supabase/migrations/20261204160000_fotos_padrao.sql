-- PADRÃO DAS FOTOS DE PRODUTO (regra mãe de Tom, 04/12): toda foto de produto sai no mesmo tamanho e enquadramento.
-- 800 x 800 px, fundo branco, produto recortado e centralizado ocupando 88% do quadrado (detalhes em
-- supabase/functions/_shared/foto-padrao.ts). A função fotos-padrao padroniza a cada minuto (até 8 fotos por vez) toda foto principal
-- que ainda não está no padrão, venha de onde vier. O arquivo original fica guardado (path_original) para voltar atrás.
-- ADITIVO: duas colunas e um agendamento.
--
-- Para voltar atrás:
--   select cron.unschedule('fotos-padrao');
--   update public.produto_fotos set path = path_original where path_original is not null;   -- devolve as fotos originais
--   alter table public.produto_fotos drop column if exists padrao, drop column if exists path_original;

alter table public.produto_fotos add column if not exists padrao smallint;      -- versão do padrão aplicada; 0 = não deu para padronizar
alter table public.produto_fotos add column if not exists path_original text;   -- arquivo antes de padronizar

-- Chama a função de padronizar (mesma chave interna dos avisos).
create or replace function public.fotos_padrao_chamar()
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from produto_fotos where principal and padrao is null) then return; end if;
  perform net.http_post(
    url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/fotos-padrao',
    body := '{"max":8}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()),
    timeout_milliseconds := 60000);
end $$;
revoke all on function public.fotos_padrao_chamar() from public, anon, authenticated;
grant execute on function public.fotos_padrao_chamar() to service_role;

select cron.unschedule(jobid) from cron.job where jobname = 'fotos-padrao';
select cron.schedule('fotos-padrao', '* * * * *', $$select public.fotos_padrao_chamar()$$);
