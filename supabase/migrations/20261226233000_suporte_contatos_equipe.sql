-- A equipe PagNow cadastra, no painel dela (/pagnow/ > Clientes), quem de cada cliente fala com o suporte (Caio e Téo).
-- O dono continua podendo cadastrar no Painel dele. Desfazer: rollback/20261226233000_suporte_contatos_equipe_desfazer.sql
create or replace function public.equipe_suporte_contatos(p_empresa uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.equipe_exigir();
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'telefone', c.telefone, 'papel', c.papel) order by c.nome)
    from public.suporte_contatos c where c.empresa_id = p_empresa and c.ativo), '[]'::jsonb);
end $$;

create or replace function public.equipe_suporte_contato_salvar(p_empresa uuid, p_nome text, p_telefone text, p_papel text default 'dono') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_chave text := public.suporte_tel_chave(p_telefone); v_nome text := left(trim(coalesce(p_nome, '')), 60); v_tel text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'); v_id uuid;
begin
  perform public.equipe_exigir();
  perform 1 from public.empresas where id = p_empresa for update;
  if not found then raise exception 'Cliente não encontrado'; end if;
  if v_nome = '' then raise exception 'Escreva o nome'; end if;
  if v_chave is null or length(v_tel) not between 10 and 13 then raise exception 'WhatsApp inválido: use DDD + número'; end if;
  if p_papel is null or p_papel not in ('dono', 'gerente') then raise exception 'Papel inválido'; end if;
  update public.suporte_contatos set ativo = false where empresa_id = p_empresa and tel_chave = v_chave and ativo;
  if (select count(*) from public.suporte_contatos where empresa_id = p_empresa and ativo) >= 20 then raise exception 'Limite de 20 contatos'; end if;
  insert into public.suporte_contatos (empresa_id, nome, telefone, tel_chave, papel, criado_por)
  values (p_empresa, v_nome, v_tel, v_chave, p_papel, auth.uid()) returning id into v_id;
  insert into public.auditoria (empresa_id, tabela, operacao, registro, usuario_id)
  values (p_empresa, 'suporte_contatos', 'INSERT', jsonb_build_object('id', v_id, 'nome', v_nome, 'papel', p_papel, 'origem', 'painel_pagnow'), auth.uid());
  return v_id;
end $$;

create or replace function public.equipe_suporte_contato_tirar(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.suporte_contatos;
begin
  perform public.equipe_exigir();
  update public.suporte_contatos set ativo = false where id = p_id and ativo returning * into c;
  if c.id is null then raise exception 'Contato não encontrado'; end if;
  insert into public.auditoria (empresa_id, tabela, operacao, registro, usuario_id)
  values (c.empresa_id, 'suporte_contatos', 'UPDATE', jsonb_build_object('id', c.id, 'nome', c.nome, 'ativo', false, 'origem', 'painel_pagnow'), auth.uid());
end $$;

revoke all on function public.equipe_suporte_contatos(uuid), public.equipe_suporte_contato_salvar(uuid, text, text, text), public.equipe_suporte_contato_tirar(uuid) from public, anon;
grant execute on function public.equipe_suporte_contatos(uuid), public.equipe_suporte_contato_salvar(uuid, text, text, text), public.equipe_suporte_contato_tirar(uuid) to authenticated;
