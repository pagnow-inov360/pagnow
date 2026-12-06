-- Financeiro › Extrato (etapa 3 da conciliação e DRE, 06/12/2026)
-- Contas bancárias da empresa (Mercado Pago, PagBank, Stone, outras) e os lançamentos do extrato,
-- vindos de arquivo OFX/CSV ou da API do Mercado Pago. Cada lançamento é conciliado com uma conta
-- a pagar, um recebível da maquininha, uma transferência entre contas da própria empresa ou uma categoria.
-- Só acrescenta tabelas; não muda nada que já existe.
-- Para voltar atrás: drop table if exists public.extrato, public.extrato_regras, public.contas_bancarias;

create table if not exists public.contas_bancarias (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null,
  banco text not null default 'outro',      -- mercadopago | pagbank | stone | outro
  saldo_inicial int not null default 0,     -- centavos, no dia saldo_inicial_em
  saldo_inicial_em date,
  ativa boolean not null default true,
  api jsonb not null default '{}'::jsonb,   -- estado da busca automática (Mercado Pago)
  criado_em timestamptz not null default now()
);
create index if not exists contas_bancarias_emp on public.contas_bancarias (empresa_id);

create table if not exists public.extrato (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  conta_id uuid not null references public.contas_bancarias(id) on delete cascade,
  data date not null,
  descricao text not null default '',
  valor int not null,                       -- centavos: entrada positiva, saída negativa
  chave text not null,                      -- evita importar o mesmo lançamento duas vezes
  origem text not null default 'arquivo',   -- arquivo | api
  id_externo text,                          -- id do pagamento na adquirente, quando houver
  categoria text,                           -- categoria do plano de contas
  conciliacao text not null default 'pendente', -- pendente | conta_paga | recebivel | transferencia | classificado | ignorado
  conta_pagar_id uuid references public.contas_pagar(id) on delete set null,
  par_id uuid,                              -- lançamento da outra conta, na transferência entre contas
  conciliado_em timestamptz,
  sem_auto boolean not null default false,  -- a pessoa desfez: a conciliação automática não religa
  criado_em timestamptz not null default now(),
  unique (conta_id, chave)
);
create index if not exists extrato_emp_data on public.extrato (empresa_id, data desc);
create index if not exists extrato_emp_conc on public.extrato (empresa_id, conciliacao);
create index if not exists extrato_ext on public.extrato (empresa_id, id_externo);

-- "lembrar": lançamento com este texto na descrição recebe esta categoria sozinho
create table if not exists public.extrato_regras (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  contem text not null,
  categoria text not null,
  sinal smallint not null default 0,        -- 1 só entradas, -1 só saídas, 0 as duas
  criado_em timestamptz not null default now()
);
create index if not exists extrato_regras_emp on public.extrato_regras (empresa_id);

alter table public.contas_bancarias enable row level security;
alter table public.extrato enable row level security;
alter table public.extrato_regras enable row level security;
drop policy if exists cb_todos on public.contas_bancarias;
create policy cb_todos on public.contas_bancarias for all to authenticated
  using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[])) with check (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));
drop policy if exists ext_todos on public.extrato;
create policy ext_todos on public.extrato for all to authenticated
  using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[])) with check (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));
drop policy if exists extr_todos on public.extrato_regras;
create policy extr_todos on public.extrato_regras for all to authenticated
  using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[])) with check (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));
