# Base de ajuda do PagNow (manual resumido para o assistente)

# Parte 1 · Visão geral do PagNow

> Base de conhecimento do atendente de suporte. Conferida no código do sistema em 01/12/2026.

## O que é

O **PagNow** é um sistema de autoatendimento para mercadinhos e lojas de conveniência (condomínios, hotéis, pousadas, empresas). O cliente da loja passa os produtos sozinho num tablet, paga no Pix ou no cartão (Moderninha Smart 2 pela ConnectTEF ou Point do Mercado Pago) e leva. O(a) dono(a) acompanha tudo por um Painel na internet: vendas, estoque, compras, notas fiscais, financeiro e uma Inteligência que diz o que fazer.

- Nasceu dentro da rede **Beep Smart Mercadinhos** (lojas próprias do fundador) e hoje é vendido para outras empresas.
- É **white label**: as telas que o comprador final vê (caixa e app do cliente) mostram o logo e o nome da loja do cliente. O rodapé do caixa mostra "Desenvolvido por PagNow".
- Funciona pelo navegador e por um app Android próprio (para o modo quiosque). Não existe app nas lojas Google Play ou App Store.
- Foco: reduzir furtos e funcionar mesmo com internet instável.

## As partes do sistema

| Parte | Endereço | Quem usa | Onde roda |
|---|---|---|---|
| Caixa de autoatendimento | app.pagnow.com.br | Comprador da loja | Tablet de 10" fixo na loja, com leitor de código de barras e maquininha |
| PDV do vendedor | app.pagnow.com.br/vendedor/ | Vendedor(a) / atendente | Tablet deitado, com maquininha |
| Painel de gestão | app.pagnow.com.br/gestao/ | Dono(a) e gerente | Computador ou celular |
| App do cliente | Link próprio de cada loja (gerado no Painel › App do cliente, vai num QR impresso) | Morador / hóspede / comprador | Celular do comprador |
| App do abastecedor | app.pagnow.com.br/abastecedor/ | Quem leva mercadoria do depósito para as lojas | Celular do abastecedor |
| Relatório do anunciante | Link enviado pelo Painel › Anúncios | Empresa que anuncia no app | Qualquer navegador |
| Termos de uso e privacidade | app.pagnow.com.br/termos/ | Todos | Navegador |
| Site comercial | pagnow.com.br | Interessados em comprar | Navegador |

## Perfis de acesso

| Perfil | Entra onde | Pode |
|---|---|---|
| **Dono(a)** | Painel | Tudo. Só o(a) dono(a) troca credencial do Mercado Pago, configuração da nota fiscal, logo, câmera, markup, estorna vendas e salva o dicionário de categorias. |
| **Gerente** | Painel | Quase tudo do dia a dia. Não muda credenciais, nota fiscal, logo, câmera nem faz estorno. |
| **Abastecedor (repositor)** | App do abastecedor | Só estoque e movimentação de produto. Não vê financeiro nem vendas. |
| **Vendedor** | PDV do vendedor | Vende. O "Menu do gerente" do tablet pede o PIN do gerente. Hoje o vendedor é identificado pelo nome do aparelho (não há login por vendedor). |
| **Comprador / morador** | Caixa e app do cliente | Compra. No app, cadastro com nome, casa/apto, CPF, e-mail e senha de 4 números. |

Cada login do Painel abre **uma empresa só**. Quem cuida de duas empresas usa dois e-mails.

## Conceitos (glossário)

- **Empresa**: o CNPJ do cliente PagNow. Uma empresa tem várias lojas.
- **Loja (local)**: cada ponto de venda. Existe também o **CD** (centro de distribuição / depósito), de onde sai a mercadoria para as lojas.
- **Caixa / PDV / aparelho**: cada tablet ativado. Pode ser de autoatendimento ou de vendedor.
- **Código de ativação**: 8 letras e números (formato XXXX-XXXX), gerado no Painel, vale uma vez só, por tempo limitado. Liga um tablet a uma loja.
- **PIN do gerente**: 4 a 6 números criados na ativação de cada tablet. Abre o menu escondido do tablet.
- **Convite**: código de 8 caracteres para criar o acesso ao Painel (dono(a)/gerente) ou ao app do abastecedor.
- **Portfólio**: mix de produtos pronto (ex.: "Condomínio médio"). Cada loja usa um; o caixa vende e a reposição repõe só o que está nele.
- **Mínimo e máximo**: quanto cada produto deve ter na prateleira de cada loja. Base do abastecimento.
- **Abastecimento**: levar mercadoria do CD para a loja.
- **Movimentação**: qualquer saída/entrada fora da venda (retorno ao CD, vencido, avariado, consumo de colaborador, troca de loja).
- **Contingência**: quando o caixa fica sem internet, o app do cliente assume a compra com Pix (se a loja permitir).
- **NFC-e**: nota fiscal do consumidor, emitida pelo servidor em cada venda paga.
- **Entrada de nota (NF-e)**: lançar no sistema a nota de compra do fornecedor (atualiza estoque, custo e contas a pagar).
- **Moderninha**: maquininha Moderninha Smart 2 (PagBank), ligada ao caixa pela ConnectTEF. É a padrão.
- **Point**: maquininha Mercado Pago Point Smart 2, usada em "modo PDV" (integrada ao caixa). É a outra opção.
- **Modo quiosque**: trava o tablet no PagNow; só sai com PIN.
- **Loja em modo teste**: loja onde o pagamento é simulado (nada é cobrado) e as vendas ficam marcadas "teste". Ligar/desligar é feito pela equipe PagNow.
- **Tela verde / tela vermelha**: fim da compra. Verde = paga. Vermelha = não finalizada (nada cobrado, produtos voltam à prateleira). Ocupam a tela inteira para aparecer nas câmeras da loja.

## Regra de ouro (repetir sempre que couber)

**Venda só vale com a tela verde.** Sem tela verde, não entregue o produto.

## Atualização dos tablets

- Mudanças feitas no Painel (preço, produto, logo, quiosque, portfólio) chegam aos caixas **em até 10 minutos**.
- Para valer na hora: menu do gerente do tablet › **Atualizar produtos e preços**.

# Parte 4 · Painel de gestão: todos os menus

> app.pagnow.com.br/gestao/ · computador ou celular · login de dono(a) ou gerente. Conferido no código em 01/12/2026.

## 4.1 Entrar

- **Entrar:** e-mail e senha. Opção "Manter conectado e guardar a senha neste aparelho".
- **Tenho um convite:** código XXXX-XXXX + e-mail + criar senha (mínimo 8 caracteres). O convite vale uma vez.
- **Esqueci minha senha:** digite o e-mail e toque no link. Chega um e-mail do **PagNow** (suporte@inov360.com.br) para criar senha nova (olhar o spam). Até 5 pedidos por dia. Login com código do celular: ao abrir o link, a tela pede primeiro os 6 números do aplicativo autenticador e só depois a senha nova. Pedidos seguidos: aguardar 1 minuto. Link vencido: pedir outro.
- Login sem papel de dono(a) ou gerente recebe "Este login não tem acesso de dono(a) ou gerente."
- No canto de baixo do menu: nome da empresa, e-mail, papel, **Tema** (Escuro, Médio, Claro, vale só para aquele aparelho) e **Sair**.

## 4.2 Barra "Buscar" (Ctrl K) · "O que você quer fazer?"

Fica no topo do menu. Entende pedidos simples, em português, e **confirma antes de gravar**; quase tudo tem **Desfazer**. Exemplos que o sistema mostra:

- "mudar o preço da coca lata para 5,90" · "preço do bis xtra na Loja Bloco A para 3,49"
- "quanto custa o guaraná 2l" · "estoque da heineken" · "o que repor na Loja Bloco A"
- "vendas de hoje" · "vendas de ontem na Loja Bloco A" · "vendas da semana"
- "desativar o produto pão de forma" · "produtos sem foto" · "produtos com margem abaixo de 25%"
- "markup para 80%" (só o(a) dono(a)) · "cadastrar produto" · "novo caixa" · "lançar nota de compra" · "configurar minha loja" · "primeiros passos"

Se achar mais de um produto, pergunta qual. Se não entender, mostra exemplos ("ajuda").

## 4.3 Sino de avisos

Avisos da Inteligência e do sistema (contas a vencer, abastecimento, compras), em pop-ups e no sino do Painel. A configuração fica em **Configurações › Avisos da inteligência** (dono(a)): ligar/desligar avisos, **quem recebe**, **Notificação neste aparelho** (resumo todo dia às 8h e quando houver algo importante; ativar em cada celular/computador, com o Painel instalado), "Mandar um teste". **Avisar também por e-mail** manda os avisos urgentes de caixa parado para o e-mail do login, mesmo sem notificação no celular. Ali também fica a **Conexão com IA (opcional)**, ver Parte 12.

---

## Menu principal

Mapa do menu (dez/2026). As seções abaixo detalham cada tela; o caminho certo é sempre este:
- **Início** · **Inteligência** (botão **IA externa** dentro dela) · **Financeiro** (abas **Resultado** e **Contas a pagar**)
- **Comprar e abastecer:** **Compras** (abas Lista de compras e Pedidos feitos) · **Entrada de notas** · **Abastecimento** · **Estoque** (abas Saldos, Mínimo e máximo, Movimentações) · **Agenda e rota**
- **Vender:** **Vendas** (abas Resumo do dia, Conferir com vídeo, Vídeos de segurança) · **Caixas e segurança** (abas Aparelhos e Segurança) · **Prevenção** (abas Alertas de desvio, Enviar vídeos e Câmeras: em Câmeras cadastra cada câmera e marca na imagem o que é fora da loja e a área de produtos; em Enviar vídeos manda no fim do dia os vídeos baixados do app Mibo, que o navegador analisa (hora gravada na imagem, pessoa, área de produtos, IA conta itens); opcional: Frigate num computador da loja; cada visita é cruzada com as vendas e quem sai sem compra aprovada vira alerta com vídeo de 7 dias; sem reconhecimento facial) · **App do cliente** (abas Lojas e clientes, Anúncios)
- **Cadastros:** **Produtos** (abas Produtos e Importar e organizar) · **Portfólios** · **Fornecedores** · **Equipe** (abas Colaboradores, Abastecedores e Acesso ao Painel)
- **Ajustes:** **Configurações** (abas Empresa e marca, Pagamento, Nota fiscal, Câmera e LGPD, Preço, Avisos e IA)
- O tema do Painel (claro, médio, escuro) fica no pé do menu, junto do nome da empresa e do botão Sair.

### Início
- **Central de ações:** avisos do sistema e ordens da Inteligência num lugar só, da mais urgente para a menos. O botão de cada uma já resolve. Sem pendência: "Tudo em ordem". O número ao lado de "Início" no menu é a quantidade de ações.
- **Trilha sugerida: primeiro produto e venda teste** (contas novas, só o(a) dono(a)): trilha de 4 passos no topo do Início, acima da Central de ações, até a primeira venda: cadastrar o produto com preço, informar quantas unidades estão na loja, ligar o caixa em modo teste e fazer a venda teste (no caixa: produto, Pagar, Pix, Aprovado; nada é cobrado). Cada passo se marca sozinho. Depois da venda, o modo teste desliga sozinho, o produto volta ao estoque e a trilha sai do Início. Com o Mercado Pago já conectado, a primeira venda é cobrada de verdade e pode ser estornada em Vendas.
- **Primeiros passos** (contas novas): o que falta configurar, com "Fazer agora".
- **Resumo financeiro:** resultado do período, ritmo de vendas, formas de pagamento, lojas, gráfico de vendas por loja (atual, período anterior e ano passado). Botão "Abrir o financeiro completo".
- **Lojas hoje:** cada loja com o caixa (Online/Offline/Sem caixa), vendas e total do dia. Tocar numa loja abre o estoque dela.

### Inteligência
O "cérebro do negócio" (ver Parte 12). Abas: **Lojas · Metas do dia · Margem · Não pode faltar · Parados · Caixas e segurança**. Caixa **Pergunte** (texto ou voz) e botão **Ajustes**.

---

## Comprar e abastecer

### Compras
Lista de compras do CD calculada pela Inteligência. Duas abas:
- **Por agenda:** o que comprar até a próxima data de pedido/entrega de cada fornecedor (datas vêm da Agenda e rota), já em **embalagens fechadas** (fardo, caixa). Mostra o que já está "a caminho", pedido mínimo, total da lista. Por fornecedor: **WhatsApp** (texto pronto) e **Pedido feito** (vira pedido a caminho na Agenda e rota). Ajuste "Não comprar sem venda há mais de X dias".
- **Lista por fornecedor:** a Inteligência olha as notas de compra: produto que veio de um fornecedor só já fica escolhido; com mais de um, mostra todos com o último preço e escolhe o de menor preço recente (120 dias). **Pedir orçamento**, **Gerar listas por fornecedor**, PDF, copiar texto para WhatsApp.
- **Preencher com a Inteligência:** lê as notas e diz em que embalagem cada produto vem (confirme uma vez).
- Por produto: **Retirar desta lista** (só desta vez) ou **Não contar em listas de compras** (fica em "Fora da lista", reativa quando quiser).
- Regra: pedido que vai ao fornecedor (PDF/WhatsApp) sai na embalagem cadastrada e **sem preço**. Preço só aparece na tela interna. Produtos inativos ficam fora.

### Entrada de notas
Ver Parte 11. Resumo: **Atualizar notas** (busca na SEFAZ as notas emitidas para o CNPJ), **Buscar pela chave de acesso** (44 números), **arrastar o XML**, **Compra com cupom fiscal** (QR do cupom, inclusive **Ler por foto**), conferência item a item, pagamento (vira Contas a pagar) e lançamento no estoque. Lista "Notas emitidas para a empresa" com filtros Prontas para conferir / Aguardando XML / Canceladas, botões **Conferir** e **Ignorar**. "Últimas notas lançadas".

### Abastecimento
O que levar do CD para cada loja (tela única por loja), montado pela Inteligência a partir do mínimo/máximo, do ritmo de venda e do próximo dia em que o carro passa.
- Colunas: Produto, Vende, Na loja, Levar, Por quê. Destaques: **Produtos para levar** (contado por produto), **Urgentes** (em falta ou pararam de vender), **O CD não cobre** (com a lista "Comprar para o CD").
- Botões: **Copiar lista**, **Imprimir**, **Registrar abastecimento** (confirma o que realmente saiu; tira do CD e põe na loja; erro se corrige pela Contagem de estoque, no app do abastecedor) e **Enviar para o abastecedor** (escolhe para quem: um ou todos os abastecedores).

### Estoque
Saldo de cada produto em cada local. Esta tela só mostra o saldo; **para corrigir**, dono(a) ou gerente abre o app do abastecedor › Movimentação de produto › **Contagem de estoque** (o saldo passa a ser o contado) ou **Conferência de estoque** (registra a quebra do que faltou). Filtros: Zerados, Negativos, Com saldo; Valor em estoque; Saldo no CD; Imprimir. Por loja: **Abaixo do mínimo**, **Acima do máximo**, **Para recolher** (fora do portfólio), "Mais urgente", "Falta para o máximo". O que levar fica em Abastecimento ("Montar abastecimento").

### Movimentações
Tudo o que o app do abastecedor registra. Abas:
- **Movimentações:** retorno ao CD, vencido, avariado, consumo de colaborador, troca de loja e abastecimento avulso. Filtros por tipo, local, pessoa, busca e ordenação. **Desfazer** (só dono(a) ou gerente; pede motivo opcional; grava lançamentos contrários). Mostra as 500 primeiras.
- **Consumo a descontar:** o que colaboradores consumiram (preço da loja com o desconto de cada um). **Marcar como descontado** quando descontar na folha ou receber; "Desmarcar o último".
- **Colaboradores:** cadastro (nome, função, loja, telefone, documento, **desconto de 0 a 100%** no consumo, ativo/inativo). **Preencher com a Inteligência** sugere quem já registra no app e não está na lista.
- **Abastecedores:** link do app (copiar/abrir), **Gerar convite** (uso único, 7 dias; a pessoa só vê estoque e movimentação) e a lista "Quem abastece", com a chave **Gera a lista no celular** por pessoa.
- **Acesso ao Painel** (Cadastros › Equipe › Acesso ao Painel; só o(a) dono(a)): convidar outro(a) dono(a), sócio(a) ou gerente. **Convidar dono(a) ou gerente** › nome › escolher **Dono(a)** ou **Gerente** › **Gerar convite** › **Enviar no WhatsApp** (uso único, 7 dias). A pessoa abre o link, digita o e-mail dela (que ainda não tenha login no PagNow) e cria a senha. Na mesma tela: cancelar convite, **Tirar acesso** e **Devolver acesso**. A empresa nunca fica sem dono(a): para trocar, convide a nova pessoa, espere ela entrar e só então tire o acesso antigo. Cadastrar em Colaboradores não dá acesso ao sistema.

### Conferências (por amostragem)
Pedido para contar alguns produtos de uma loja, sem contar a loja inteira. **Pedir conferência:** loja, quais produtos (**Maior risco**, **Sorteados**, **Mais vendidos**, **Maior valor** ou **Eu escolho**), quantos (1 a 100), prazo e recado; **Preencher com a Inteligência** sugere a loja que mais precisa. O pedido aparece no início do app do abastecedor de quem atende a loja. A contagem é às cegas: o app não mostra o saldo do sistema. Quando a contagem chega, **Ver** mostra sistema, contado, diferença e valor. O estoque só muda em **Acertar estoque** (escolhe o motivo do que falta: vira quebra; o que sobra entra como contagem; os dois se desfazem em Movimentações). **Cancelar pedido** vale enquanto espera a contagem. Filtros por situação, loja e busca; ordenar por prazo ou maior falta.

### Mínimo e máximo
Quanto cada produto deve ter na prateleira de cada loja. **Máximo** = o que a prateleira comporta; **mínimo** = o menos que a loja pode ter (ex.: Coca-Cola mín 4, máx 10). Abas **Por loja** e **Sugestões da Inteligência** (compara o máximo com o ritmo real de venda; "Aplicar sugestões" muda só o máximo). Filtros: Portfólio da loja, Ajustados na loja, Sem padrão definido, Alterados. "Definir para os filtrados". **Salvar alterações** / Descartar. Enter vai para o produto de baixo. Valor "do portfólio" ou "ajustado na loja" ("Usar o do portfólio" volta ao padrão).

### Agenda e rota
Agenda que a Inteligência usa para calcular compras e abastecimento. Abas:
- **Agenda:** compras e entregas por fornecedor (dia de pedido, como chega: com entrega ou retirada; regra de chegada: X dias após o pedido, até X dias, dia certo da semana, data certa no pedido; pedido mínimo e WhatsApp do vendedor). **Compra geral** para fornecedores sem agenda própria. **Abastecimento das lojas** (dias em que o carro passa em cada loja). **Rota** (hora de saída do CD e minutos por parada). **Preencher com a Inteligência** sugere pelas notas e abastecimentos já feitos. **Salvar agenda**.
- **Pedidos:** a caminho, chegam hoje, atrasados, recebidos (120 dias). Pedido fica recebido sozinho quando a nota do mesmo fornecedor é lançada; atrasado vira aviso na Central de ações. Mudar data, Recebido, Desfazer, Excluir.
- **Rota:** ordem das paradas do dia (tempo de rua pelo OpenStreetMap, saindo e voltando ao CD), distância, tempo, volta prevista; abrir no Google Maps ou Waze.
- **Endereços:** endereço e ponto no mapa de cada loja e do CD (busca por CEP ou endereço, ou clique no mapa). Opção **Fora da logística**.
- **Fornecedores:** cadastro pelo CNPJ (busca dados públicos na Receita), cadastrar os fornecedores que aparecem nas notas, completar endereços, **Não compro mais** / Reativar.

---

## Vendas e dinheiro

### Vendas
- **Resumo do dia:** escolha do dia, Faturamento, Ticket médio, Itens vendidos, tabela por forma de pagamento, **Vendas do dia** (hora, loja, itens, pagamento, nota fiscal, total) e **Não pagas**. Opção "Incluir vendas de teste" (vem desmarcada).
  - **Estornar:** aparece em vendas pagas no cartão (débito/crédito) e Pix real. Devolve o dinheiro ao cliente e os produtos ao estoque. **Só o(a) dono(a) estorna.**
  - Coluna **Nota fiscal:** status (autorizada, enviando, rejeitada…), **Emitir**, **Reenviar**, **Ver na SEFAZ**.
- **Conferir com vídeo:** para bater com a câmera da loja. Filtros por loja, caixa, pagamento, situação (pagas, não pagas, estornadas, pedem atenção). **Horário do vídeo › Achar atendimento**. Linha do tempo dos caixas (verde paga, vermelha não paga, atenção, estornada). Cada atendimento mostra produtos pagos, o que passou pelo carrinho e não foi pago, ID do Mercado Pago, vídeo. **Baixar planilha**.

### Financeiro
Faturamento, CPV, margem, taxas e resultado, comparados ao período anterior e ao ano passado. Períodos Dia/Semana/Mês/Ano, filtro por loja, "Incluir testes". Blocos: Projeção e ritmo, vendas e resultado por dia, composição do faturamento, pagamentos (recebido, participação, taxa), lojas (lucro bruto, margem, compras), **Perdas e consumo** (vencidos, avariados, consumo de colaboradores), **Curva ABC** (A até 80%, B até 95%, C o resto; exportar), **Mapa de horários**, **Fechamento**. Botões **Taxas** (dono(a) informa as % do plano Mercado Pago: Pix, débito, crédito à vista) e **Exportar planilha**.

### Contas a pagar
Boletos e parcelas das notas de compra entram sozinhos ao lançar a nota; aluguel, energia e outras despesas o(a) dono(a) cadastra em **Nova conta** (descrição, fornecedor, categoria, centro de custo, rateio entre lojas, forma, código de barras, repetir todo mês/semana). Indicadores: Vencidas, Vencem hoje, Próximos 7 dias, Em aberto. Ações: **Pagar** (data e valor pago; recorrente cria a próxima), **Copiar código** (cola no app do banco), Desfazer pagamento, Editar, Excluir. Avisos de vencimento aparecem no Início.

---

## Cadastros

### Produtos
Cadastro, fotos, dados fiscais e preço de cada loja. Filtros: Ativos, Sem foto, Sem preço, Sem NCM, Fora da nota, Só pelo bip, Inativos, mais categoria, grupo fiscal, margem, lojas. **Novo produto** / **Editar**:
- **Identificação:** foto (JPG/PNG/WebP até 3 MB, embalagem de frente, fundo claro), nome, código de barras principal (bipar, digitar ou **Ler com a câmera**), unidade, **Gerar código de barras** (para produto sem código de fábrica; baixar PNG/SVG, imprimir etiquetas), outros códigos de barras.
- Opções: **Proibido para menores de 18 anos** (caixa pede confirmação de idade), **Esconder da lista** (vende só pelo bip ou busca digitada), categoria e subcategoria.
- **Fiscal:** NCM, CEST (opcional), origem, grupo fiscal (define CSOSN, CFOP e PIS/COFINS), **Não emite nota fiscal** (fica fora da NFC-e).
- **Preço e mix:** custo, preço por loja, "À venda" por loja, **Aplicar a todas**. Margem calculada.
- Código de caixa/pack (quantidade maior que 1) é **só de compra**: não vende no caixa.
- Produto **inativo** sai da venda, do abastecimento, das compras e da Inteligência.

### Portfólios
Mixes de produtos prontos (ex.: "Condomínio médio"). Cada loja usa um. Criar, editar (produtos, mínimo e máximo de cada um), **Duplicar**, **Excluir**. "Portfólio de cada loja" › **Trocar** mostra o que entra e sai de venda. O caixa atualiza o catálogo em até 10 minutos; produtos que saem deixam de ser repostos.

---

## Lojas

### Caixas
Aparelhos ativados em cada loja: nome, situação (online, sem sinal há X, desativado), quiosque, último sinal, ativado em.
- **+ Nova loja** (só o(a) dono(a)): nome, CEP/endereço e **loja modelo**. A loja nasce com o mix, os preços, o mínimo e máximo e a configuração do caixa da modelo (tela, voz, produtos sem estoque, só Pix, app do cliente e contingência). Não copia estoque, caixas nem maquininha. **Preencher com a Inteligência** escolhe como modelo a loja que mais vendeu em 30 dias e completa o endereço pelo CEP. Também por "nova loja" na barra Buscar.
- **+ Ativar caixa novo:** gera QR e código (vale uma vez, até a hora mostrada). Para PDV do vendedor, usar o link `/vendedor/`.
- **Desativar:** corta o acesso do aparelho na hora (ex.: celular perdido). Para voltar, ativa de novo com código novo.
- **Quiosque:** liga/desliga, tela que abre (Autoatendimento/Vendedor), PIN.
- **Quando o caixa ficou sem internet:** histórico de quedas (caiu, voltou, duração, vendas feitas no app durante a queda).
- **Kits de fábrica** (só equipe PagNow).

### App do cliente
Ver Parte 7. Por loja: **QR da loja** (botão **Imprimir imagem**: "Compre e consulte pelo celular") e **Pagamento no app**: 1. Apenas consulta · 2. Aceita pagamento · 3. Aceita pagamento de clientes selecionados · 4. Aceita pagamento com sistema offline. Também: **Clientes cadastrados** (liberar compra individual, desbloquear quem errou a senha), **Vendas travadas** (registrar uma venda para o cliente pagar no app; cancelar), **Pedidos dos moradores** (produtos esgotados em que o cliente tocou "Avise-me").

### Anúncios
Espaço para parceiros no app do cliente e na tela do caixa (parado e embaixo dos produtos no carrinho). **Anunciantes** (nome, segmento, CNPJ/CPF, contato, WhatsApp). **Campanhas**: arte (imagem ou vídeo até 50 MB), título, texto, link https, texto do botão, datas, valor mensal, cupom, onde aparece, lojas, prévia. Pausar, Colocar no ar, **Relatório** (link para o anunciante, abrir ou enviar no WhatsApp), Encerrar. **Oferta da loja**: promoção própria no mesmo espaço, sem receita. Indicadores: no ar, receita mensal, visualizações e cliques de 30 dias.

### Vídeos
Vídeos de segurança da câmera frontal do caixa. Filtros: Intercorrências, Vendas pagas. Motivo, quando, tamanho, **Assistir**, **Baixar**. Guardados pelo número de dias configurado (1, 3, 7, 15 ou 30) e depois apagados.

---

## Ajustes

### Configurar minha loja
Monta o cadastro a partir das **notas de compra** (XMLs ou .zip, ou "Usar as notas recebidas da SEFAZ") ou da **planilha modelo** (Excel/CSV; só o nome é obrigatório). Nada é gravado até aprovar: revisão em tabela (Vão ser criados, Já cadastrados, Para conferir, Sem código de barras, Sem NCM), categoria pelo NCM, preço pelo markup, "Colocar à venda em" lojas, **Aprovar e gravar**. Relatório da importação, **Lista para o contador** (NCMs em planilha) e **Desfazer esta importação** (o que já teve venda/nota/estoque fica desativado, não apagado). Também: **Organizar categorias** dos produtos ativos, **Markup padrão da loja** (mostra o atual; muda em Configurações › Preço), **Dicionário de categorias** (dono(a) salva).

### Configurações
- **Câmera de segurança do caixa:** Só intercorrências (canceladas, abandonadas, recusadas) · Gravar tudo · Não gravar. **Guardar os vídeos por** 1 a 30 dias. (Só o(a) dono(a).)
- **Aviso de câmera (LGPD):** imagem para imprimir e colar perto do caixa (botão **Imprimir imagem**).
- **Logo da loja nas telas:** enviar (PNG, JPG, WebP ou SVG, até 5 MB) ou voltar ao padrão. Sem logo, aparece o nome da loja. (Só o(a) dono(a).)
- **Maquininha de cartão · Mercado Pago:** status da conta, webhook, caixas com maquininha; Access Token + assinatura do webhook, **Salvar e validar**, Remover. (Só o(a) dono(a).)
- **Nota fiscal do consumidor · NFC-e:** ambiente, série, próximo número, certificado A1, CSC, emitente, emissão automática, testar SEFAZ, ligar produção. (Só o(a) dono(a).)
- **Avisos da inteligência** e **Conexão com IA** (ver 4.3).
- **Preço sugerido para produtos novos** (aba Preço): markup em % e terminação do preço (,00 ,49 ,90 ,99), com exemplo. Só o(a) dono(a) muda.

Mudanças de configuração: os caixas aplicam em até 10 minutos.

# Parte 5 · Caixa de autoatendimento

> app.pagnow.com.br (app PagNow no tablet da loja). Conferido no código em 01/12/2026.

## 5.1 Como o comprador compra

1. **Tela inicial:** "Toque para começar" ou já passa o código de barras no leitor. Botões: **Escolher produtos pela tela** e **Atendimento por áudio**. Aviso "Ambiente monitorado por câmeras". Rodapé "Desenvolvido por PagNow". Parada, a tela entra em descanso; qualquer toque ou bip volta.
2. **Carrinho:** cada bip adiciona o produto (bipar de novo o mesmo produto soma +1). Ajuste com **+** e **–**. Total embaixo. Câmera frontal aparece na tela (o comprador se vê). Botões **Pagar** e **Cancelar compra**.
3. **Produto sem código ou leitor sem ler:** "Escolher produtos pela tela": cards de **categorias** ("Escolha a categoria do seu produto"), dentro "Escolha o produto", ou **Buscar produto** pelo nome.
4. **Produto 18+:** aparece "Produto proibido para menores de 18 anos" com o aviso legal (art. 243 do ECA) e "Local monitorado por câmeras". Botões **Confirmo: tenho 18 anos ou mais** / **Não tenho 18 anos** (aí o produto não entra).
5. **Pagar:** "Como quer pagar?" › **Pix** (QR na tela) · **Débito** (na maquininha) · **Crédito** · **Aproximação** (encoste o cartão). Crédito é sempre à vista (1x), sem tela de parcelamento.
6. **Fim:**
   - **Tela verde "Compra finalizada · Obrigado! · Pode levar seus produtos".** A nota fiscal sai sozinha e o estoque baixa.
   - **Tela vermelha "Compra não finalizada · Os produtos devem voltar à prateleira".** Nada foi cobrado.

A compra é guiada por **voz** ("Passe o código de barras dos seus produtos", "Pague na maquininha ao lado", "Compra finalizada. Obrigado e volte sempre!"). A voz pode ser desligada no menu do gerente.

## 5.2 Tempos automáticos

- **2 minutos sem toque** no carrinho/pagamento/busca: a compra é cancelada ("Tempo esgotado: compra não finalizada", tela vermelha). Carrinho vazio volta ao início.
- **Pix:** o caixa espera até **5 minutos**. **Cartão:** até **4 minutos** (a maquininha desiste em 3). Passou disso, o caixa cancela a cobrança no servidor antes de liberar outra forma, para o cliente **nunca pagar duas vezes**. Mensagem: "Não deu para confirmar o pagamento. Se você já pagou, a venda é registrada sozinha." Botão **Consultar de novo**.
- Pagamento recusado: "Pagamento recusado. Tente outra forma." Botões **Tentar de novo** / **Outra forma**.

## 5.3 Atendimento por áudio

"Como prefere pedir?" › **Me guie** (o caixa pergunta e o cliente responde, um produto por vez) ou **Fazer o pedido direto** (fala tudo de uma vez: "duas Coca Zero lata e um Fini"). O caixa confirma antes de ir ao carrinho ("Confirmar e ir ao carrinho" / "Falar de novo"). Se o cliente pedir ajuda, o caixa registra o pedido de ajuda (aparece para o(a) dono(a) como ocorrência). O microfone é liberado uma vez pelo gerente (na ativação ou no menu), então o comprador nunca vê o pedido de permissão.

## 5.4 Câmera de segurança

A câmera frontal grava conforme Painel › Configurações: só intercorrências (padrão: canceladas, abandonadas, pagamento recusado), tudo, ou nada. Vídeos em Painel › Vídeos e na Conferência com vídeo. Ficam de 1 a 30 dias e são apagados.

## 5.5 Sem internet (contingência)

- O caixa manda um sinal ao servidor a cada 30 segundos.
- Se a internet cair: mostra **"Caixa sem internet · Pague com Pix pelo app"** com um **QR**. O comprador lê com o celular, abre o app da loja, toca em **Ler código**, lê o código de barras de cada produto e paga no Pix pelo app. A tela do caixa avisa: "o caixa volta sozinho quando a internet voltar".
- Só funciona nas lojas com **"Aceita pagamento com sistema offline"** ligado (Painel › App do cliente). O servidor libera o app depois de **90 segundos** sem sinal daquele caixa.
- Sem internet, o caixa usa a **lista de produtos salva** no aparelho.
- Cobrança já iniciada quando a internet cai: se o Pix ou cartão for aprovado, a venda é registrada mesmo assim quando o servidor recebe o aviso do Mercado Pago.

## 5.6 Menu do gerente (Administração)

**Como abrir:** na **tela inicial**, tocar **5 vezes seguidas no logo** e digitar o **PIN do gerente**. **3 PINs errados bloqueiam por 5 minutos.**

Opções:
- **Atualizar produtos e preços** (puxa na hora o que mudou no Painel).
- **Enviar vendas pendentes** (fila que ficou no aparelho).
- **Voz: ligada/desligada.**
- **Trocar PIN do gerente.**
- **Como travar o celular no caixa** (instruções de Fixar app no Android).
- **Modo quiosque deste tablet** (só no app Android).
- **Liberar microfone (atendimento por áudio).**
- **Maquininha de cartão (Mercado Pago):** status, **Procurar maquininhas da conta**, escolher a Point. Ao escolher, ela entra no modo caixa (PDV): **reinicie a maquininha** depois. Precisa estar ligada, com internet e logada na conta MP. Este menu é só da Point; a Moderninha se liga pelo Painel (Caixas e segurança › o caixa › Maquininha).
- **Desativar este aparelho.**

A **área do quiosque** fica neste mesmo menu, em **Modo quiosque deste tablet**, e pede o **PIN do quiosque** (ver Parte 2.5).

## 5.7 Mensagens que o comprador pode ver

| Mensagem | O que significa |
|---|---|
| "Produto não encontrado" | Código não cadastrado ou fora do mix desta loja. Use a busca da tela; a loja precisa cadastrar. |
| "Pagamento indisponível neste caixa agora. Chame o responsável pela loja." | Maquininha não vinculada ou Mercado Pago não configurado. |
| "Aguarde: pagamento em andamento na maquininha" | Há uma cobrança aberta na maquininha. |
| "Preço atualizado: …" | O preço mudou no Painel; o servidor confere o total antes de cobrar. |
| "Caixa sem internet" | Contingência (5.5). |
| "Instale o caixa para usar" | Caixa aberto no navegador sem instalar (Parte 2.3). |
| "Aparelho desativado. Ative de novo." | Desativado no Painel. Precisa de código novo. |
| "PAGAMENTO SIMULADO" / "teste: pagamento simulado" | Loja em modo teste: nada é cobrado. |

## 5.8 Anúncios na tela do caixa

Os anúncios do canal "Tela do caixa" (Painel › Anúncios) aparecem com o caixa parado e no espaço livre embaixo dos produtos do carrinho (somem quando a lista enche).

# Parte 6 · PDV do vendedor

> app.pagnow.com.br/vendedor/ · tablet deitado, operado por um(a) atendente, com maquininha. Conferido no código em 01/12/2026.

## 6.1 Ativação

Igual ao caixa: Painel › Caixas e segurança › + Ativar caixa novo. Abrir no Chrome do tablet `app.pagnow.com.br/vendedor/#c=CÓDIGO` (ou digitar o código na tela "Ative este tablet como PDV do vendedor"). Escolher a loja, nome do aparelho (ex.: "Vendedora"), criar o PIN do gerente. Depois: Chrome ⋮ › **Instalar app** e abrir pelo ícone; fixar o app (Android › Fixar app) ou usar o quiosque do app PagNow com "Tela que abre: Vendedor".

## 6.2 Tela de venda

- Produtos à esquerda (filtro **Mais vendidos**, categorias, busca "Buscar por nome ou código de barras"), **Venda atual** à direita, botões de pagamento embaixo.
- Adicionar: passar o código no leitor, tocar no produto ou buscar pelo nome.
- Quantidade: **+**, **–**/lixeira, ou tocar no número e digitar (máximo 99 por item).
- **Cancelar venda** limpa a venda atual.
- Código desconhecido: "Código não cadastrado nesta loja".

## 6.3 Item 18+

Aparece o aviso vermelho "Item 18+ na venda. Confira o documento do cliente." A cobrança só libera depois de tocar em **Documento conferido**.

## 6.4 Cobrar

- **Pix (QR na tela):** "Vire o tablet para o cliente". O cliente abre o app do banco, escolhe Pix e lê o QR. Se não ler, **Copiar código Pix** e mandar ao cliente. A tela fica verde sozinha quando o Pix cai.
- **Débito / Crédito:** o valor vai sozinho para a maquininha ("Cliente paga na maquininha. Peça para inserir ou aproximar o cartão."). **Não digitar o valor na maquininha.** Crédito sempre à vista.
- "Total conferido pelo servidor" aparece antes de cobrar.
- **Venda finalizada** (tela verde) › **Nova venda**.
- Recusado: **Tentar de novo** ou **Outra forma**. Cliente desistiu: **Cancelar cobrança**, depois **Cancelar venda**.
- "Não deu para confirmar o pagamento": esperar e tocar **Consultar de novo**. Se o cliente diz que pagou e a tela não ficou verde, **não entregar**: chamar o gerente para conferir em Painel › Vendas.
- Não dá para mexer na venda nem abrir o menu durante uma cobrança ("Termine a cobrança antes…").
- Se o app foi fechado no meio de um pagamento, ao reabrir ele consulta a cobrança em andamento sozinho.

## 6.5 Menu do gerente

Botão **≡** no canto de cima + **PIN**. 3 erros bloqueiam por 5 minutos. Opções: **Atualizar produtos e preços**, **Maquininha de cartão (Mercado Pago)** (Procurar maquininhas da conta), **Trocar PIN do gerente**, **Desativar este aparelho**.

"Pagamento indisponível. Ligue a maquininha no menu (≡)." = ainda não há maquininha ligada a este tablet.

## 6.6 O que o PDV do vendedor ainda não tem

- Login por vendedor, comissão e desconto na venda (planejados). Hoje o vendedor é identificado pelo nome do aparelho.
- Voz, câmera e anúncios (só no autoatendimento).

# Parte 7 · App do cliente (comprador / morador / hóspede)

> Link próprio de cada loja, aberto pelo QR impresso na loja. Instalável na tela inicial do celular. Usa a marca da loja (white label). Conferido no código em 01/12/2026.

## 7.1 Primeiro acesso

1. Ler o **QR da loja** (imagem colada no balcão). O app abre já na loja certa. Sem QR: "Leia o QR code da sua loja… Fale com o responsável pela loja."
2. **Primeiro acesso:** nome, casa ou apartamento (ex.: "Apto 302, Bloco B"), **CPF**, **e-mail**, **senha de 4 números** (repetir) e aceite dos Termos de uso e Política de privacidade.
3. Próximas vezes: **Já tenho cadastro** › CPF + senha.

- O CPF é usado só para entrar no app; não fica visível para outras pessoas (guardado de forma cifrada, só os últimos dígitos para reconhecer).
- **5 senhas erradas bloqueiam o acesso por 15 minutos.** A loja também pode desbloquear (Painel › App do cliente › Clientes › Desbloquear).
- **Esqueceu a senha: o morador resolve sozinho.** Na entrada do app, **Já tenho cadastro** › **Esqueci minha senha** › CPF › **Enviar código**. O código de 6 números chega no e-mail do cadastro (olhar o spam), vale 30 minutos e uma vez. Ele digita o código, cria outra senha de 4 números e já entra. Também libera quem estava bloqueado por senha errada. Limite: 5 códigos por dia.
- Cadastro antigo, sem e-mail: o app pede o e-mail ao abrir. Também dá para cadastrar ou trocar em **Minha conta** › **Dados do cadastro**. Se a pessoa esqueceu a senha e não tem e-mail no cadastro, o pedido vai para a loja: o(a) dono(a) ou gerente gera o código em Painel › App do cliente › Clientes › **Nova senha** e manda ao morador (vale 24 horas).
- Termos atualizados: o app pede o aceite de novo.

## 7.2 Abas do app

| Aba | O que faz | Quando aparece |
|---|---|---|
| **Produtos** | Lista com preço e foto, busca, filtros Todos / Disponíveis / ♥ Favoritos / Esgotados. "Últimas unidades". Em produto esgotado: **Avise-me** (o app avisa quando chegar: "Chegou na loja!"). | Sempre |
| **Ler código** | Câmera do celular lê o código de barras (lanterna, zoom, **Ler por foto**, ou digitar o número). | Sempre |
| **A pagar** | Compras que a loja registrou no nome do cliente ("vendas travadas"), para pagar no app. | Se a loja usa vendas travadas |
| **Carrinho** | Itens, quantidades e **pagar no Pix**. | Se a compra pelo celular está liberada |
| **Conta** | Nome, unidade, histórico de compras pelo app, **Sair deste celular**, termos, como excluir o cadastro ("fale com a loja"). | Sempre |

Anúncios de parceiros aparecem marcados como **"Patrocinado"** (ou "Oferta da loja"). Tocar abre o site/WhatsApp do parceiro; se houver cupom, ele é copiado.

## 7.3 O que cada loja libera (Painel › App do cliente)

1. **Apenas consulta:** vê produtos, preços e estoque. Paga no caixa ("Para comprar, use o caixa da loja").
2. **Aceita pagamento:** todos pagam com Pix no app.
3. **Aceita pagamento de clientes selecionados:** só quem a loja liberar na lista de clientes.
4. **Aceita pagamento com sistema offline:** se o caixa ficar sem internet por 90 segundos, o app libera a compra com Pix para todos; volta sozinho quando o caixa voltar. Combina com as outras.

"A compra pelo celular não está liberada agora. Pague no caixa da loja." = a loja não liberou para este cliente neste momento.

## 7.4 Pagar no app (Pix)

1. Carrinho › pagar. O app gera o Pix: **Copiar código Pix** › no app do banco, **Pix copia e cola** › colar › voltar para o app (a confirmação aparece sozinha). Ou ler o QR com outro celular.
2. "Aguardando o pagamento…" › **Compra paga · Pode levar seus produtos** (tela verde).
3. **Cancelar Pix** se desistir.
- **Maquininha da loja pelo app** (opção 5 em Painel › App do cliente, por loja): Ler código › Carrinho › **Maquininha** › Crédito ou Débito › Pagar, e passar o cartão na maquininha ao lado do caixa.
- **Cartão digitado no app:** só aparece se o(a) dono(a) cadastrou a Public Key do Mercado Pago.
- Produto 18+: o app pede a confirmação de idade (vale só a declaração; **o celular não grava câmera**).

## 7.5 Compra com o caixa sem internet

Quando o caixa da loja está fora do ar e a loja tem a opção 4 ligada, o app mostra "O caixa da loja está sem internet: a compra pelo celular foi liberada". O comprador lê o código de cada produto em **Ler código** e paga no Pix pelo carrinho. A tela fica verde quando o pagamento é aprovado. Se o cliente ainda não tem cadastro, cria em menos de um minuto.

## 7.6 Privacidade (resumo dos termos)

- Dados usados: nome e unidade, CPF (cifrado), senha (cifrada, nem a loja vê), compras e pagamentos, pedidos de "avise-me", data de último acesso e contagem agregada de anúncios.
- Não vende nem aluga dados. Compartilha só com hospedagem/banco de dados, instituição de pagamento e órgãos públicos quando a lei exige (nota fiscal).
- Cadastro: enquanto usar o app (pode pedir exclusão). Compras: prazo fiscal (em regra 5 anos). Vídeos do caixa: 1 a 30 dias.
- Pedido de exclusão, correção ou informação: com a loja (os termos de cada loja trazem o contato). Prazo de resposta nos termos da Beep: até 15 dias.

# Parte 8 · App do abastecedor

> app.pagnow.com.br/abastecedor/ · celular de quem leva mercadoria do CD para as lojas. Conferido no código em 01/12/2026.

## 8.1 Acesso

- O(a) dono(a) ou gerente gera o convite em Painel › Movimentações › **Abastecedores** › **Gerar convite** (uso único, 7 dias) e manda junto com o link do app.
- No app: **Tenho um convite** › código + e-mail + criar senha. Depois, **Entrar** com e-mail e senha.
- O abastecedor só vê estoque e movimentação. Sem financeiro, sem vendas.
- Adicionar à tela inicial do celular. Funciona com leitor de código de barras ou com a câmera.
- **Na primeira vez precisa de internet** para baixar os produtos.

## 8.2 Tela inicial (cards)

### Conferência pedida pelo gerente
Só aparece quando há pedido (Painel › Estoque › Conferências). Toque em **Contar N produtos**, bipe ou busque cada produto, digite quantos tem na loja (ou **Não tem nenhum**) e toque em **Enviar contagem**. O app não mostra o saldo do sistema, de propósito. Dá para parar e continuar depois: cada número fica guardado no aparelho. Sem internet, a contagem fica em Histórico › "Neste aparelho, para enviar" e vai sozinha. Enviar não muda o estoque: quem decide é o gerente, no Painel.

### Abastecer loja
- **Lista do dia:** listas enviadas pelo Painel (Abastecimento › Enviar para o abastecedor) ou, se o(a) dono(a) ligou "Gera a lista no celular" para esta pessoa, **Gerar minha lista**: a Inteligência monta no celular, no CD, o que tirar para cada loja de hoje, na ordem da rota. Bipado sai da lista ("Já pegou"); "Tudo da lista pego. Confira e toque em Registrar." Itens **Urgente** destacados. Precisa de internet para gerar.
- **Levar do CD para a loja** (avulso): bipa o que levou, informa a quantidade, sai do CD e entra na loja.
- **Ver produto na prateleira:** bipa e vê o **padrão desta loja**: quanto deveria ter na prateleira (máximo), o mínimo, o que o sistema diz que tem, **quanto falta para completar**, preço na loja e o saldo em cada local.

### Movimentação de produto
| Tipo | O que faz |
|---|---|
| Voltou da loja para o CD | Sai da loja e volta ao estoque do CD |
| Produto vencido | Sai do estoque como perda (vencido), pelo custo |
| Produto avariado | Sai do estoque como perda (avaria), pelo custo |
| Consumo de colaborador | Sai do estoque no nome de quem consumiu, com o desconto dele, para descontar |
| Trocar de loja | Sai de uma loja e entra em outra |

Para consumo, escolher o colaborador (cadastrado no Painel › Movimentações › Colaboradores). Observação opcional. **Registrar**.

### Histórico
Últimos 60 dias, com filtros. Mostra o que está **"Neste aparelho, para enviar"** (aguardando internet; dá para descartar) e o que já está **"No sistema"**.

## 8.3 Sem internet

Tudo o que é registrado sem internet fica guardado no celular e é reenviado sozinho quando a conexão volta (cada registro tem identificação única, então não duplica).

## 8.4 Erros comuns

- "Esta loja não está liberada para você": o abastecedor não tem essa loja liberada.
- "Código não cadastrado" / "Produto fora do cadastro deste aparelho": produto sem cadastro ou cadastro desatualizado no celular (abrir com internet para atualizar).
- "Nenhum colaborador cadastrado": cadastrar no Painel › Movimentações › Colaboradores.
- "Nada para levar agora: as lojas estão abastecidas": a Inteligência não viu falta.
- Registro errado: o(a) dono(a) ou gerente **desfaz** no Painel › Movimentações (o abastecedor não desfaz).

# Parte 10 · Pagamentos

> Pix, débito, crédito, estorno e contingência. Conferido no código em 01/12/2026.

## 10.1 Como o dinheiro anda

- Todo pagamento real passa pela **conta Mercado Pago do próprio cliente** (a credencial que o(a) dono(a) cadastra no Painel). O dinheiro cai direto para a loja; o PagNow não segura dinheiro.
- O servidor confere o total da compra antes de cobrar (preço do cadastro, não o do tablet).
- A venda só é gravada quando o **Mercado Pago confirma** o pagamento. Por isso "tela verde" é a prova de que pagou.
- Proteções: o caixa cancela a cobrança antes de liberar outra forma de pagamento (nunca cobra duas vezes a mesma compra). Se mesmo assim entrarem dois pagamentos para a mesma compra, ou valor diferente, a cobrança fica marcada como **pagamento em dobro** ou **valor divergente**, para conferir e estornar no Mercado Pago.
- Loja em **modo teste**: nada é cobrado, o caixa mostra "PAGAMENTO SIMULADO" e a venda fica marcada "teste".

## 10.2 Pix

- **Caixa e PDV do vendedor:** QR dinâmico do Mercado Pago na tela. O cliente abre o app do banco › Pix › ler QR (no vendedor também há "Copiar código Pix"). Confirmação automática (aviso do Mercado Pago ao servidor). O caixa espera até 5 minutos.
- **App do cliente:** Pix copia e cola ou QR; confirmação aparece sozinha.
- O extrato do Mercado Pago mostra o **nome da loja** na venda Pix (vendas antigas, até 30/11/2026, apareciam como "Clientecaixa").
- Exige chave Pix cadastrada na conta Mercado Pago do cliente.

## 10.3 Débito, crédito e aproximação

- Pela maquininha ligada a cada caixa: **Moderninha Smart 2** (PagBank) pela **ConnectTEF**, que é a padrão, ou **Point Smart 2** (Mercado Pago) em modo PDV. O valor vai sozinho para a maquininha: **ninguém digita valor nela**.
- **Para onde vai o dinheiro do cartão:** Moderninha, conta PagBank do cliente. Point, conta Mercado Pago do cliente. O Pix cai sempre na conta Mercado Pago.
- **Crédito sempre à vista (1x)**, sem tela de parcelamento.
- A maquininha desiste em 3 minutos; o caixa, em 4.
- O extrato do Mercado Pago mostra o nome da loja/caixa configurado no app Mercado Pago para aquela Point.
- **App do cliente:** Pix sempre; cartão digitado só com a Public Key do Mercado Pago cadastrada; maquininha da loja se a loja ligou a opção 5.
- A ligação antiga da PagBank por Bluetooth não é mais usada. A PagBank de hoje é a **Moderninha Smart 2 pela ConnectTEF**.

## 10.4 Taxas

O(a) dono(a) informa as taxas do seu plano Mercado Pago em Painel › Financeiro › **Taxas** (Pix, débito, crédito à vista). Servem para calcular o líquido e o resultado. A taxa real é a do contrato do cliente com o Mercado Pago (que pode mudar de faixa todo mês pelo faturamento); o atendente não informa taxas do Mercado Pago como garantidas: orienta a conferir no app ou site do Mercado Pago, em taxas e prazos.

## 10.5 Estorno (devolver o dinheiro)

- Onde: **Painel › Vendas › Resumo do dia › Estornar**, na venda paga (débito, crédito ou Pix real).
- **Só o(a) dono(a) estorna.** (Se um gerente tentar, o servidor recusa.)
- O estorno é **total**: devolve o valor inteiro no Pix ou no cartão do cliente e **os produtos voltam ao estoque**. A NFC-e da venda é **cancelada automaticamente** na SEFAZ.
- Estorno feito direto no Mercado Pago também é reconhecido pelo sistema.
- Prazo de o dinheiro aparecer para o cliente: segue as regras do Mercado Pago e do banco/cartão do cliente (não prometer prazo).
- Estorno parcial (devolver só um item) não existe no Painel hoje: escalar.

## 10.6 Contingência (caixa sem internet)

- O caixa manda sinal a cada 30 s. Sem sinal por **90 s**, nas lojas com **"Aceita pagamento com sistema offline"**, o app do cliente libera a compra com Pix, e o caixa mostra o QR do app.
- No celular vale só a confirmação de 18+, sem câmera.
- Tudo volta sozinho quando o caixa volta. Histórico em Painel › Caixas e segurança › "Quando o caixa ficou sem internet".
- Loja sem essa opção ligada: sem internet não há como cobrar. O comprador precisa esperar a internet voltar.

## 10.7 Conferir uma venda

- Painel › Vendas › **Conferir com vídeo**: pelo horário da câmera, acha o atendimento, mostra o que foi pago, o que passou pelo carrinho e não foi pago, o **ID do Mercado Pago** e o vídeo.
- O número "Transação" do app Mercado Pago não é o mesmo ID mostrado no Painel. Para cruzar, use **horário + valor + forma de pagamento**.
- "O Mercado Pago aprovou, mas a venda não ficou registrada": conferir no Mercado Pago pelo ID e escalar para a equipe PagNow.

# Parte 11 · NFC-e (nota do consumidor) e entrada de notas de compra

> Conferido no código em 01/12/2026. O atendente explica o funcionamento; **tributação (NCM, CSOSN, CFOP, ST) é decisão do contador do cliente**.

## 11.1 NFC-e: como funciona

- O **servidor** emite a NFC-e de **cada venda paga**, com o certificado A1 da empresa, direto na SEFAZ. O tablet não emite nada.
- Venda **estornada** → a nota é **cancelada automaticamente**.
- Produto marcado **"Não emite nota fiscal"** fica fora da nota; se todos os itens da venda forem assim, a venda fica "Sem nota" (não gasta número).
- Configuração (só o(a) dono(a)): **Painel › Configurações › Nota fiscal do consumidor · NFC-e**:
  1. **Empresa emitente** ("Preencher pelo CNPJ" e conferir o endereço).
  2. **Certificado digital A1** (.pfx) + senha + **CSC** (código de segurança, pedido pelo contador na SEFAZ). Ficam guardados só no servidor, num cofre criptografado; nunca voltam para o navegador nem para o tablet.
  3. **Numeração:** série e próximo número (combinar com o contador; não repetir série usada em outro emissor).
  4. **Testar conexão com a SEFAZ**, emitir em **homologação**, e só então **Ligar produção** ("Emita uma nota de teste autorizada primeiro").
  5. **Emitir NFC-e automaticamente em toda venda paga** (ligar).
- O certificado precisa ser do **mesmo CNPJ** da empresa no PagNow (o sistema recusa outro). Troca de CNPJ: equipe PagNow.

## 11.2 Status da nota (Painel › Vendas, coluna Nota fiscal)

| Status | Significa | O que fazer |
|---|---|---|
| Autorizada · nº X | Nota válida | Botões **XML** e **Ver na SEFAZ** |
| Enviando | Na fila, sendo enviada | Aguardar alguns minutos |
| Contingência | Emitida em contingência | Aguardar a transmissão |
| Rejeitada | A SEFAZ recusou; o motivo aparece embaixo | Em geral é cadastro fiscal do produto: mandar a mensagem ao contador, corrigir o produto no Painel e tocar **Reenviar** |
| Cancelada | Venda estornada ou cancelada | Nada |
| Sem nota | Venda sem nota (itens "Não emite nota") ou nota não gerada | Se deveria ter nota: **Emitir** |
| · teste | Nota em homologação (sem valor fiscal) | Nada |

## 11.3 Cadastro fiscal do produto

Em Painel › Produtos › Editar › **Fiscal**: NCM, CEST (opcional), origem e **grupo fiscal** (define CSOSN, CFOP e PIS/COFINS). A entrada de nota de compra sugere NCM e grupo pela nota do fornecedor. "Configurar minha loja" gera a **Lista para o contador** (planilha com NCMs para conferir).

## 11.4 Entrada de notas de compra (NF-e e cupom)

Menu **Entrada de notas**. Quatro caminhos:

1. **Atualizar notas:** busca na SEFAZ as notas emitidas para o CNPJ da empresa. Depois de uma busca, a próxima libera em 15 minutos a 1 hora (regra da SEFAZ). A busca pode demorar; a lista se atualiza quando terminar.
2. **Buscar pela chave de acesso:** os 44 números do DANFE; o sistema baixa o XML.
3. **Arrastar o XML** da nota (ou clicar e escolher o .xml).
4. **Compra com cupom fiscal** (atacarejo/supermercado que só dá cupom NFC-e): **Ler QR code do cupom** com a câmera (lanterna, zoom), **Ler por foto**, ou colar a chave/link do QR. Os itens vêm da SEFAZ. Cupom não traz NCM/ST: produto novo entra sem fiscal, para o contador completar. Funciona no celular.

Lista "Notas emitidas para a empresa": filtros **Prontas para conferir**, **Aguardando XML**, **Canceladas**. Botões **Conferir** e **Ignorar** (sai da lista; dá para lançar depois pela chave).

**Notas antigas:** se o estoque já foi contado depois delas, marque **Ignorar** para não somar em dobro. Nota antiga fora do prazo da SEFAZ pode nunca trazer o XML: peça o XML ao fornecedor e arraste.

## 11.5 Conferência da nota

Para cada item: Produto, Situação, Unidades, Custo antigo, Custo atual, Preço de venda (editável), Margem/Lucro. Destaques:
- **Sem cadastro** (amarelo): entra como produto novo ao lançar, ou **vincule** a um existente ("É este", "Ver outros", "Vincular ao cadastro"). Dê nome a todos os novos.
- **Parecidos para confirmar**: sugestão pelo nome.
- **Custo mudou**: alerta; o preço só muda se você digitar um novo.
- **Produto inativo**: "Ativar produto" (volta para venda, abastecimento e compras).
- **Fiscal a corrigir**: NCM ou ST diferente do cadastro; o sistema mostra o que muda.
- **Unidades por embalagem / Fator de compra**: quantas unidades vêm em cada caixa/fardo (fica no cadastro; a lista de compras passa a sair em embalagens).
- **Destino do estoque**: CD ou loja.
- **Produtos novos entram nos portfólios** escolhidos.
- **Pagamento**: lido da nota (boleto/parcelas, à vista), ou pelo prazo do fornecedor, ou manual (forma, vencimento, dividir em parcelas, código do boleto). Vai para **Contas a pagar**. Opção "Não gera conta a pagar" (bonificação, troca).
- **Concluir**: lança no estoque. **Não dá para desfazer pelo Painel**: confira as quantidades antes.

Ao lançar, o pedido daquele fornecedor na Agenda e rota fica "recebido" sozinho.

# Parte 12 · Inteligência

> Painel › Inteligência. O "cérebro do negócio": cruza vendas, estoque, compras e margem de todas as lojas e diz o que fazer. Funciona **por regras e estatística, sem IA externa**. A IA é um extra opcional. Conferido no código em 01/12/2026.

## 12.1 Onde ela aparece

- **Início › Central de ações:** as ordens do dia (o que fazer agora), da mais urgente para a menos, cada uma com o botão que resolve.
- **Inteligência:** as análises, em abas.
- **Compras, Abastecimento, Mínimo e máximo, Agenda e rota, app do abastecedor:** as listas são calculadas por ela.
- **Sino e notificação:** resumo diário às 8h e avisos importantes.
- Botões **"Preencher com a Inteligência"** nos cadastros (colaboradores, agenda da logística, embalagens): ela sugere, o(a) dono(a) confere e grava.

## 12.2 Abas

| Aba | O que mostra |
|---|---|
| **Lojas** | Por loja: **Em falta agora**, **Acabam até o abastecimento** (Montar abastecimento), **Pedido de compra sugerido**, **Dinheiro parado**. |
| **Metas do dia** | Vendido hoje, meta de hoje, o normal até esta hora, projeção do dia, comparação com ontem. |
| **Margem** | Margem da rede, lucro bruto de 90 dias, **vendendo abaixo do custo** (com o prejuízo por semana e o que o cérebro viu: fardo cadastrado como unidade, código trocado, custo subiu, preço), **custo subiu na última nota**, margem por loja (vendeu, custo, taxas, lucro, perdas), produtos que mais deram perda (vencidos/avariados), mais vendidos com margem abaixo da meta (com preço sugerido). |
| **Não pode faltar** | Entram sozinhos os produtos da **curva A** (80% do faturamento) e os que vendem quase todo dia; dá para marcar outros. Mostra lojas em falta/acabando. |
| **Parados** | **Sugestão: inativar** (sem venda em 90 dias e sem estoque; marcar e "Inativar marcados"), candidatos a sair do portfólio, parados na prateleira. |
| **Caixas e segurança** | Caixas no ar (sinal a cada 30 s), contingência agora, ocorrências hoje e em 7 dias (compras canceladas, itens tirados do carrinho, pagamentos recusados), por loja, marcando **"fora do normal"** (hoje mais que o dobro da média dos últimos 30 dias, com 3 ou mais). Atalho para as gravações. |

## 12.3 Pergunte

Caixa de pergunta no topo da Inteligência. Aceita texto ou **voz** ("Conversar por voz", precisa de Chrome ou Edge e do microfone liberado no navegador). Funciona **sem IA**: responde com os números do motor interno (vendas, faltas, metas, margem, o que levar, o que comprar, "inativar X" / "reativar X") e tira **dúvidas de uso** lendo este manual.

- Dúvida de uso: comece com "como", "onde" ou "não consigo". Exemplos: "como estorno uma venda?", "onde ligo a maquininha no caixa?", "não consigo entrar no Painel".
- A resposta mostra o trecho do manual e botões "Ajuda: …" com assuntos parecidos.
- Pergunta de números: cite a loja e o período ("quanto vendeu ontem na Loja Centro?").

**IA externa (opcional):** o(a) dono(a) pode conectar a própria conta de IA em Inteligência › IA externa. Sem a conexão, tudo funciona normalmente sem IA.

## 12.4 Ajustes da inteligência

Botão **Ajustes** (prazos que ela usa):
- Dias entre abastecimentos · Prazo de entrega (dias) · Dias entre compras · Dias de folga · Parado depois de (dias) · Meta de margem (%).

As datas da **Agenda e rota** (dias de pedido e de entrega por fornecedor, dias em que o carro passa em cada loja) deixam as listas mais certas.

## 12.5 Regras de negócio

- Recomendações contam por **produto** ("3 produtos para levar"), com a quantidade de cada um no detalhe.
- Produtos **inativos** ficam fora de tudo (compras, abastecimento, mín/máx, parados, avisos).
- Pedido ao fornecedor sai na embalagem cadastrada e **sem preço**.
- Ela **sugere**; quem decide e grava é o(a) dono(a)/gerente. Inativar produtos, por exemplo, é sempre confirmado item a item.

## 12.6 Dúvidas comuns

- **"A lista está estranha / pede quantidade enorme":** conferir mínimo e máximo da loja, fator de embalagem do produto (caixa cadastrada como unidade distorce), e se o estoque do CD e das lojas está correto (notas lançadas, abastecimentos registrados).
- **"Diz que está em falta, mas tem na prateleira":** o estoque do sistema está diferente do físico. Registrar o abastecimento que não foi registrado, ou acertar pela Contagem de estoque, no app do abastecedor (dono(a) ou gerente).
- **"Não recebo a notificação das 8h":** ativar em cada aparelho (Configurações › Avisos da inteligência › Notificação neste aparelho) com o Painel instalado, e o(a) dono(a) marcar a pessoa em "Quem recebe".
- **"O botão de IA não aparece":** a conexão com IA não está cadastrada (é opcional). O Pergunte funciona sem ela.

# Parte 14 · Solução de problemas (FAQ com casos reais)

> Cada item: sintoma → causa provável → o que fazer. Casos marcados **(caso real)** já aconteceram em loja. Antes de qualquer passo, pergunte: qual loja, qual tablet (autoatendimento ou vendedor), horário e, se der, uma foto da tela.

## Pagamento

**"Pagamento indisponível neste caixa agora" / "Pagamento indisponível. Ligue a maquininha no menu (≡)"**
Não há maquininha ligada a este caixa, ou ela está sem resposta.
**Moderninha (ConnectTEF):** ligada, no Wi-Fi e com o aplicativo ConnectTEF aberto. No Painel › Caixas e segurança › o caixa › Maquininha, conferir se o número de série é o da etiqueta e se ela é a principal. Se acabou de ligar, fechar e abrir o caixa.
**Point:** ligar a Point, conferir que está logada na conta MP da loja, e no tablet: menu do gerente › Maquininha › Procurar maquininhas da conta › escolher › reiniciar a Point. Se a busca não acha nenhuma: o(a) dono(a) confere a credencial em Painel › Configurações › Maquininha (Parte 2.8).

**A maquininha não recebe o valor (caso real, 24/11/2026)**
**Moderninha (ConnectTEF):** quase sempre é o Wi-Fi dela desligado, o aplicativo ConnectTEF fechado ou número de série de outro caixa.
**Point:** fora do modo PDV ou sem loja/caixa no app MP. → No app Mercado Pago: criar loja + caixa para a Point, ativar modo PDV (integrado), escolher de novo no tablet e **reiniciar a Point**.

**Aparece a tela de parcelamento na Point**
Não deveria (crédito é sempre 1x). → Anotar o horário e escalar.

**Cliente diz que pagou o Pix, mas a tela não ficou verde**
O aviso do Mercado Pago pode atrasar. → Esperar 1 minuto e tocar **Consultar de novo**. Se o Pix foi pago, a venda é registrada sozinha. **Não entregar sem tela verde.** O gerente confere em Painel › Vendas (e "Não pagas"). Se o dinheiro saiu do cliente e a venda não aparece em 10 minutos: escalar com horário e valor.

**"Não deu para confirmar o pagamento"**
Passou do tempo (Pix 5 min, cartão 4 min) ou caiu a internet. → Conferir a tela da maquininha. Se aprovou, a venda é registrada sozinha. Tocar Consultar de novo.

**Pagamento recusado**
Recusa do banco/cartão. → Tentar de novo ou outra forma.

**Gerente tenta estornar e dá erro "Só o dono pode mudar a credencial"**
O estorno é só do(a) dono(a) (a mensagem do erro é genérica). → Pedir ao(à) dono(a) que entre no Painel e estorne.

**Venda no extrato do Mercado Pago aparece como "Clientecaixa" (caso real, 30/11/2026)**
Nome antigo do pagador Pix. Desde 30/11/2026 o Pix mostra o nome da loja. Na Point, o nome vem da loja/caixa configurados no app Mercado Pago (renomear lá). Para achar de qual loja é uma venda antiga: cruzar horário + valor + forma em Painel › Vendas.

**Pagamento em dobro / valor divergente**
O sistema marca e não grava a segunda cobrança como venda. → Conferir no Mercado Pago e estornar lá o pagamento extra. Escalar se precisar.

## Leitor de código de barras

**Leitor USB não lê nada (caso real, loja da rede, 30/11/2026, tablet Positivo)**
Tablet sem OTG ou adaptador OTG incompatível. → Trocar o adaptador OTG, conferir/ligar OTG nas configurações do tablet, testar outro leitor, ou usar leitor **Bluetooth em modo teclado** (funcionou). Enquanto isso, escolher produtos pela tela.

**Leitor lê, mas "Produto não encontrado"**
Código sem cadastro, produto inativo, sem preço ou fora do portfólio desta loja, ou código de caixa/pack (só de compra). → Painel › Produtos: buscar pelo código, conferir "À venda" na loja e preço. Depois: menu do gerente › Atualizar produtos e preços.

**Bipar o mesmo produto duas vezes**
É o comportamento certo: soma +1 no carrinho (ajuste com –).

## Tablet e caixa

**Tela branca ou travada**
→ Fechar e abrir o app PagNow (no quiosque: 5 toques na logo › PIN do gerente › Modo quiosque deste tablet › PIN do quiosque › Recarregar o caixa). Vendas pagas não se perdem.

**Produto não aparece ou preço antigo no tablet**
Mudanças levam até 10 minutos. → Menu do gerente › **Atualizar produtos e preços**. Se ainda faltar: conferir em Painel › Produtos se está ativo e à venda nesta loja, com preço.

**"Instale o caixa para usar"**
Caixa aberto no navegador sem instalar. → Instalar o app (ou ⋮ › Instalar app) e abrir pelo ícone; ou 5 toques no logo + PIN libera naquele aparelho.

**"Aparelho desativado. Ative de novo."**
Foi desativado no Painel. → Gerar código novo e ativar.

**Código de ativação não funciona**
Vale uma vez e tem validade (data/hora mostrada ao gerar). → Gerar outro em Painel › Caixas › + Ativar caixa novo. Conferir que digitou 8 caracteres (letras e números).

**Ativei na loja errada**
O código serve para qualquer loja da empresa. → Desativar o aparelho no Painel e ativar de novo com código novo, escolhendo a loja certa.

**PIN do gerente: "3 erros: bloqueado por 5 minutos"**
→ Aguardar 5 minutos. Esqueceu o PIN: Parte 13.5.

**Quiosque: preciso mexer no Wi-Fi**
→ Na tela inicial do caixa, 5 toques seguidos na **logo da loja** › PIN do gerente › **Modo quiosque deste tablet** › PIN do quiosque › **Ajustes do Android por 5 minutos**. Esse botão abre as configurações do próprio tablet, onde fica o Wi-Fi. Depois de 5 minutos o caixa volta sozinho para a tela, travado de novo; se não deu tempo, é só repetir.

**Quiosque: esqueci o PIN do quiosque**
→ Trocar pelo Painel (Caixas › Quiosque). O tablet precisa de internet para receber.

**Queda de energia**
Com o app PagNow, quando o tablet liga de novo o caixa abre sozinho. Deixar sempre na tomada. Se a bateria zerar, alguns tablets só ligam apertando o botão.

**O caixa fala muito / o cliente não quer voz**
→ Menu do gerente › **Voz: ligada** (toca para desligar).

**Atendimento por áudio não ouve**
→ Menu do gerente › **Liberar microfone** e permitir no Android.

**Cards de categorias não aparecem no caixa**
A loja precisa ter 2 ou mais categorias com produtos. → Painel › Configurar minha loja › **Organizar categorias**.

**Produto aparece na categoria errada (caso real, 30/11/2026)**
Categoria automática pelo nome/NCM. → Corrigir a categoria no cadastro do produto ou ajustar o Dicionário de categorias (dono(a)) e Organizar de novo.

## Sem internet

**Caixa mostra "Caixa sem internet"**
→ Se a loja tem "Aceita pagamento com sistema offline": o cliente compra pelo app (Pix). Conferir o Wi-Fi da loja. Volta sozinho quando a internet voltar.

**Comprador lê o QR no caixa sem internet e o app não deixa comprar (caso real, 26/11/2026, corrigido)**
Antes, outro aparelho com sinal na mesma loja segurava a liberação; hoje a liberação vale por caixa. → Conferir se a loja tem a opção 4 ligada e se já passaram 90 s sem sinal. Persistindo: escalar.

**No app, tudo aparece "Esgotado"**
Loja sem estoque lançado. O app só mostra esgotado quando a loja controla estoque. → Lançar notas/abastecimentos; escalar se persistir.

## App do cliente

**Não consigo entrar / senha errada**
5 erros bloqueiam por 15 minutos. → Aguardar ou a loja desbloqueia (Painel › App do cliente › Clientes › Desbloquear). Esqueceu a senha: no app, **Esqueci minha senha** › CPF; o código chega no e-mail do cadastro e o morador cria outra sozinho. Sem e-mail no cadastro, a loja gera o código em Clientes › **Nova senha**.

**"A compra pelo celular não está liberada agora"**
A loja não libera compra no app para este cliente agora. → Pagar no caixa da loja.

**A câmera do celular não lê o código (caso real, 29/11/2026, corrigido)**
→ Boa luz, código inteiro e reto, usar zoom/lanterna, **Ler por foto** ou digitar o número embaixo das barras.

**Quero excluir meu cadastro**
→ Pedido à loja (dados de contato nos termos).

## Painel e gestão

**Não recebo o e-mail de "Esqueci minha senha"**
→ Olhar o spam; aguardar 1 minuto entre pedidos; conferir o e-mail. Persistindo: escalar.

**"Este login não tem acesso de dono(a) ou gerente"**
O login não é dono(a)/gerente desta empresa (ou é de abastecedor). → Abastecedor usa o app do abastecedor. Dono(a) pedindo acesso para alguém: ele(a) mesmo(a) convida em Cadastros › Equipe › **Acesso ao Painel**.

**"Atualizar notas" não traz a nota**
A SEFAZ libera nova busca só depois de 15 min a 1 h; a nota pode estar "Aguardando XML". → Esperar, ou buscar pela chave de acesso, ou arrastar o XML. Nota antiga fora do prazo: pedir o XML ao fornecedor.

**Lancei a nota errada**
Não desfaz pelo Painel. → Escalar.

**Nota fiscal (NFC-e) rejeitada**
Em geral é o cadastro fiscal do produto. → Copiar a mensagem de erro (aparece embaixo do status), mandar ao contador, corrigir o produto e tocar **Reenviar**.

**Consulta do QR da nossa NFC-e no site da SEFAZ-CE dá erro 236 (caso real, 26/11/2026, em investigação)**
As notas estão autorizadas no sistema, mas o site público da SEFAZ-CE não as mostra pela consulta do QR. → Não é falha da venda. Registrar e escalar; não afirmar a causa.

**Estoque negativo**
Venda sem entrada lançada (nota não lançada ou abastecimento não registrado). → Lançar a nota / registrar o abastecimento.

**A Inteligência sugere comprar muito/pouco**
→ Ver Parte 12.6.

**Notificação no celular não chega**
→ Configurações › Avisos da inteligência › Notificação neste aparelho › Ativar, com o Painel instalado no celular; o(a) dono(a) marca a pessoa em "Quem recebe"; "Mandar um teste".

# Parte 15 · Novidades de dezembro de 2026

> Funções que entraram depois da primeira versão deste manual. Conferido em 19/12/2026.

## Maquininha Moderninha Smart pela ConnectTEF (padrão)

Desde 18/12/2026 a maquininha padrão do PagNow é a **Moderninha Smart 2** (PagBank) ligada pela **ConnectTEF**. A Point do Mercado Pago continua aceita.
- **Ligar a conta:** Painel › Configurações › cartão **ConnectTEF**: o(a) dono(a) cola a chave da API do portal ConnectTEF e salva. O Painel mostra uma vez o token do aviso; ele vai no portal ConnectTEF em Webhook (endereço terminado em cartao?wh=connecttef).
- **Ligar a maquininha a um caixa:** Painel › Caixas e segurança › Aparelhos › escolher o caixa › Maquininha › ConnectTEF › número de série da Moderninha (está na etiqueta de trás). Cada série fica em um caixa só.
- A maquininha precisa estar **ligada, no Wi-Fi e com o app da ConnectTEF aberto**. Cobrança que não chega na maquininha quase sempre é Wi-Fi desligado.
- O valor vai sozinho para a maquininha: ninguém digita valor.
- Para trocar de maquininha num caixa, mude a série no mesmo lugar. A maquininha antiga fica de reserva.

## Promoções

Painel › **Promoções** › Promoções. Tipos: **De/Por** (preço fixo), **% de desconto**, **A partir de** (preço menor a partir de X unidades), **Leve e pague** (ex.: leve 3 pague 2), **Kit/Combo** e **Perto de vencer** (usa os vencimentos registrados).
- Escolha produtos, lojas e datas. Vale no caixa, no PDV do vendedor e no app do cliente.
- Se um produto cair em duas promoções, vale a de **maior desconto**. Cupom vale por cima do preço da promoção.
- O desconto é calculado no servidor (o tablet não consegue mudar o preço).
- "Perto de vencer" aparece para o cliente só como "Promoção", com o selo de desconto.

## Cupons de desconto

Painel › **Promoções** › Cupons de desconto. O cliente toca **"Tenho um cupom"** no caixa ou no app e digita o código.
- Cada cupom tem desconto (percentual ou em reais), lojas, validade e um **beneficiário** (síndico, unidade, colaborador, parceiro…) com bonificação opcional sobre o que foi comprado com o cupom. O Painel mostra a bonificação a pagar (o pagamento é feito por fora).
- Cupom de 100%: a compra termina sem pagamento e sem nota fiscal.
- Muitos códigos errados seguidos bloqueiam o aparelho por 15 minutos.

## Bloqueio facial

Painel › **Prevenção** › Bloqueio facial. Impede que uma pessoa com ocorrência registrada compre no caixa.
- Só entra quem tem **ocorrência** (relato com data, hora, loja e vídeo). O cadastro vence em **12 meses**.
- Cadastre pelo **vídeo da ocorrência**: o Painel tira vários rostos no mesmo formato da câmera do caixa (o ideal é 8 ou mais).
- A comparação é feita no próprio tablet. Quem não está na lista não é guardado.
- Quando bate, o caixa mostra "Compra não autorizada!", pede para devolver os produtos e avisa o(a) dono(a) e o gerente.
- **Liberar** (ex.: a pessoa regularizou): dono(a), gerente ou suporte, na mesma tela. "Foi engano" tira a leitura errada.
- Liga e desliga por loja. O caixa mostra o aviso "Caixa equipado com reconhecimento facial".

## Vencimentos

Painel › **Estoque** › Vencimentos.
- No app do abastecedor, cada item abastecido pede a data de vencimento (foto da embalagem ou digitada) ou "sem vencimento".
- A lista mostra o que vence primeiro, por loja, com filtros. Marque **Vendido** ou **Retirado** quando resolver; "Reabrir" desfaz.
- Produtos perto de vencer podem virar promoção automática (Promoções › Perto de vencer).

## Quebras e conferência de estoque

- **Quebras:** Painel › Estoque › Quebras. Mostra as perdas registradas pelo app do abastecedor (Movimentação de produto) com motivo: vencido, avariado, quebra, furto ou sumiço, consumo. Mostra valor de custo por loja e por produto.
- **Consumo a descontar:** o que colaboradores consumiram, para descontar (com o desconto de cada colaborador).
- **Conferência por amostragem:** o gerente pede em Painel › Estoque › **Conferências** › **Pedir conferência** (loja, critério, quantidade e prazo); quem abastece conta no app sem ver o saldo; o resultado volta para o Painel e o gerente decide se toca em **Acertar estoque**.
- **Conferência de estoque (na hora, só dono(a) ou gerente):** pelo app do abastecedor, conta-se o produto na prateleira. A diferença vira perda ou sobra, com produto, loja e data. Não é preciso contar a loja inteira.

## Atualizar o app dos tablets

- Painel › Caixas e segurança › Aparelhos: coluna **Versão** de cada caixa. Botão **Atualizar app dos tablets** (por loja) ou **Atualizar** (por caixa).
- O tablet baixa e instala **só com o caixa parado**. Se o Android pedir um toque para instalar, o Painel avisa e o tablet tenta de novo em 6 horas.
- Funciona a partir do app 0.1.42. Tablet com versão mais antiga precisa instalar o app novo **uma vez à mão** (link direto do arquivo pagnow.apk).
- No tablet: menu do gerente › Administração mostra a versão do app e da tela, com o botão **Atualizar o app**.

## Reinício automático de madrugada

O caixa se reinicia sozinho **a cada 3 dias, às 2h**, só se estiver parado (sem compra, sem cobrança, sem alarme). Se estiver ocupado, tenta a cada 5 minutos até as 4h. Volta direto na tela do caixa. Precisa do app 0.1.40 ou mais novo.

## Trava antifurto do tablet

Liga em Caixas e segurança › Aparelhos › caixa › Quiosque › **Trava antifurto** (precisa do quiosque ligado).
- Dispara a sirene quando o tablet sai do carregador e se mexe, perde o Wi-Fi da loja depois de sair do carregador, ou é desligado sem PIN e religado fora do carregador. Desligar e religar no carregador (reiniciar no lugar) não toca a sirene: só manda o aviso ao(à) dono(a) na hora em que desliga.
- Durante o alarme grava vídeo e áudio (até 3 minutos, guardados 30 dias, só dono(a) e gerente veem) e avisa no celular.
- **Desarmar ou fazer manutenção:** PIN do quiosque no tablet (30 minutos de manutenção) ou pelo Painel.
- Bloquear o botão de desligar só funciona com o tablet em **proteção total** (tablet preparado do zero pelo QR de preparação).

## Produtos sem estoque no caixa

Painel › Caixas e segurança › opção **Produtos sem estoque**, por loja:
- **Mostrar apagado:** aparece com "Produto em falta", sem poder tocar.
- **Tirar da prateleira:** some do caixa e do app até o estoque voltar.
- **Só o que tem estoque:** mostra só os produtos com saldo.
- Bipar o código de barras vende sempre, mesmo sem saldo.
- **Últimas unidades** (App do cliente): mostra o aviso quando o saldo chega ao número escolhido (padrão 3; 0 desliga).
- Produto marcado como **"Não controla estoque"** (ex.: pão entregue direto na loja) aparece sempre e não baixa estoque.

## Caixa só Pix e só toque

Opções por loja em Caixas e segurança:
- **Só Pix:** débito e crédito somem; o botão Pagar já gera o QR do Pix.
- **Só toque:** o caixa abre direto na lista de produtos por mais vendidos, sem pedir código de barras.
- **Mais vendidos:** categoria automática com os campeões de cada loja.

## Etiquetas com código de barras e QR

Painel › **Produtos** › Etiquetas. Para produtos sem código de fábrica (ex.: artesanato).
- Gera código interno em lote e imprime em A4 (21 por folha) ou rolo (60×40 ou 50×30).
- O QR abre a ficha do produto no celular do cliente, com preço e a marca da loja, sem cadastro.

## PDV do vendedor: trocar de loja e Pix copia e cola

- Toque no nome da loja no topo para trocar de loja, sem ativar de novo. Não troca com venda ou cobrança aberta.
- **Pix copia e cola:** mostra o código com Copiar, Enviar e WhatsApp. Vale 29 minutos. Uma cobrança aberta por aparelho.

## Verificação em duas etapas no Painel

O(a) **dono(a)** entra no Painel com e-mail, senha e o código de 6 números do app autenticador (Google Authenticator, Microsoft Authenticator ou similar).
- Primeiro acesso: o Painel mostra um QR para ler no app autenticador.
- **Perdeu o celular do autenticador:** chame o suporte PagNow no WhatsApp. Um técnico confirma a identidade por chamada de vídeo com documento e apaga o código antigo. Depois é só entrar com o mesmo e-mail e senha e ler o QR novo.
- **Esqueceu qual era o e-mail, trocou de e-mail ou não consegue usar o "Esqueci minha senha":** chame o suporte PagNow no WhatsApp. Depois de confirmar quem é, um técnico envia o link para criar a nova senha. O código do celular continua o mesmo.
- O suporte nunca pede senha nem o código de 6 números. Os(as) outros(as) donos(as) da empresa recebem um aviso por e-mail quando um acesso é recuperado.
- Trocar credenciais de pagamento exige a verificação feita.

## Licença, teste grátis e pausa

- Teste grátis de 30 dias em app.pagnow.com.br/teste/ (com a loja do cliente ou com dados de demonstração).
- O Painel mostra quantos dias faltam. No fim do teste sem assinatura, os caixas e o app do cliente **pausam sozinhos** (os dados ficam guardados).
- Para assinar ou prorrogar, fale com o suporte PagNow. A assinatura é liberada na hora.

## Suporte rápido (WhatsApp)

O botão **Suporte rápido** fica no canto de baixo, à direita, em todas as telas do Painel. Ele abre a conversa com o suporte PagNow no WhatsApp, 24 horas. Para o suporte ver os dados da empresa, o número precisa estar em Configurações › Suporte › Contatos do suporte.

## Manual ilustrado (Ajuda › Manual)

O Painel tem um manual com a tela de cada passo. Abra **Ajuda › Manual** no menu. Dá para buscar por palavra, filtrar por parte do sistema (Painel, Caixa, App do cliente, Abastecedor, Vendedor e Problemas) e tocar em **Abrir esta tela** para ir direto ao lugar. O mesmo manual abre no celular em app.pagnow.com.br/manual/.
