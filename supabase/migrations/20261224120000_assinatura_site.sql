-- Venda do PagNow direto no site (página /assinar/), com cobrança pelo Mercado Pago da INOV 360.
-- - O cliente preenche o CNPJ, aceita o contrato e paga o 1º mês (proporcional até o fim do mês) por Pix ou cartão.
-- - Pagamento confirmado: a conta abre sozinha. Depois, uma fatura por mês com vencimento no dia 1º:
--   no cartão quem cobra é a assinatura do Mercado Pago; no Pix o cliente paga pelo link da assinatura dele.
-- - Regras do contrato: suspende com 5 dias de atraso, só se o aviso saiu há 2 dias ou mais (3.5); encerra com 30 dias (3.7);
--   quem cancela paga só o mês seguinte (4.3).
-- - Nenhuma destas tabelas abre para o navegador: tudo passa pela função "assinar".
-- Do que existe, só muda a lista do backup (última função). Voltar atrás: rollback/20261224120000_assinatura_site_desfazer.sql

-- ---------- configuração (uma linha só) ----------
create table if not exists public.assinatura_config (
  id boolean primary key default true check (id),
  aberta boolean not null default false,
  preco integer not null default 16900 check (preco between 100 and 1000000),
  preco_normal integer not null default 23400 check (preco_normal between 100 and 1000000),
  vagas integer not null default 20 check (vagas >= 0),
  public_key text,
  conta_nome text,
  conta_id text,
  token_cofre uuid,
  webhook_cofre uuid,
  contratada_endereco text,
  contratada_rep text,
  contratada_rep_cpf text,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
insert into public.assinatura_config (id) values (true) on conflict do nothing;
alter table public.assinatura_config enable row level security;
revoke all on public.assinatura_config from public, anon, authenticated;

-- credencial do Mercado Pago da INOV 360: fica no cofre, só o servidor abre
create or replace function public.assinatura_segredos()
returns table(access_token text, webhook_secret text)
language sql stable security definer set search_path = '' as $$
  select (select d.decrypted_secret from vault.decrypted_secrets d where d.id = c.token_cofre),
         (select d.decrypted_secret from vault.decrypted_secrets d where d.id = c.webhook_cofre)
  from public.assinatura_config c
$$;
create or replace function public.assinatura_guardar(p_token text, p_segredo text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.assinatura_config;
begin
  select * into c from public.assinatura_config where id for update;
  if p_token is not null then
    if c.token_cofre is null then update public.assinatura_config set token_cofre = vault.create_secret(p_token, 'assinatura_mp_token', 'Mercado Pago da INOV 360') where id;
    else perform vault.update_secret(c.token_cofre, p_token); end if;
  end if;
  if p_segredo is not null then
    if c.webhook_cofre is null then update public.assinatura_config set webhook_cofre = vault.create_secret(p_segredo, 'assinatura_mp_webhook', 'Assinatura do aviso do Mercado Pago da INOV 360') where id;
    else perform vault.update_secret(c.webhook_cofre, p_segredo); end if;
  end if;
end $$;

-- ---------- assinaturas e faturas ----------
create table if not exists public.assinaturas (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  status text not null default 'aguardando' check (status in ('aguardando', 'ativa', 'suspensa', 'encerrada', 'abandonada')),
  user_id uuid not null,
  empresa_id uuid references public.empresas(id) on delete set null,
  substitui_empresa uuid,                       -- demonstração que dá lugar à conta de verdade
  contrato_id uuid references public.contratos(id),
  dados jsonb not null,
  caixas integer not null check (caixas between 1 and 50),
  preco integer not null check (preco > 0),     -- centavos, por caixa
  forma text not null default 'pix' check (forma in ('pix', 'cartao')),
  mp_preapproval_id text unique,
  mp_preapproval_fim timestamptz,               -- quando a cobrança automática foi cancelada no Mercado Pago
  cartao_aviso text,
  criado_em timestamptz not null default now(),
  ativada_em timestamptz,
  suspensa_em timestamptz,
  cancelado_em timestamptz,
  ultima_competencia date,
  encerrada_em timestamptz,
  avisado_em timestamptz,                       -- aviso de atraso enviado ao cliente
  abrindo_em timestamptz,
  erro text,
  ip_hash text
);
create index if not exists assinaturas_empresa on public.assinaturas (empresa_id);
create index if not exists assinaturas_user on public.assinaturas (user_id);
create index if not exists assinaturas_ip on public.assinaturas (ip_hash, criado_em);
alter table public.assinaturas enable row level security;
revoke all on public.assinaturas from public, anon, authenticated;

create table if not exists public.assinatura_faturas (
  id uuid primary key default gen_random_uuid(),
  assinatura_id uuid not null references public.assinaturas(id) on delete cascade,
  competencia date not null check (extract(day from competencia) = 1),
  vencimento date not null,
  valor integer not null check (valor > 0),
  status text not null default 'aberta' check (status in ('aberta', 'paga', 'estornada')),
  forma text check (forma in ('pix', 'cartao')),
  pago_em timestamptz,
  mp_payment_id text,
  mp_order_id text,
  tentativa integer not null default 0,
  bloqueada_ate timestamptz,                    -- cartão sendo cobrado agora: não abre outra cobrança em cima
  pix_qr text,
  pix_img text,
  pix_expira timestamptz,
  recusa text,
  pago_em_dobro text,                           -- segundo pagamento da mesma fatura: devolver
  criado_em timestamptz not null default now(),
  unique (assinatura_id, competencia)
);
create index if not exists assinatura_faturas_ordem on public.assinatura_faturas (mp_order_id);
create index if not exists assinatura_faturas_abertas on public.assinatura_faturas (vencimento) where status = 'aberta';
alter table public.assinatura_faturas enable row level security;
revoke all on public.assinatura_faturas from public, anon, authenticated;

-- o contrato é com a INOV 360, de São Paulo: o dia da cobrança segue o horário de lá
create or replace function public.assinatura_hoje() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- preço de quem assina agora: o da campanha enquanto houver vaga
create or replace function public.assinatura_preco() returns integer
language sql stable security definer set search_path = '' as $$
  select case when (select count(*) from public.assinaturas where ativada_em is not null) < c.vagas then c.preco else c.preco_normal end
  from public.assinatura_config c
$$;

-- 1º mês: só os dias que faltam, contando hoje
create or replace function public.assinatura_primeiro_valor(p_total integer, p_dia date) returns integer
language sql immutable set search_path = '' as $$
  select greatest(100, round(p_total::numeric * (d.fim - p_dia) / (d.fim - d.ini))::int)
  from (select date_trunc('month', p_dia)::date ini, (date_trunc('month', p_dia) + interval '1 month')::date fim) d
$$;

-- pausa a conta de quem não pagou (mesma pausa do fim do teste grátis; licenca_ativar devolve tudo)
create or replace function public.licenca_suspender(p_empresa uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update empresas set licenca = 'bloqueada' where id = p_empresa;
  update dispositivos set ativo = false, pausado_licenca = true where empresa_id = p_empresa and ativo;
  delete from dispositivo_ativacoes where empresa_id = p_empresa and usado_em is null;
  update locais set pausa_licenca = jsonb_build_object('app_compra', app_compra, 'contingencia_auto', contingencia_auto),
                    app_compra = false, contingencia_auto = false
   where empresa_id = p_empresa and pausa_licenca is null;
end $$;

-- fatura do mês seguinte: nasce 5 dias antes do vencimento
create or replace function public.assinatura_gerar(p_assinatura uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a assinaturas; v_mes date; v_ate date := date_trunc('month', assinatura_hoje() + 5)::date;
begin
  select * into a from assinaturas where id = p_assinatura for update;
  if a.id is null or a.status not in ('ativa', 'suspensa') then return; end if;
  select (max(competencia) + interval '1 month')::date into v_mes from assinatura_faturas where assinatura_id = a.id;
  while v_mes <= v_ate and (a.ultima_competencia is null or v_mes <= a.ultima_competencia) loop
    insert into assinatura_faturas (assinatura_id, competencia, vencimento, valor) values (a.id, v_mes, v_mes, a.preco * a.caixas)
    on conflict (assinatura_id, competencia) do nothing;
    v_mes := (v_mes + interval '1 month')::date;
  end loop;
end $$;

-- registra o pagamento de uma fatura. Pode ser chamada de novo com o mesmo pagamento sem efeito.
-- Devolve: 'paga', 'repetida' (já estava paga por este pagamento) ou 'dobro' (outro pagamento da mesma fatura).
create or replace function public.assinatura_pagar(p_fatura uuid, p_pagamento text, p_forma text) returns text
language plpgsql security definer set search_path = public as $$
declare f assinatura_faturas; a assinaturas;
begin
  select a1.* into a from assinaturas a1 join assinatura_faturas f1 on f1.assinatura_id = a1.id where f1.id = p_fatura for update of a1;
  select * into f from assinatura_faturas where id = p_fatura for update;
  if f.id is null then raise exception 'fatura não encontrada'; end if;
  if f.status <> 'aberta' then
    if f.mp_payment_id is not distinct from p_pagamento then return 'repetida'; end if;
    update assinatura_faturas set pago_em_dobro = p_pagamento where id = f.id;
    return 'dobro';
  end if;
  update assinatura_faturas set status = 'paga', pago_em = now(), mp_payment_id = p_pagamento, forma = p_forma,
    recusa = null, bloqueada_ate = null, pix_qr = null, pix_img = null where id = f.id;
  if a.status in ('aguardando', 'abandonada') then
    update assinaturas set status = 'ativa', ativada_em = now() where id = a.id;
    perform assinatura_gerar(a.id);
  elsif not exists (select 1 from assinatura_faturas where assinatura_id = a.id and status = 'aberta' and vencimento < assinatura_hoje()) then
    update assinaturas set avisado_em = null where id = a.id;
    if a.status = 'suspensa' then
      update assinaturas set status = 'ativa', suspensa_em = null where id = a.id;
      if a.empresa_id is not null then perform licenca_ativar(a.empresa_id); end if;
    end if;
  end if;
  return 'paga';
end $$;

-- quem abre a conta depois do pagamento: um pedido por vez (se travar, libera em 2 minutos)
create or replace function public.assinatura_reservar_conta(p_assinatura uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update assinaturas set abrindo_em = now() where id = p_assinatura and status = 'ativa' and empresa_id is null
    and (abrindo_em is null or abrindo_em < now() - interval '2 minutes');
  return found;
end $$;

-- cancelamento pelo cliente: fica devendo só o mês seguinte e usa até o fim dele
create or replace function public.assinatura_cancelar(p_assinatura uuid) returns date
language plpgsql security definer set search_path = public as $$
declare v date;
begin
  update assinaturas set cancelado_em = now(), ultima_competencia = (date_trunc('month', assinatura_hoje()) + interval '1 month')::date
   where id = p_assinatura and cancelado_em is null and status in ('ativa', 'suspensa');
  perform assinatura_gerar(p_assinatura);
  select ultima_competencia into v from assinaturas where id = p_assinatura;
  return v;
end $$;

-- rotina diária: gera faturas, suspende, encerra e limpa pedidos que ninguém pagou
create or replace function public.assinaturas_rotina() returns jsonb
language plpgsql security definer set search_path = public as $$
declare a assinaturas; v_velha date; v_hoje date := assinatura_hoje(); n_sus int := 0; n_enc int := 0;
begin
  update assinaturas set status = 'abandonada' where status = 'aguardando' and criado_em < now() - interval '7 days';
  for a in select * from assinaturas where status in ('ativa', 'suspensa') loop
    perform assinatura_gerar(a.id);
    select min(vencimento) into v_velha from assinatura_faturas where assinatura_id = a.id and status = 'aberta';
    if v_velha <= v_hoje - 30 or v_hoje >= (a.ultima_competencia + interval '1 month')::date then
      update assinaturas set status = 'encerrada', encerrada_em = now() where id = a.id;
      if a.empresa_id is not null then perform licenca_suspender(a.empresa_id); end if;
      n_enc := n_enc + 1;
    elsif a.status = 'ativa' and v_velha < v_hoje - 5 and a.avisado_em <= now() - interval '2 days' then
      update assinaturas set status = 'suspensa', suspensa_em = now() where id = a.id;
      if a.empresa_id is not null then perform licenca_suspender(a.empresa_id); end if;
      n_sus := n_sus + 1;
    end if;
  end loop;
  return jsonb_build_object('suspensas', n_sus, 'encerradas', n_enc);
end $$;

-- faixa e tela de bloqueio do Painel: a fatura mais antiga em aberto da empresa de quem está logado
create or replace function public.assinatura_minha() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('token', a.token, 'status', a.status, 'forma', a.forma, 'cancelado_em', a.cancelado_em, 'ultima_competencia', a.ultima_competencia,
    'fatura', (select jsonb_build_object('competencia', f.competencia, 'vencimento', f.vencimento, 'valor', f.valor, 'recusa', f.recusa, 'atrasada', f.vencimento < assinatura_hoje())
               from assinatura_faturas f where f.assinatura_id = a.id and f.status = 'aberta' order by f.competencia limit 1))
  from membros m join assinaturas a on a.empresa_id = m.empresa_id
  where m.user_id = auth.uid() and m.ativo and m.papel = 'dono' and a.status in ('ativa', 'suspensa', 'encerrada')
  order by a.criado_em desc limit 1
$$;

create or replace function public.assinaturas_chamar() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/assinar', body := '{"acao":"rotina"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()), timeout_milliseconds := 60000);
end $$;

-- quem pode chamar o quê
do $$ declare f text; begin
  foreach f in array array['assinatura_segredos()', 'assinatura_guardar(text, text)', 'assinatura_hoje()', 'assinatura_preco()', 'assinatura_primeiro_valor(integer, date)',
    'licenca_suspender(uuid)', 'assinatura_gerar(uuid)', 'assinatura_pagar(uuid, text, text)', 'assinatura_reservar_conta(uuid)', 'assinatura_cancelar(uuid)', 'assinaturas_rotina()', 'assinatura_minha()', 'assinaturas_chamar()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;
grant execute on function public.assinatura_minha() to authenticated;
grant all on public.assinatura_config, public.assinaturas, public.assinatura_faturas to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'assinaturas';
    -- 9h e 21h em São Paulo; sem assinatura nenhuma, nem chama
    perform cron.schedule('assinaturas', '0 0,12 * * *', 'select public.assinaturas_chamar() where exists (select 1 from public.assinaturas)');
  end if;
end $$;

-- o backup que o cliente baixa pega toda tabela com empresa_id: esta é interna (link de pagamento, dados do responsável) e fica de fora
create or replace function public.backup_tabelas()
returns text[] language sql stable security definer set search_path to '' as $$
  select coalesce(array_agg(c.relname::text order by c.relname), '{}')
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attname = 'empresa_id' and not a.attisdropped
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and c.relname not like 'backup\_%'
     and c.relname not in ('push_assinaturas', 'drive_backup', 'empresas', 'credenciais', 'convites', 'dispositivo_ativacoes',
                           'kit_seriais', 'kit_pareamentos', 'atendente_chaves', 'teste_cadastros', 'cupom_tentativas', 'assinaturas');
$$;
