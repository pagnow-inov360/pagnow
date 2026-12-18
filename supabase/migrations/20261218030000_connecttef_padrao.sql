-- ConnectTEF passa a ser a maquininha padrão dos caixas novos (pedido de Tom, 18/12/2026).
-- Sem número de série da Moderninha, a função cartao cai sozinha na Point (Mercado Pago).
-- Para desfazer: alter table public.dispositivos alter column maquininha_principal set default 'mercadopago';
alter table public.dispositivos alter column maquininha_principal set default 'connecttef';
