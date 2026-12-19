-- Tela inicial do caixa com a instrução do leitor (desenho da pistola lendo o código de barras + fala).
-- Por loja (Painel › Caixas). Ligada só na Villa Umbria, a pedido de Tom (19/12/2026).
-- Para voltar atrás: update locais set caixa_dica_leitor=false;  (ou: alter table locais drop column caixa_dica_leitor;)
alter table public.locais add column if not exists caixa_dica_leitor boolean not null default false;
update public.locais set caixa_dica_leitor = true where id = '91907fa3-6b63-46ab-8c11-7d13cbca310c';
