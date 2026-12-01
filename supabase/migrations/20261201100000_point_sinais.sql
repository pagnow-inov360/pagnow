-- Sinal que mantém a maquininha (Point) acordada: o caixa parado manda um "teste de conexão" de R$ 1,00
-- a cada 15 min e cancela na hora. Aqui fica o registro de cada sinal (chegou na maquininha ou não).
-- Só o servidor (função cartao) lê e grava: RLS ligada e nenhuma regra de acesso.
create table if not exists public.point_sinais (
  id bigserial primary key,
  dispositivo_id uuid not null references public.dispositivos(id) on delete cascade,
  terminal_id text,
  criado_em timestamptz not null default now(),
  chegou boolean not null default false,     -- a cobrança de teste apareceu na maquininha (at_terminal)
  ms integer,                                -- quanto tempo levou para chegar
  mp_order_id text,
  status_final text,                         -- status do pedido no Mercado Pago depois de cancelar
  estornado boolean not null default false,  -- alguém pagou o teste por engano e foi estornado
  erro text
);
create index if not exists point_sinais_disp_idx on public.point_sinais (dispositivo_id, criado_em desc);
alter table public.point_sinais enable row level security;
revoke all on public.point_sinais from anon, authenticated;
