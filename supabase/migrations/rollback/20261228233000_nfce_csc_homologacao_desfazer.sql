-- Volta a NFC-e a um CSC só. Publicar antes a versão anterior da função nfce.
drop function if exists public.fiscal_ler_csc_hom(uuid);
delete from vault.secrets where name like 'nfce_csc_hom_%';
alter table public.fiscal_nfce drop column if exists csc_id_hom;
