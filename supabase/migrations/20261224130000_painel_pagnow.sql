-- Painel do PagNow (/pagnow/): clientes, testes grátis e licença, só para a equipe (kit_admins) com o código do celular confirmado.
-- Só funções novas: nenhuma tabela nem regra existente muda.
-- Voltar atrás: rollback/20261224130000_painel_pagnow_desfazer.sql

create or replace function public.equipe_exigir() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.kit_admins where user_id = auth.uid()) then
    raise exception 'Só a equipe PagNow' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'Saia e entre de novo com o código do celular' using errcode = '42501';
  end if;
end $$;

-- todas as empresas que usam o PagNow. Sem faturamento: as vendas são do cliente.
create or replace function public.equipe_clientes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.equipe_exigir();
  return coalesce((
    select jsonb_agg(x order by x.nome) from (
      select e.id, coalesce(e.nome_exibicao, e.razao_social) as nome, e.razao_social, e.cnpj, e.uf, e.criado_em,
        e.licenca, e.teste_ate, e.teste_modo,
        e.imagens_servidor as propria,                       -- só a rede própria (Beep) guarda imagens no servidor
        (select count(*) from public.locais l where l.empresa_id = e.id and l.tipo = 'loja' and l.ativo and not coalesce(l.teste, false)) as lojas,
        d.caixas, d.online, d.ultimo_sinal,
        coalesce(a.dados ->> 'cliente_rep', t.nome) as contato,
        coalesce(a.dados ->> 'cliente_email', t.email, dono.email) as email,
        coalesce(a.dados ->> 'cliente_whats', t.telefone) as whats,
        a.status as assinatura, a.preco * a.caixas as mensalidade, a.cancelado_em as assinatura_cancelada,
        (select max(c.aceite_em) from public.contratos c
          where e.cnpj <> '' and regexp_replace(c.dados ->> 'cliente_doc', '\D', '', 'g') = regexp_replace(e.cnpj, '\D', '', 'g')) as contrato_em
      from public.empresas e
      left join lateral (
        select count(*) filter (where s.ativo and s.ultimo_sinal > now() - interval '7 days') as caixas,
               count(*) filter (where s.ativo and s.ultimo_sinal > now() - interval '3 minutes') as online,
               max(s.ultimo_sinal) as ultimo_sinal
        from public.dispositivos s where s.empresa_id = e.id) d on true
      left join lateral (
        select * from public.assinaturas s where s.empresa_id = e.id and s.status in ('ativa', 'suspensa', 'encerrada')
        order by s.criado_em desc limit 1) a on true
      left join lateral (
        select * from public.teste_cadastros s where s.empresa_id = e.id order by s.criado_em desc limit 1) t on true
      left join lateral (
        select u.email from public.membros m join auth.users u on u.id = m.user_id
        where m.empresa_id = e.id and m.papel = 'dono' and m.ativo order by m.criado_em limit 1) dono on true
    ) x), '[]'::jsonb);
end $$;

-- quem se cadastrou no teste grátis, inclusive quem não seguiu adiante
create or replace function public.equipe_testes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.equipe_exigir();
  return coalesce((
    select jsonb_agg(x order by x.criado_em desc) from (
      select t.id, t.criado_em, t.nome, t.email, t.telefone, t.modo, t.segmento, t.origem, t.empresa_id,
        coalesce(e.nome_exibicao, e.razao_social) as empresa, e.licenca, e.teste_ate
      from public.teste_cadastros t left join public.empresas e on e.id = t.empresa_id
      order by t.criado_em desc limit 500) x), '[]'::jsonb);
end $$;

-- liberar, prorrogar o teste ou suspender um cliente
create or replace function public.equipe_licenca(p_empresa uuid, p_acao text, p_dias integer default null) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.empresas; v text;
begin
  perform public.equipe_exigir();
  select * into e from public.empresas where id = p_empresa for update;
  if e.id is null then raise exception 'Cliente não encontrado'; end if;
  if p_acao = 'ativar' then
    if e.licenca = 'ativa' then raise exception 'Este cliente já está liberado'; end if;
    v := public.licenca_ativar(p_empresa);
  elsif p_acao = 'prorrogar' then
    if e.licenca = 'ativa' then raise exception 'Este cliente já é assinante: não tem teste para prorrogar'; end if;
    if p_dias is null or p_dias not between 1 and 60 then raise exception 'Escolha de 1 a 60 dias'; end if;
    v := public.licenca_ativar(p_empresa, p_dias);
  elsif p_acao = 'suspender' then
    if e.imagens_servidor then raise exception 'A rede própria não pode ser suspensa por aqui'; end if;
    if e.licenca = 'bloqueada' then raise exception 'Este cliente já está suspenso'; end if;
    if exists (select 1 from public.assinaturas a where a.empresa_id = p_empresa and a.status in ('ativa', 'suspensa')) then
      raise exception 'Este cliente assinou pelo site: a suspensão por atraso é automática, em Assinaturas';
    end if;
    perform public.licenca_suspender(p_empresa);
    v := 'bloqueada';
  else
    raise exception 'Ação desconhecida';
  end if;
  insert into public.auditoria (empresa_id, tabela, operacao, anterior, registro, usuario_id)
  select p_empresa, 'empresas', 'UPDATE', jsonb_build_object('licenca', e.licenca, 'teste_ate', e.teste_ate),
         jsonb_build_object('licenca', n.licenca, 'teste_ate', n.teste_ate, 'origem', 'painel_pagnow', 'acao', p_acao), auth.uid()
    from public.empresas n where n.id = p_empresa;
  return v;
end $$;

revoke all on function public.equipe_exigir(), public.equipe_clientes(), public.equipe_testes(), public.equipe_licenca(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.equipe_clientes(), public.equipe_testes(), public.equipe_licenca(uuid, text, integer) to authenticated;
