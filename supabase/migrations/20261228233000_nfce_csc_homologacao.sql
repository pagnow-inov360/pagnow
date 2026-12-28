-- NFC-e: CSC de teste separado do CSC de produção.
-- Em São Paulo (e em outros estados) o ambiente de testes tem credenciamento e CSC próprios. Com um campo só, o dono teria
-- de trocar o código na hora de ligar a produção. Quem já emite (Beep, CE) não muda: segue com o CSC que está no cofre.
-- Desfazer: rollback/20261228233000_nfce_csc_homologacao_desfazer.sql
alter table public.fiscal_nfce add column if not exists csc_id_hom text;

create or replace function public.fiscal_guardar_segredo(p_empresa uuid, p_tipo text, p_valor text)
returns void language plpgsql security definer set search_path to 'public', 'vault' as $$
declare v_nome text := 'nfce_' || p_tipo || '_' || p_empresa; v_id uuid;
begin
  if p_tipo not in ('pfx', 'senha', 'csc', 'csc_hom') then raise exception 'tipo inválido'; end if;
  select id into v_id from vault.secrets where name = v_nome;
  if v_id is null then perform vault.create_secret(p_valor, v_nome, 'NFC-e: ' || p_tipo);
  else perform vault.update_secret(v_id, p_valor); end if;
end $$;

-- função nova (a fiscal_ler_segredos fica como está: a entrada de NF-e também usa)
create or replace function public.fiscal_ler_csc_hom(p_empresa uuid)
returns text language sql stable security definer set search_path to 'public', 'vault' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'nfce_csc_hom_' || p_empresa
$$;
revoke all on function public.fiscal_ler_csc_hom(uuid) from public, anon, authenticated;
grant execute on function public.fiscal_ler_csc_hom(uuid) to service_role;
