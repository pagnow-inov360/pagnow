-- Lista de produtos só quando muda: o caixa pergunta a versão (consulta leve) e só baixa o catálogo se ela for outra.
-- A versão é um resumo (md5) de tudo o que a ação "catalogo" da função pdv devolve. Nada é gravado.
-- Do estoque entra só se há ou não saldo: é o que muda a tela, e a quantidade o próprio caixa vai baixando a cada venda.
-- O ranking dos mais vendidos fica de fora (muda a cada venda): o caixa baixa tudo de novo pelo menos a cada 6 horas.
-- Mudou o que o catálogo devolve? Incluir aqui também.
-- Voltar atrás: rollback/20261225100000_caixa_catalogo_versao_desfazer.sql (sem a função, o caixa volta a baixar sempre).
create or replace function public.caixa_catalogo_versao(p_token text)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare d record; v_dia_br date := ((now() at time zone 'UTC') - interval '3 hours')::date; r text;
begin
  if p_token is null or length(p_token) < 40 or length(p_token) > 200 then return null; end if;
  select id, empresa_id, local_id, nome, quiosque, trava, maquininha_principal, vendedor into d from dispositivos
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and ativo;
  if d.id is null then return null; end if;
  select md5(concat(
    d::text, v_dia_br, (now() at time zone fuso_de(d.empresa_id, d.local_id))::date,
    (select l::text from locais l where l.id = d.local_id),
    (select row(e.nome_exibicao, e.cores, e.gravacao, e.dias_video, e.logo_path, e.imagens_servidor, e.imagens_destino, e.inteligencia->'ia')::text
       from empresas e where e.id = d.empresa_id),
    (select string_agg(row(p.id, p.nome, p.ean, p.unidade, p.ativo, p.idade_minima, p.categoria_id, p.esconder_lista, p.nao_controla_estoque, pl.preco,
              coalesce(s.saldo, 0) > 0)::text, '' order by p.id)
       from precos_local pl join produtos p on p.id = pl.produto_id
       left join (select produto_id, sum(quantidade) saldo from estoque_mov where local_id = d.local_id group by 1) s on s.produto_id = p.id
      where pl.local_id = d.local_id and pl.ativo_no_mix),
    (select string_agg(row(c.produto_id, c.ean, c.quantidade)::text, '' order by c.produto_id, c.ean)
       from precos_local pl join produto_codigos c on c.produto_id = pl.produto_id where pl.local_id = d.local_id and pl.ativo_no_mix),
    (select string_agg(row(f.produto_id, f.path, f.principal, f.ordem)::text, '' order by f.id)
       from precos_local pl join produto_fotos f on f.produto_id = pl.produto_id where pl.local_id = d.local_id and pl.ativo_no_mix),
    (select string_agg(row(k.id, k.nome, k.ordem)::text, '' order by k.id) from categorias k where k.empresa_id = d.empresa_id and k.pai_id is null),
    (select string_agg(m::text, '' order by m.id) from campanhas_midia m where m.empresa_id = d.empresa_id and m.status = 'ativa' and m.fim >= v_dia_br),
    (select string_agg(a::text, '' order by a.id) from anuncios a where a.empresa_id = d.empresa_id and a.aprovado),
    (select string_agg(row(n.id, n.nome, n.ativo, n.proprio)::text, '' order by n.id) from anunciantes n where n.empresa_id = d.empresa_id),
    promocoes_loja(d.local_id)::text)) into r;
  return r;
end $$;
revoke all on function public.caixa_catalogo_versao(text) from public;
grant execute on function public.caixa_catalogo_versao(text) to anon, authenticated, service_role;
