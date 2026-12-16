-- Promoções (Painel › Promoções): De/Por, % de desconto, A partir de N, Leve N pague M, Kit/Combo e Perto de vencer.
-- A tabela promocoes já existia vazia (esquema inicial). Aqui:
--  1. tipo novo 'vencer' (Perto de vencer) e coluna atualizado_em;
--  2. venda_itens.promocao_id: qual promoção deu o desconto da linha (o desconto já ia em venda_itens.desconto e na NFC-e como vDesc);
--  3. promocoes_loja(local): promoções valendo na loja, com categorias e "perto de vencer" já virados em lista de produtos;
--  4. cupom_calcular passa a somar por cima do desconto da promoção (o cupom vale sobre o preço já promocional);
--  5. gravar_venda_cartao e gravar_venda_cupom gravam a promoção de cada linha, o desconto total e venda_descontos por promoção;
--  6. promocoes_resumo: vendas, desconto e valor vendido por promoção para o Painel.
-- Desfazer: sem promoção cadastrada nada muda nas vendas. Para voltar atrás de vez, desative as promoções no Painel
-- (ou: update promocoes set ativa = false;) e restaure cupom_calcular / gravar_venda_cartao / gravar_venda_cupom
-- da migração 20261206110000_atendente_pix.sql e 20261202233000_cupons_checkout.sql.

alter type public.tipo_promocao add value if not exists 'vencer';
alter table public.promocoes add column if not exists atualizado_em timestamptz not null default now();
alter table public.venda_itens add column if not exists promocao_id uuid references public.promocoes(id) on delete set null;
create index if not exists venda_itens_promocao_idx on public.venda_itens (promocao_id) where promocao_id is not null;
create index if not exists promocoes_empresa_idx on public.promocoes (empresa_id, ativa);

-- promoções que podem valer na loja agora ou mais tarde hoje (dia e horário a função de conta confere)
create or replace function public.promocoes_loja(p_local uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_emp uuid; v_fuso text; v_hoje date; v_out jsonb;
begin
  select empresa_id into v_emp from locais where id = p_local;
  if v_emp is null then return jsonb_build_object('fuso', null, 'promocoes', '[]'::jsonb); end if;
  if auth.uid() is not null and not app_eh_membro(v_emp) then return jsonb_build_object('fuso', null, 'promocoes', '[]'::jsonb); end if;
  v_fuso := fuso_de(v_emp, p_local);
  v_hoje := (now() at time zone v_fuso)::date;
  select coalesce(jsonb_agg(x order by x->>'nome'), '[]'::jsonb) into v_out from (
    select jsonb_build_object(
      'id', p.id, 'nome', p.nome, 'tipo', p.tipo::text, 'regra', p.regra,
      'todos', p.tipo::text <> 'vencer' and p.tipo::text <> 'combo' and p.escopo = 'loja',
      'ids', case
        when p.tipo::text = 'combo' then '[]'::jsonb
        when p.tipo::text = 'vencer' then coalesce((
          select jsonb_agg(distinct v.produto_id) from produto_validades v
          left join movimentacoes m on m.id = v.movimentacao_id
          where v.local_id = p_local and v.resolvido_em is null and m.desfeita_em is null
            and v.validade >= v_hoje and v.validade <= v_hoje + greatest(1, least(60, coalesce((p.regra->>'dias')::int, 7)))), '[]'::jsonb)
        when p.escopo = 'produtos' then to_jsonb(p.escopo_ids)
        when p.escopo = 'categorias' then coalesce((
          select jsonb_agg(pr.id) from produtos pr left join categorias k on k.id = pr.categoria_id
          where pr.empresa_id = v_emp and pr.ativo and (pr.categoria_id = any(p.escopo_ids) or k.pai_id = any(p.escopo_ids))), '[]'::jsonb)
        else '[]'::jsonb end,
      'dias', p.dias, 'hora_inicio', p.hora_inicio, 'hora_fim', p.hora_fim, 'inicio', p.inicio, 'fim', p.fim,
      'limite_por_venda', p.limite_por_venda, 'destaque', p.no_carrossel) x
    from promocoes p
    where p.empresa_id = v_emp and p.ativa and (p.fim is null or p.fim > now()) and p.inicio <= now() + interval '1 day'
      and (p.locais is null or cardinality(p.locais) = 0 or p_local = any(p.locais))
  ) s;
  return jsonb_build_object('fuso', v_fuso, 'promocoes', v_out);
end $$;
revoke all on function public.promocoes_loja(uuid) from public, anon;
grant execute on function public.promocoes_loja(uuid) to authenticated, service_role;

-- cupom sobre o preço já com promoção: a linha vale quantidade × preço − desconto da promoção;
-- o desconto do cupom soma ao da promoção em cada linha. subtotal/desconto/total do retorno são só do cupom.
create or replace function public.cupom_calcular(p_empresa uuid, p_local uuid, p_codigo text, p_linhas jsonb, p_quem text default null)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_cod text := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  c cupons; v_usos int; v_sub bigint := 0; v_eleg bigint := 0; v_desc bigint; v_acum bigint := 0; v_ant bigint := 0; v_cur bigint;
  l jsonb; v_lin bigint; v_ok boolean; v_cat uuid; v_pai uuid; v_out jsonb := '[]'::jsonb; v_d bigint; v_pr bigint;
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
  for l in select * from jsonb_array_elements(coalesce(p_linhas, '[]'::jsonb)) loop
    v_lin := greatest(0, round((l->>'quantidade')::numeric * (l->>'preco_unit')::numeric) - coalesce((l->>'desconto')::bigint, 0));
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
  for l in select * from jsonb_array_elements(p_linhas) loop
    v_pr := coalesce((l->>'desconto')::bigint, 0);
    v_lin := greatest(0, round((l->>'quantidade')::numeric * (l->>'preco_unit')::numeric) - v_pr);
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
    v_out := v_out || jsonb_build_array(l || jsonb_build_object('desconto', v_pr + v_d));
  end loop;
  return jsonb_build_object('cupom_id', c.id, 'codigo', c.codigo, 'nome', coalesce(c.nome, c.codigo), 'tipo', c.tipo, 'valor', c.valor,
    'subtotal', v_sub, 'desconto', v_desc, 'total', v_sub - v_desc, 'linhas', v_out);
end $function$;

-- grava a venda paga no cartão/Pix: agora com a promoção de cada linha
create or replace function public.gravar_venda_cartao(p_cobranca uuid, p_teste boolean default false)
 returns text language plpgsql security definer set search_path to 'public' as $function$
declare c cobrancas_cartao; v vendas; it jsonb; v_custo int; v_agora timestamptz := now(); v_desc int;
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

  select coalesce(sum(coalesce((x->>'desconto')::int, 0)), 0) into v_desc from jsonb_array_elements(c.itens) x;
  insert into vendas (id, empresa_id, local_id, dispositivo_id, iniciada_em, finalizada_em, status, total, desconto, origem, teste, cliente_app_id, contingencia)
  values (c.venda_id, c.empresa_id, c.local_id, c.dispositivo_id, coalesce(c.iniciada_em, v_agora), v_agora, 'paga', c.valor, greatest(v_desc, coalesce(c.desconto, 0)),
          case when c.cliente_app_id is not null then 'app_cliente' when c.atendente_chave_id is not null then 'atendente' else 'telefone' end, p_teste, c.cliente_app_id, c.contingencia);

  for it in select * from jsonb_array_elements(c.itens) loop
    select custo into v_custo from produtos where id = (it->>'produto_id')::uuid and empresa_id = c.empresa_id;
    v_custo := coalesce(v_custo, (it->>'custo_unit')::int, 0);
    insert into venda_itens (venda_id, empresa_id, seq, produto_id, quantidade, preco_unit, custo_unit, desconto, promocao_id)
    values (c.venda_id, c.empresa_id, (it->>'seq')::int, (it->>'produto_id')::uuid, (it->>'quantidade')::numeric, (it->>'preco_unit')::int, v_custo, coalesce((it->>'desconto')::int, 0),
            (select id from promocoes where id = nullif(it->>'promocao_id', '')::uuid and empresa_id = c.empresa_id));
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id)
    values (c.empresa_id, c.local_id, (it->>'produto_id')::uuid, 'venda', -((it->>'quantidade')::numeric), v_custo, c.venda_id, null);
  end loop;

  insert into pagamentos (venda_id, empresa_id, forma, valor, status, nsu, autorizacao, bandeira)
  values (c.venda_id, c.empresa_id, c.forma::forma_pagamento, c.valor, 'aprovado', coalesce(c.nsu, c.mp_payment_id), c.autorizacao, c.bandeira);

  if c.cupom_id is not null and coalesce(c.desconto, 0) > 0 then
    insert into cupom_usos (empresa_id, cupom_id, venda_id, cliente_id, valor) values (c.empresa_id, c.cupom_id, c.venda_id, null, c.desconto) on conflict do nothing;
    insert into venda_descontos (empresa_id, venda_id, cupom_id, valor) values (c.empresa_id, c.venda_id, c.cupom_id, c.desconto);
  end if;
  perform promocoes_registrar(c.venda_id, c.empresa_id, c.itens);

  update cobrancas_cartao set venda_gravada = true, erro = null, atualizado_em = v_agora where id = c.id;
  return 'gravada';
end $function$;

-- desconto de promoção por venda (venda_descontos.promocao_id), a partir do desconto_promo de cada linha
create or replace function public.promocoes_registrar(p_venda uuid, p_empresa uuid, p_linhas jsonb)
returns void language sql security definer set search_path to 'public' as $$
  insert into venda_descontos (empresa_id, venda_id, promocao_id, valor)
  select p_empresa, p_venda, pr.id, sum(coalesce((x->>'desconto_promo')::int, 0))::int
  from jsonb_array_elements(coalesce(p_linhas, '[]'::jsonb)) x
  join promocoes pr on pr.id = nullif(x->>'promocao_id', '')::uuid and pr.empresa_id = p_empresa
  group by pr.id having sum(coalesce((x->>'desconto_promo')::int, 0)) > 0
$$;
revoke all on function public.promocoes_registrar(uuid, uuid, jsonb) from public, anon, authenticated;

create or replace function public.gravar_venda_cupom(p_venda uuid, p_empresa uuid, p_local uuid, p_dispositivo uuid, p_cliente_app uuid, p_codigo text, p_linhas jsonb, p_iniciada timestamptz default null, p_teste boolean default false, p_contingencia boolean default false, p_quem text default null)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare r jsonb; v vendas; l jsonb; v_custo int; v_agora timestamptz := now(); v_desc int;
begin
  select * into v from vendas where id = p_venda;
  if found then
    if v.empresa_id = p_empresa and v.total = 0 and v.status = 'paga' then return jsonb_build_object('ok', true, 'repetida', true, 'total', 0); end if;
    return jsonb_build_object('erro', 'Esta compra já foi registrada.');
  end if;
  r := cupom_calcular(p_empresa, p_local, p_codigo, p_linhas, p_quem);
  if r ? 'erro' then return r; end if;
  if (r->>'total')::int <> 0 then return jsonb_build_object('erro', 'Ainda há valor a pagar. Escolha a forma de pagamento.', 'total', (r->>'total')::int); end if;
  select coalesce(sum(coalesce((x->>'desconto')::int, 0)), 0) into v_desc from jsonb_array_elements(r->'linhas') x;
  insert into vendas (id, empresa_id, local_id, dispositivo_id, iniciada_em, finalizada_em, status, total, desconto, origem, teste, cliente_app_id, contingencia, observacao)
  values (p_venda, p_empresa, p_local, p_dispositivo, coalesce(p_iniciada, v_agora), v_agora, 'paga', 0, greatest(v_desc, (r->>'desconto')::int),
          case when p_cliente_app is not null then 'app_cliente' else 'telefone' end, coalesce(p_teste, false), p_cliente_app, coalesce(p_contingencia, false),
          'Cupom ' || (r->>'codigo') || ': compra sem pagamento');
  for l in select * from jsonb_array_elements(r->'linhas') loop
    select custo into v_custo from produtos where id = (l->>'produto_id')::uuid and empresa_id = p_empresa;
    v_custo := coalesce(v_custo, (l->>'custo_unit')::int, 0);
    insert into venda_itens (venda_id, empresa_id, seq, produto_id, quantidade, preco_unit, custo_unit, desconto, promocao_id)
    values (p_venda, p_empresa, (l->>'seq')::int, (l->>'produto_id')::uuid, (l->>'quantidade')::numeric, (l->>'preco_unit')::int, v_custo, coalesce((l->>'desconto')::int, 0),
            (select id from promocoes where id = nullif(l->>'promocao_id', '')::uuid and empresa_id = p_empresa));
    insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id)
    values (p_empresa, p_local, (l->>'produto_id')::uuid, 'venda', -((l->>'quantidade')::numeric), v_custo, p_venda, null);
  end loop;
  insert into cupom_usos (empresa_id, cupom_id, venda_id, cliente_id, valor) values (p_empresa, (r->>'cupom_id')::uuid, p_venda, null, (r->>'desconto')::int) on conflict do nothing;
  insert into venda_descontos (empresa_id, venda_id, cupom_id, valor) values (p_empresa, p_venda, (r->>'cupom_id')::uuid, (r->>'desconto')::int);
  perform promocoes_registrar(p_venda, p_empresa, r->'linhas');
  return jsonb_build_object('ok', true, 'total', 0, 'desconto', (r->>'desconto')::int, 'subtotal', (r->>'subtotal')::int);
end $function$;

-- Painel: resultado de cada promoção (vendas pagas, sem as de teste)
create or replace function public.promocoes_resumo(p_desde timestamptz default null)
returns table (promocao_id uuid, vendas bigint, unidades numeric, desconto bigint, vendido bigint, ultimo timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select i.promocao_id, count(distinct i.venda_id), sum(i.quantidade), sum(i.desconto)::bigint,
         sum(round(i.quantidade * i.preco_unit) - i.desconto)::bigint, max(v.finalizada_em)
  from venda_itens i join vendas v on v.id = i.venda_id
  join promocoes p on p.id = i.promocao_id
  where v.status = 'paga' and not v.teste and app_eh_membro(p.empresa_id)
    and (p_desde is null or v.finalizada_em >= p_desde)
  group by i.promocao_id
$$;
revoke all on function public.promocoes_resumo(timestamptz) from public, anon;
grant execute on function public.promocoes_resumo(timestamptz) to authenticated;

-- caixas e app atualizam a lista na hora quando uma promoção muda (mesmo aviso do estoque: loja_estoque_versao + Realtime)
-- e quando um lote de vencimento é resolvido (Vendido/Retirado tira o produto da promoção Perto de vencer)
create or replace function public.promocao_avisa_lojas(p_empresa uuid, p_locais uuid[])
returns void language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  for r in select id from locais where empresa_id = p_empresa and ativo and tipo <> 'cd'
             and (p_locais is null or cardinality(p_locais) = 0 or id = any(p_locais)) loop
    insert into loja_estoque_versao(local_id, em) values (r.id, now()) on conflict (local_id) do update set em = excluded.em;
    begin
      perform realtime.send(jsonb_build_object('m', 1), 'estoque', 'pn-loja-' || r.id::text, false);
    exception when others then null;
    end;
  end loop;
end $$;
revoke all on function public.promocao_avisa_lojas(uuid, uuid[]) from public, anon, authenticated;

create or replace function public.promocoes_avisa_caixa() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  -- antes e depois: a promoção pode ter saído de uma loja
  if tg_op <> 'INSERT' then perform promocao_avisa_lojas(old.empresa_id, case when old.locais is null or cardinality(old.locais) = 0 then null else old.locais end); end if;
  if tg_op <> 'DELETE' then perform promocao_avisa_lojas(new.empresa_id, case when new.locais is null or cardinality(new.locais) = 0 then null else new.locais end); end if;
  return null;
end $$;
revoke all on function public.promocoes_avisa_caixa() from public, anon, authenticated;
drop trigger if exists trg_promocoes_avisa_caixa on public.promocoes;
create trigger trg_promocoes_avisa_caixa after insert or update or delete on public.promocoes
  for each row execute function public.promocoes_avisa_caixa();

create or replace function public.validade_avisa_caixa() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from promocoes where empresa_id = new.empresa_id and ativa and tipo::text = 'vencer') then
    perform promocao_avisa_lojas(new.empresa_id, array[new.local_id]);
  end if;
  return null;
end $$;
revoke all on function public.validade_avisa_caixa() from public, anon, authenticated;
drop trigger if exists trg_validade_avisa_caixa on public.produto_validades;
create trigger trg_validade_avisa_caixa after update of resolvido_em on public.produto_validades
  for each row when (old.resolvido_em is distinct from new.resolvido_em) execute function public.validade_avisa_caixa();
