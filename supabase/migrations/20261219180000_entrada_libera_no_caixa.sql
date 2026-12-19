-- Produto que entra na loja aparece no caixa sozinho (19/12/2026)
-- Caso que motivou: 18/12 entraram 12 Stella Pure Gold Long Neck na Tríade, mas a Tríade não tinha preço
-- para esse produto (precos_local). O caixa só lista o que tem preço ativo na loja, então ninguém conseguia pagar.
--
-- O que muda:
--   1) Toda movimentação que COLOCA produto numa loja (abastecimento, entrada de nota, contagem, ajuste...)
--      garante que o produto esteja à venda naquela loja:
--        - sem preço na loja: cria o preço com o valor mais usado nas outras lojas da empresa
--          (regra das lojas Beep: preço igual em todas); se nenhuma loja tiver, usa o do Centro de Distribuição;
--        - com preço mas fora do mix (ativo_no_mix = false): volta para o mix.
--      Só vale para produto ativo e para local do tipo loja (o CD não vende).
--   2) Mudança de preço ou de mix no Painel também avisa o caixa na hora (antes só a cada 10 min).
--
-- Desfazer (nada é apagado; os preços criados continuam valendo):
--   drop trigger if exists trg_estoque_mov_libera_no_caixa on public.estoque_mov;
--   drop function if exists public.estoque_mov_libera_no_caixa();
--   drop trigger if exists trg_precos_local_avisa_caixa_ins on public.precos_local;
--   drop trigger if exists trg_precos_local_avisa_caixa_upd on public.precos_local;
--   drop function if exists public.precos_local_avisa_caixa();
--   drop function if exists public.avisa_caixa_loja(uuid);

-- Aviso ao caixa de uma loja (mesma lógica do gatilho de estoque_mov, uma vez por transação e loja)
create or replace function public.avisa_caixa_loja(p_local uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_local is null then return; end if;
  if exists (select 1 from loja_estoque_versao v where v.local_id = p_local and v.em = now()) then return; end if;
  insert into loja_estoque_versao(local_id, em) values (p_local, now())
    on conflict (local_id) do update set em = excluded.em;
  begin
    perform realtime.send(jsonb_build_object('m', 1), 'estoque', 'pn-loja-' || p_local::text, false);
  exception when others then null; -- o aviso nunca pode travar quem chamou
  end;
end $$;
revoke all on function public.avisa_caixa_loja(uuid) from public, anon, authenticated;

create or replace function public.estoque_mov_libera_no_caixa() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; v_preco int;
begin
  for r in
    select distinct n.local_id, n.produto_id, l.empresa_id
      from novas n
      join locais l on l.id = n.local_id and l.tipo = 'loja'
      join produtos p on p.id = n.produto_id and p.ativo
     where n.quantidade > 0 and n.tipo not in ('venda', 'cancelamento_venda')
       and not exists (select 1 from precos_local pl
                        where pl.local_id = n.local_id and pl.produto_id = n.produto_id and pl.ativo_no_mix)
  loop
    v_preco := null;
    begin
      if exists (select 1 from precos_local pl where pl.local_id = r.local_id and pl.produto_id = r.produto_id) then
        update precos_local set ativo_no_mix = true, atualizado_em = now()
         where local_id = r.local_id and produto_id = r.produto_id;
      else
        -- preço mais usado nas outras lojas da empresa; empate: o maior; senão o do CD
        select pl.preco into v_preco
          from precos_local pl join locais l on l.id = pl.local_id
         where pl.produto_id = r.produto_id and pl.empresa_id = r.empresa_id and l.tipo = 'loja' and pl.preco > 0
         group by pl.preco order by count(*) desc, pl.preco desc limit 1;
        if v_preco is null then
          select pl.preco into v_preco
            from precos_local pl join locais l on l.id = pl.local_id
           where pl.produto_id = r.produto_id and pl.empresa_id = r.empresa_id and pl.preco > 0
           order by (l.tipo = 'cd') desc, pl.atualizado_em desc limit 1;
        end if;
        if v_preco is not null then
          insert into precos_local (produto_id, local_id, empresa_id, preco, ativo_no_mix)
          values (r.produto_id, r.local_id, r.empresa_id, v_preco, true)
          on conflict (produto_id, local_id) do update set ativo_no_mix = true, atualizado_em = now();
        end if;
      end if;
    exception when others then
      raise warning 'estoque_mov_libera_no_caixa: % (produto %, loja %)', sqlerrm, r.produto_id, r.local_id;
    end; -- nunca trava a movimentação
  end loop;
  return null;
end $$;
revoke all on function public.estoque_mov_libera_no_caixa() from public, anon, authenticated;

create or replace trigger trg_estoque_mov_libera_no_caixa after insert on public.estoque_mov
  referencing new table as novas for each statement execute function public.estoque_mov_libera_no_caixa();

-- Preço ou mix mudou: avisa o caixa da loja (ignora mudanças só de mínimo/máximo)
create or replace function public.precos_local_avisa_caixa() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if tg_op = 'INSERT' then
    for r in select distinct n.local_id from novas n where n.ativo_no_mix loop
      perform avisa_caixa_loja(r.local_id);
    end loop;
  else
    for r in select distinct n.local_id from novas n join antigas a using (produto_id, local_id)
              where n.preco is distinct from a.preco or n.ativo_no_mix is distinct from a.ativo_no_mix loop
      perform avisa_caixa_loja(r.local_id);
    end loop;
  end if;
  return null;
end $$;
revoke all on function public.precos_local_avisa_caixa() from public, anon, authenticated;

create or replace trigger trg_precos_local_avisa_caixa_ins after insert on public.precos_local
  referencing new table as novas for each statement execute function public.precos_local_avisa_caixa();
create or replace trigger trg_precos_local_avisa_caixa_upd after update on public.precos_local
  referencing old table as antigas new table as novas for each statement execute function public.precos_local_avisa_caixa();
