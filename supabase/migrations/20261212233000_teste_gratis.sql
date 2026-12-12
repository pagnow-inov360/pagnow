-- Teste grátis de 15 dias (pedido de Tom, 12/12/2026)
-- 1) Licença por empresa: 'ativa' (assinante, padrão das empresas que já existem), 'teste' (até teste_ate),
--    'vencida' e 'bloqueada'. Só o servidor muda esses campos (o dono não consegue se dar mais dias).
-- 2) catalogo_modelo: mix inicial que a Inteligência sugere no cadastro (produtos mais vendidos da rede Beep,
--    com foto padronizada, NCM e preço de prateleira). Sem custo real.
-- 3) teste_cadastros: quem se cadastrou, de onde (para limitar abuso e para Tom acompanhar).
-- 4) teste_semear(): monta produtos, preços, estoque e, no ambiente simulado, 21 dias de vendas de demonstração.
-- Voltar atrás: supabase/migrations/rollback/20261212233000_teste_gratis_rollback.sql

alter table empresas add column if not exists licenca text not null default 'ativa'
  check (licenca in ('ativa', 'teste', 'vencida', 'bloqueada'));
alter table empresas add column if not exists teste_ate timestamptz;
alter table empresas add column if not exists teste_modo text check (teste_modo is null or teste_modo in ('loja', 'simulado'));

-- o dono pode editar a própria empresa (policy empresas_dono), mas não a licença
create or replace function empresas_protege_licenca() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.licenca is distinct from old.licenca or new.teste_ate is distinct from old.teste_ate or new.teste_modo is distinct from old.teste_modo) then
    raise exception 'A licença só é alterada pela equipe PagNow';
  end if;
  return new;
end $$;
drop trigger if exists empresas_protege_licenca on empresas;
create trigger empresas_protege_licenca before update on empresas for each row execute function empresas_protege_licenca();

-- a empresa pode vender? (assinante, ou teste dentro do prazo)
create or replace function empresa_liberada(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select licenca = 'ativa' or (licenca = 'teste' and teste_ate > now()) from empresas where id = p_empresa), false)
$$;
revoke all on function empresa_liberada(uuid) from public, anon;
grant execute on function empresa_liberada(uuid) to authenticated, service_role;

create table if not exists teste_cadastros (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  ip_hash text,
  email text,
  nome text,
  telefone text,
  empresa_id uuid references empresas(id) on delete set null,
  modo text,
  segmento text,
  origem text
);
create index if not exists teste_cadastros_ip on teste_cadastros (ip_hash, criado_em);
alter table teste_cadastros enable row level security;

create table if not exists catalogo_modelo (
  ean text primary key check (ean ~ '^\d{8,14}$'),
  nome text not null,
  ncm text,
  cest text,
  unidade text not null default 'UN',
  categoria text not null,
  preco integer not null check (preco > 0),
  foto_path text,
  idade_minima smallint,
  popularidade integer not null default 0
);
alter table catalogo_modelo enable row level security;

-- carga inicial: produtos vendidos na rede Beep, ativos, com código de barras, NCM, categoria e foto padronizada
insert into catalogo_modelo (ean, nome, ncm, cest, unidade, categoria, preco, foto_path, idade_minima, popularidade)
select p.ean, p.nome, p.ncm, p.cest, coalesce(p.unidade, 'UN'), coalesce(cp.nome, c.nome), pr.preco, f.path, p.idade_minima, v.n
from (select vi.produto_id, count(distinct vi.venda_id)::int n
        from venda_itens vi join vendas ve on ve.id = vi.venda_id
       where ve.empresa_id = '2b4265fe-98e0-4725-9cbb-d612537f3e9d' and ve.status = 'paga'
       group by 1) v
join produtos p on p.id = v.produto_id and p.ativo and p.ean ~ '^\d{8,14}$' and p.ncm is not null
join categorias c on c.id = p.categoria_id
left join categorias cp on cp.id = c.pai_id
join lateral (select max(preco) preco from precos_local where produto_id = p.id and preco > 0) pr on pr.preco is not null
join lateral (select path from produto_fotos where produto_id = p.id and principal order by ordem limit 1) f on true
on conflict (ean) do nothing;

-- monta a empresa nova a partir do catálogo modelo. Só o servidor (função teste) chama.
-- p_segmento: 'condominio' | 'conveniencia' | 'hotel' | 'empresa'  · p_demo: cria estoque + 21 dias de vendas
create or replace function teste_semear(p_empresa uuid, p_loja uuid, p_segmento text, p_demo boolean, p_limite int default 120)
returns table (out_produto uuid, out_foto text)
language plpgsql security definer set search_path = public as $$
declare
  v_tz text := coalesce((select fuso from empresas where id = p_empresa), 'America/Sao_Paulo');
  v_cats text[] := case p_segmento
    when 'hotel' then array['Bebidas', 'Biscoitos e snacks', 'Doces', 'Higiene e beleza', 'Sorvetes e congelados']
    when 'empresa' then array['Bebidas', 'Biscoitos e snacks', 'Doces', 'Padaria', 'Frios e laticínios']
    else null end;
  d int; n int; i int; k int; v_id uuid; v_quando timestamptz; v_total int; v_prod record; v_q int;
  v_ids uuid[]; v_pesos int[]; v_soma int; r int; acc int; j int;
begin
  insert into categorias (empresa_id, nome, ordem)
  select p_empresa, categoria, row_number() over (order by sum(popularidade) desc)
  from catalogo_modelo where v_cats is null or categoria = any (v_cats)
  group by categoria
  on conflict do nothing;

  create temp table _novos (id uuid, custo int, preco int, popularidade int, foto_path text) on commit drop;
  with sel as (
    select * from catalogo_modelo where v_cats is null or categoria = any (v_cats)
    order by popularidade desc limit greatest(10, least(coalesce(p_limite, 120), 300))
  ), ins as (
    insert into produtos (empresa_id, ean, nome, ncm, cest, unidade, custo, categoria_id, idade_minima, ativo)
    select p_empresa, s.ean, s.nome, s.ncm, s.cest, s.unidade, round(s.preco * 0.6)::int,
           (select id from categorias where empresa_id = p_empresa and nome = s.categoria and pai_id is null limit 1),
           s.idade_minima, true
    from sel s
    on conflict (empresa_id, ean) where ean is not null do nothing
    returning id, ean, custo
  )
  insert into _novos select ins.id, ins.custo, sel.preco, sel.popularidade, sel.foto_path from ins join sel on sel.ean = ins.ean;

  insert into precos_local (produto_id, local_id, empresa_id, preco, ativo_no_mix, estoque_min, estoque_max)
  select id, p_loja, p_empresa, preco, true, 3, 10 from _novos;

  if p_demo then
    select array_agg(id order by popularidade desc), array_agg(greatest(popularidade, 1) order by popularidade desc)
      into v_ids, v_pesos from _novos;
    select sum(x) into v_soma from unnest(v_pesos) x;
    create temp table _vend (produto_id uuid, q int) on commit drop;
    for d in 0..21 loop
      n := 10 + floor(random() * 16)::int;               -- 10 a 25 vendas por dia
      for i in 1..n loop
        v_id := gen_random_uuid();
        -- horário de loja de condomínio: mais movimento no fim da tarde
        v_quando := (((now() at time zone v_tz)::date - d)::timestamp
                    + make_interval(hours => (array[7,8,9,10,11,12,13,14,15,16,17,17,18,18,19,19,19,20,20,21,22])[1 + floor(random() * 21)::int],
                                    mins => floor(random() * 60)::int)) at time zone v_tz;
        continue when v_quando > now();  -- hoje: só até a hora atual
        insert into vendas (id, empresa_id, local_id, iniciada_em, finalizada_em, status, total, origem, teste, observacao)
        values (v_id, p_empresa, p_loja, v_quando - interval '70 seconds', v_quando, 'paga', 0, 'tablet', false, 'Venda de demonstração');
        v_total := 0;
        for k in 1..(1 + floor(random() * 3)::int) loop
          r := 1 + floor(random() * v_soma)::int; acc := 0; j := 0;
          while j < array_length(v_ids, 1) and acc < r loop j := j + 1; acc := acc + v_pesos[j]; end loop;
          select * into v_prod from _novos where id = v_ids[j];
          v_q := case when random() < 0.8 then 1 else 2 end;
          insert into venda_itens (venda_id, empresa_id, seq, produto_id, quantidade, preco_unit, custo_unit)
          values (v_id, p_empresa, k, v_prod.id, v_q, v_prod.preco, v_prod.custo)
          on conflict do nothing;
          if found then v_total := v_total + v_q * v_prod.preco; insert into _vend values (v_prod.id, v_q); end if;
        end loop;
        update vendas set total = v_total where id = v_id;
        insert into pagamentos (venda_id, empresa_id, forma, valor, status, criado_em)
        values (v_id, p_empresa, (array['pix','pix','pix','credito','debito'])[1 + floor(random() * 5)::int]::forma_pagamento, v_total, 'aprovado', v_quando);
      end loop;
    end loop;
    -- estoque: entrou o que foi vendido + uma sobra na prateleira (alguns itens ficam abaixo do mínimo, de propósito)
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, criado_em)
    select p_empresa, p_loja, nv.id, 'entrada_nf', coalesce(sum(v.q), 0) + floor(random() * 11)::int, nv.custo, now() - interval '22 days'
    from _novos nv left join _vend v on v.produto_id = nv.id group by nv.id, nv.custo;
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, criado_em)
    select p_empresa, p_loja, v.produto_id, 'venda', -sum(v.q), max(nv.custo), now() - interval '1 hour'
    from _vend v join _novos nv on nv.id = v.produto_id group by v.produto_id;
  end if;

  return query select nv.id, nv.foto_path from _novos nv where nv.foto_path is not null;
end $$;
revoke all on function teste_semear(uuid, uuid, text, boolean, int) from public, anon, authenticated;
grant execute on function teste_semear(uuid, uuid, text, boolean, int) to service_role;

-- vencimento automático: teste que passou do prazo vira 'vencida' (o Painel e o caixa já bloqueiam pelo prazo;
-- isto só deixa o status claro nas consultas). Roda de hora em hora se o pg_cron existir.
create or replace function licencas_vencer() returns int
language sql security definer set search_path = public as $$
  with u as (update empresas set licenca = 'vencida' where licenca = 'teste' and teste_ate <= now() returning 1)
  select count(*)::int from u
$$;
revoke all on function licencas_vencer() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'licencas_vencer';
    perform cron.schedule('licencas_vencer', '7 * * * *', 'select public.licencas_vencer()');
  end if;
end $$;

-- ===== bloqueio ao fim do teste, sem mexer nas funções do caixa =====
-- O caixa (funções pdv e cartao) só atende aparelho ativo. Ao vencer o teste, os caixas da empresa ficam
-- inativos (marcados como pausados pela licença), os códigos de ativação pendentes caem e o app do cliente
-- para de vender. licenca_ativar() devolve tudo como estava quando a assinatura é fechada.
alter table dispositivos add column if not exists pausado_licenca boolean not null default false;
alter table locais add column if not exists pausa_licenca jsonb;

create or replace function licencas_vencer() returns int
language plpgsql security definer set search_path = public as $$
declare v_n int := 0; e record;
begin
  for e in select id from empresas where licenca = 'teste' and teste_ate <= now() for update loop
    update empresas set licenca = 'vencida' where id = e.id;
    update dispositivos set ativo = false, pausado_licenca = true where empresa_id = e.id and ativo;
    delete from dispositivo_ativacoes where empresa_id = e.id and usado_em is null;
    update locais set pausa_licenca = jsonb_build_object('app_compra', app_compra, 'contingencia_auto', contingencia_auto),
                      app_compra = false, contingencia_auto = false
     where empresa_id = e.id and pausa_licenca is null;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function licencas_vencer() from public, anon, authenticated;

-- equipe PagNow fecha a assinatura: select licenca_ativar('<empresa>');  (ou p_dias para estender o teste)
create or replace function licenca_ativar(p_empresa uuid, p_dias int default null) returns text
language plpgsql security definer set search_path = public as $$
begin
  if p_dias is not null then
    update empresas set licenca = 'teste', teste_ate = greatest(coalesce(teste_ate, now()), now()) + make_interval(days => p_dias) where id = p_empresa;
  else
    update empresas set licenca = 'ativa' where id = p_empresa;
  end if;
  update dispositivos set ativo = true, pausado_licenca = false where empresa_id = p_empresa and pausado_licenca;
  update locais set app_compra = coalesce((pausa_licenca->>'app_compra')::boolean, app_compra),
                    contingencia_auto = coalesce((pausa_licenca->>'contingencia_auto')::boolean, contingencia_auto),
                    pausa_licenca = null
   where empresa_id = p_empresa and pausa_licenca is not null;
  return (select licenca || coalesce(' até ' || to_char(teste_ate, 'DD/MM/YYYY'), '') from empresas where id = p_empresa);
end $$;
revoke all on function licenca_ativar(uuid, int) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'licencas_vencer';
    perform cron.schedule('licencas_vencer', '*/10 * * * *', 'select public.licencas_vencer()');
  end if;
end $$;
