-- Desfaz 20261229001000_acesso_painel.sql. Os acessos já criados e as colunas nome/criado_por dos convites ficam (não atrapalham).
drop function if exists public.definir_acesso_painel(uuid, uuid, boolean);
drop function if exists public.cancelar_convite_painel(uuid, uuid);
drop function if exists public.criar_convite_painel(uuid, text, text);
drop function if exists public.acessos_painel(uuid);
drop function if exists public.acesso_exigir_dono(uuid);
