-- Zerar o estoque de um local (loja ou CD), para começar com dados reais.
-- Grava uma movimentação tipo 'zerar' com o saldo anterior de cada produto e
-- linhas 'ajuste_inventario' que levam o saldo a zero (positivo ou negativo).
-- Desfazer: Painel › Movimentações › Desfazer (desfazer_movimentacao devolve tudo).
-- Só dono ou gerente.
alter table public.movimentacoes drop constraint if exists movimentacoes_tipo_check;
alter table public.movimentacoes add constraint movimentacoes_tipo_check
  check (tipo in ('abastecimento','retorno','transferencia','vencido','avariado','consumo','zerar'));

create or replace function public.zerar_estoque_local(p_id uuid, p_local uuid, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_emp uuid; v_itens jsonb; v_n int; v_custo bigint; v_email text;
begin
  select empresa_id into v_emp from locais where id = p_local;
  if v_emp is null then raise exception 'Local não encontrado'; end if;
  if not app_eh_membro(v_emp, '{dono,gerente}'::papel_membro[]) then raise exception 'Só dono ou gerente zera o estoque'; end if;
  if exists (select 1 from movimentacoes where id = p_id) then return jsonb_build_object('ok', true, 'ja', true); end if;
  select coalesce(jsonb_agg(jsonb_build_object('produto_id', s.produto_id, 'nome', p.nome, 'qtd', s.saldo) order by p.nome), '[]'::jsonb),
         count(*), coalesce(sum(round(s.saldo * coalesce(nullif(p.custo_medio,0), p.custo, 0))), 0)
    into v_itens, v_n, v_custo
    from saldos_estoque s join produtos p on p.id = s.produto_id
   where s.local_id = p_local and s.empresa_id = v_emp and s.saldo <> 0;
  if v_n = 0 then return jsonb_build_object('ok', true, 'n', 0); end if;
  select email into v_email from auth.users where id = auth.uid();
  insert into movimentacoes (id, empresa_id, tipo, origem_id, itens, qtd_produtos, valor_custo, valor_venda, valor_cobrar, obs, usuario_id, usuario_email, feito_em)
  values (p_id, v_emp, 'zerar', p_local, v_itens, v_n, v_custo, 0, 0,
          coalesce(nullif(left(btrim(coalesce(p_motivo,'')),200),''), 'Estoque zerado para começar com dados reais'),
          auth.uid(), v_email, now());
  insert into estoque_mov (empresa_id, local_id, produto_id, tipo, quantidade, custo_unit, referencia, usuario_id)
  select v_emp, p_local, s.produto_id, 'ajuste_inventario'::tipo_mov, -s.saldo, coalesce(nullif(p.custo_medio,0), p.custo), p_id, auth.uid()
    from saldos_estoque s join produtos p on p.id = s.produto_id
   where s.local_id = p_local and s.empresa_id = v_emp and s.saldo <> 0;
  return jsonb_build_object('ok', true, 'n', v_n);
end $$;
revoke all on function public.zerar_estoque_local(uuid, uuid, text) from public, anon;
grant execute on function public.zerar_estoque_local(uuid, uuid, text) to authenticated;
