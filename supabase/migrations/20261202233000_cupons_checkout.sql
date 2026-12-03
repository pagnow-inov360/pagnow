-- Cupom de desconto no pagamento (caixa e app do cliente).
-- O cupom é cadastrado no Painel › Vendas › Cupons. Cada cupom pode ter um beneficiário (síndico, subsíndico,
-- unidade/casa, colaborador, parceiro): o Painel mostra quanto foi comprado com o cupom dele, para bonificar.
-- O desconto é sempre calculado aqui, no servidor (cupom_calcular), com os preços da loja; o aparelho só manda o código.
-- O valor cobrado no cartão/Pix já sai com o desconto. Compra que fica em R$ 0,00 (cupom de 100%) é gravada
-- por gravar_venda_cupom, sem pagamento e sem NFC-e.
-- Como voltar atrás: desligar os cupons no Painel (ativo = false) já faz o caixa e o app recusarem qualquer código.
-- As colunas novas têm valor padrão 0/nulo e não mudam as vendas antigas.

-- ---------- cupons: quem é bonificado ----------
alter table public.cupons add column if not exists nome text check (nome is null or length(nome) <= 80);
alter table public.cupons add column if not exists beneficiario text check (beneficiario is null or length(beneficiario) <= 120);
alter table public.cupons add column if not exists beneficiario_tipo text check (beneficiario_tipo is null or beneficiario_tipo in ('sindico','subsindico','unidade','colaborador','parceiro','outro'));
alter table public.cupons add column if not exists colaborador_id uuid references public.colaboradores(id);
alter table public.cupons add column if not exists bonus_pct numeric(5,2) check (bonus_pct is null or (bonus_pct >= 0 and bonus_pct <= 100)); -- bonificação do beneficiário: % do que foi comprado com o cupom
alter table public.cupons add column if not exists obs text check (obs is null or length(obs) <= 300);
alter table public.cupons add column if not exists criado_por uuid;
alter table public.cupons add column if not exists atualizado_em timestamptz not null default now();

-- o código do cupom é segredo da loja: o caixa não lê a tabela, quem confere é o servidor
alter policy cupons_tablet on public.cupons using (false);

-- ---------- desconto gravado na venda ----------
alter table public.vendas add column if not exists desconto integer not null default 0 check (desconto >= 0);
alter table public.venda_itens add column if not exists desconto integer not null default 0 check (desconto >= 0);
alter table public.cobrancas_cartao add column if not exists cupom_id uuid references public.cupons(id);
alter table public.cobrancas_cartao add column if not exists desconto integer not null default 0 check (desconto >= 0);
create index if not exists cupom_usos_cupom on public.cupom_usos (cupom_id, usado_em);

-- ---------- tentativas erradas (trava quem tenta adivinhar código) ----------
create table if not exists public.cupom_tentativas (
  id bigserial primary key,
  empresa_id uuid not null,
  quem text not null,
  em timestamptz not null default now()
);
create index if not exists cupom_tentativas_quem on public.cupom_tentativas (quem, em);
alter table public.cupom_tentativas enable row level security;

-- ---------- calcula o desconto de um carrinho ----------
-- p_linhas: [{seq, produto_id, quantidade, preco_unit, custo_unit}] já com preços do servidor.
-- Devolve {cupom_id, codigo, nome, subtotal, desconto, total, linhas (com "desconto" por linha)} ou {erro}.
create or replace function public.cupom_calcular(p_empresa uuid, p_local uuid, p_codigo text, p_linhas jsonb, p_quem text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_cod text := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  c cupons; v_usos int; v_sub bigint := 0; v_eleg bigint := 0; v_desc bigint; v_acum bigint := 0; v_ant bigint := 0; v_cur bigint;
  l jsonb; v_lin bigint; v_ok boolean; v_cat uuid; v_pai uuid; v_out jsonb := '[]'::jsonb; v_d bigint;
begin
  if p_quem is not null and (select count(*) from cupom_tentativas where quem = p_quem and em > now() - interval '15 minutes') >= 8 then
    return jsonb_build_object('erro', 'Muitas tentativas com código errado. Aguarde 15 minutos.');
  end if;
  if length(v_cod) between 4 and 20 then
    select * into c from cupons where empresa_id = p_empresa and codigo = v_cod;
  end if;
  if c.id is null then
    if p_quem is not null then insert into cupom_tentativas (empresa_id, quem) values (p_empresa, p_quem); end if;
    return jsonb_build_object('erro', 'Cupom não encontrado. Confira o código.');
  end if;
  if not c.ativo then return jsonb_build_object('erro', 'Este cupom não está mais ativo.'); end if;
  if c.valido_ate is not null and now() > c.valido_ate then return jsonb_build_object('erro', 'Este cupom venceu.'); end if;
  if c.locais is not null and cardinality(c.locais) > 0 and not (p_local = any(c.locais)) then return jsonb_build_object('erro', 'Este cupom não vale nesta loja.'); end if;
  if c.so_clube then return jsonb_build_object('erro', 'Este cupom é só para clientes do clube.'); end if;
  if c.colaborador_id is not null and not exists (select 1 from colaboradores where id = c.colaborador_id and ativo) then
    return jsonb_build_object('erro', 'Este cupom não está mais ativo.');
  end if;
  if c.limite_total is not null then
    select count(*) into v_usos from cupom_usos where cupom_id = c.id;
    if v_usos >= c.limite_total then return jsonb_build_object('erro', 'Este cupom já foi usado o máximo de vezes.'); end if;
  end if;

  -- subtotal e parte do carrinho onde o cupom vale
  for l in select * from jsonb_array_elements(coalesce(p_linhas, '[]'::jsonb)) loop
    v_lin := round((l->>'quantidade')::numeric * (l->>'preco_unit')::numeric);
    v_sub := v_sub + v_lin;
    v_ok := c.escopo = 'loja';
    if not v_ok and c.escopo = 'produtos' then v_ok := (l->>'produto_id')::uuid = any(coalesce(c.escopo_ids, '{}')); end if;
    if not v_ok and c.escopo = 'categorias' then
      select p.categoria_id, k.pai_id into v_cat, v_pai from produtos p left join categorias k on k.id = p.categoria_id where p.id = (l->>'produto_id')::uuid;
      v_ok := v_cat = any(coalesce(c.escopo_ids, '{}')) or v_pai = any(coalesce(c.escopo_ids, '{}'));
    end if;
    if v_ok then v_eleg := v_eleg + v_lin; end if;
  end loop;
  if v_sub <= 0 then return jsonb_build_object('erro', 'Carrinho vazio'); end if;
  if c.minimo is not null and c.minimo > 0 and v_sub < c.minimo then
    return jsonb_build_object('erro', 'Este cupom vale para compras a partir de R$ ' || replace(to_char(c.minimo / 100.0, 'FM999990.00'), '.', ','));
  end if;
  if v_eleg <= 0 then return jsonb_build_object('erro', 'Este cupom não vale para os produtos do carrinho.'); end if;
  v_desc := case when c.tipo = 'percentual' then round(v_eleg * c.valor / 100.0) else least(c.valor, v_eleg) end;
  if v_desc <= 0 then return jsonb_build_object('erro', 'Este cupom não dá desconto nesta compra.'); end if;

  -- reparte o desconto entre as linhas onde vale, em proporção (a soma bate centavo por centavo)
  for l in select * from jsonb_array_elements(p_linhas) loop
    v_lin := round((l->>'quantidade')::numeric * (l->>'preco_unit')::numeric);
    v_ok := c.escopo = 'loja';
    if not v_ok and c.escopo = 'produtos' then v_ok := (l->>'produto_id')::uuid = any(coalesce(c.escopo_ids, '{}')); end if;
    if not v_ok and c.escopo = 'categorias' then
      select p.categoria_id, k.pai_id into v_cat, v_pai from produtos p left join categorias k on k.id = p.categoria_id where p.id = (l->>'produto_id')::uuid;
      v_ok := v_cat = any(coalesce(c.escopo_ids, '{}')) or v_pai = any(coalesce(c.escopo_ids, '{}'));
    end if;
    v_d := 0;
    if v_ok then
      v_acum := v_acum + v_lin;
      v_cur := round(v_desc * v_acum / v_eleg::numeric);
      v_d := v_cur - v_ant; v_ant := v_cur;
    end if;
    v_out := v_out || jsonb_build_array(l || jsonb_build_object('desconto', v_d));
  end loop;

  return jsonb_build_object('cupom_id', c.id, 'codigo', c.codigo, 'nome', coalesce(c.nome, c.codigo), 'tipo', c.tipo, 'valor', c.valor,
    'subtotal', v_sub, 'desconto', v_desc, 'total', v_sub - v_desc, 'linhas', v_out);
end $$;
revoke all on function public.cupom_calcular(uuid, uuid, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.cupom_calcular(uuid, uuid, text, jsonb, text) to service_role;

-- ---------- compra que fica em R$ 0,00 com o cupom (ex.: 100% do dono ou de colaborador) ----------
-- Sem pagamento e sem NFC-e (não é venda: é retirada/bonificação). Baixa o estoque e registra o uso do cupom.
create or replace function public.gravar_venda_cupom(p_venda uuid, p_empresa uuid, p_local uuid, p_dispositivo uuid, p_cliente_app uuid,
  p_codigo text, p_linhas jsonb, p_iniciada timestamptz default null, p_teste boolean default false, p_contingencia boolean default false, p_quem text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; v vendas; l jsonb; v_custo int; v_agora timestamptz := now();
begin
  select * into v from vendas where id = p_venda;
  if found then
    if v.empresa_id = p_empresa and v.total = 0 and v.status = 'paga' then return jsonb_build_object('ok', true, 'repetida', true, 'total', 0); end if;
    return jsonb_build_object('erro', 'Esta compra já foi registrada.');
  end if;
  r := cupom_calcular(p_empresa, p_local, p_codigo, p_linhas, p_quem);
  if r ? 'erro' then return r; end if;
  if (r->>'total')::int <> 0 then return jsonb_build_object('erro', 'Ainda há valor a pagar. Escolha a forma de pagamento.', 'total', (r->>'total')::int); end if;

  insert into vendas (id, empresa_id, local_id, dispositivo_id, iniciada_em, finalizada_em, status, total, desconto, origem, teste, cliente_app_id, contingencia, observacao)
  values (p_venda, p_empresa, p_local, p_dispositivo, coalesce(p_iniciada, v_agora), v_agora, 'paga', 0, (r->>'desconto')::int,
          case when p_cliente_app is not null then 'app_cliente' else 'telefone' end, coalesce(p_teste, false), p_cliente_app, coalesce(p_contingencia, false),
          'Cupom ' || (r->>'codigo') || ': compra sem pagamento');
  for l in select * from jsonb_array_elements(r->'linhas') loop
    select custo into v_custo from produtos where id = (l->>'produto_id')::uuid and empresa_id = p_empresa;
    v_custo := coalesce(v_custo, (l->>'custo_unit')::int, 0);
    insert into venda_itens (venda_id, empresa_id, seq, produto_id, quantidade, preco_unit, custo_unit, desconto)
    values (p_venda, p_empresa, (l->>'seq')::int, (l->>'produto_id')::uuid, (l->>'quantidade')::numeric, (l->>'preco_unit')::int, v_custo, coalesce((l->>'desconto')::int, 0));
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id)
    values (p_empresa, p_local, (l->>'produto_id')::uuid, 'venda', -((l->>'quantidade')::numeric), v_custo, p_venda, null);
  end loop;
  insert into cupom_usos (empresa_id, cupom_id, venda_id, cliente_id, valor) values (p_empresa, (r->>'cupom_id')::uuid, p_venda, null, (r->>'desconto')::int) on conflict do nothing;
  insert into venda_descontos (empresa_id, venda_id, cupom_id, valor) values (p_empresa, p_venda, (r->>'cupom_id')::uuid, (r->>'desconto')::int);
  return jsonb_build_object('ok', true, 'total', 0, 'desconto', (r->>'desconto')::int, 'subtotal', (r->>'subtotal')::int);
end $$;
revoke all on function public.gravar_venda_cupom(uuid, uuid, uuid, uuid, uuid, text, jsonb, timestamptz, boolean, boolean, text) from public, anon, authenticated;
grant execute on function public.gravar_venda_cupom(uuid, uuid, uuid, uuid, uuid, text, jsonb, timestamptz, boolean, boolean, text) to service_role;

-- ---------- venda paga no cartão/Pix: grava também o desconto do cupom ----------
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
          case when c.cliente_app_id is not null then 'app_cliente' else 'telefone' end, p_teste, c.cliente_app_id, c.contingencia);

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

-- ---------- NFC-e: compra em R$ 0,00 (cupom de 100%) não gera nota ----------
create or replace function public.nfce_ao_mudar_venda()
returns trigger language plpgsql security definer set search_path = public as $function$
declare f fiscal_nfce;
begin
  -- nada aqui pode travar a venda: qualquer erro da nota é engolido e a venda segue gravada
  begin
  select * into f from fiscal_nfce where empresa_id = new.empresa_id;
  if new.status = 'paga' and (tg_op = 'INSERT' or old.status is distinct from 'paga') then
    -- venda de teste (pagamento simulado) só gera nota em homologação, nunca em produção
    -- compra zerada por cupom (sem pagamento) não é venda: sem nota
    if f.ativo and coalesce(new.total, 0) > 0 and (not coalesce(new.teste, false) or f.ambiente = 'homologacao') then
      insert into nfce (venda_id, empresa_id, status, ambiente, tentativas)
      values (new.id, new.empresa_id, 'fila', f.ambiente, 0) on conflict (venda_id) do nothing;
      perform nfce_chamar('emitir', new.id);
    end if;
  elsif new.status = 'cancelada' and tg_op = 'UPDATE' and old.status = 'paga' then
    if exists (select 1 from nfce where venda_id = new.id and status = 'autorizada') then
      perform nfce_chamar('cancelar', new.id);
    elsif exists (select 1 from nfce where venda_id = new.id and status in ('fila', 'rejeitada')) then
      -- ainda não autorizada: tira da fila
      update nfce set status = 'cancelada', ultimo_erro = 'Venda cancelada antes da autorização', atualizado_em = now()
      where venda_id = new.id and status in ('fila', 'rejeitada');
    end if;
  end if;
  exception when others then
    raise warning 'nfce: % (venda %)', sqlerrm, new.id;
  end;
  return new;
end $function$;

-- ---------- Painel: quanto cada cupom vendeu (para bonificar o beneficiário) ----------
create or replace function public.cupons_resumo(p_desde timestamptz default null, p_ate timestamptz default null)
returns table (cupom_id uuid, usos bigint, desconto bigint, vendido bigint, ultimo timestamptz)
language sql stable security definer set search_path = public as $$
  select u.cupom_id, count(*), sum(u.valor)::bigint, sum(v.total)::bigint, max(u.usado_em)
  from cupom_usos u join vendas v on v.id = u.venda_id
  where u.empresa_id in (select empresa_id from membros where user_id = auth.uid() and ativo and papel in ('dono','gerente'))
    and v.status = 'paga' and (p_desde is null or u.usado_em >= p_desde) and (p_ate is null or u.usado_em < p_ate)
  group by u.cupom_id
$$;
revoke all on function public.cupons_resumo(timestamptz, timestamptz) from public, anon;
grant execute on function public.cupons_resumo(timestamptz, timestamptz) to authenticated;
