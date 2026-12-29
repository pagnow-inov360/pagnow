-- Acesso ao Painel pelo próprio dono (pedido de Tom, 28/12/2026): convidar dono ou gerente, ver quem entra,
-- tirar e devolver acesso, em Cadastros › Equipe › Acesso ao Painel. Antes só a equipe PagNow gerava o convite.
-- Só o dono usa. A empresa nunca fica sem dono. Tirar o acesso não apaga nada: a pessoa fica inativa.
-- Voltar atrás: rollback/20261229001000_acesso_painel_desfazer.sql

alter table public.convites add column if not exists nome text;
alter table public.convites add column if not exists criado_por uuid;

-- só dono; quem já ligou o código do celular precisa ter entrado com ele
create or replace function public.acesso_exigir_dono(p_empresa uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.app_eh_membro(p_empresa, '{dono}'::public.papel_membro[]) then
    raise exception 'Só o(a) dono(a) cuida do acesso ao Painel' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2'
     and exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified') then
    raise exception 'Saia e entre de novo com o código do celular' using errcode = '42501';
  end if;
end $$;
revoke all on function public.acesso_exigir_dono(uuid) from public, anon, authenticated;

create or replace function public.acessos_painel(p_empresa uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acesso_exigir_dono(p_empresa);
  return jsonb_build_object(
    'pessoas', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'papel', m.papel, 'ativo', m.ativo,
        'criado_em', m.criado_em, 'ultimo', u.last_sign_in_at, 'eu', m.user_id = auth.uid(),
        'nome', coalesce(nullif(btrim(u.raw_user_meta_data ->> 'nome'), ''),
                 (select c.nome from public.convites c where c.usado_por = m.user_id and c.empresa_id = p_empresa limit 1))) order by m.criado_em)
      from public.membros m join auth.users u on u.id = m.user_id
      where m.empresa_id = p_empresa and m.papel in ('dono', 'gerente')), '[]'::jsonb),
    'convites', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'papel', c.papel, 'nome', c.nome, 'criado_em', c.criado_em, 'expira_em', c.expira_em) order by c.criado_em desc)
      from public.convites c
      where c.empresa_id = p_empresa and c.papel in ('dono', 'gerente') and c.usado_em is null and c.expira_em > now()), '[]'::jsonb));
end $$;

create or replace function public.criar_convite_painel(p_empresa uuid, p_papel text, p_nome text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_cod text := public.suporte_codigo8(); v_exp timestamptz := now() + interval '7 days'; v_nome text := nullif(left(btrim(coalesce(p_nome, '')), 80), ''); v_id uuid;
begin
  perform public.acesso_exigir_dono(p_empresa);
  if p_papel is null or p_papel not in ('dono', 'gerente') then raise exception 'Escolha dono(a) ou gerente'; end if;
  if (select count(*) from public.convites where empresa_id = p_empresa and papel in ('dono', 'gerente') and usado_em is null and expira_em > now()) >= 10 then
    raise exception 'Já há 10 convites esperando. Cancele um antes de gerar outro.';
  end if;
  insert into public.convites (empresa_id, papel, codigo_hash, expira_em, tentativas, nome, criado_por)
  values (p_empresa, p_papel::public.papel_membro, encode(extensions.digest(v_cod, 'sha256'), 'hex'), v_exp, 0, v_nome, auth.uid()) returning id into v_id;
  insert into public.auditoria (empresa_id, tabela, operacao, registro, usuario_id)
  values (p_empresa, 'convites', 'INSERT', jsonb_build_object('id', v_id, 'papel', p_papel, 'nome', v_nome), auth.uid());
  return jsonb_build_object('id', v_id, 'codigo', substr(v_cod, 1, 4) || '-' || substr(v_cod, 5, 4), 'expira_em', v_exp, 'papel', p_papel);
end $$;

create or replace function public.cancelar_convite_painel(p_empresa uuid, p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.acesso_exigir_dono(p_empresa);
  update public.convites set expira_em = now() where id = p_id and empresa_id = p_empresa and papel in ('dono', 'gerente') and usado_em is null and expira_em > now();
  if not found then return false; end if;
  insert into public.auditoria (empresa_id, tabela, operacao, registro, usuario_id)
  values (p_empresa, 'convites', 'UPDATE', jsonb_build_object('id', p_id, 'cancelado', true), auth.uid());
  return true;
end $$;

-- p_ativo false tira o acesso, true devolve (o e-mail já tem login, então não serve convite novo)
create or replace function public.definir_acesso_painel(p_empresa uuid, p_user uuid, p_ativo boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_papel public.papel_membro;
begin
  if p_ativo is null then raise exception 'Informe se o acesso fica ligado'; end if;
  perform 1 from public.empresas where id = p_empresa for update;   -- dois donos se tirando ao mesmo tempo: um espera o outro
  perform public.acesso_exigir_dono(p_empresa);
  select papel into v_papel from public.membros where empresa_id = p_empresa and user_id = p_user and papel in ('dono', 'gerente');
  if not found then raise exception 'Pessoa não encontrada'; end if;
  if not p_ativo and v_papel = 'dono' and not exists (
    select 1 from public.membros m join auth.users u on u.id = m.user_id
     where m.empresa_id = p_empresa and m.papel = 'dono' and m.ativo and m.user_id <> p_user and u.last_sign_in_at is not null) then
    raise exception 'A empresa precisa de pelo menos um(a) dono(a). Convide outra pessoa como dono(a) e espere ela entrar antes de tirar este acesso.';
  end if;
  update public.membros set ativo = p_ativo where empresa_id = p_empresa and user_id = p_user and ativo is distinct from p_ativo;
  return found;
end $$;

revoke all on function public.acessos_painel(uuid), public.criar_convite_painel(uuid, text, text), public.cancelar_convite_painel(uuid, uuid), public.definir_acesso_painel(uuid, uuid, boolean) from public, anon;
grant execute on function public.acessos_painel(uuid), public.criar_convite_painel(uuid, text, text), public.cancelar_convite_painel(uuid, uuid), public.definir_acesso_painel(uuid, uuid, boolean) to authenticated;
