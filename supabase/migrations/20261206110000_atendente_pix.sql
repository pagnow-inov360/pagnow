-- Atendente externo (INOV Chat / WhatsApp) ligado ao PagNow: consulta produtos e cobra por Pix.
-- - Cada empresa cria no Painel (App do cliente › Atendente › WhatsApp) uma chave própria do atendente.
--   A chave aparece uma vez só; aqui fica só o hash. Desligar a chave corta o atendente na hora.
-- - O atendente consulta produtos (preço, se tem na loja) e gera um Pix com os itens que o cliente consumiu.
--   O preço sai sempre do servidor (função cartao), nunca do atendente.
-- - Quando o Mercado Pago confirma o Pix, a venda entra como venda normal da loja (origem 'atendente'):
--   baixa no estoque e NFC-e pelo mesmo caminho das outras vendas.
-- Como voltar atrás: desligar as chaves no Painel. As colunas novas são opcionais e não mudam vendas antigas.

-- ---------- chaves do atendente ----------
create table if not exists public.atendente_chaves (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id),
  nome text not null check (length(nome) between 1 and 60),
  token_hash text not null unique,
  fim text not null,                       -- últimos 4 caracteres, para reconhecer a chave na tela
  cobrar boolean not null default true,    -- false = só consulta produtos, não gera Pix
  lojas uuid[],                            -- lojas que o atendente atende (nulo = todas as lojas ativas)
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  criado_por uuid,
  ultimo_uso_em timestamptz,
  desligada_em timestamptz
);
create index if not exists atendente_chaves_empresa on public.atendente_chaves (empresa_id);
alter table public.atendente_chaves enable row level security;
drop policy if exists atendente_chaves_ler on public.atendente_chaves;
create policy atendente_chaves_ler on public.atendente_chaves for select using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));

-- cria uma chave (só o dono). Devolve a chave inteira uma única vez.
create or replace function public.atendente_chave_criar(p_empresa uuid, p_nome text, p_cobrar boolean default true, p_lojas uuid[] default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_tok text; v_id uuid;
begin
  if not app_eh_membro(p_empresa, '{dono}') then raise exception 'só o dono pode criar a chave do atendente'; end if;
  if (select count(*) from atendente_chaves where empresa_id = p_empresa and ativo) >= 5 then raise exception 'limite de 5 chaves ativas: desligue uma antes'; end if;
  v_tok := 'pna_' || encode(gen_random_bytes(24), 'hex');
  if p_lojas is not null and exists (select 1 from unnest(p_lojas) x where not exists (select 1 from locais l where l.id = x and l.empresa_id = p_empresa and l.tipo = 'loja')) then raise exception 'loja inválida'; end if;
  insert into atendente_chaves (empresa_id, nome, token_hash, fim, cobrar, lojas, criado_por)
  values (p_empresa, left(coalesce(nullif(trim(p_nome), ''), 'Atendente'), 60), encode(digest(v_tok, 'sha256'), 'hex'), right(v_tok, 4), coalesce(p_cobrar, true), p_lojas, auth.uid())
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'chave', v_tok);
end $$;
revoke all on function public.atendente_chave_criar(uuid, text, boolean, uuid[]) from public, anon;
grant execute on function public.atendente_chave_criar(uuid, text, boolean, uuid[]) to authenticated;

-- liga/desliga a cobrança ou desliga a chave de vez (só o dono)
create or replace function public.atendente_chave_mudar(p_id uuid, p_cobrar boolean default null, p_desligar boolean default false, p_lojas uuid[] default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_emp uuid;
begin
  select empresa_id into v_emp from atendente_chaves where id = p_id;
  if v_emp is null or not app_eh_membro(v_emp, '{dono}') then raise exception 'sem permissão'; end if;
  if p_lojas is not null and exists (select 1 from unnest(p_lojas) x where not exists (select 1 from locais l where l.id = x and l.empresa_id = v_emp and l.tipo = 'loja')) then raise exception 'loja inválida'; end if;
  update atendente_chaves set
    cobrar = coalesce(p_cobrar, cobrar),
    lojas = coalesce(p_lojas, lojas),
    ativo = case when p_desligar then false else ativo end,
    desligada_em = case when p_desligar and ativo then now() else desligada_em end
  where id = p_id;
end $$;
revoke all on function public.atendente_chave_mudar(uuid, boolean, boolean, uuid[]) from public, anon;
grant execute on function public.atendente_chave_mudar(uuid, boolean, boolean, uuid[]) to authenticated;

-- ---------- cobrança Pix feita pelo atendente ----------
alter table public.cobrancas_cartao add column if not exists atendente_chave_id uuid references public.atendente_chaves(id);
alter table public.cobrancas_cartao add column if not exists atendente_contato text check (atendente_contato is null or length(atendente_contato) <= 40);
alter table public.cobrancas_cartao add column if not exists pix_qr text check (pix_qr is null or length(pix_qr) <= 2000);
alter table public.cobrancas_cartao add column if not exists pix_qr_img text check (pix_qr_img is null or length(pix_qr_img) <= 200000);
alter table public.cobrancas_cartao drop constraint if exists cobrancas_cartao_quem_check;
alter table public.cobrancas_cartao add constraint cobrancas_cartao_quem_check check (dispositivo_id is not null or cliente_app_id is not null or atendente_chave_id is not null);
-- um Pix aberto por contato do WhatsApp (o anterior é encerrado antes de gerar outro)
create unique index if not exists cobrancas_cartao_uma_aberta_por_contato on public.cobrancas_cartao (atendente_chave_id, atendente_contato)
  where atendente_chave_id is not null and atendente_contato is not null and status in ('criando','aguardando','na_maquininha','verificar');
create index if not exists cobrancas_cartao_atendente_idx on public.cobrancas_cartao (atendente_chave_id, criado_em desc) where atendente_chave_id is not null;

-- ---------- venda com origem 'atendente' ----------
alter table public.vendas drop constraint if exists vendas_origem_check;
alter table public.vendas add constraint vendas_origem_check check (origem in ('tablet','telefone','avulsa','app_cliente','pendente_app','importada_sac','atendente'));

-- mesma função de antes; só muda a origem quando a cobrança veio do atendente
create or replace function public.gravar_venda_cartao(p_cobranca uuid, p_teste boolean default false)
returns text language plpgsql security definer set search_path = public as $function$
declare c cobrancas_cartao; v vendas; it jsonb; v_custo int; v_agora timestamptz := now();
begin
  select * into c from cobrancas_cartao where id = p_cobranca for update;
  if not found then return 'nao_encontrada'; end if;
  if c.status <> 'aprovado' then return 'nao_aprovada'; end if;
  if c.venda_gravada then return 'ja_gravada'; end if;

  select * into v from vendas where id = c.venda_id for update;
  if found then
    if c.cliente_app_id is not null and v.origem = 'pendente_app' and v.status = 'aberta' and v.cliente_app_id = c.cliente_app_id and v.total = c.valor then
      update vendas set status = 'paga', finalizada_em = v_agora, teste = p_teste, contingencia = c.contingencia where id = v.id;
      insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id)
      select v.empresa_id, v.local_id, produto_id, 'venda', -quantidade, custo_unit, v.id, null from venda_itens where venda_id = v.id;
      insert into pagamentos (venda_id, empresa_id, forma, valor, status, nsu, autorizacao, bandeira)
      values (v.id, c.empresa_id, c.forma::forma_pagamento, c.valor, 'aprovado', coalesce(c.nsu, c.mp_payment_id), c.autorizacao, c.bandeira);
      update cobrancas_cartao set venda_gravada = true, erro = null, atualizado_em = v_agora where id = c.id;
      return 'gravada';
    end if;
    if exists (select 1 from pagamentos where venda_id = c.venda_id and status = 'aprovado' and nsu = coalesce(c.nsu, c.mp_payment_id)) then
      update cobrancas_cartao set venda_gravada = true, erro = null, atualizado_em = v_agora where id = c.id;
      return 'ja_existia';
    end if;
    update cobrancas_cartao set venda_gravada = true, status_detail = 'pagamento_em_dobro',
      erro = 'Compra já paga por outro meio: estornar este pagamento no Mercado Pago', atualizado_em = v_agora where id = c.id;
    return 'duplicada';
  end if;

  insert into vendas (id, empresa_id, local_id, dispositivo_id, iniciada_em, finalizada_em, status, total, desconto, origem, teste, cliente_app_id, contingencia)
  values (c.venda_id, c.empresa_id, c.local_id, c.dispositivo_id, coalesce(c.iniciada_em, v_agora), v_agora, 'paga', c.valor, coalesce(c.desconto, 0),
          case when c.cliente_app_id is not null then 'app_cliente' when c.atendente_chave_id is not null then 'atendente' else 'telefone' end, p_teste, c.cliente_app_id, c.contingencia);

  for it in select * from jsonb_array_elements(c.itens) loop
    select custo into v_custo from produtos where id = (it->>'produto_id')::uuid and empresa_id = c.empresa_id;
    v_custo := coalesce(v_custo, (it->>'custo_unit')::int, 0);
    insert into venda_itens (venda_id, empresa_id, seq, produto_id, quantidade, preco_unit, custo_unit, desconto)
    values (c.venda_id, c.empresa_id, (it->>'seq')::int, (it->>'produto_id')::uuid, (it->>'quantidade')::numeric, (it->>'preco_unit')::int, v_custo, coalesce((it->>'desconto')::int, 0));
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id)
    values (c.empresa_id, c.local_id, (it->>'produto_id')::uuid, 'venda', -((it->>'quantidade')::numeric), v_custo, c.venda_id, null);
  end loop;

  insert into pagamentos (venda_id, empresa_id, forma, valor, status, nsu, autorizacao, bandeira)
  values (c.venda_id, c.empresa_id, c.forma::forma_pagamento, c.valor, 'aprovado', coalesce(c.nsu, c.mp_payment_id), c.autorizacao, c.bandeira);

  if c.cupom_id is not null and coalesce(c.desconto, 0) > 0 then
    insert into cupom_usos (empresa_id, cupom_id, venda_id, cliente_id, valor) values (c.empresa_id, c.cupom_id, c.venda_id, null, c.desconto) on conflict do nothing;
    insert into venda_descontos (empresa_id, venda_id, cupom_id, valor) values (c.empresa_id, c.venda_id, c.cupom_id, c.desconto);
  end if;

  update cobrancas_cartao set venda_gravada = true, erro = null, atualizado_em = v_agora where id = c.id;
  return 'gravada';
end $function$;
