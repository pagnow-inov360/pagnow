-- Financeiro › Recebíveis (etapa 1 da conciliação, 06/12/2026)
-- Cada venda paga na maquininha ou no Pix vira uma linha com o valor bruto, a taxa REAL cobrada pela
-- adquirente, o líquido, quando cai na conta e se já caiu, conferida com a venda do PagNow.
-- Serve para qualquer adquirente (coluna provedor): Mercado Pago agora, Stone e outras depois.
-- Só acrescenta tabelas e uma rotina; não muda nada que já existe.
-- Quem grava é só a função "financeiro" no servidor; o Painel só lê (dono e gerente).
-- Para voltar atrás:
--   select cron.unschedule(jobid) from cron.job where jobname = 'recebiveis';
--   drop function if exists public.recebiveis_chamar(); drop table if exists public.recebiveis, public.recebiveis_sync;

create table if not exists public.recebiveis (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  local_id uuid references public.locais(id) on delete set null,
  provedor text not null,                 -- mercadopago | stone | ...
  id_externo text not null,               -- id do pagamento na adquirente ('cob:<id>' quando a adquirente não achou)
  cobranca_id uuid references public.cobrancas_cartao(id) on delete set null,
  venda_id uuid,
  forma text not null default 'outro',    -- pix | debito | credito | saldo | boleto | outro
  bandeira text,
  parcelas int not null default 1,
  data_venda timestamptz,
  valor_bruto int not null default 0,     -- centavos
  taxa int not null default 0,
  liquido int not null default 0,
  previsto_para timestamptz,              -- quando a adquirente libera o dinheiro
  liberado_em timestamptz,                -- quando liberou de fato
  status text not null,                   -- a_receber | liberado | estornado | contestado | em_disputa | nao_encontrado
  status_origem text,
  conferencia text not null,              -- ok | valor_diferente | pago_sem_venda | estornado_so_na_adquirente | estornado_so_no_pagnow | fora_do_pagnow | nao_achado_na_adquirente
  atualizado_em timestamptz not null default now(),
  unique (empresa_id, provedor, id_externo)
);
create index if not exists recebiveis_emp_data on public.recebiveis (empresa_id, data_venda desc);
create index if not exists recebiveis_emp_prev on public.recebiveis (empresa_id, status, previsto_para);
create index if not exists recebiveis_cob on public.recebiveis (cobranca_id);

create table if not exists public.recebiveis_sync (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  provedor text not null,
  ultima_em timestamptz,          -- última sincronização que terminou bem
  tentativa_em timestamptz,
  erro text,
  lidos int,
  primary key (empresa_id, provedor)
);

alter table public.recebiveis enable row level security;
alter table public.recebiveis_sync enable row level security;
drop policy if exists receb_ler on public.recebiveis;
create policy receb_ler on public.recebiveis for select to authenticated using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));
drop policy if exists receb_sync_ler on public.recebiveis_sync;
create policy receb_sync_ler on public.recebiveis_sync for select to authenticated using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));
revoke insert, update, delete on public.recebiveis, public.recebiveis_sync from anon, authenticated;

-- sincroniza sozinho de 2 em 2 horas as empresas com Mercado Pago cadastrado
create or replace function public.recebiveis_chamar()
returns void language plpgsql security definer set search_path to 'public' as $$
declare e uuid;
begin
  for e in select empresa_id from integracoes_pagamento where provedor = 'mercadopago' and access_token is not null loop
    perform net.http_post(
      url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/financeiro',
      body := jsonb_build_object('acao', 'sincronizar_empresa', 'empresa', e),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()),
      timeout_milliseconds := 150000);
  end loop;
end $$;
revoke all on function public.recebiveis_chamar() from public, anon, authenticated;
grant execute on function public.recebiveis_chamar() to service_role;

select cron.unschedule(jobid) from cron.job where jobname = 'recebiveis';
select cron.schedule('recebiveis', '20 */2 * * *', $$select public.recebiveis_chamar()$$);
