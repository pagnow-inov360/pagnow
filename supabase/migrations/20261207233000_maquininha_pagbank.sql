-- Moderninha Pro 2 (PagBank, por Bluetooth no tablet) como opção de maquininha de qualquer caixa.
-- Só amplia a lista de valores de maquininha_principal; nada muda para quem não escolher PagBank.
-- Para desfazer: voltar o check para ('mercadopago', 'stone') depois de trocar os caixas que estiverem em 'pagbank'.
alter table public.dispositivos drop constraint if exists dispositivos_maquininha_principal_check;
alter table public.dispositivos add constraint dispositivos_maquininha_principal_check
  check (maquininha_principal in ('mercadopago', 'stone', 'pagbank'));

comment on column public.dispositivos.maquininha_principal is
  'Maquininha que cobra o cartão: mercadopago (Point Smart, Point Pro 3), stone (Stone Smart) ou pagbank (Moderninha Pro 2 por Bluetooth no tablet).';
