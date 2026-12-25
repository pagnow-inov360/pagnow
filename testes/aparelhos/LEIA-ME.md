# Teste em 20 aparelhos

O GitHub liga 20 aparelhos Android virtuais, instala o PagNow em cada um e faz uma compra completa, com toque na tela e leitor de código de barras simulados.

- **8 tablets:** caixa de venda, do início ao fim, no Pix e no débito. Tamanhos de 7", 8,7", 10" e 11", em pé e deitado, do Android 11 ao 16.
- **12 celulares:** app do cliente (cadastro, carrinho, Pix, tela verde) e a entrada do app do abastecedor.

O servidor é de mentira (`servidor-falso.js`) e os aparelhos ficam sem internet. Nenhuma loja, venda ou cobrança real é tocada.

## Como rodar
- Sozinho: em todo pedido de mudança que mexe no app Android, no caixa, no app do cliente ou no do abastecedor.
- Na mão: GitHub › Actions › "Teste em 20 aparelhos" › Run workflow.
- O relatório com as fotos fica no fim da página da execução, em `relatorio-dos-aparelhos`.

## O que ele não testa
Maquininha, leitor físico, hub, bateria, câmera real, alterações da marca do aparelho (Samsung, Positivo) e a edição Go do Android. Os nomes dos aparelhos indicam só o tamanho de tela imitado. O Android 10 e os anteriores ficam de fora, porque o navegador interno do aparelho virtual é antigo demais e não se atualiza como no aparelho real.

## Mudar
- Aparelhos: `aparelhos.json`. Passos da compra: `roteiros.json`.
- Ensaio rápido no computador, sem Android: `node testes/aparelhos/preparar-site.mjs /tmp/ap && node testes/aparelhos/ensaio.mjs /tmp/ap`.
