-- Opções por loja do caixa (Painel › Caixas):
-- caixa_toque: sem leitor de código de barras; ao tocar na tela inicial o cliente já vê todos os produtos, na ordem dos mais vendidos
-- caixa_so_pix: o caixa só oferece Pix (débito e crédito não aparecem, mesmo com maquininha ligada)
alter table public.locais add column if not exists caixa_toque boolean not null default false;
alter table public.locais add column if not exists caixa_so_pix boolean not null default false;
