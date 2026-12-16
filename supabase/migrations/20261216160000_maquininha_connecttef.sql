-- Maquininhas Smart POS pelo ConnectTEF (primeiro: Moderninha Smart 2 do PagBank, modelo P2).
-- O PagNow manda a cobrança para a API do ConnectTEF com o número do Smart POS deste caixa,
-- e o resultado volta pelo aviso (webhook) do ConnectTEF na função cartao (?wh=connecttef).
-- Só amplia a lista de maquininha_principal e cria uma coluna nova; nada muda para os outros caixas.
-- Para desfazer: supabase/migrations/rollback/20261216160000_maquininha_connecttef_desfazer.sql
alter table public.dispositivos add column if not exists connecttef_smartpos text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'dispositivos_connecttef_smartpos_check') then
    alter table public.dispositivos add constraint dispositivos_connecttef_smartpos_check
      check (connecttef_smartpos is null or connecttef_smartpos ~ '^[A-Za-z0-9_\-]{4,60}$');
  end if;
end $$;
create unique index if not exists dispositivos_connecttef_smartpos_unico on public.dispositivos (connecttef_smartpos) where connecttef_smartpos is not null and ativo;

alter table public.dispositivos drop constraint if exists dispositivos_maquininha_principal_check;
alter table public.dispositivos add constraint dispositivos_maquininha_principal_check
  check (maquininha_principal in ('mercadopago', 'stone', 'pagbank', 'connecttef'));

comment on column public.dispositivos.connecttef_smartpos is 'Smart POS ligado a este caixa pelo ConnectTEF (smartposId, que é o número de série da maquininha).';
comment on column public.dispositivos.maquininha_principal is
  'Maquininha que cobra o cartão: mercadopago (Point), stone (Stone Smart), pagbank (Moderninha Pro 2 por Bluetooth) ou connecttef (Smart POS pelo ConnectTEF, ex.: Moderninha Smart 2).';
