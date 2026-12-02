-- Segurança e escala, etapa 2 (01/12/2026)
-- 1) Índices nas 70 chaves estrangeiras sem índice (só acelera; não muda dado nem regra).
-- 2) 11 regras de acesso reescritas com (select auth.uid()): mesma regra, avaliada 1 vez por consulta.
-- 3) nfe_recebida_ao_lancar é função de gatilho: ninguém de fora precisa chamá-la pela API.
-- Para desfazer: supabase/migrations/rollback/20261201020000_desfazer.sql

-- 1) Índices
create index if not exists ix_empresas_revenda_id_fkey on public.empresas (revenda_id);
create index if not exists ix_dispositivos_empresa_id_fkey on public.dispositivos (empresa_id);
create index if not exists ix_dispositivos_local_id_fkey on public.dispositivos (local_id);
create index if not exists ix_produtos_grupo_fiscal_id_fkey on public.produtos (grupo_fiscal_id);
create index if not exists ix_produto_codigos_fornecedor_produto_id_fkey on public.produto_codigos_fornecedor (produto_id);
create index if not exists ix_precos_local_local_id_fkey on public.precos_local (local_id);
create index if not exists ix_precos_local_empresa_id_fkey on public.precos_local (empresa_id);
create index if not exists ix_historico_precos_empresa_id_fkey on public.historico_precos (empresa_id);
create index if not exists ix_historico_precos_produto_id_fkey on public.historico_precos (produto_id);
create index if not exists ix_historico_precos_local_id_fkey on public.historico_precos (local_id);
create index if not exists ix_notas_entrada_local_destino_id_fkey on public.notas_entrada (local_destino_id);
create index if not exists ix_estoque_mov_local_id_fkey on public.estoque_mov (local_id);
create index if not exists ix_estoque_mov_produto_id_fkey on public.estoque_mov (produto_id);
create index if not exists ix_vendas_local_id_fkey on public.vendas (local_id);
create index if not exists ix_vendas_dispositivo_id_fkey on public.vendas (dispositivo_id);
create index if not exists ix_venda_itens_empresa_id_fkey on public.venda_itens (empresa_id);
create index if not exists ix_venda_itens_produto_id_fkey on public.venda_itens (produto_id);
create index if not exists ix_pagamentos_empresa_id_fkey on public.pagamentos (empresa_id);
create index if not exists ix_eventos_seguranca_local_id_fkey on public.eventos_seguranca (local_id);
create index if not exists ix_eventos_seguranca_dispositivo_id_fkey on public.eventos_seguranca (dispositivo_id);
create index if not exists ix_ofertas_carrossel_empresa_id_fkey on public.ofertas_carrossel (empresa_id);
create index if not exists ix_ofertas_carrossel_produto_id_fkey on public.ofertas_carrossel (produto_id);
create index if not exists ix_categorias_pai_id_fkey on public.categorias (pai_id);
create index if not exists ix_produtos_categoria_id_fkey on public.produtos (categoria_id);
create index if not exists ix_produtos_subcategoria_id_fkey on public.produtos (subcategoria_id);
create index if not exists ix_produtos_marca_id_fkey on public.produtos (marca_id);
create index if not exists ix_produtos_fornecedor_id_fkey on public.produtos (fornecedor_id);
create index if not exists ix_promocoes_criado_por_fkey on public.promocoes (criado_por);
create index if not exists ix_produto_codigos_produto_id_fkey on public.produto_codigos (produto_id);
create index if not exists ix_produto_fotos_empresa_id_fkey on public.produto_fotos (empresa_id);
create index if not exists ix_cupom_usos_empresa_id_fkey on public.cupom_usos (empresa_id);
create index if not exists ix_cupom_usos_venda_id_fkey on public.cupom_usos (venda_id);
create index if not exists ix_cupom_usos_cliente_id_fkey on public.cupom_usos (cliente_id);
create index if not exists ix_venda_descontos_venda_id_fkey on public.venda_descontos (venda_id);
create index if not exists ix_venda_descontos_promocao_id_fkey on public.venda_descontos (promocao_id);
create index if not exists ix_venda_descontos_cupom_id_fkey on public.venda_descontos (cupom_id);
create index if not exists ix_anuncios_empresa_id_fkey on public.anuncios (empresa_id);
create index if not exists ix_anuncios_anunciante_id_fkey on public.anuncios (anunciante_id);
create index if not exists ix_campanhas_midia_anunciante_id_fkey on public.campanhas_midia (anunciante_id);
create index if not exists ix_midia_exibicoes_anuncio_id_fkey on public.midia_exibicoes (anuncio_id);
create index if not exists ix_midia_exibicoes_dispositivo_id_fkey on public.midia_exibicoes (dispositivo_id);
create index if not exists ix_midia_exibicoes_local_id_fkey on public.midia_exibicoes (local_id);
create index if not exists ix_contas_pagar_fornecedor_id_fkey on public.contas_pagar (fornecedor_id);
create index if not exists ix_contas_pagar_local_id_fkey on public.contas_pagar (local_id);
create index if not exists ix_contas_pagar_nota_entrada_id_fkey on public.contas_pagar (nota_entrada_id);
create index if not exists ix_contas_pagar_criado_por_fkey on public.contas_pagar (criado_por);
create index if not exists ix_pix_recebidos_venda_id_fkey on public.pix_recebidos (venda_id);
create index if not exists ix_pix_recebidos_conciliado_por_fkey on public.pix_recebidos (conciliado_por);
create index if not exists ix_dispositivo_ativacoes_empresa_id_fkey on public.dispositivo_ativacoes (empresa_id);
create index if not exists ix_dispositivo_ativacoes_dispositivo_id_fkey on public.dispositivo_ativacoes (dispositivo_id);
create index if not exists ix_videos_seguranca_local_id_fkey on public.videos_seguranca (local_id);
create index if not exists ix_videos_seguranca_dispositivo_id_fkey on public.videos_seguranca (dispositivo_id);
create index if not exists ix_convites_empresa_id_fkey on public.convites (empresa_id);
create index if not exists ix_portfolio_itens_produto_id_fkey on public.portfolio_itens (produto_id);
create index if not exists ix_portfolio_itens_empresa_id_fkey on public.portfolio_itens (empresa_id);
create index if not exists ix_locais_portfolio_id_fkey on public.locais (portfolio_id);
create index if not exists ix_clientes_app_local_id_fkey on public.clientes_app (local_id);
create index if not exists ix_sessoes_cliente_cliente_id_fkey on public.sessoes_cliente (cliente_id);
create index if not exists ix_midia_exibicoes_cliente_app_id_fkey on public.midia_exibicoes (cliente_app_id);
create index if not exists ix_avisos_estoque_empresa_id_fkey on public.avisos_estoque (empresa_id);
create index if not exists ix_avisos_estoque_produto_id_fkey on public.avisos_estoque (produto_id);
create index if not exists ix_kit_seriais_empresa_id_fkey on public.kit_seriais (empresa_id);
create index if not exists ix_kit_pareamentos_empresa_id_fkey on public.kit_pareamentos (empresa_id);
create index if not exists ix_kit_pareamentos_local_id_fkey on public.kit_pareamentos (local_id);
create index if not exists ix_vendas_historico_local_id_fkey on public.vendas_historico (local_id);
create index if not exists ix_vendas_historico_produto_id_fkey on public.vendas_historico (produto_id);
create index if not exists ix_colaboradores_local_id_fkey on public.colaboradores (local_id);
create index if not exists ix_colaboradores_user_id_fkey on public.colaboradores (user_id);
create index if not exists ix_movimentacoes_origem_id_fkey on public.movimentacoes (origem_id);
create index if not exists ix_movimentacoes_destino_id_fkey on public.movimentacoes (destino_id);

-- 2) Regras de acesso (mesma lógica, auth.uid() avaliado uma vez)
alter policy push_del on public.push_assinaturas using (user_id = (select auth.uid()));
alter policy push_sel on public.push_assinaturas using (user_id = (select auth.uid()));
alter policy push_ins on public.push_assinaturas with check ((user_id = (select auth.uid())) and app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));
alter policy listas_abs_criar on public.listas_abastecimento with check ((criado_por = (select auth.uid())) and (((origem = 'painel') and app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[])) or ((origem = 'app') and app_gera_lista(empresa_id) and (para_user = (select auth.uid())))));
alter policy listas_abs_ler on public.listas_abastecimento using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]) or (app_eh_membro(empresa_id, '{repositor}'::papel_membro[]) and ((para_user is null) or (para_user = (select auth.uid())) or (criado_por = (select auth.uid())))));
alter policy listas_abs_mudar on public.listas_abastecimento using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]) or (app_eh_membro(empresa_id, '{repositor}'::papel_membro[]) and ((para_user is null) or (para_user = (select auth.uid())) or (criado_por = (select auth.uid())))));
alter policy membros_proprio on public.membros using ((user_id = (select auth.uid())) or app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));
alter policy disp_ler on public.dispositivos using (app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]) or (user_id = (select auth.uid())));
alter policy disp_sinal on public.dispositivos using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy kit_admins_proprio on public.kit_admins using (user_id = (select auth.uid()));
alter policy kit_seriais_admin on public.kit_seriais using (exists (select 1 from kit_admins a where a.user_id = (select auth.uid())));

-- 3) Função de gatilho fora da API
revoke execute on function public.nfe_recebida_ao_lancar() from public, anon, authenticated;
