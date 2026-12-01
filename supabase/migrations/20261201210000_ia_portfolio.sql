-- IA externa, etapa 6: loja nova por foto da prateleira. Cria um portfólio NOVO (nenhuma loja usa até o dono escolher)
-- com os produtos reconhecidos. Desfazer apaga o portfólio só se nenhuma loja estiver usando.
-- Para voltar atrás: drop function if exists public.ia_criar_portfolio(uuid, text, uuid[]); e recriar ia_desfazer da migration 20261201200000.
create or replace function public.ia_criar_portfolio(p_empresa uuid, p_nome text, p_produtos uuid[])
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_acao uuid; n int;
begin
  if not app_eh_membro(p_empresa, '{dono,gerente}') then raise exception 'sem acesso'; end if;
  if coalesce(array_length(p_produtos, 1), 0) = 0 or array_length(p_produtos, 1) > 1500 then raise exception 'escolha os produtos'; end if;
  insert into portfolios (empresa_id, nome, descricao, cor)
  values (p_empresa, left(coalesce(nullif(trim(p_nome), ''), 'Loja nova'), 60), 'Montado pela IA a partir de fotos da prateleira', '#38bdf8')
  returning id into v_id;
  insert into portfolio_itens (portfolio_id, produto_id, empresa_id)
  select distinct v_id, p.id, p_empresa from produtos p where p.empresa_id = p_empresa and p.id = any (p_produtos);
  get diagnostics n = row_count;
  insert into ia_acoes (empresa_id, tipo, itens) values (p_empresa, 'portfolio', jsonb_build_array(jsonb_build_object('produto_id', null, 'portfolio_id', v_id, 'depois', jsonb_build_object('nome', p_nome, 'itens', n))))
  returning id into v_acao;
  return jsonb_build_object('portfolio_id', v_id, 'itens', n, 'acao', v_acao);
end $$;
revoke all on function public.ia_criar_portfolio(uuid, text, uuid[]) from public, anon;
grant execute on function public.ia_criar_portfolio(uuid, text, uuid[]) to authenticated;

create or replace function public.ia_desfazer(p_acao uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; it jsonb; n int := 0; v_pid uuid; v_pf uuid;
begin
  select * into a from ia_acoes where id = p_acao;
  if not found or not app_eh_membro(a.empresa_id, '{dono,gerente}') then raise exception 'sem acesso'; end if;
  if a.desfeito_em is not null then raise exception 'esta mudança já foi desfeita'; end if;
  for it in select * from jsonb_array_elements(a.itens) loop
    v_pid := nullif(it->>'produto_id', '')::uuid;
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
    elsif a.tipo = 'portfolio' then
      v_pf := (it->>'portfolio_id')::uuid;
      if exists (select 1 from locais where portfolio_id = v_pf) then raise exception 'este portfólio já está em uso por uma loja: troque o portfólio da loja antes de desfazer'; end if;
      delete from portfolio_itens where portfolio_id = v_pf and empresa_id = a.empresa_id;
      delete from portfolios where id = v_pf and empresa_id = a.empresa_id;
    end if;
    n := n + 1;
  end loop;
  update ia_acoes set desfeito_em = now() where id = p_acao;
  return jsonb_build_object('desfeitos', n);
end $$;
