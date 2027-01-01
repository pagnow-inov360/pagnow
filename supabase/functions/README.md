# Funções do servidor (Supabase Edge Functions)

Toda função publicada no Supabase tem o código aqui. Ao criar ou mudar uma função, o código entra neste repositório no mesmo dia.

Funções desativadas (respondem 410 e não fazem nada; ficam aqui para o repositório bater com o servidor):
`importar-foto`, `marca-carga`, `point-modo-temp`, `semear-midia`, `pdv-pagina`.

Uso interno, só com chave interna ou aparelho de teste desativado: `fotos-previa`, `mascote-gera`.

Segredos (chaves, tokens) nunca entram no código: ficam nos segredos das funções ou no Vault do banco.

`assinar` (sem verificação de JWT): venda do PagNow pelo site e mensalidades, no Mercado Pago da INOV 360. Usa
`_shared/contrato-texto.js`, cópia igual de `contrato/texto.js` (o teste `supabase/tests/assinatura.test.ts` confere).
Chaves e abertura da venda: Painel › Configurações › Assinatura. Webhook: `assinar?wh=1`, eventos Order e Planos e assinaturas.

`email` (sem verificação de JWT; a função confere login, `kit_admins` e código do celular): envia o código dos contratos por
suporte@inov360.com.br (Microsoft 365, pela API Graph). A chave do aplicativo fica no Vault, com a data em que vence, cadastrada em `pagnow/` › Cobrança e preço.

`cliente-senha` (sem verificação de JWT): "Esqueci minha senha" do app do cliente. O código vai para o e-mail do cadastro, pela mesma
conta de envio da função `email`, com o nome da empresa da loja. Sem e-mail no cadastro, a loja gera o código no Painel.

`painel-senha` (sem verificação de JWT): "Esqueci minha senha" do Painel. Envia o link com a marca PagNow pela mesma conta da função
`email`, 1 por minuto e 5 por dia para cada login. Se falhar, o Painel pede o e-mail padrão do Supabase. Carta em `carta.ts`. O e-mail padrão (reserva)
usa o mesmo texto: `supabase/emails/nova-senha-reserva.html`, colado em Supabase › Authentication › Emails › Reset password.

`suporte` (sem verificação de JWT; a função confere a chave do atendente): Caio e Téo, do INOV Chat. `quem` devolve também
`teste_gratis`, com a etapa da trilha onde a pessoa parou (`teste_trilha`, no banco). Chamado e pedido de ajuda avisam por
e-mail quem está em `kit_admins`, com o link do WhatsApp do cliente. O WhatsApp do cadastro do teste vira contato sozinho.
Número não cadastrado: com o CNPJ do contrato em `empresa_id`, `quem` e `lojas` mostram só as lojas e o estado dos caixas (`cnpj.ts`).
Um chamado por conversa: `quem` abre (tipo `atendimento`, com `numero` para o cliente) e `chamado` só anota nele; vira caso da equipe, com e-mail, quando o tipo muda.

`acesso` (sem verificação de JWT; a função confere login, `kit_admins` e código do celular): recupera o acesso ao Painel a partir de um
chamado do suporte, em `pagnow/` › Suporte › Recuperar acesso. Três motivos (e-mail, celular, senha); as travas ficam no banco, em
`equipe_acesso_reservar`. O atendente só abre o chamado, com o resumo começando por "Recuperar acesso".

`nfce` (sem verificação de JWT; a função confere login ou chave interna): emissão da NFC-e. No Supabase fica só uma linha, que
importa este código preso a um commit do `main`; para publicar, trocar o commit. A SEFAZ-SP pede o certificado no meio da conexão
(renegociação do TLS), que o Deno não faz: para ela o envio passa por `_shared/tls` (mbedTLS em WebAssembly, refeito com `montar.sh`).
