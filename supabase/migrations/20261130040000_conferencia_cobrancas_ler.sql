-- Conferência de vendas com o vídeo da loja (Painel › Vendas › Conferir com vídeo)
-- Dono e gerente passam a LER as tentativas de pagamento na maquininha/Pix (aprovadas, canceladas,
-- recusadas, expiradas, estornadas) das lojas a que têm acesso. Só leitura: ninguém grava pelo Painel;
-- quem grava continua sendo só a função "cartao" no servidor.
-- Para voltar atrás: drop policy if exists cob_ler on public.cobrancas_cartao;
drop policy if exists cob_ler on public.cobrancas_cartao;
create policy cob_ler on public.cobrancas_cartao for select to authenticated
  using (app_acessa_local(empresa_id, local_id, '{dono,gerente}'::papel_membro[]));
