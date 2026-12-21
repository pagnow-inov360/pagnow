-- Aviso no celular do dono quando uma compra do caixa no cartão ou Pix termina sem aprovação
-- (recusado, falhou ou tempo esgotado). Pedido de Tom 21/12/2026.
-- Desfazer:
--   drop trigger if exists cartao_nao_aprovado on public.cobrancas_cartao;
--   drop function if exists public.cartao_nao_aprovado_aviso();
create or replace function public.cartao_nao_aprovado_aviso()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.dispositivo_id is not null
     and new.status in ('recusado', 'falhou', 'expirado')
     and old.status is distinct from new.status then
    perform public.avisos_caixa2(new.dispositivo_id, 'cartao', now(),
      new.status || ':' || coalesce(new.valor, 0) || ':' || coalesce(new.forma, '') || ':' || new.id, false);
  end if;
  return new;
exception when others then
  -- o aviso nunca pode atrapalhar o pagamento
  return new;
end $$;
revoke all on function public.cartao_nao_aprovado_aviso() from public, anon, authenticated;
drop trigger if exists cartao_nao_aprovado on public.cobrancas_cartao;
create trigger cartao_nao_aprovado after update of status on public.cobrancas_cartao
  for each row execute function public.cartao_nao_aprovado_aviso();
