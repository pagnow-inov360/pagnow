-- Termos e privacidade do PagNow por empresa (white label) + pedidos do titular pela LGPD (12/12/2026).
-- empresas.privacidade: contato do encarregado (DPO) que aparece na página /termos/ da empresa
--   { "encarregado": "Nome", "email": "privacidade@...", "whatsapp": "5585..." }
-- lgpd_pedidos: registro do que o cliente pediu no app (baixar meus dados / excluir meu cadastro).
--   Só a função "cliente" (service_role) grava; o dono e o gerente da empresa leem no Painel.
-- A exclusão não apaga vendas nem notas (obrigação fiscal): o cadastro é anonimizado na função "cliente".
-- Para voltar atrás no banco:
--   drop table public.lgpd_pedidos; alter table public.empresas drop column privacidade;

alter table public.empresas add column if not exists privacidade jsonb not null default '{}'::jsonb;

create table if not exists public.lgpd_pedidos (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  cliente_app_id uuid references public.clientes_app(id) on delete set null,
  tipo text not null check (tipo in ('exportar', 'excluir')),
  -- cópia mínima para a loja saber de quem foi o pedido (o cadastro excluído vira anônimo)
  cpf_mascara text,
  criado_em timestamptz not null default now()
);
create index if not exists lgpd_pedidos_emp on public.lgpd_pedidos (empresa_id, criado_em desc);
create index if not exists lgpd_pedidos_cli on public.lgpd_pedidos (cliente_app_id);
alter table public.lgpd_pedidos enable row level security;
drop policy if exists lgpd_pedidos_ler on public.lgpd_pedidos;
create policy lgpd_pedidos_ler on public.lgpd_pedidos for select
  using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));
revoke insert, update, delete on public.lgpd_pedidos from anon, authenticated;
