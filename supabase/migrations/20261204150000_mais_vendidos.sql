-- Categoria automática "Mais vendidos" do caixa (04/12/2026)
-- Ranking por loja nos últimos 30 dias, contando em QUANTOS DIAS o produto vendeu (o pão que sai todo dia
-- fica na frente de um fardo vendido uma vez). Desempate: número de compras e depois unidades.
-- Junta vendas do PagNow (pagas, fora de teste) e o histórico importado do SAC nos dias sem venda no PagNow.
-- Loja com pouco histórico completa com o ranking da empresa. Só a função pdv (service role) chama.
create or replace function public.mais_vendidos_loja(p_empresa uuid, p_local uuid, p_dias int default 30, p_limite int default 40)
returns table (produto_id uuid, dias bigint, compras bigint, unidades numeric, da_loja boolean)
language sql stable security definer set search_path = public
as $$
  with v as (
    select id, local_id, (coalesce(finalizada_em, iniciada_em) at time zone 'America/Fortaleza')::date as dia
    from vendas
    where empresa_id = p_empresa and status = 'paga' and not teste
      and coalesce(finalizada_em, iniciada_em) >= now() - make_interval(days => p_dias)
  ),
  pdv as (
    select v.local_id, i.produto_id, v.dia, sum(i.quantidade)::numeric as qtd, count(distinct v.id) as compras
    from v join venda_itens i on i.venda_id = v.id group by 1, 2, 3
  ),
  imp as (
    select h.local_id, h.produto_id, h.dia, sum(h.quantidade) as qtd, 0::bigint as compras
    from vendas_historico h
    where h.empresa_id = p_empresa and h.quantidade > 0
      and h.dia > (now() at time zone 'America/Fortaleza')::date - p_dias
      and not exists (select 1 from pdv where pdv.local_id = h.local_id and pdv.produto_id = h.produto_id and pdv.dia = h.dia)
    group by 1, 2, 3
  ),
  tudo as (select * from pdv union all select * from imp),
  loja as (
    select t.produto_id, count(distinct t.dia) as dias, sum(t.compras)::bigint as compras, sum(t.qtd) as unidades, true as da_loja
    from tudo t where t.local_id = p_local group by 1
  ),
  rede as (
    select t.produto_id, count(distinct (t.local_id, t.dia)) as dias, sum(t.compras)::bigint as compras, sum(t.qtd) as unidades, false as da_loja
    from tudo t where not exists (select 1 from loja where loja.produto_id = t.produto_id) group by 1
  )
  select * from (
    (select * from loja order by dias desc, compras desc, unidades desc limit greatest(p_limite, 1))
    union all
    (select * from rede order by dias desc, compras desc, unidades desc limit greatest(p_limite, 1))
  ) r
  order by da_loja desc, dias desc, compras desc, unidades desc
$$;
revoke all on function public.mais_vendidos_loja(uuid, uuid, int, int) from public, anon, authenticated;
grant execute on function public.mais_vendidos_loja(uuid, uuid, int, int) to service_role;
