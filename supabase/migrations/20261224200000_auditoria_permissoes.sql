-- Auditoria de 24/12/2026: fecha permissões que sobraram.
-- 1) funções que só o Painel (pessoa logada) usa deixam de poder ser chamadas sem login. Elas já recusavam quem não é dono ou gerente.
-- 2) funções de gatilho não precisam ser chamadas por ninguém: o gatilho funciona sem essa permissão.
-- 3) duas funções de apoio ganham search_path fixo.
-- Voltar atrás: rollback/20261224200000_auditoria_permissoes_desfazer.sql
revoke execute on function public.resolver_validade(bigint, text) from public, anon;
revoke execute on function public.definir_conferir_validade(uuid, boolean) from public, anon;
grant execute on function public.resolver_validade(bigint, text) to authenticated, service_role;
grant execute on function public.definir_conferir_validade(uuid, boolean) to authenticated, service_role;

revoke execute on function public.estoque_mov_ignora_sem_controle() from public, anon, authenticated;
revoke execute on function public.nfce_bloqueia_importada() from public, anon, authenticated;
revoke execute on function public.rosto_avisa_caixas() from public, anon, authenticated;
revoke execute on function public.rosto_loja_avisa() from public, anon, authenticated;

alter function public.pn_data_validade(text) set search_path = public, pg_temp;
alter function public.suporte_tel_chave(text) set search_path = public, pg_temp;
