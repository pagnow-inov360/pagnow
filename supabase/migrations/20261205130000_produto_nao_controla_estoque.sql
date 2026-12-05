-- Produto que NÃO controla estoque (ex.: pão entregue pelo fornecedor direto na loja, todo dia).
-- Conta só nas vendas: não baixa nem soma estoque (nenhum movimento é gravado para ele),
-- nunca some do caixa por falta de estoque e fica fora de mín/máx, compras, abastecimento, conferência e quebras.
-- Vendas, relatórios, Mais vendidos e NFC-e continuam iguais (vêm de vendas/venda_itens).
-- Como voltar atrás: update produtos set nao_controla_estoque = false where id = '...'; (o estoque volta a ser contado dali em diante)

alter table public.produtos add column if not exists nao_controla_estoque boolean not null default false;

-- Qualquer caminho que grave estoque (venda no caixa, app, NF-e, abastecimento, contagem, quebra...) ignora esses produtos.
create or replace function public.estoque_mov_ignora_sem_controle() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from produtos where id = new.produto_id and nao_controla_estoque) then
    return null;
  end if;
  return new;
end $$;

drop trigger if exists a0_ignora_sem_controle on public.estoque_mov;
create trigger a0_ignora_sem_controle before insert on public.estoque_mov
  for each row execute function public.estoque_mov_ignora_sem_controle();

-- 05/12/2026: Pão carioquinha 5 und (Benvinda, saldo -22) passa a não controlar estoque.
-- O saldo negativo antigo é zerado com um ajuste (referência fixa para desfazer:
-- delete from estoque_mov where referencia = '5e1d0000-0512-4000-8000-000000000001';)
insert into public.estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia)
select pr.empresa_id, s.local_id, s.produto_id, 'ajuste_inventario', -s.saldo, pr.custo, '5e1d0000-0512-4000-8000-000000000001'
from public.saldos_estoque s join public.produtos pr on pr.id = s.produto_id
where s.produto_id = '406e4dc1-29df-4943-924e-d1bee73dbbd7' and s.saldo <> 0
  and not exists (select 1 from public.estoque_mov where referencia = '5e1d0000-0512-4000-8000-000000000001');
update public.produtos set nao_controla_estoque = true where id = '406e4dc1-29df-4943-924e-d1bee73dbbd7';
