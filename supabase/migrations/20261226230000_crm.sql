-- CRM do painel do PagNow: o caminho de cada cliente, do primeiro contato até o contrato fechado.
-- Só tabelas e funções novas: contratos, assinaturas e testes são lidos, nunca alterados.
-- A etapa sai sozinha do que já existe (teste, contrato, assinatura, licença); à mão ficam só "proposta" e "perdido".
-- Um negócio por pessoa: teste e contrato entram sozinhos e se juntam pelo mesmo WhatsApp, e-mail ou CNPJ.
-- Voltar atrás: rollback/20261226230000_crm_desfazer.sql (apaga também as anotações do CRM)

create table if not exists public.crm_negocios (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(nome) between 2 and 120),
  negocio text check (length(negocio) <= 160),
  telefone text check (length(telefone) <= 20),
  email text check (length(email) <= 120),
  cnpj text check (cnpj ~ '^\d{14}$'),
  segmento text,
  origem text,
  caixas int not null default 1 check (caixas between 1 and 500),
  teste_id uuid references public.teste_cadastros(id) on delete set null,
  proposta_em timestamptz,
  perdido_em timestamptz,
  perdido_motivo text,
  proximo_em date,
  proximo_oque text check (length(proximo_oque) <= 160),
  criado_em timestamptz not null default now(),
  criado_por uuid
);
create unique index if not exists crm_negocios_teste on public.crm_negocios (teste_id) where teste_id is not null;

create table if not exists public.crm_contratos (
  contrato_id uuid primary key references public.contratos(id) on delete cascade,
  negocio_id uuid not null references public.crm_negocios(id) on delete cascade
);
create index if not exists crm_contratos_negocio on public.crm_contratos (negocio_id);

create table if not exists public.crm_historico (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.crm_negocios(id) on delete cascade,
  tipo text not null check (tipo in ('whatsapp', 'ligacao', 'visita', 'email', 'nota', 'etapa')),
  texto text not null check (length(texto) between 1 and 2000),
  criado_em timestamptz not null default now(),
  autor uuid
);
create index if not exists crm_historico_negocio on public.crm_historico (negocio_id, criado_em desc);

-- ninguém lê direto: tudo passa pelas funções equipe_crm*, que exigem a equipe e o código do celular
alter table public.crm_negocios enable row level security;
alter table public.crm_contratos enable row level security;
alter table public.crm_historico enable row level security;
revoke all on public.crm_negocios, public.crm_contratos, public.crm_historico from public, anon, authenticated;

-- acha o negócio da mesma pessoa
create or replace function public.crm_achar(p_tel text, p_email text, p_cnpj text) returns uuid
language sql stable security definer set search_path = '' as $$
  select n.id from public.crm_negocios n
   where (public.suporte_tel_chave(p_tel) is not null and public.suporte_tel_chave(n.telefone) = public.suporte_tel_chave(p_tel))
      or (nullif(trim(p_email), '') is not null and lower(n.email) = lower(trim(p_email)))
      or (length(p_cnpj) = 14 and n.cnpj = p_cnpj)
   order by n.criado_em desc limit 1
$$;

-- traz para o funil os testes e contratos que ainda não estão nele
create or replace function public.crm_sincronizar() returns void
language plpgsql security definer set search_path = '' as $$
declare r record; v uuid; v_cnpj text;
begin
  perform pg_advisory_xact_lock(hashtext('crm_sincronizar'));
  for r in select t.*, coalesce(e.nome_exibicao, e.razao_social) as empresa, case when e.cnpj !~ '^99' then regexp_replace(e.cnpj, '\D', '', 'g') end as doc
             from public.teste_cadastros t left join public.empresas e on e.id = t.empresa_id
            where not exists (select 1 from public.crm_negocios n where n.teste_id = t.id) order by t.criado_em loop
    v := public.crm_achar(r.telefone, r.email, r.doc);
    if v is null then
      insert into public.crm_negocios (nome, negocio, telefone, email, cnpj, segmento, origem, teste_id, criado_em)
      values (left(case when length(trim(r.nome)) >= 2 then trim(r.nome) else coalesce(r.email, 'Sem nome') end, 120), left(r.empresa, 160), left(r.telefone, 20), left(r.email, 120),
              case when r.doc ~ '^\d{14}$' then r.doc end, r.segmento, 'Teste pelo site', r.id, r.criado_em);
    else  -- a mesma pessoa testou de novo: vale o teste mais novo
      update public.crm_negocios n set teste_id = r.id, negocio = coalesce(n.negocio, left(r.empresa, 160)), segmento = coalesce(n.segmento, r.segmento), email = coalesce(n.email, left(r.email, 120))
       where n.id = v and not exists (select 1 from public.teste_cadastros o where o.id = n.teste_id and o.criado_em >= r.criado_em);
    end if;
  end loop;

  for r in select k.id, k.criado_em, k.cliente_nome, k.dados, regexp_replace(coalesce(k.dados ->> 'cliente_doc', ''), '\D', '', 'g') as doc from public.contratos k
            where not exists (select 1 from public.crm_contratos c where c.contrato_id = k.id)
              and not exists (select 1 from public.empresas e where e.imagens_servidor   -- a rede própria não é venda
                               and regexp_replace(e.cnpj, '\D', '', 'g') = regexp_replace(coalesce(k.dados ->> 'cliente_doc', ''), '\D', '', 'g'))
            order by k.criado_em loop
    v := public.crm_achar(r.dados ->> 'cliente_whats', r.dados ->> 'cliente_email', r.doc);
    v_cnpj := case when r.doc ~ '^\d{14}$' then r.doc end;
    if v is null then
      insert into public.crm_negocios (nome, negocio, telefone, email, cnpj, origem, criado_em)
      values (left(case when length(trim(r.dados ->> 'cliente_rep')) >= 2 then trim(r.dados ->> 'cliente_rep') else r.cliente_nome end, 120), left(r.cliente_nome, 160),
              left(regexp_replace(r.dados ->> 'cliente_whats', '\D', '', 'g'), 20), left(r.dados ->> 'cliente_email', 120), v_cnpj, 'Contrato', r.criado_em) returning id into v;
    end if;
    insert into public.crm_contratos (contrato_id, negocio_id) values (r.id, v) on conflict do nothing;
  end loop;
end $$;

create or replace function public.equipe_crm() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_preco int;
begin
  perform public.equipe_exigir();
  perform public.crm_sincronizar();
  select preco into v_preco from public.assinatura_config limit 1;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.criado_em desc) from (
    select n.id, n.nome, n.negocio, n.telefone, n.email, n.cnpj, n.segmento, n.origem, n.caixas, n.criado_em, n.proposta_em, n.perdido_em, n.perdido_motivo, n.proximo_em, n.proximo_oque,
      n.teste_id, h.ultimo as contato_em,
      case
        when a.status in ('ativa', 'suspensa', 'encerrada') or e.licenca = 'ativa' or (k.aceite_em is not null and a.id is null) then 'fechado'
        -- teste ou contrato mais novo do que a perda reabre sozinho
        when n.perdido_em >= coalesce(greatest(t.criado_em, k.criado_em), n.perdido_em) then 'perdido'
        when a.id is not null or (k.id is not null and k.cancelado_em is null) then 'contrato'
        when n.proposta_em is not null then 'proposta'
        when e.id is not null then 'teste'
        else 'contato' end as etapa,
      coalesce(a.ativada_em, k.aceite_em) as fechado_em,
      coalesce(a.preco * a.caixas, k.total, n.caixas * v_preco) as valor, (a.id is null and k.total is null) as previsto,
      case when t.id is not null then jsonb_build_object('criado_em', t.criado_em, 'modo', t.modo, 'licenca', e.licenca, 'teste_ate', e.teste_ate, 'trilha', public.teste_trilha(e.id)) end as teste,
      case when k.id is not null then jsonb_build_object('id', k.id, 'criado_em', k.criado_em, 'visto_em', k.visto_em, 'aceite_em', k.aceite_em, 'expira_em', k.expira_em, 'cancelado_em', k.cancelado_em, 'travado', k.tentativas >= 5) end as contrato,
      case when a.id is not null then jsonb_build_object('status', a.status, 'criado_em', a.criado_em, 'ativada_em', a.ativada_em, 'cancelado_em', a.cancelado_em, 'encerrada_em', a.encerrada_em) end as assinatura
    from (select * from public.crm_negocios order by criado_em desc limit 1000) n
    left join public.teste_cadastros t on t.id = n.teste_id
    left join public.empresas e on e.id = t.empresa_id
    left join lateral (
      select c.*, nullif(regexp_replace(coalesce(c.dados ->> 'total', ''), '\D', '', 'g'), '')::bigint as total
        from public.crm_contratos l join public.contratos c on c.id = l.contrato_id where l.negocio_id = n.id
       order by (c.aceite_em is not null) desc, (c.cancelado_em is null) desc, c.criado_em desc limit 1) k on true
    left join lateral (
      select s.* from public.assinaturas s
       where s.contrato_id in (select l.contrato_id from public.crm_contratos l where l.negocio_id = n.id) or s.empresa_id = e.id
       order by array_position(array['ativa', 'suspensa', 'aguardando', 'encerrada', 'abandonada'], s.status), s.criado_em desc limit 1) a on true
    left join lateral (select max(c.criado_em) as ultimo from public.crm_historico c where c.negocio_id = n.id and c.tipo in ('whatsapp', 'ligacao', 'visita', 'email')) h on true
  ) x), '[]'::jsonb);
end $$;

create or replace function public.equipe_crm_historico(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.equipe_exigir();
  return coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'tipo', h.tipo, 'texto', h.texto, 'criado_em', h.criado_em, 'autor', u.email) order by h.criado_em desc)
    from public.crm_historico h left join auth.users u on u.id = h.autor where h.negocio_id = p_id), '[]'::jsonb);
end $$;

-- cria (p_id nulo) ou corrige os dados de um negócio
create or replace function public.equipe_crm_salvar(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_nome text := trim(coalesce(p ->> 'nome', '')); v_tel text := regexp_replace(coalesce(p ->> 'telefone', ''), '\D', '', 'g'); v_email text := lower(trim(coalesce(p ->> 'email', '')));
  v_cnpj text := regexp_replace(coalesce(p ->> 'cnpj', ''), '\D', '', 'g'); v_caixas int := coalesce(substring(p ->> 'caixas' from '^\d{1,3}$')::int, 0);
begin
  perform public.equipe_exigir();
  if length(v_nome) < 2 then raise exception 'Informe o nome da pessoa'; end if;
  if v_tel <> '' and length(v_tel) not between 10 and 13 then raise exception 'WhatsApp inválido: use DDD e número'; end if;
  if v_email <> '' and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'E-mail inválido'; end if;
  if v_tel = '' and v_email = '' then raise exception 'Informe o WhatsApp ou o e-mail'; end if;
  if v_cnpj <> '' and length(v_cnpj) <> 14 then raise exception 'CNPJ inválido'; end if;
  if v_caixas not between 1 and 500 then raise exception 'Informe de 1 a 500 caixas'; end if;
  if p_id is null then
    perform public.crm_sincronizar();
    if public.crm_achar(v_tel, v_email, v_cnpj) is not null then raise exception 'Esta pessoa já está no CRM. Busque pelo WhatsApp, e-mail ou CNPJ.'; end if;
    insert into public.crm_negocios (nome, negocio, telefone, email, cnpj, segmento, origem, caixas, criado_por)
    values (left(v_nome, 120), nullif(left(trim(p ->> 'negocio'), 160), ''), nullif(v_tel, ''), nullif(left(v_email, 120), ''), nullif(v_cnpj, ''), nullif(p ->> 'segmento', ''), nullif(left(p ->> 'origem', 60), ''), v_caixas, auth.uid())
    returning id into v;
  else
    update public.crm_negocios set nome = left(v_nome, 120), negocio = nullif(left(trim(p ->> 'negocio'), 160), ''), telefone = nullif(v_tel, ''), email = nullif(left(v_email, 120), ''), cnpj = nullif(v_cnpj, ''),
      segmento = nullif(p ->> 'segmento', ''), origem = nullif(left(p ->> 'origem', 60), ''), caixas = v_caixas where id = p_id returning id into v;
    if v is null then raise exception 'Cliente não encontrado'; end if;
  end if;
  return v;
end $$;

create or replace function public.equipe_crm_acao(p_id uuid, p_acao text, p jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare n public.crm_negocios; v_texto text := trim(coalesce(p ->> 'texto', '')); v_em date;
begin
  perform public.equipe_exigir();
  select * into n from public.crm_negocios where id = p_id for update;
  if n.id is null then raise exception 'Cliente não encontrado'; end if;
  if p_acao = 'anotar' then
    if v_texto = '' then raise exception 'Escreva o que aconteceu'; end if;
    if coalesce(p ->> 'tipo', '') not in ('whatsapp', 'ligacao', 'visita', 'email', 'nota') then raise exception 'Tipo de contato inválido'; end if;
    insert into public.crm_historico (negocio_id, tipo, texto, autor) values (p_id, p ->> 'tipo', left(v_texto, 2000), auth.uid());
  elsif p_acao = 'apagar_nota' then
    delete from public.crm_historico where id = (p ->> 'nota')::uuid and negocio_id = p_id and tipo <> 'etapa';
  elsif p_acao = 'proximo' then
    v_em := nullif(p ->> 'em', '')::date;
    update public.crm_negocios set proximo_em = v_em, proximo_oque = case when v_em is not null then nullif(left(v_texto, 160), '') end where id = p_id;
  elsif p_acao = 'proposta' then
    update public.crm_negocios set proposta_em = now(), perdido_em = null, perdido_motivo = null where id = p_id;
    insert into public.crm_historico (negocio_id, tipo, texto, autor) values (p_id, 'etapa', 'Proposta enviada', auth.uid());
  elsif p_acao = 'sem_proposta' then
    update public.crm_negocios set proposta_em = null where id = p_id;
    insert into public.crm_historico (negocio_id, tipo, texto, autor) values (p_id, 'etapa', 'Proposta desfeita', auth.uid());
  elsif p_acao = 'perder' then
    if v_texto = '' then raise exception 'Escolha o motivo'; end if;
    update public.crm_negocios set perdido_em = now(), perdido_motivo = left(v_texto, 160), proximo_em = null, proximo_oque = null where id = p_id;
    insert into public.crm_historico (negocio_id, tipo, texto, autor) values (p_id, 'etapa', left('Perdido: ' || v_texto, 2000), auth.uid());
  elsif p_acao = 'reabrir' then
    update public.crm_negocios set perdido_em = null, perdido_motivo = null where id = p_id;
    insert into public.crm_historico (negocio_id, tipo, texto, autor) values (p_id, 'etapa', 'Negociação reaberta', auth.uid());
  elsif p_acao = 'contrato' then   -- contrato feito a partir da ficha: liga mesmo se o e-mail ou o WhatsApp mudaram
    insert into public.crm_contratos (contrato_id, negocio_id) values ((p ->> 'contrato')::uuid, p_id) on conflict (contrato_id) do update set negocio_id = excluded.negocio_id;
  elsif p_acao = 'apagar' then
    if n.teste_id is not null or exists (select 1 from public.crm_contratos where negocio_id = p_id) then raise exception 'Este cliente tem teste ou contrato. Marque como perdido em vez de apagar.'; end if;
    delete from public.crm_negocios where id = p_id;
  else
    raise exception 'Ação desconhecida';
  end if;
end $$;

revoke all on function public.crm_achar(text, text, text), public.crm_sincronizar(), public.equipe_crm(), public.equipe_crm_historico(uuid), public.equipe_crm_salvar(uuid, jsonb), public.equipe_crm_acao(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.equipe_crm(), public.equipe_crm_historico(uuid), public.equipe_crm_salvar(uuid, jsonb), public.equipe_crm_acao(uuid, text, jsonb) to authenticated;
