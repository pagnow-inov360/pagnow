# CLAUDE.md — Beep Caixa (autoatendimento)

## O que é
Sistema próprio de autoatendimento dos mercadinhos Beep. Roda primeiro nas lojas Beep e depois será vendido como produto, com opção de marca própria do cliente (white label). O nome é sempre "Beep", nunca "Bip".

## Estrutura do repositório
- `index.html` — caixa (PWA) usado no tablet/celular da loja. `sw.js` e `manifest.webmanifest` cuidam do modo app e offline.
- `gestao/` — painel de gestão (cadastros, estoque, lojas).
- `pagnow/` — painel da equipe PagNow (vendas e administração do sistema): testes grátis, contratos, assinaturas, clientes e licença, suporte, kits de fábrica, cobrança e preço. Entra só `kit_admins` com o código do celular (aal2); dados de clientes por `equipe_clientes`, `equipe_testes` e `equipe_licenca`. A trilha de cada teste (etapas, onde parou, última atualização) é calculada só em `teste_trilha(empresa)`, que o painel e o suporte leem: mudou a regra, mudar lá. CRM (`pagnow/crm.js`, tabelas `crm_*`, só pelas funções `equipe_crm*`): a etapa de cada cliente sai do teste, contrato e assinatura; à mão ficam só proposta e perdido. Suporte do PagNow (Caio/Téo) é só para clientes do PagNow, com os contatos cadastrados em `pagnow/` › Clientes; quem compra nas lojas fala com o número que o dono da loja cadastrar. Nada da equipe PagNow entra em `gestao/`, que é o Painel de cada cliente (a Beep é um deles).
- Acesso ao Painel: `gestao/acessos.js` (Cadastros › Equipe), regras em `20261229001000_acesso_painel.sql`. Só dono convida, tira e devolve acesso; a empresa nunca fica sem dono. Nas telas, escrever sempre "dono(a)".
- Recuperar acesso ao Painel (e-mail esquecido ou trocado, celular do código perdido, não consegue usar o "Esqueci minha senha"): Caio e Téo só abrem o chamado; a equipe confirma quem é e libera em `pagnow/acesso.js` (função `acesso`, regras em `20270101180000_recuperar_acesso.sql`). Cada liberação troca uma proteção só (celular OU e-mail/senha, com 24 h entre elas). Nunca deixar o robô liberar sozinho.
- `cliente/` — app do cliente, instalável pelo QR da loja. As categorias são as mesmas do caixa, na mesma ordem (`gruposCat` no app, `listaCats` no caixa): mudou em um, mudar no outro.
- `abastecedor/` — app de quem abastece as lojas (cards: Abastecer loja, Movimentação de produto, Histórico). Tudo grava pela rpc `registrar_movimentacao` (tabela `movimentacoes` + `estoque_mov` com referencia = id); sem internet guarda no aparelho e reenvia. Painel › Movimentações mostra, desfaz, controla consumo a descontar e cadastra colaboradores (desconto 0 a 100%).
- Conferência por amostragem: pedido em `gestao/amostra.js` (Estoque › Conferências) ou pelo suporte, contagem às cegas em `abastecedor/amostra.js`, regras em `20261227120000_conferencia_amostra.sql`. O app nunca mostra o saldo do sistema a quem conta, e o estoque só muda em "Acertar estoque".
- `manual/` — manual ilustrado, um só para cliente e suporte: abre no Painel (Ajuda › Manual) e em `/manual/#assunto`. Textos em `conteudo.js` (capítulos na ordem do menu, problemas e palavras), telas em `telas/`. Mudou uma tela do sistema: refazer a foto e o texto do assunto e subir o `?v=` de `conteudo.js` em `manual.js`, o de `manual.js` em `gestao/index.html` e `manual/pagina.js` e o de `pagina.js` em `manual/index.html`. As fotos usam só loja fictícia.
- `relatorio/` — relatórios.
- `assinar/` — contratação do PagNow pelo site (caixas, CNPJ, contrato, Pix ou cartão) e página de mensalidades do cliente (`?a=<token>`). Função `assinar`, Mercado Pago da INOV 360, regras em `20261224120000_assinatura_site.sql`. Mudou `contrato/texto.js`, copiar para `supabase/functions/_shared/contrato-texto.js` e publicar a função.
- `termos/` — termos de uso.
- `supabase/functions/` — funções do servidor: `pdv`, `cartao`, `pagamento-config`.
- `android/` — app Android (Kotlin) que faz a ponte com a maquininha. Build pelo workflow `.github/workflows/android.yml`.
- Hospedagem: GitHub Pages (`.nojekyll`). Banco: Supabase.

## Como funciona hoje
- Tablet de 10" fixo, leitor de código de barras externo e maquininha só no pagamento.
- Maquininha: o padrão é a Moderninha Smart 2 (PagBank) pela ConnectTEF, R$ 30 por mês por caixa; a outra opção é a Mercado Pago Point Smart 2. Na primeira vez o cliente manda ao suporte o código de trás da maquininha, digitado, e uma foto, e a equipe PagNow conecta. Cartão é obrigatório; Pix na tela também.
- Venda guiada por voz. Tela final verde (finalizada) ou vermelha (cancelada/não finalizada), visível nas câmeras.
- Câmera frontal: gravação opcional por cliente (tudo ou só intercorrências).
- Produtos importados do SAC Varejo. NCM e dados fiscais gravados no cadastro, com lista para o contador revisar.
- Contingência: o caixa manda sinal a cada 30 s (rpc `caixa_sinal`). Sem sinal por 90 s, nas lojas com "Aceita pagamento com sistema offline", o app do cliente libera a compra com Pix e o caixa mostra o QR do app; tudo volta sozinho quando o caixa volta. Histórico em `contingencias` (Painel › Caixas). No celular do cliente vale só a confirmação de 18+, sem câmera.
- Pagamento no app do cliente: Pix real pela função `cartao` (ações `app_*`). Cartão salvo no app ainda não existe.
- Pagar na maquininha da loja pelo app do cliente (`locais.app_maquininha`, Painel › App do cliente, desligado por padrão): função `cartao`, ações `app_maquininha_info` e `app_maquininha_pagar`. A cobrança tem `cliente_app_id` e `terminal_id`, sem `dispositivo_id`. Uma cobrança por maquininha (índice `cobrancas_cartao_uma_aberta_por_maquininha`), entre caixa e app. O app manda a loja confirmada (QR ou escolha, vale 30 min) e o servidor recusa se for outra.
- Imagens (vídeo do caixa, fotos do bloqueio facial, câmeras): só a Beep guarda no nosso servidor (`empresas.imagens_servidor`). Nas outras empresas o vídeo fica no tablet (`imagens-caixa.js`) e sai direto para o lugar escolhido no Painel › Configurações › Câmera (`empresas.imagens_destino`: pasta, hd ou drive). Pasta e HD: conexão direta tablet > Painel aberto no computador (`gestao/imagens.js`, recado por `imagens_ponte`). Nunca criar envio de imagem ao bucket `seguranca` sem conferir `imagens_no_servidor()`.
- Sair do quiosque no tablet: 5 toques na logo da loja › PIN do gerente › Modo quiosque deste tablet › PIN do quiosque. É o único caminho que se ensina (o atalho escondido no canto da tela existe no app, mas não vai em texto nenhum).
- Empresa nova: trilha sugerida "Primeiro produto e venda teste" no topo do Início, acima da Central de ações, até a primeira venda (`gestao/primeira-venda.js`). Ele liga `locais.teste` para a venda teste e desliga sozinho depois, devolvendo o estoque; o estado fica em `empresas.agente.onboarding`.
- Suporte (Caio/Téo) cadastra no máximo UM produto de teste por empresa, para mostrar como funciona; o catálogo é o cliente quem cadastra (trava em `suporte/planos.ts`).
- Contratos do PagNow: `pagnow/` › Contratos e página `contrato/`. O texto fica em `contrato/texto.js`.
- A loja Lira Holanda é só de testes.

## Pendências
- Parte fiscal e tela de entrada de NF-e (listar notas do CNPJ, baixar XML, revisar, alerta de aumento de custo, dar entrada no CD).
- Categorias e subcategorias no cadastro de produtos.
- Cadastro de usuários e de fornecedores.
- **Módulo de abastecimento:**
  - Quantidade mínima e máxima de cada produto por loja.
  - Três modos: pelo mínimo (ex.: máx 10, mín 4, tem 2 → leva 2), pelo máximo (completa até 10) ou pelo que foi vendido.
  - Reposição avulsa sempre disponível: bipa o que levou, informa a quantidade, sai do CD e entra na loja.
  - Ao bipar o produto na loja, a tela mostra o padrão dele e quanto deveria haver na prateleira.
  - Diferença marcada na hora vira perda (ou sobra), com produto, loja e data, gerando relatório por loja e por produto. Sem contagem da loja inteira.
  - Não usar o termo "pick list".

## Regras
- O sistema é independente do SAC Varejo.
- Foco em reduzir furtos e em funcionar mesmo com internet instável.
- Este repositório é público: nunca colocar chaves secretas, senhas ou dados de clientes no código. Segredos ficam só nas funções do Supabase.
- Padrão premium: visual profissional e vendável, nada genérico, nada com cara de IA; layout intuitivo; revisar alinhamento e padronização antes de entregar.
- O dono não é programador: antes de mudança grande, explicar o que muda, o risco e como voltar atrás. Corrigir um problema de cada vez e dizer como testar.
- Nunca apagar dados reais sem confirmação.
- Fuso horário: nunca fixar America/Fortaleza. Usar o fuso da empresa (`empresas.fuso`, `locais.fuso`, função `fuso_de()` no banco, `gestao/fuso.js` no Painel).
- Toda função publicada no Supabase tem o código em `supabase/functions/` (ver o README de lá).
- Bibliotecas de fora ficam em `vendor/` (nada de CDN): Painel, abastecedor e app do cliente têm CSP que só aceita scripts do próprio endereço.

## O que revisar primeiro
Segurança dos dados e do pagamento (incluindo regras de acesso no Supabase), falhas que travam o caixa e capacidade para várias lojas ao mesmo tempo.
