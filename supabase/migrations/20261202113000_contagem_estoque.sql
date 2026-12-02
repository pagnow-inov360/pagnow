-- Contagem de estoque (app do abastecedor, dono/gerente): a pessoa conta alguns produtos de um local
-- e o saldo de cada um passa a ser o contado. Grava movimentação 'contagem' (antes, contado, diferença)
-- e linhas 'ajuste_inventario' só com a diferença. Desfazer: Painel › Movimentações › Desfazer.
alter table public.movimentacoes drop constraint if exists movimentacoes_tipo_check;
alter table public.movimentacoes add constraint movimentacoes_tipo_check
  check (tipo in ('abastecimento','retorno','transferencia','vencido','avariado','consumo','zerar','contagem'));

create or replace function public.contar_estoque(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid := (p->>'id')::uuid; v_loc uuid := (p->>'origem_id')::uuid; v_emp uuid;
  v_itens jsonb; v_n int; v_aj int; v_custo bigint; v_email text;
begin
  if v_id is null or v_loc is null then raise exception 'Contagem incompleta'; end if;
  select empresa_id into v_emp from locais where id = v_loc;
  if v_emp is null then raise exception 'Local não encontrado'; end if;
  if not app_eh_membro(v_emp, '{dono,gerente}'::papel_membro[]) then raise exception 'Só dono ou gerente faz contagem de estoque'; end if;
  if exists (select 1 from movimentacoes where id = v_id) then
    return (select jsonb_build_object('ok', true, 'ja', true, 'valor_custo', valor_custo) from movimentacoes where id = v_id);
  end if;
  drop table if exists _ct;
  create temp table _ct on commit drop as
  select c.produto_id, max(pr.nome) nome, sum(c.qtd) contado,
         coalesce((select s.saldo from saldos_estoque s where s.local_id = v_loc and s.produto_id = c.produto_id), 0) antes,
         max(coalesce(nullif(pr.custo_medio,0), pr.custo, 0)) custo
    from jsonb_to_recordset(coalesce(p->'itens','[]'::jsonb)) as c(produto_id uuid, qtd numeric)
    join produtos pr on pr.id = c.produto_id and pr.empresa_id = v_emp
   where c.qtd >= 0
   group by c.produto_id;
  select count(*), count(*) filter (where contado <> antes),
         coalesce(sum(round((contado - antes) * custo)), 0),
         coalesce(jsonb_agg(jsonb_build_object('produto_id', produto_id, 'nome', nome, 'antes', antes, 'contado', contado, 'qtd', contado - antes, 'custo_unit', custo) order by nome), '[]'::jsonb)
    into v_n, v_aj, v_custo, v_itens from _ct;
  if v_n = 0 then raise exception 'Nenhum produto contado'; end if;
  select email into v_email from auth.users where id = auth.uid();
  insert into movimentacoes (id, empresa_id, tipo, origem_id, itens, qtd_produtos, valor_custo, valor_venda, valor_cobrar, obs, usuario_id, usuario_email, feito_em)
  values (v_id, v_emp, 'contagem', v_loc, v_itens, v_n, v_custo, 0, 0, nullif(left(btrim(coalesce(p->>'obs','')),300),''),
          auth.uid(), v_email, coalesce((p->>'feito_em')::timestamptz, now()));
  insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id)
  select v_emp, v_loc, produto_id, 'ajuste_inventario'::tipo_mov, contado - antes, nullif(custo,0), v_id, auth.uid()
    from _ct where contado <> antes;
  return jsonb_build_object('ok', true, 'n', v_n, 'ajustados', v_aj, 'valor_custo', v_custo);
end $$;
revoke all on function public.contar_estoque(jsonb) from public, anon;
grant execute on function public.contar_estoque(jsonb) to authenticated;
