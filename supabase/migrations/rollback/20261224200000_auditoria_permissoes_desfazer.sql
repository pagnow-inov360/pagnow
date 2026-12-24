-- Desfaz 20261224200000_auditoria_permissoes.sql
grant execute on function public.resolver_validade(bigint, text) to public;
grant execute on function public.definir_conferir_validade(uuid, boolean) to public;
grant execute on function public.estoque_mov_ignora_sem_controle() to public;
grant execute on function public.nfce_bloqueia_importada() to public;
grant execute on function public.rosto_avisa_caixas() to public;
grant execute on function public.rosto_loja_avisa() to public;
alter function public.pn_data_validade(text) reset search_path;
alter function public.suporte_tel_chave(text) reset search_path;
