-- Testes grátis: o que cada cadastro fez no sistema, quando mexeu pela última vez e em que etapa da trilha está.
-- A regra da trilha fica só aqui (teste_trilha): o painel do PagNow e o suporte leem a mesma.
-- Uma função nova, um campo novo ("trilha") em equipe_testes e um índice. Nenhum dado é alterado.
-- Não conta o que o próprio cadastro cria sozinho (teste_semear roda antes de gravar teste_cadastros):
-- produtos com data anterior ao cadastro e vendas marcadas "Venda de demonstração".
-- Só quantidades e datas: o faturamento é do cliente e não aparece para a equipe.
-- Voltar atrás: rollback/20261226220000_testes_uso_desfazer.sql

create index if not exists auditoria_empresa_data on public.auditoria (empresa_id, criado_em desc);

-- Devolve null se a empresa não veio do teste grátis. Senão:
-- { modo, licenca, teste_ate, etapas: [{ chave, nome, falta, ajuda, feita, em, pulada }], atual: a etapa que falta fazer agora (ou null),
--   ultima: { em, oque }, acesso_em, dias (sem mexer nem abrir o Painel), parado (3 dias ou mais), so_conta, uso: quantidades }
create or replace function public.teste_trilha(p_empresa uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t record; u jsonb; v_demo boolean; v_etapas jsonb; v_ultima jsonb; v_dias int;
begin
  select c.criado_em, c.modo, e.licenca, e.teste_ate, coalesce(e.fuso, 'America/Sao_Paulo') as fuso into t
    from public.teste_cadastros c join public.empresas e on e.id = c.empresa_id
   where c.empresa_id = p_empresa order by c.criado_em desc limit 1;
  if not found then return null; end if;
  v_demo := t.modo = 'simulado';

  select jsonb_build_object(
    'painel_em', l.primeiro, 'acesso_em', l.ultimo,
    'caixas', d.n, 'caixa_em', d.primeiro, 'caixa_ultimo', d.ultimo, 'caixa_sinal', d.sinal,
    'simuladas', v.simuladas, 'simulada_em', v.simulada_em, 'simulada_ultima', v.simulada_ultima,
    'reais', v.reais, 'real_em', v.real_em, 'real_ultima', v.real_ultima,
    'produtos', p.n, 'produto_em', p.primeiro, 'produto_ultimo', p.ultimo, 'produtos_nomes', p.nomes,
    'editados', a.editados, 'editado_em', a.editado_em, 'editado_ultimo', a.editado_ultimo,
    'estoque', a.estoque, 'estoque_em', a.estoque_em, 'estoque_ultimo', a.estoque_ultimo,
    'outros_ultimo', a.outros_ultimo,
    'pagamento', i.em is not null or d.maquininha, 'pagamento_em', i.em) into u
  from (select 1) base
      left join lateral (   -- login: a sessão se renova enquanto o Painel está aberto na tela
        select min(least(u.last_sign_in_at, s.criada)) as primeiro, max(greatest(u.last_sign_in_at, s.vista)) as ultimo
        from public.membros m join auth.users u on u.id = m.user_id
        left join lateral (select min(z.created_at) as criada, max(z.updated_at) as vista from auth.sessions z where z.user_id = u.id) s on true
        where m.empresa_id = p_empresa) l on true
      left join lateral (
        select count(*) as n, min(s.ativado_em) as primeiro, max(s.ativado_em) as ultimo, max(s.ultimo_sinal) as sinal,
          coalesce(bool_or(coalesce(s.mp_terminal_id, s.stone_serial, s.connecttef_smartpos) is not null), false) as maquininha
        from public.dispositivos s where s.empresa_id = p_empresa and s.ativado_em is not null) d on true
      left join lateral (
        select count(*) filter (where q.simulada) as simuladas, min(q.em) filter (where q.simulada) as simulada_em, max(q.em) filter (where q.simulada) as simulada_ultima,
               count(*) filter (where not q.simulada) as reais, min(q.em) filter (where not q.simulada) as real_em, max(q.em) filter (where not q.simulada) as real_ultima
        from (select coalesce(w.teste, false) as simulada, coalesce(w.finalizada_em, w.iniciada_em) as em
                from public.vendas w
               where w.empresa_id = p_empresa and w.status = 'paga' and w.observacao is distinct from 'Venda de demonstração'
                 and coalesce(w.origem, '') not like 'importada%') q) v on true
      left join lateral (
        select count(*) as n, min(r.criado_em) as primeiro, max(r.criado_em) as ultimo,
          to_jsonb((array_agg(r.nome order by r.criado_em desc))[1:6]) as nomes
        from public.produtos r where r.empresa_id = p_empresa and r.criado_em > t.criado_em) p on true
      left join lateral (   -- só o que alguém da empresa fez: mudança de licença feita pela equipe não conta
        select count(distinct coalesce(g.registro, g.anterior) ->> case g.tabela when 'produtos' then 'id' else 'produto_id' end) filter (where g.tabela in ('produtos', 'precos_local') and g.operacao = 'UPDATE') as editados,
               min(g.criado_em) filter (where g.tabela in ('produtos', 'precos_local') and g.operacao = 'UPDATE') as editado_em,
               max(g.criado_em) filter (where g.tabela in ('produtos', 'precos_local') and g.operacao = 'UPDATE') as editado_ultimo,
               count(distinct g.registro ->> 'produto_id') filter (where g.tabela = 'estoque_mov') as estoque,
               min(g.criado_em) filter (where g.tabela = 'estoque_mov') as estoque_em,
               max(g.criado_em) filter (where g.tabela = 'estoque_mov') as estoque_ultimo,
               max(g.criado_em) filter (where g.tabela <> 'estoque_mov' and (g.tabela not in ('produtos', 'precos_local') or g.operacao <> 'UPDATE')) as outros_ultimo
        from public.auditoria g
        where g.empresa_id = p_empresa and g.criado_em > t.criado_em
          and g.usuario_id in (select m.user_id from public.membros m where m.empresa_id = p_empresa)) a on true
      left join lateral (select max(k.atualizado_em) as em from public.integracoes_pagamento_dados k
        where k.empresa_id = p_empresa and (k.access_token is not null or k.token_cofre is not null)) i on true;

  -- etapas na ordem em que o cliente costuma avançar
  with e(ordem, chave, nome, falta, ajuda, feita, em) as (values
    (1, 'conta', 'Criou a conta', 'criar a conta', 'criar a conta', true, t.criado_em),
    (2, 'painel', 'Entrou no Painel', 'entrar no Painel', 'entrar no Painel', u ->> 'painel_em' is not null, (u ->> 'painel_em')::timestamptz),
    (3, 'caixa', 'Ligou o caixa', 'ligar o caixa', 'ligar o caixa no tablet ou no celular', (u ->> 'caixas')::int > 0, (u ->> 'caixa_em')::timestamptz),
    (4, 'venda_simulada', 'Fez uma venda simulada', 'fazer uma venda simulada', 'fazer a primeira venda de demonstração', (u ->> 'simuladas')::int > 0, (u ->> 'simulada_em')::timestamptz),
    (5, 'produtos', 'Mexeu nos produtos', 'mexer nos produtos', 'cadastrar os seus produtos e preços', (u ->> 'produtos')::int + (u ->> 'editados')::int > 0, least((u ->> 'produto_em')::timestamptz, (u ->> 'editado_em')::timestamptz)),
    (6, 'estoque', 'Deu entrada no estoque', 'dar entrada no estoque', 'dar entrada no estoque da loja', (u ->> 'estoque')::int > 0, (u ->> 'estoque_em')::timestamptz),
    (7, 'pagamento', 'Ligou o Pix ou a maquininha', 'ligar o Pix ou a maquininha', 'ligar o Pix ou a maquininha', (u ->> 'pagamento')::boolean, (u ->> 'pagamento_em')::timestamptz),
    (8, 'venda_real', 'Fez uma venda real', 'fazer uma venda real', 'fazer a primeira venda de verdade', (u ->> 'reais')::int > 0, (u ->> 'real_em')::timestamptz),
    (9, 'cliente', 'Virou cliente', 'virar cliente', 'continuar com o PagNow depois do teste', t.licenca = 'ativa', null)
  ), f as (   -- a demonstração já vem com estoque; a loja real não tem venda simulada
    select * from e where chave <> case when v_demo then 'estoque' else 'venda_simulada' end
  ), m as (select max(ordem) as ate from f where feita)
  select jsonb_agg(jsonb_build_object('chave', f.chave, 'nome', f.nome, 'falta', f.falta, 'ajuda', f.ajuda, 'feita', f.feita,
           'em', case when f.feita then f.em end, 'pulada', not f.feita and f.ordem < m.ate) order by f.ordem)
    into v_etapas from f cross join m;

  -- a última coisa que a pessoa fez; só abrir o Painel conta como acesso, não como atualização
  select jsonb_build_object('em', q.em, 'oque', q.oque) into v_ultima from (values
    ((u ->> 'real_ultima')::timestamptz, 'Venda real', 1), ((u ->> 'simulada_ultima')::timestamptz, 'Venda simulada', 2),
    ((u ->> 'produto_ultimo')::timestamptz, 'Cadastro de produto', 3), ((u ->> 'editado_ultimo')::timestamptz, 'Ajuste de produto ou preço', 4),
    ((u ->> 'estoque_ultimo')::timestamptz, 'Estoque', 5), ((u ->> 'outros_ultimo')::timestamptz, 'Ajuste no Painel', 6),
    ((u ->> 'caixa_ultimo')::timestamptz, 'Ligou um caixa', 7), ((u ->> 'pagamento_em')::timestamptz, 'Ligou o pagamento', 8),
    (t.criado_em, 'Criou a conta', 9)) q(em, oque, p) where q.em is not null order by q.em desc, q.p limit 1;
  v_dias := greatest(0, (now() at time zone t.fuso)::date
    - (greatest((v_ultima ->> 'em')::timestamptz, (u ->> 'acesso_em')::timestamptz) at time zone t.fuso)::date);

  return jsonb_build_object('modo', t.modo, 'licenca', t.licenca, 'teste_ate', t.teste_ate, 'etapas', v_etapas,
    -- a etapa atual vem logo depois da mais adiantada que fez; as que ficaram para trás saem como puladas
    'atual', (select z.x from jsonb_array_elements(v_etapas) with ordinality z(x, n)
               where z.n > (select max(y.n) from jsonb_array_elements(v_etapas) with ordinality y(x, n) where (y.x ->> 'feita')::boolean) order by z.n limit 1),
    'ultima', v_ultima, 'acesso_em', u -> 'acesso_em', 'dias', v_dias, 'parado', t.licenca <> 'ativa' and v_dias >= 3,
    'so_conta', v_ultima ->> 'oque' = 'Criou a conta', 'uso', u);
end $$;
revoke all on function public.teste_trilha(uuid) from public, anon, authenticated;
grant execute on function public.teste_trilha(uuid) to service_role;

create or replace function public.equipe_testes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.equipe_exigir();
  return coalesce((
    select jsonb_agg(x order by x.criado_em desc) from (
      select t.id, t.criado_em, t.nome, t.email, t.telefone, t.modo, t.segmento, t.origem, t.empresa_id,
        coalesce(e.nome_exibicao, e.razao_social) as empresa, e.licenca, e.teste_ate, public.teste_trilha(e.id) as trilha
      from public.teste_cadastros t left join public.empresas e on e.id = t.empresa_id
      order by t.criado_em desc limit 500) x), '[]'::jsonb);
end $$;
revoke all on function public.equipe_testes() from public, anon, authenticated;
grant execute on function public.equipe_testes() to authenticated;
