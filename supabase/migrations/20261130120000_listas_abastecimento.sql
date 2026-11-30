-- Lista do abastecedor
-- 1) O Painel gera a lista do dia (por loja, na ordem da rota) e envia para os abastecedores.
-- 2) O dono libera, por abastecedor, "gerar a lista no celular": o app roda a mesma Inteligência
--    no aparelho, com uma consulta só de quantidades (sem faturamento nem custo).
-- Como voltar atrás:
--   drop function if exists public.inteligencia_base_abastecedor(uuid);
--   drop function if exists public.listar_abastecedores();
--   drop function if exists public.definir_gera_lista(uuid, boolean);
--   drop table if exists public.listas_abastecimento;
--   drop function if exists public.app_gera_lista(uuid);
--   alter table public.membros drop column if exists gera_lista;

alter table public.membros add column if not exists gera_lista boolean not null default false;

-- quem pode gerar a lista no celular: dono/gerente sempre; repositor só se liberado
create or replace function public.app_gera_lista(p_empresa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from membros m where m.empresa_id = p_empresa and m.user_id = auth.uid() and m.ativo
    and (m.papel in ('dono','gerente') or (m.papel = 'repositor' and m.gera_lista)))
$$;
revoke all on function public.app_gera_lista(uuid) from public, anon;
grant execute on function public.app_gera_lista(uuid) to authenticated;

create table if not exists public.listas_abastecimento (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  dia date not null,
  origem text not null default 'painel' check (origem in ('painel','app')),
  para_user uuid,                          -- null = todos os abastecedores
  criado_por uuid default auth.uid(),
  criado_por_email text,
  lojas jsonb not null default '[]'::jsonb, -- [{local_id, nome, ordem, itens:[{produto_id, nome, qtd}]}]
  feito jsonb not null default '{}'::jsonb, -- {local_id: {em, por, mov}}
  status text not null default 'aberta' check (status in ('aberta','concluida','cancelada')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists listas_abastecimento_emp_dia on public.listas_abastecimento (empresa_id, dia desc);
alter table public.listas_abastecimento enable row level security;

drop policy if exists listas_abs_ler on public.listas_abastecimento;
create policy listas_abs_ler on public.listas_abastecimento for select to authenticated using (
  app_eh_membro(empresa_id, '{dono,gerente}')
  or (app_eh_membro(empresa_id, '{repositor}') and (para_user is null or para_user = auth.uid() or criado_por = auth.uid())));

drop policy if exists listas_abs_criar on public.listas_abastecimento;
create policy listas_abs_criar on public.listas_abastecimento for insert to authenticated with check (
  criado_por = auth.uid() and (
    (origem = 'painel' and app_eh_membro(empresa_id, '{dono,gerente}'))
    or (origem = 'app' and app_gera_lista(empresa_id) and para_user = auth.uid())));

drop policy if exists listas_abs_mudar on public.listas_abastecimento;
create policy listas_abs_mudar on public.listas_abastecimento for update to authenticated using (
  app_eh_membro(empresa_id, '{dono,gerente}')
  or (app_eh_membro(empresa_id, '{repositor}') and (para_user is null or para_user = auth.uid() or criado_por = auth.uid())))
  with check (app_eh_membro(empresa_id, '{dono,gerente,repositor}'));

drop policy if exists listas_abs_apagar on public.listas_abastecimento;
create policy listas_abs_apagar on public.listas_abastecimento for delete to authenticated using (app_eh_membro(empresa_id, '{dono,gerente}'));

-- abastecedor só marca o que fez: não troca empresa, lojas, destinatário nem origem
create or replace function public.listas_abs_trava() returns trigger language plpgsql set search_path = public as $$
begin
  new.atualizado_em := now();
  if not app_eh_membro(old.empresa_id, '{dono,gerente}') then
    if new.empresa_id <> old.empresa_id or new.lojas <> old.lojas or new.para_user is distinct from old.para_user
       or new.origem <> old.origem or new.dia <> old.dia or new.criado_por is distinct from old.criado_por then
      raise exception 'O abastecedor só marca o que já levou';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists listas_abs_trava on public.listas_abastecimento;
create trigger listas_abs_trava before update on public.listas_abastecimento for each row execute function public.listas_abs_trava();

-- abastecedores da empresa (para o Painel ligar/desligar "gera a lista no celular")
create or replace function public.listar_abastecedores()
returns table (user_id uuid, email text, papel text, ativo boolean, gera_lista boolean, criado_em timestamptz)
language sql stable security definer set search_path = public as $$
  select m.user_id, u.email::text, m.papel::text, m.ativo, m.gera_lista, m.criado_em
  from membros m join auth.users u on u.id = m.user_id
  where m.empresa_id = (select empresa_id from membros where user_id = auth.uid() and ativo and papel in ('dono','gerente') limit 1)
    and m.papel = 'repositor'
  order by m.ativo desc, u.email
$$;
revoke all on function public.listar_abastecedores() from public, anon;
grant execute on function public.listar_abastecedores() to authenticated;

create or replace function public.definir_gera_lista(p_user uuid, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_emp uuid;
begin
  select empresa_id into v_emp from membros where user_id = auth.uid() and ativo and papel in ('dono','gerente') limit 1;
  if v_emp is null then raise exception 'Só dono ou gerente libera'; end if;
  update membros set gera_lista = coalesce(p_on, false) where empresa_id = v_emp and user_id = p_user and papel = 'repositor';
  return found;
end $$;
revoke all on function public.definir_gera_lista(uuid, boolean) from public, anon;
grant execute on function public.definir_gera_lista(uuid, boolean) to authenticated;

-- mesma base da Inteligência, só com quantidades (faturamento e custo zerados), para quem foi liberado
create or replace function public.inteligencia_base_abastecedor(p_empresa uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare r jsonb; p_tz text := 'America/Fortaleza'; hoje date := (now() at time zone 'America/Fortaleza')::date;
begin
  if not app_gera_lista(p_empresa) then raise exception 'Gerar a lista no celular não está liberado para você. Peça ao gerente.'; end if;

  with v as (
    select id, local_id, (coalesce(finalizada_em, iniciada_em) at time zone p_tz)::date as dia
    from vendas
    where empresa_id = p_empresa and status = 'paga' and not teste
      and coalesce(finalizada_em, iniciada_em) >= now() - interval '91 days'
  ),
  pdv as (
    select v.local_id, i.produto_id, v.dia, sum(i.quantidade) as qtd, count(distinct v.id) as tickets
    from v join venda_itens i on i.venda_id = v.id group by 1, 2, 3
  ),
  imp as (
    select h.local_id, h.produto_id, h.dia, sum(h.quantidade) as qtd, 0::bigint as tickets
    from vendas_historico h
    where h.empresa_id = p_empresa and h.dia > hoje - 91 and h.dia <= hoje
      and not exists (select 1 from pdv where pdv.local_id = h.local_id and pdv.produto_id = h.produto_id and pdv.dia = h.dia)
    group by 1, 2, 3
  ),
  d as (select * from pdv union all select * from imp),
  pr as (
    select local_id, produto_id,
           sum(qtd) filter (where dia > hoje - 7) as q7,
           sum(qtd) filter (where dia > hoje - 28) as q28,
           sum(qtd) as q90,
           0::bigint as bruto90, 0::bigint as cmv90, sum(tickets) as tickets90,
           count(distinct dia) as dias_com_venda, max(dia) as ultima
    from d group by 1, 2
  ),
  lj as (
    select local_id, min(dia) as primeira, count(distinct dia) as dias_com_venda,
           (select count(*) from v where v.local_id = d.local_id) as tickets90
    from d group by 1
  ),
  dw as (
    select local_id, extract(dow from dia)::int as dow, sum(qtd) as qtd, count(distinct dia) as dias
    from d group by 1, 2
  ),
  sd as (
    select local_id, produto_id, saldo, ultima_mov from saldos_estoque
    where empresa_id = p_empresa and saldo <> 0
  )
  select jsonb_build_object(
    'hoje', hoje,
    'produtos', coalesce((select jsonb_agg(to_jsonb(pr)) from pr), '[]'::jsonb),
    'lojas', coalesce((select jsonb_agg(jsonb_build_object('local_id', local_id, 'primeira', primeira, 'dias_com_venda', dias_com_venda, 'tickets90', tickets90)) from lj), '[]'::jsonb),
    'semana', coalesce((select jsonb_agg(to_jsonb(dw)) from dw), '[]'::jsonb),
    'saldos', coalesce((select jsonb_agg(to_jsonb(sd)) from sd), '[]'::jsonb),
    'custos', '[]'::jsonb
  ) into r;
  return r;
end $$;
revoke all on function public.inteligencia_base_abastecedor(uuid) from public, anon;
grant execute on function public.inteligencia_base_abastecedor(uuid) to authenticated;
