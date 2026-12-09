-- Nova loja pelo Painel (09/12/2026): cria a loja copiando a configuração e os preços de uma loja modelo.
-- Só o dono. Tudo numa transação: ou a loja nasce completa, ou nada é gravado.
-- Para desfazer uma loja criada por engano (sem vendas): delete from precos_local where local_id = X; delete from locais where id = X;
create or replace function public.criar_loja(p_empresa uuid, p_nome text, p_endereco text default null, p_modelo uuid default null, p_copiar_precos boolean default true)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_nome text := left(btrim(coalesce(p_nome, '')), 60);
  v_id uuid;
  m locais%rowtype;
begin
  if not app_eh_membro(p_empresa, '{dono}'::papel_membro[]) then
    raise exception 'Só o dono da empresa cria lojas';
  end if;
  if length(v_nome) < 2 then raise exception 'Dê um nome para a loja'; end if;
  if exists (select 1 from locais where empresa_id = p_empresa and lower(nome) = lower(v_nome)) then
    raise exception 'Já existe uma loja com esse nome';
  end if;
  if p_modelo is not null then
    select * into m from locais where id = p_modelo and empresa_id = p_empresa and tipo = 'loja';
    if not found then raise exception 'Loja modelo inválida'; end if;
  end if;

  insert into locais (empresa_id, tipo, nome, endereco, ativo, teste, portfolio_id,
    app_consulta, app_compra, app_pendente, contingencia_auto, app_selecionados,
    voz_audio, voz_ia, voz_fala, sem_estoque, ultimas_unidades, caixa_sem_categorias, caixa_toque, caixa_so_pix)
  values (p_empresa, 'loja', v_nome, nullif(left(btrim(coalesce(p_endereco, '')), 200), ''), true, false,
    m.portfolio_id,
    coalesce(m.app_consulta, true), coalesce(m.app_compra, false), coalesce(m.app_pendente, false),
    coalesce(m.contingencia_auto, false), coalesce(m.app_selecionados, false),
    coalesce(m.voz_audio, true), coalesce(m.voz_ia, false), m.voz_fala,
    coalesce(m.sem_estoque, 'apagado'), coalesce(m.ultimas_unidades, 3),
    coalesce(m.caixa_sem_categorias, false), coalesce(m.caixa_toque, false), coalesce(m.caixa_so_pix, false))
  returning id into v_id;

  if p_modelo is not null and p_copiar_precos then
    insert into precos_local (produto_id, local_id, empresa_id, preco, ativo_no_mix, estoque_min, estoque_max, minmax_ajustado, atualizado_em)
    select produto_id, v_id, empresa_id, preco, ativo_no_mix, estoque_min, estoque_max, minmax_ajustado, now()
    from precos_local where local_id = p_modelo and empresa_id = p_empresa;
  end if;
  return v_id;
end $$;

revoke all on function public.criar_loja(uuid, text, text, uuid, boolean) from public, anon;
grant execute on function public.criar_loja(uuid, text, text, uuid, boolean) to authenticated;
