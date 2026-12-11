-- Alarmes de vencimento (11/12/2026).
-- Cada lote de produto_validades tem 3 alarmes: 1 semana antes, 48 horas antes e no dia do vencimento (vencido).
-- Os alarmes aparecem no sino do Painel e no aviso diário do celular (função avisos) e se repetem até o lote
-- ser marcado como "Vendido" ou "Retirado da loja". Por isso "Conferido" deixa de ser aceito: ele calaria o alarme
-- sem o produto ter saído da loja. Lotes antigos marcados como conferido ficam como estão (nada é apagado).
-- Para voltar atrás: recriar resolver_validade da migração 20261211200000_conferencia_vencimento.sql.

create or replace function public.resolver_validade(p_id bigint, p_resolucao text) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare v public.produto_validades; v_email text;
begin
  select * into v from produto_validades where id = p_id;
  if not found then raise exception 'Registro não encontrado'; end if;
  if not app_acessa_local(v.empresa_id, v.local_id, '{dono,gerente}'::papel_membro[]) then raise exception 'Só dono ou gerente resolve vencimentos'; end if;
  if p_resolucao is not null and p_resolucao not in ('vendido','retirado') then raise exception 'Marque como Vendido ou Retirado da loja'; end if;
  select email into v_email from auth.users where id = auth.uid();
  update produto_validades set resolucao = p_resolucao,
    resolvido_em = case when p_resolucao is null then null else now() end,
    resolvido_por_email = case when p_resolucao is null then null else v_email end
  where id = p_id;
  return true;
end $$;

grant execute on function public.resolver_validade(bigint, text) to authenticated;
