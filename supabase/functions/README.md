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
suporte@inov360.com.br (Titan, SMTP 465). Senha no Vault, cadastrada em `pagnow/` › Cobrança e preço.
