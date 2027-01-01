-- Recuperar o acesso ao Painel pelo suporte (pedido de Tom, 01/01/2027). Só em três casos: e-mail esquecido ou trocado,
-- celular do código perdido, ou quem não consegue usar o "Esqueci minha senha".
-- Caio e Téo só abrem o pedido. Quem libera é a equipe PagNow, em /pagnow/ > Suporte, depois de confirmar quem é a pessoa.
-- Cada liberação troca UMA proteção e mantém a outra: perdeu o celular, a senha continua; trocou o e-mail, o código continua.
-- Por isso as duas no mesmo login têm 24 h de intervalo, e todo(a) dono(a) da empresa é avisado(a) por e-mail
-- (se o envio falhar, a tela diz a quem avisar).
-- Login da equipe PagNow nunca é recuperado por aqui. Voltar atrás: rollback/20270101180000_recuperar_acesso_desfazer.sql

create table public.acesso_recuperacoes (
  id uuid primary key default gen_random_uuid(),
  chamado_id uuid not null references public.suporte_registros(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  user_id uuid not null,
  tipo text not null check (tipo in ('email', 'celular', 'senha')),
  prova text not null check (prova in ('ligacao', 'video', 'conhecido')),
  email_antes text not null,
  email_novo text,
  status text not null default 'fazendo' check (status in ('fazendo', 'feita', 'falhou')),
  feito_por uuid not null,
  criado_em timestamptz not null default now(),
  concluido_em timestamptz
);
create index acesso_recuperacoes_user on public.acesso_recuperacoes (user_id, criado_em desc);
create index acesso_recuperacoes_empresa on public.acesso_recuperacoes (empresa_id, criado_em desc);
create index acesso_recuperacoes_chamado on public.acesso_recuperacoes (chamado_id);
create unique index acesso_recuperacoes_uma_vez on public.acesso_recuperacoes (user_id) where status = 'fazendo';
alter table public.acesso_recuperacoes enable row level security;   -- sem regra: só as funções abaixo leem e gravam
revoke all on table public.acesso_recuperacoes from public, anon, authenticated;

-- empresa do chamado; quando o chamado não tem, a equipe escolhe o cliente na tela
create or replace function public.acesso_empresa_do_chamado(p_chamado uuid, p_empresa uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare r public.suporte_registros; v uuid;
begin
  select * into r from public.suporte_registros where id = p_chamado and chamado;
  if r.id is null then raise exception 'Chamado não encontrado'; end if;
  if r.resolvido_em is not null then raise exception 'Este chamado já foi resolvido. Peça para a pessoa chamar o suporte de novo.'; end if;
  v := coalesce(r.empresa_id, p_empresa);
  if p_empresa is not null and v <> p_empresa then raise exception 'Este chamado é de outro cliente'; end if;
  return v;
end $$;

-- papel com que o WhatsApp do chamado está cadastrado neste cliente (nulo = número não cadastrado)
create or replace function public.acesso_contato(p_chamado uuid, p_empresa uuid) returns public.suporte_contatos
language sql stable security definer set search_path = '' as $$
  select c.* from public.suporte_contatos c join public.suporte_registros r on r.id = p_chamado
   where c.empresa_id = p_empresa and c.ativo and c.tel_chave = public.suporte_tel_chave(r.entrada ->> 'telefone_completo')
   order by (c.papel = 'dono') desc, c.criado_em limit 1
$$;

create or replace function public.equipe_acesso_ver(p_chamado uuid, p_empresa uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_emp uuid; c public.suporte_contatos;
begin
  perform public.equipe_exigir();
  v_emp := public.acesso_empresa_do_chamado(p_chamado, p_empresa);
  if v_emp is null then return jsonb_build_object('empresa', null); end if;
  c := public.acesso_contato(p_chamado, v_emp);
  return jsonb_build_object(
    'empresa', (select jsonb_build_object('id', e.id, 'nome', coalesce(e.nome_exibicao, e.razao_social), 'cnpj', e.cnpj) from public.empresas e where e.id = v_emp),
    'contato', case when c.id is not null then jsonb_build_object('nome', c.nome, 'papel', c.papel, 'desde', c.criado_em) end,
    'telefones', coalesce((select jsonb_agg(distinct x.t) from (
        select s.telefone as t from public.suporte_contatos s where s.empresa_id = v_emp and s.ativo and s.papel = 'dono'
        union select k.dados ->> 'cliente_whats' from public.contratos k join public.empresas e on e.id = v_emp
          where k.aceite_em is not null and e.cnpj <> '' and regexp_replace(k.dados ->> 'cliente_doc', '\D', '', 'g') = regexp_replace(e.cnpj, '\D', '', 'g')
        union select t.telefone from public.teste_cadastros t where t.empresa_id = v_emp) x where coalesce(x.t, '') <> ''), '[]'::jsonb),
    'logins', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'papel', m.papel, 'ultimo', u.last_sign_in_at,
        'nome', coalesce(nullif(btrim(u.raw_user_meta_data ->> 'nome'), ''), (select i.nome from public.convites i where i.usado_por = m.user_id and i.empresa_id = v_emp limit 1)),
        'codigo', exists (select 1 from auth.mfa_factors f where f.user_id = m.user_id and f.status = 'verified'),
        'equipe', exists (select 1 from public.kit_admins a where a.user_id = m.user_id)) order by m.papel, m.criado_em)
      from public.membros m join auth.users u on u.id = m.user_id
      where m.empresa_id = v_emp and m.ativo and m.papel in ('dono', 'gerente')), '[]'::jsonb),
    'historico', coalesce((select jsonb_agg(jsonb_build_object('tipo', h.tipo, 'email', h.email_antes, 'email_novo', h.email_novo, 'em', h.criado_em) order by h.criado_em desc)
      from public.acesso_recuperacoes h where h.empresa_id = v_emp and h.status = 'feita'), '[]'::jsonb));
end $$;

-- confere tudo e reserva a liberação; quem faz a troca é a função "acesso" do servidor
create or replace function public.equipe_acesso_reservar(p_chamado uuid, p_empresa uuid, p_user uuid, p_tipo text, p_prova text, p_email_novo text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_emp uuid; v_papel text; v_email text; v_novo text := nullif(lower(btrim(coalesce(p_email_novo, ''))), ''); v_id uuid; c public.suporte_contatos;
begin
  perform public.equipe_exigir();
  v_emp := public.acesso_empresa_do_chamado(p_chamado, p_empresa);
  if v_emp is null then raise exception 'Escolha o cliente'; end if;
  if p_tipo is null or p_tipo not in ('email', 'celular', 'senha') then raise exception 'Escolha o motivo'; end if;
  if p_prova is null or p_prova not in ('ligacao', 'video', 'conhecido') then raise exception 'Marque como você confirmou quem é a pessoa'; end if;
  select m.papel::text, lower(u.email) into v_papel, v_email from public.membros m join auth.users u on u.id = m.user_id
   where m.empresa_id = v_emp and m.user_id = p_user and m.ativo and m.papel in ('dono', 'gerente') for update of u;
  if v_email is null then raise exception 'Este login não entra no Painel deste cliente'; end if;
  if exists (select 1 from public.kit_admins where user_id = p_user) then raise exception 'Login da equipe PagNow não é recuperado pelo suporte'; end if;
  if p_tipo <> 'email' then v_novo := null; end if;
  if v_novo is not null then
    if v_novo !~ '^[^[:space:]@<>,;:"()\\]+@[a-z0-9.-]+\.[a-z]{2,}$' or length(v_novo) > 120 then raise exception 'E-mail novo inválido'; end if;
    if v_novo = v_email then raise exception 'Este já é o e-mail do login'; end if;
    if exists (select 1 from auth.users where lower(email) = v_novo) then raise exception 'Este e-mail já tem um login no PagNow. Use outro.'; end if;
  end if;
  if p_tipo = 'celular' and not exists (select 1 from auth.mfa_factors where user_id = p_user and status = 'verified') then
    raise exception 'Este login não tem código do celular ligado: basta entrar com e-mail e senha';
  end if;
  if p_tipo = 'celular' and p_prova = 'ligacao' then   -- quem achou ou roubou o aparelho atende a ligação
    raise exception 'Celular perdido: confirme por chamada de vídeo com documento. Quem está com o aparelho atenderia a ligação.';
  end if;
  if p_tipo = 'senha' then   -- o link sai pelo WhatsApp: só para número que já era do cadastro
    c := public.acesso_contato(p_chamado, v_emp);
    if c.id is null or (v_papel = 'dono' and c.papel <> 'dono') then
      raise exception 'O link só pode ir para um WhatsApp já cadastrado deste(a) %. Use "E-mail esquecido ou trocado".', case v_papel when 'dono' then 'dono(a)' else 'gerente' end;
    end if;
  end if;
  update public.acesso_recuperacoes set status = 'falhou', concluido_em = now() where user_id = p_user and status = 'fazendo' and criado_em < now() - interval '5 minutes';
  if exists (select 1 from public.acesso_recuperacoes where user_id = p_user and status <> 'falhou' and criado_em > now() - interval '24 hours' and (tipo = 'celular') <> (p_tipo = 'celular')) then
    raise exception 'Este login já teve outra liberação hoje. Por segurança, celular e e-mail ou senha têm 24 horas de intervalo.';
  end if;
  begin
    insert into public.acesso_recuperacoes (chamado_id, empresa_id, user_id, tipo, prova, email_antes, email_novo, feito_por)
    values (p_chamado, v_emp, p_user, p_tipo, p_prova, v_email, v_novo, auth.uid()) returning id into v_id;
  exception when unique_violation then raise exception 'Esta liberação já está sendo feita. Aguarde alguns segundos.'; end;
  return jsonb_build_object('id', v_id, 'email', v_email, 'email_novo', v_novo,
    'empresa', (select coalesce(nome_exibicao, razao_social) from public.empresas where id = v_emp),
    'telefone', (select entrada ->> 'telefone_completo' from public.suporte_registros where id = p_chamado),
    'donos', coalesce((select jsonb_agg(u.email) from public.membros m join auth.users u on u.id = m.user_id where m.empresa_id = v_emp and m.ativo and m.papel = 'dono' and m.user_id <> p_user), '[]'::jsonb));
end $$;

-- termina: tira o código do celular (se for o caso), derruba as sessões abertas e deixa registrado
create or replace function public.acesso_concluir(p_id uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.acesso_recuperacoes; v_txt text;
begin
  select * into a from public.acesso_recuperacoes where id = p_id and status = 'fazendo' for update;
  if a.id is null then raise exception 'Liberação não encontrada'; end if;
  update public.acesso_recuperacoes set status = case when p_ok then 'feita' else 'falhou' end, concluido_em = now() where id = p_id;
  if not p_ok then return; end if;
  if a.tipo = 'celular' then delete from auth.mfa_factors where user_id = a.user_id; end if;
  delete from auth.sessions where user_id = a.user_id;
  v_txt := case a.tipo
    when 'celular' then 'Acesso liberado: o código do celular antigo foi apagado. A pessoa entra com o mesmo e-mail e senha e lê o QR novo no aplicativo autenticador.'
    when 'email' then 'Acesso liberado: o link para criar a senha foi para o e-mail ' || case when a.email_novo is null then 'do login' else 'novo' end || '. Depois a pessoa entra com esse e-mail e o código do celular de sempre.'
    else 'Acesso liberado: a equipe enviou o link para criar a senha nesta conversa. O código do celular continua o mesmo.' end;
  update public.suporte_registros set empresa_id = coalesce(empresa_id, a.empresa_id),
    entrada = coalesce(entrada, '{}'::jsonb) || jsonb_build_object('andamento', coalesce(entrada -> 'andamento', '[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('quando', to_char(now() at time zone public.fuso_de(a.empresa_id, null), 'DD/MM, HH24:MI'), 'texto', v_txt)))
   where id = a.chamado_id;
  insert into public.auditoria (empresa_id, tabela, operacao, registro, usuario_id)
  values (a.empresa_id, 'acesso_recuperacoes', 'INSERT', jsonb_build_object('id', a.id, 'tipo', a.tipo, 'login', a.user_id, 'prova', a.prova, 'origem', 'painel_pagnow'), a.feito_por);
end $$;

revoke all on function public.acesso_empresa_do_chamado(uuid, uuid), public.acesso_contato(uuid, uuid), public.acesso_concluir(uuid, boolean),
  public.equipe_acesso_ver(uuid, uuid), public.equipe_acesso_reservar(uuid, uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.equipe_acesso_ver(uuid, uuid), public.equipe_acesso_reservar(uuid, uuid, uuid, text, text, text) to authenticated;
grant execute on function public.acesso_concluir(uuid, boolean) to service_role;
