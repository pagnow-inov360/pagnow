-- Stone Smart (Stone Connect 2.0) no mesmo caixa que a Point do Mercado Pago.
-- Cada caixa pode ter as duas maquininhas: a principal cobra primeiro e a outra fica de reserva.
-- Só acrescenta colunas; nada muda para quem não preencher. Para desfazer: drop das duas colunas.
alter table public.dispositivos
  add column if not exists stone_serial text,
  add column if not exists maquininha_principal text not null default 'mercadopago';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'dispositivos_stone_serial_check') then
    alter table public.dispositivos add constraint dispositivos_stone_serial_check check (stone_serial is null or stone_serial ~ '^[A-Za-z0-9]{6,40}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'dispositivos_maquininha_principal_check') then
    alter table public.dispositivos add constraint dispositivos_maquininha_principal_check check (maquininha_principal in ('mercadopago', 'stone'));
  end if;
end $$;

-- a mesma Stone não pode estar em dois caixas ao mesmo tempo (a cobrança iria para o caixa errado)
create unique index if not exists dispositivos_stone_serial_unico on public.dispositivos (stone_serial) where stone_serial is not null and ativo;

comment on column public.dispositivos.stone_serial is 'Número de série da Stone Smart ligada a este caixa (Stone Connect).';
comment on column public.dispositivos.maquininha_principal is 'Maquininha que cobra primeiro: mercadopago ou stone. A outra, se houver, é a reserva.';
