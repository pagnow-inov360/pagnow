-- IA externa, etapa 3: cadastro de produto novo pela foto (o dono confere e confirma) e desfazer desse cadastro.
-- Desfazer um produto criado pela IA só o inativa (não apaga), para não quebrar vínculos.
-- Para voltar atrás: drop function if exists public.ia_criar_produto(uuid, jsonb); e recriar ia_desfazer da migration 20261201190000.
create or replace function public.ia_criar_produto(p_empresa uuid, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_acao uuid; v_nome text := left(trim(coalesce(p_dados->>'nome', '')), 120);
  v_ean text := nullif(regexp_replace(coalesce(p_dados->>'ean', ''), '\D', '', 'g'), '');
  v_ncm text := nullif(regexp_replace(coalesce(p_dados->>'ncm', ''), '\D', '', 'g'), '');
  v_cest text := nullif(regexp_replace(coalesce(p_dados->>'cest', ''), '\D', '', 'g'), '');
  v_cat uuid := nullif(p_dados->>'categoria_id', '')::uuid; v_sub uuid := nullif(p_dados->>'subcategoria_id', '')::uuid;
begin
  if not app_eh_membro(p_empresa, '{dono,gerente}') then raise exception 'sem acesso'; end if;
  if length(v_nome) < 3 then raise exception 'informe o nome do produto'; end if;
  if v_ean is not null and (length(v_ean) not between 8 and 14) then v_ean := null; end if;
  if v_ean is not null and (exists (select 1 from produtos where empresa_id = p_empresa and ean = v_ean)
                            or exists (select 1 from produto_codigos where empresa_id = p_empresa and ean = v_ean)) then
    raise exception 'já existe um produto com o código de barras %', v_ean; end if;
  if v_ncm is not null and length(v_ncm) <> 8 then v_ncm := null; end if;
  if v_cest is not null and length(v_cest) <> 7 then v_cest := null; end if;
  if v_cat is not null and not exists (select 1 from categorias where id = v_cat and empresa_id = p_empresa) then v_cat := null; end if;
  if v_sub is not null and (v_cat is null or not exists (select 1 from categorias where id = v_sub and empresa_id = p_empresa and pai_id = v_cat)) then v_sub := null; end if;
  insert into produtos (empresa_id, nome, ean, ncm, cest, unidade, categoria_id, subcategoria_id, idade_minima, ncm_fonte, ativo)
  values (p_empresa, v_nome, v_ean, v_ncm, v_cest, case when p_dados->>'unidade' = 'KG' then 'KG' else 'UN' end, v_cat, v_sub,
          case when (p_dados->>'maior18')::boolean then 18 else null end, case when v_ncm is null then null else 'ia' end, true)
  returning id into v_id;
  insert into ia_acoes (empresa_id, tipo, itens) values (p_empresa, 'novo', jsonb_build_array(jsonb_build_object('produto_id', v_id, 'antes', null, 'depois', jsonb_build_object('nome', v_nome))))
  returning id into v_acao;
  return jsonb_build_object('produto_id', v_id, 'acao', v_acao);
end $$;
revoke all on function public.ia_criar_produto(uuid, jsonb) from public, anon;
grant execute on function public.ia_criar_produto(uuid, jsonb) to authenticated;

create or replace function public.ia_desfazer(p_acao uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; it jsonb; n int := 0; v_pid uuid;
begin
  select * into a from ia_acoes where id = p_acao;
  if not found or not app_eh_membro(a.empresa_id, '{dono,gerente}') then raise exception 'sem acesso'; end if;
  if a.desfeito_em is not null then raise exception 'esta mudança já foi desfeita'; end if;
  for it in select * from jsonb_array_elements(a.itens) loop
    v_pid := (it->>'produto_id')::uuid;
    if a.tipo = 'ncm' then
      update produtos set ncm = it->'antes'->>'ncm', cest = it->'antes'->>'cest', atualizado_em = now() where id = v_pid and empresa_id = a.empresa_id;
    elsif a.tipo = 'categoria' then
      update produtos set categoria_id = (it->'antes'->>'categoria_id')::uuid, subcategoria_id = (it->'antes'->>'subcategoria_id')::uuid, atualizado_em = now()
        where id = v_pid and empresa_id = a.empresa_id;
    elsif a.tipo = 'fotos' then
      delete from produto_fotos where produto_id = v_pid and empresa_id = a.empresa_id and path = it->'depois'->>'path';
      if it->'antes'->>'path' is not null then
        update produto_fotos set principal = true where produto_id = v_pid and empresa_id = a.empresa_id and path = it->'antes'->>'path';
      end if;
    elsif a.tipo = 'novo' then
      update produtos set ativo = false, atualizado_em = now() where id = v_pid and empresa_id = a.empresa_id;
    end if;
    n := n + 1;
  end loop;
  update ia_acoes set desfeito_em = now() where id = p_acao;
  return jsonb_build_object('desfeitos', n);
end $$;
