-- Volta a equipe_testes sem o campo "trilha" (publique antes a tela antiga). O suporte também lê teste_trilha: desligue lá antes.
create or replace function public.equipe_testes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.equipe_exigir();
  return coalesce((
    select jsonb_agg(x order by x.criado_em desc) from (
      select t.id, t.criado_em, t.nome, t.email, t.telefone, t.modo, t.segmento, t.origem, t.empresa_id,
        coalesce(e.nome_exibicao, e.razao_social) as empresa, e.licenca, e.teste_ate
      from public.teste_cadastros t left join public.empresas e on e.id = t.empresa_id
      order by t.criado_em desc limit 500) x), '[]'::jsonb);
end $$;
drop index if exists public.auditoria_empresa_data;
drop function if exists public.teste_trilha(uuid);
