// Conteúdo do manual do PagNow: usado no Painel (Ajuda › Manual) e em app.pagnow.com.br/manual/.
// Capítulos na ordem do menu. Para mudar um assunto, edite aqui; a tela fica em manual/telas/<nome>.webp.
// Assunto: id (vira o link), t título, cam caminho, tela (abre no Painel), passos, dica, menu e img [nome, largura, altura], k palavras de busca.
// Regras: "dono(a)" sempre assim; o número do passo é o número marcado na imagem; imagens só com loja fictícia.
export const CAPITULOS = [
{ id: "comecar", nome: "Começar", resumo: "Da conta de teste à primeira venda.", parte: "painel", grupos: [
  { nome: "Criar a conta", itens: [
    { id: "teste-gratis-1-escolher", t: "Criar a conta de teste", cam: "app.pagnow.com.br/teste", passos: [
      "**Demonstração**: loja pronta com produtos e vendas de exemplo. Serve para conhecer.",
      "**Na minha loja**: você vende de verdade durante o teste. Precisa do CNPJ.",
      "Escolha uma das duas e toque em **Continuar**."], dica: "O teste vale 30 dias e não pede cartão.", img: [["teste-gratis-1-escolher", 984, 843]], k: "Como crio uma loja de teste? testar, teste grátis, demonstração, conhecer" },
    { id: "teste-gratis-2-negocio", t: "Preencher os dados do negócio", cam: "app.pagnow.com.br/teste › Seu negócio", passos: [
      "Digite o **CNPJ** da empresa.",
      "Toque em **Preencher com a Inteligência**. Os dados entram sozinhos.",
      "Confira o **nome da loja**. É ele que aparece no caixa.",
      "Escolha se os produtos já entram prontos ou se começa do zero."], img: [["teste-gratis-2-negocio", 984, 1031]], k: "Como crio uma loja de teste? testar, teste grátis, demonstração, conhecer" },
    { id: "teste-gratis-3-acesso", t: "Criar o seu login", cam: "app.pagnow.com.br/teste › Seu acesso", passos: [
      "Use um **e-mail** que você acessa. Ele será o seu login.",
      "Crie uma **senha** com 8 caracteres ou mais.",
      "Leia e aceite os termos de uso.",
      "Toque em **Criar meu teste grátis** e aguarde menos de um minuto."], img: [["teste-gratis-3-acesso", 984, 937]], k: "Como crio uma loja de teste? testar, teste grátis, demonstração, conhecer" },
    { id: "teste-gratis-4-pronto", t: "Conta criada: Painel e caixa", cam: "app.pagnow.com.br/teste › Pronto", passos: [
      "**Abrir o Painel**: é onde você cadastra produtos e acompanha as vendas.",
      "No tablet da loja, leia este **QR** ou digite o código em app.pagnow.com.br.",
      "Quer testar aqui mesmo? Toque em **Abrir o caixa neste aparelho**."], dica: "O QR e o código da imagem são só exemplo. Use os que aparecem na **sua** tela. Eles valem 72 horas.", img: [["teste-gratis-4-pronto", 984, 781]], k: "Como crio uma loja de teste? testar, teste grátis, demonstração, conhecer" },
  ] },
  { nome: "Entrar no Painel", itens: [
    { id: "entrar-1-login", t: "Entrar no Painel", cam: "app.pagnow.com.br/gestao", passos: [
      "Digite o **e-mail** usado na criação da conta.",
      "Digite a sua **senha**.",
      "Toque em **Entrar**."], img: [["entrar-1-login", 760, 717]], k: "Como entro no Painel? login, senha, acessar, entrar" },
    { id: "entrar-2-codigo-celular", t: "Ligar o código de segurança", cam: "app.pagnow.com.br/gestao › Primeiro acesso", passos: [
      "Instale no celular o **Google Authenticator** ou o **Microsoft Authenticator**.",
      "No aplicativo, toque em **+** e leia o QR da **sua** tela.",
      "Digite os **6 números** que o aplicativo mostrar.",
      "Toque em **Confirmar e entrar**."], dica: "O código muda a cada 30 segundos. Nunca passe esse código para ninguém, nem para o suporte. Perdeu o celular? Fale com o suporte: ele confirma quem é você e libera o cadastro de outro.", img: [["entrar-2-codigo-celular", 660, 1417]], k: "Como entro no Painel? login, senha, acessar, entrar Que código é esse de 6 números? autenticador, código do celular, verificação" },
    { id: "entrar-3-esqueci-senha", t: "Criar outra senha", cam: "app.pagnow.com.br/gestao", passos: [
      "Digite o **e-mail** da sua conta.",
      "Toque em **Esqueci minha senha**.",
      "Abra o e-mail do **PagNow** e toque em **Criar nova senha**.",
      "Se o seu login usa o código do celular, digite os 6 números do aplicativo e toque em **Continuar**.",
      "Crie a senha nova e toque em **Salvar e entrar**."], dica: "Não chegou? Olhe o spam e espere 1 minuto antes de pedir outro.", img: [["entrar-3-esqueci-senha", 760, 717]], k: "perdi a senha recuperar redefinir" },
    { id: "equipe-5-entrar-com-convite", t: "Entrar com um convite", cam: "app.pagnow.com.br/gestao", passos: [
      "Abra o link do convite e toque em **Tenho um convite**.",
      "Confira o **código**. Pelo link, ele já vem preenchido.",
      "Digite o **seu e-mail**.",
      "Crie uma **senha** com 8 caracteres ou mais.",
      "Toque em **Criar meu acesso**."], dica: "Use um e-mail que ainda não tem acesso ao PagNow. O código serve uma vez e vale 7 dias.", img: [["equipe-5-entrar-com-convite", 640, 1227]], k: "código convite primeiro acesso gerente" },
    { id: "buscar-atalho", t: "Buscar e pedir pelo Painel", cam: "Menu › Buscar", tela: "ini", passos: [
      "Toque em **Buscar**, no topo do menu, e escreva do seu jeito. No computador, o atalho é **Ctrl K**.",
      "Confira o que o Painel entendeu e confirme. Nada é gravado antes disso."], dica: "Funciona para mudar preço, ver vendas, consultar estoque, cadastrar produto e abrir qualquer tela.", img: [["buscar-atalho", 984, 523]], k: "comando atalho ctrl k pesquisar" },
  ] },
  { nome: "Primeiro produto e venda teste", itens: [
    { id: "trilha-1-produto", t: "Primeiro produto", cam: "Início › Trilha sugerida", tela: "ini", passos: [
      "A **trilha** aparece no topo do Início de toda empresa nova e se marca sozinha.",
      "Toque em **Cadastrar produto**. Bastam o nome e o preço. Foto e código de barras podem entrar depois."], dica: "A trilha some do Início depois da primeira venda. Para rever os passos, volte a este manual.", img: [["trilha-1-produto", 984, 330]], k: "começar primeiro passo trilha" },
    { id: "trilha-2-unidades", t: "Unidades na loja", cam: "Início › Trilha sugerida", tela: "ini", passos: [
      "Conte o produto na prateleira e digite a **quantidade**.",
      "Toque em **Salvar**."], dica: "O caixa só vende o que tem estoque.", img: [["trilha-2-unidades", 984, 327]] },
    { id: "trilha-3-caixa-teste", t: "Caixa em modo teste", cam: "Início › Trilha sugerida", tela: "ini", passos: [
      "Toque em **Mostrar o QR** e leia com o tablet ou com o seu celular. O caixa abre pronto para ativar."], dica: "No modo teste nada é cobrado. Se o Mercado Pago já estiver conectado, a venda é de verdade: use um item barato e devolva o valor em Vendas.", img: [["trilha-3-caixa-teste", 984, 350]], k: "simular testar celular qr" },
    { id: "trilha-4-venda-teste", t: "Venda teste no caixa", cam: "Caixa › Pagamento", passos: [
      "No caixa, escolha o produto, toque em **Pagar** e depois em **Pix**.",
      "Toque em **Aprovado**. A tela fica verde e a venda aparece no Painel."], dica: "Depois da venda, o modo teste desliga sozinho e a unidade volta ao estoque.", img: [["trilha-4-venda-teste", 700, 1121]], k: "simular testar pagamento de mentira" },
  ] },
  { nome: "Primeiros passos", itens: [
    { id: "primeiros-passos-1-etapas", t: "Configurar a loja em 5 etapas", cam: "Cadastros › Produtos › Importar e organizar", tela: "ag", passos: [
      "São **5 etapas**: conta, produtos, nota fiscal, maquininha e venda de teste. Toque em uma para abrir.",
      "Sem algum dado agora? Toque em **Pular por enquanto**.",
      "Terminou a etapa? Toque em **Continuar**. Fica tudo salvo."], dica: "Pode fechar e voltar quando quiser. Escreva **primeiros passos** em Buscar para abrir de novo.", img: [["primeiros-passos-1-etapas", 984, 723]], k: "Criei a conta, e agora? por onde começo, primeiros passos" },
    { id: "primeiros-passos-2-empresa-loja", t: "Conferir empresa e loja", cam: "Primeiros passos › Sua conta", tela: "ag", passos: [
      "**Nome que aparece no caixa**: é a marca que o cliente vê.",
      "**Nome da loja**: diferencia uma loja da outra.",
      "**Endereço da loja**.",
      "Toque em **Continuar** para salvar."], img: [["primeiros-passos-2-empresa-loja", 984, 1045]], k: "Criei a conta, e agora? por onde começo, primeiros passos Como troco o nome ou endereço da loja? nome do caixa, endereço, dados da empresa" },
  ] },
] },
{ id: "inicio", nome: "Início e Inteligência", resumo: "O que precisa de você hoje e as respostas do seu negócio.", parte: "painel", grupos: [
  { nome: "Início", itens: [
    { id: "inicio-central-de-acoes", t: "Saber o que fazer hoje", cam: "Início", tela: "ini", passos: [
      "No menu, toque em **Início**.",
      "A **Central de ações** mostra o que precisa de você, do mais urgente para o menos.",
      "Toque no botão da ação. Ele abre a tela certa para resolver."], menu: ["inicio-central-de-acoes-menu", 396, 271], img: [["inicio-central-de-acoes", 984, 824]], k: "Como sei o que preciso fazer hoje? início, avisos, pendências, central de ações" },
  ] },
  { nome: "Inteligência", itens: [
    { id: "inteligencia-perguntar", t: "Perguntar para a Inteligência", cam: "Inteligência", tela: "int", passos: [
      "No menu, toque em **Inteligência**.",
      "Escreva a pergunta, como **o que falta na loja?**",
      "Toque em **Perguntar**.",
      "Ou toque em uma pergunta pronta."], menu: ["inteligencia-perguntar-menu", 396, 271], img: [["inteligencia-perguntar", 984, 1498]], k: "Como uso a Inteligência? Preciso de chave de IA? perguntar, IA, ChatGPT, Claude, chave da API" },
    { id: "inteligencia-2-chave-de-ia", t: "Ligar uma IA externa", cam: "Inteligência › IA externa", tela: "iae", passos: [
      "No menu, toque em **Inteligência** e depois em **IA externa**.",
      "Escolha **ChatGPT** ou **Claude**.",
      "Cole a **chave** criada na sua conta deles. O uso é cobrado por eles.",
      "Toque em **Testar e salvar**."], dica: "É opcional: a Inteligência do PagNow funciona sem isso. Nunca envie a chave por mensagem.", menu: ["inteligencia-2-chave-de-ia-menu", 396, 271], img: [["inteligencia-2-chave-de-ia", 984, 1163]], k: "Como uso a Inteligência? Preciso de chave de IA? perguntar, IA, ChatGPT, Claude, chave da API" },
  ] },
] },
{ id: "financeiro", nome: "Financeiro", resumo: "Resultado, recebíveis e contas a pagar.", parte: "painel", grupos: [
  { nome: "Financeiro", itens: [
    { id: "financeiro-1-resultado", t: "Ver o lucro da loja", cam: "Financeiro › Resultado", tela: "fin", passos: [
      "No menu, toque em **Financeiro**.",
      "Escolha o **período**.",
      "Escolha uma **loja** ou veja todas juntas.",
      "**Resultado** é o que sobra depois do custo dos produtos e das taxas."], menu: ["financeiro-1-resultado-menu", 396, 271], img: [["financeiro-1-resultado", 984, 1045]], k: "Quanto a loja lucrou? Quando o dinheiro cai? lucro, margem, recebíveis, taxas, contas a pagar, boleto" },
    { id: "financeiro-2-recebiveis", t: "Saber quando o dinheiro cai", cam: "Financeiro › Recebíveis", tela: "rec", passos: [
      "No menu, toque em **Financeiro**.",
      "Toque em **Recebíveis**.",
      "**A receber**: vendas que ainda vão cair na conta.",
      "**Para conferir**: valores que não bateram com a adquirente."], menu: ["financeiro-2-recebiveis-menu", 396, 271], img: [["financeiro-2-recebiveis", 984, 1100]], k: "Quanto a loja lucrou? Quando o dinheiro cai? lucro, margem, recebíveis, taxas, contas a pagar, boleto" },
    { id: "financeiro-3-contas-a-pagar", t: "Cadastrar contas a pagar", cam: "Financeiro › Contas a pagar", tela: "cp", passos: [
      "No menu, toque em **Financeiro**.",
      "Toque em **Contas a pagar**.",
      "Toque em **Nova conta** para aluguel, energia e outras despesas."], dica: "Os boletos das notas de compra entram sozinhos quando você lança a nota.", menu: ["financeiro-3-contas-a-pagar-menu", 396, 271], img: [["financeiro-3-contas-a-pagar", 984, 809]], k: "Quanto a loja lucrou? Quando o dinheiro cai? lucro, margem, recebíveis, taxas, contas a pagar, boleto" },
  ] },
] },
{ id: "comprar", nome: "Comprar e abastecer", resumo: "Da lista de compras até o produto na prateleira.", parte: "painel", grupos: [
  { nome: "Compras", itens: [
    { id: "compras-1-lista", t: "Saber o que comprar", cam: "Comprar e abastecer › Compras", tela: "comp", passos: [
      "No menu, abra **Comprar e abastecer** e toque em **Compras**.",
      "**Por agenda** mostra cada fornecedor no dia do pedido, com a quantidade sugerida.",
      "**WhatsApp** abre a mensagem do pedido pronta para enviar.",
      "Pediu? Toque em **Pedido feito**."], menu: ["compras-1-lista-menu", 396, 495], img: [["compras-1-lista", 984, 1227]], k: "O que preciso comprar? Como acompanho o pedido? lista de compras, fornecedor, pedido, atrasou" },
    { id: "compras-2-pedidos-feitos", t: "Acompanhar os pedidos", cam: "Comprar e abastecer › Compras › Pedidos feitos", tela: "ped", passos: [
      "No menu, abra **Comprar e abastecer** e toque em **Compras**.",
      "Toque em **Pedidos feitos**. Cada pedido mostra a data prevista.",
      "Atrasou? Toque em **Mudar data**."], dica: "Quando você lança a nota do fornecedor, o pedido sai daqui sozinho.", menu: ["compras-2-pedidos-feitos-menu", 396, 495], img: [["compras-2-pedidos-feitos", 984, 779]], k: "O que preciso comprar? Como acompanho o pedido? lista de compras, fornecedor, pedido, atrasou" },
  ] },
  { nome: "Entrada de notas", itens: [
    { id: "entrada-nota-1-atualizar", t: "Dar entrada na nota de compra", cam: "Comprar e abastecer › Entrada de notas", tela: "nf", passos: [
      "No menu, abra **Comprar e abastecer** e toque em **Entrada de notas**.",
      "Toque em **Atualizar notas** para buscar na SEFAZ as notas do seu CNPJ.",
      "Na nota pronta, toque em **Conferir**. O estoque só muda depois que você confirma."], menu: ["entrada-nota-1-atualizar-menu", 396, 495], img: [["entrada-nota-1-atualizar", 984, 1273]], k: "Como dou entrada na nota de compra? NF-e, nota do fornecedor, XML, chave, DANFE, cupom do atacarejo" },
    { id: "entrada-nota-2-outras-formas", t: "Entrada por cupom, chave ou XML", cam: "Comprar e abastecer › Entrada de notas", tela: "nf", passos: [
      "Comprou no atacarejo com **cupom fiscal**? Toque em **Ler QR code** e aponte para o cupom.",
      "Tem a nota no papel? Digite a **chave de 44 números** e toque em **Buscar**.",
      "Tem o arquivo? Arraste o **XML** aqui ou clique para escolher."], img: [["entrada-nota-2-outras-formas", 984, 681]], k: "Como dou entrada na nota de compra? NF-e, nota do fornecedor, XML, chave, DANFE, cupom do atacarejo" },
  ] },
  { nome: "Abastecimento", itens: [
    { id: "abastecimento-1-lista", t: "Montar a lista de abastecimento", cam: "Comprar e abastecer › Abastecimento", tela: "abs", passos: [
      "No menu, abra **Comprar e abastecer** e toque em **Abastecimento**.",
      "Escolha a **loja**. A lista mostra o que levar e quanto.",
      "**Enviar para o abastecedor**: a lista aparece no celular de quem abastece.",
      "Prefere papel? Toque em **Imprimir**.",
      "Levou sem usar o aplicativo? Toque em **Registrar abastecimento**."], menu: ["abastecimento-1-lista-menu", 396, 495], img: [["abastecimento-1-lista", 984, 1255]], k: "O que levar para cada loja? abastecimento, reposição, lista do abastecedor" },
  ] },
  { nome: "Estoque", itens: [
    { id: "estoque-1-saldos", t: "Ver o estoque de cada loja", cam: "Comprar e abastecer › Estoque", tela: "est", passos: [
      "No menu, abra **Comprar e abastecer** e toque em **Estoque**.",
      "Escolha a **loja** ou o **estoque central**.",
      "Procure o produto pelo nome ou código.",
      "Veja só o que está **abaixo do mínimo**."], menu: ["estoque-1-saldos-menu", 396, 495], img: [["estoque-1-saldos", 984, 1160]], k: "Quanto tem no estoque? saldo, prateleira, zerado, falta, CD" },
    { id: "estoque-2-minimo-maximo", t: "Definir mínimo e máximo", cam: "Comprar e abastecer › Estoque › Mínimo e máximo", tela: "mm", passos: [
      "No menu, abra **Comprar e abastecer** e toque em **Estoque**.",
      "Toque em **Mínimo e máximo**.",
      "Escolha a **loja**.",
      "**Mínimo**: abaixo disso o produto entra na lista para levar.",
      "**Máximo**: quanto cabe na prateleira."], menu: ["estoque-2-minimo-maximo-menu", 396, 495], img: [["estoque-2-minimo-maximo", 984, 1134]], k: "Como defino mínimo e máximo? mínimo, máximo, padrão da prateleira" },
    { id: "estoque-3-movimentacoes", t: "Ver as movimentações", cam: "Comprar e abastecer › Estoque › Movimentações", tela: "mov", passos: [
      "No menu, abra **Comprar e abastecer** e toque em **Estoque**.",
      "Toque em **Movimentações**. Aqui fica tudo o que o abastecedor registrou.",
      "Escolha o **período**.",
      "Filtre por tipo: vencido, avariado, consumo, quebra."], menu: ["estoque-3-movimentacoes-menu", 396, 495], img: [["estoque-3-movimentacoes", 984, 1256]], k: "O que o abastecedor registrou? Como registro perda? movimentações, quebra, furto, sumiu, perda" },
    { id: "estoque-8-desfazer-registro", t: "Desfazer um registro errado", cam: "Comprar e abastecer › Estoque › Movimentações", tela: "mov", passos: [
      "Ache o registro e toque em **Desfazer**.",
      "Escreva o **motivo**, se quiser.",
      "Confirme em **Desfazer**. O estoque volta como estava antes."], dica: "Só dono(a) ou gerente desfaz. Nada é apagado: o registro fica marcado como desfeito.", img: [["estoque-8-desfazer-registro", 984, 291], ["estoque-8-desfazer-registro-2", 984, 550]], k: "errei cancelar lançamento" },
    { id: "estoque-4-quebras", t: "Registrar produto que sumiu", cam: "Comprar e abastecer › Estoque › Quebras", tela: "qb", passos: [
      "No menu, abra **Comprar e abastecer** e toque em **Estoque**.",
      "Toque em **Quebras**.",
      "Toque em **Registrar quebra**, escolha a loja, o produto e quantos tem na prateleira."], dica: "A diferença sai do estoque e entra como perda. Dá para desfazer depois.", menu: ["estoque-4-quebras-menu", 396, 495], img: [["estoque-4-quebras", 984, 815]], k: "O que o abastecedor registrou? Como registro perda? movimentações, quebra, furto, sumiu, perda" },
    { id: "estoque-6-pedir-conferencia", t: "Pedir uma conferência", cam: "Comprar e abastecer › Estoque › Conferências", tela: "camo", passos: [
      "Em **Estoque**, abra **Conferências** e toque em **Pedir conferência**.",
      "Escolha a **loja**.",
      "Diga **quais produtos** contar. **Maior risco** traz os que mais somem.",
      "Informe **quantos produtos** e o **prazo**.",
      "Toque em **Enviar pedido**. Ele aparece no aplicativo de quem abastece a loja."], dica: "Quem conta não vê o saldo do sistema, para a contagem ser de verdade.", img: [["estoque-6-pedir-conferencia", 984, 260], ["estoque-6-pedir-conferencia-2", 984, 1170]], k: "contagem auditoria inventário amostragem" },
    { id: "estoque-7-resultado-conferencia", t: "Ver a conferência e acertar o estoque", cam: "Comprar e abastecer › Estoque › Conferências", tela: "camo", passos: [
      "Toque em **Ver** na conferência.",
      "Compare o **sistema** com o **contado**.",
      "Escolha o **motivo** do que faltou.",
      "Toque em **Acertar estoque**. A falta vira quebra e a sobra entra no saldo."], dica: "O estoque só muda nesse botão. Se errar, dá para desfazer em Movimentações.", img: [["estoque-7-resultado-conferencia", 984, 200], ["estoque-7-resultado-conferencia-2", 984, 739]], k: "diferença quebra inventário" },
    { id: "estoque-5-vencimentos", t: "Controlar vencimentos", cam: "Comprar e abastecer › Estoque › Vencimentos", tela: "venc", passos: [
      "No menu, abra **Comprar e abastecer** e toque em **Estoque**.",
      "Toque em **Vencimentos**.",
      "Marque as lojas onde informar o vencimento é **obrigatório** no abastecimento.",
      "Veja o que vence nos próximos **7 dias**."], menu: ["estoque-5-vencimentos-menu", 396, 495], img: [["estoque-5-vencimentos", 984, 1258]], k: "Como controlo a validade? vencimento, vencido, validade" },
  ] },
  { nome: "Agenda e rota", itens: [
    { id: "agenda-e-rota", t: "Definir dias de compra e entrega", cam: "Comprar e abastecer › Agenda e rota", tela: "log", passos: [
      "No menu, abra **Comprar e abastecer** e toque em **Agenda e rota**.",
      "Escolha o **fornecedor**.",
      "Marque os **dias de pedido** e em quantos dias ele entrega.",
      "Toque em **Salvar agenda**. A lista de compras passa a usar essas datas."], menu: ["agenda-e-rota-menu", 396, 495], img: [["agenda-e-rota", 984, 1465]], k: "O que preciso comprar? Como acompanho o pedido? lista de compras, fornecedor, pedido, atrasou" },
  ] },
] },
{ id: "vender", nome: "Vender", resumo: "Vendas, promoções, caixas, prevenção e aplicativo do cliente.", parte: "painel", grupos: [
  { nome: "Vendas", itens: [
    { id: "vendas-1-resumo", t: "Ver as vendas do dia", cam: "Vender › Vendas", tela: "vend", passos: [
      "No menu, abra **Vender** e toque em **Vendas**.",
      "Escolha o **dia**.",
      "Procure por produto, loja, pagamento ou valor.",
      "**Não pagas**: compras canceladas, abandonadas ou recusadas."], menu: ["vendas-1-resumo-menu", 396, 578], img: [["vendas-1-resumo", 984, 1057]], k: "Quanto vendi hoje? vendas do dia, faturamento, ticket, não pagas" },
    { id: "nota-fiscal-6-ver-na-venda", t: "Ver a nota de uma venda", cam: "Vender › Vendas", tela: "vend", passos: [
      "No menu, abra **Vender** e toque em **Vendas**.",
      "**Autorizada**: a nota foi aceita pela SEFAZ.",
      "**Rejeitada**: leia o motivo, corrija o cadastro e toque em **Reenviar**."], menu: ["nota-fiscal-6-ver-na-venda-menu", 396, 578], img: [["nota-fiscal-6-ver-na-venda", 984, 328]], k: "A nota saiu? Foi rejeitada? rejeitada, reenviar, autorizada, XML" },
    { id: "vendas-2-estornar", t: "Devolver o dinheiro de uma venda", cam: "Vender › Vendas", tela: "vend", passos: [
      "No menu, abra **Vender** e toque em **Vendas**.",
      "Ache a venda na lista e toque em **Estornar**. Confirme na janela que abrir."], dica: "O dinheiro volta pela mesma forma de pagamento e a nota fiscal da venda é cancelada junto. Confira o valor antes, porque o estorno não tem volta.", menu: ["vendas-2-estornar-menu", 396, 578], img: [["vendas-2-estornar", 984, 518]], k: "Como devolvo o dinheiro do cliente? estorno, devolução, cancelar venda" },
    { id: "vendas-3-conferir-com-video", t: "Conferir a venda com o vídeo", cam: "Vender › Vendas › Conferir com vídeo", tela: "vconf", passos: [
      "No menu, abra **Vender** e toque em **Vendas**.",
      "Toque em **Conferir com vídeo**.",
      "Escolha o **dia** e a loja.",
      "Digite a hora que aparece no vídeo e toque em **Achar atendimento**."], menu: ["vendas-3-conferir-com-video-menu", 396, 578], img: [["vendas-3-conferir-com-video", 984, 860]], k: "Como confiro a venda com a câmera? vídeo, gravação, furto, conferir" },
    { id: "vendas-4-videos-de-seguranca", t: "Assistir aos vídeos do caixa", cam: "Vender › Vendas › Vídeos de segurança", tela: "vid", passos: [
      "No menu, abra **Vender** e toque em **Vendas**.",
      "Toque em **Vídeos de segurança**.",
      "Toque em **Assistir** no vídeo que quiser ver."], menu: ["vendas-4-videos-de-seguranca-menu", 396, 578], img: [["vendas-4-videos-de-seguranca", 984, 823]], k: "Como confiro a venda com a câmera? vídeo, gravação, furto, conferir" },
  ] },
  { nome: "Promoções", itens: [
    { id: "promocao-1-abrir", t: "Criar uma promoção", cam: "Vender › Promoções", tela: "promo", passos: [
      "No menu, abra **Vender** e toque em **Promoções**.",
      "Toque em **Nova promoção**."], menu: ["promocao-1-abrir-menu", 396, 578], img: [["promocao-1-abrir", 984, 405]], k: "Como faço promoção ou cupom? desconto, leve 3 pague 2, combo, cupom" },
    { id: "promocao-2-escolher-tipo", t: "Escolher o tipo da promoção", cam: "Vender › Promoções › Nova promoção", tela: "promo", passos: [
      "**De/Por**: um preço novo, com o antigo riscado.",
      "**% de desconto** em produtos ou categorias.",
      "**A partir de**: levando mais, cada um sai mais barato.",
      "**Leve e pague**: leve 3 e pague 2.",
      "**Kit/Combo**: vários produtos por um preço fechado.",
      "**Perto de vencer**: desconto automático pela validade."], img: [["promocao-2-escolher-tipo", 984, 1162]], k: "Como faço promoção ou cupom? desconto, leve 3 pague 2, combo, cupom" },
    { id: "cupom-de-desconto", t: "Criar um cupom de desconto", cam: "Vender › Promoções › Cupons de desconto", tela: "cup", passos: [
      "Escreva **para quem** é o cupom, se quiser acompanhar.",
      "Crie o **código** que o cliente vai digitar no caixa ou no aplicativo.",
      "Informe o **desconto**.",
      "Toque em **Salvar**. O cupom já vale."], img: [["cupom-de-desconto", 984, 1174]], k: "Como faço promoção ou cupom? desconto, leve 3 pague 2, combo, cupom" },
  ] },
  { nome: "Lojas novas", itens: [
    { id: "nova-loja-1-abrir", t: "Criar outra loja", cam: "Vender › Caixas e segurança", tela: "cx", passos: [
      "No menu, abra **Vender** e toque em **Caixas e segurança**.",
      "Toque em **Nova loja**. Só o login de dono(a) mostra este botão."], menu: ["nova-loja-1-abrir-menu", 396, 578], img: [["nova-loja-1-abrir", 984, 447]], k: "Como cadastro outra loja? loja nova, segunda loja, filial, unidade" },
    { id: "nova-loja-2-preencher", t: "Preencher os dados da loja", cam: "Vender › Caixas e segurança › Nova loja", tela: "cx", passos: [
      "Dê um **nome** para a loja.",
      "Digite o **CEP**. O endereço entra sozinho.",
      "Em **Loja modelo**, escolha uma loja parecida para copiar. Na primeira loja, deixe **Nenhuma**.",
      "Deixe marcado para copiar os **produtos e preços**.",
      "Toque em **Criar loja**."], img: [["nova-loja-2-preencher", 984, 1403]], k: "Como cadastro outra loja? loja nova, segunda loja, filial, unidade" },
    { id: "nova-loja-3-criada", t: "Loja criada: o que falta", cam: "Vender › Caixas e segurança › Nova loja", tela: "cx", passos: [
      "Siga estes passos. O estoque da loja nova começa zerado, então faça a contagem.",
      "Toque em **Gerar código de ativação** para ligar o tablet da loja."], img: [["nova-loja-3-criada", 984, 718]], k: "Como cadastro outra loja? loja nova, segunda loja, filial, unidade" },
  ] },
  { nome: "Ligar o tablet", itens: [
    { id: "ativar-caixa-1-gerar-codigo", t: "Ligar o tablet da loja", cam: "Vender › Caixas e segurança", tela: "cx", passos: [
      "No Painel, abra **Vender** e toque em **Caixas e segurança**.",
      "Toque em **Ativar caixa novo**. O código aparece na tela."], menu: ["ativar-caixa-1-gerar-codigo-menu", 396, 578], img: [["ativar-caixa-1-gerar-codigo", 984, 447]], k: "Como ligo o tablet da loja? ativar caixa, código de ativação, PDV, tablet novo" },
    { id: "ativar-caixa-2-codigo", t: "Usar o código no tablet", cam: "Vender › Caixas e segurança › Ativar caixa novo", tela: "cx", passos: [
      "Leia o **QR** com a câmera do tablet. O caixa abre com o código preenchido.",
      "Sem câmera? No tablet, abra **app.pagnow.com.br** e digite o código.",
      "Se preferir, copie o **link** e envie para o tablet."], dica: "Use o código da **sua** tela, este é só exemplo. Ele vale uma vez, por 72 horas.", img: [["ativar-caixa-2-codigo", 984, 1261]], k: "Como ligo o tablet da loja? ativar caixa, código de ativação, PDV, tablet novo" },
    { id: "ativar-caixa-3-digitar", t: "Digitar o código no tablet", cam: "Tablet › app.pagnow.com.br", passos: [
      "Digite o **código de ativação** gerado no Painel.",
      "Toque em **Continuar**."], img: [["ativar-caixa-3-digitar", 984, 1323]], k: "Como ligo o tablet da loja? ativar caixa, código de ativação, PDV, tablet novo" },
    { id: "ativar-caixa-4-loja-pin", t: "Escolher a loja e criar o PIN", cam: "Tablet › Ativação do aparelho", passos: [
      "Toque na **loja** onde o tablet vai ficar.",
      "Dê um nome ao aparelho, como **Caixa 1**.",
      "Crie o **PIN do gerente**, de 4 a 6 números. Anote em lugar seguro.",
      "Toque em **Ativar caixa**. A tela de vendas abre na hora."], img: [["ativar-caixa-4-loja-pin", 984, 1323]], k: "Como ligo o tablet da loja? ativar caixa, código de ativação, PDV, tablet novo O que é o PIN do gerente? PIN, senha do caixa" },
  ] },
  { nome: "Caixas e segurança", itens: [
    { id: "caixas-1-situacao", t: "Ver se o caixa está no ar", cam: "Vender › Caixas e segurança", tela: "cx", passos: [
      "No menu, abra **Vender** e toque em **Caixas e segurança**.",
      "Toque em **Sem sinal** para ver só os caixas parados.",
      "**Situação** mostra há quanto tempo o caixa não responde."], dica: "Caixa sem sinal? Confira a energia, o Wi-Fi e se o PagNow está aberto no tablet.", menu: ["caixas-1-situacao-menu", 396, 578], img: [["caixas-1-situacao", 984, 955]], k: "O caixa está fora do ar? sem sinal, offline, tablet desligado, ocorrências" },
    { id: "maquininha-1-escolher", t: "Escolher como receber: Moderninha, Point ou só Pix", cam: "Vender › Caixas e segurança", tela: "cx", passos: [
      "**Moderninha Smart 2** (modo TEF, padrão): Pix na tela e cartão na maquininha do PagBank, ligada pela ConnectTEF. Custa R$ 30 por mês por caixa.",
      "**Point Smart 2** (modo Smart Point): Pix na tela e cartão na maquininha do Mercado Pago. Sem mensalidade de integração.",
      "**Só Pix**: sem maquininha. O cliente paga pelo QR na tela do tablet."], dica: "Cada caixa usa o seu jeito, e você pode trocar quando quiser. O Pix cai na conta do **Mercado Pago** da empresa.", img: [["maquininha-1-escolher", 984, 754]], k: "Qual maquininha funciona? modos, tef, smart point, pagbank, mercado pago, qual maquininha comprar, sem maquininha" },
    { id: "maquininha-2-codigo", t: "Conectar a Moderninha Smart 2", cam: "Modo TEF › ConnectTEF", passos: [
      "Ache o **número de série**, na etiqueta de trás da maquininha.",
      "Mande ao suporte o número **digitado** e uma **foto** da etiqueta. O nosso time faz a conexão na ConnectTEF."], dica: "O número digitado evita erro de leitura, e a foto confirma. Depois de conectada, ligue a maquininha ao caixa no Painel.", img: [["maquininha-2-codigo", 984, 712]], k: "moderninha pagbank tef connecttef código atrás serial foto etiqueta configurar maquininha nova chegou" },
    { id: "caixas-3-maquininha", t: "Ligar a Moderninha ao caixa", cam: "Vender › Caixas e segurança › Maquininha", tela: "cx", passos: [
      "No menu, abra **Vender** e toque em **Caixas e segurança**.",
      "Na linha do caixa, toque em **Maquininha**.",
      "Digite o **número de série** da maquininha.",
      "Em Maquininha principal, escolha **Moderninha Smart 2**.",
      "Toque em **Salvar**. O valor passa a ir sozinho para ela."], dica: "Cada maquininha fica em um caixa só. Deixe-a ligada, no Wi-Fi e com o aplicativo **ConnectTEF** aberto.", menu: ["nova-loja-1-abrir-menu", 396, 578], img: [["caixas-3-maquininha", 984, 1400]], k: "moderninha point stone serial cartão débito crédito pinpad" },
    { id: "maquininha-3-point", t: "Ligar a Point Smart 2", cam: "Tablet do caixa › Maquininha de cartão", passos: [
      "No tablet, toque **5 vezes no logo da loja** e digite o **PIN do gerente**.",
      "Toque em **Maquininha de cartão**.",
      "Toque em **Procurar maquininhas da conta**.",
      "Toque na **sua Point** para ligar a este caixa.",
      "**Desligue e ligue a Point**. Só depois disso ela recebe o valor."], dica: "Antes, conecte o Mercado Pago em Configurações › Pagamento. A Point precisa estar ligada, com internet e na **mesma conta**.", img: [["maquininha-3-point", 984, 1094], ["maquininha-3-point-2", 984, 573]], k: "smart point mercado pago maquininha modo caixa pdv procurar parear" },
    { id: "caixas-4-tela-de-produtos", t: "Escolher como o caixa mostra os produtos", cam: "Vender › Caixas e segurança", tela: "cx", passos: [
      "**Produtos sem estoque**: aparecem apagados, saem da prateleira ou só entra na tela o que tem estoque.",
      "**Tela de produtos**: por categorias, em lista única ou só no toque, sem leitor."], dica: "As opções ficam mais abaixo em Aparelhos, uma por loja. O caixa recebe a mudança em até 10 minutos.", img: [["caixas-4-tela-de-produtos", 984, 2895]], k: "só toque sem leitor lista categorias produto em falta apagado esconder" },
    { id: "caixas-5-so-pix", t: "Vender só no Pix", cam: "Vender › Caixas e segurança", tela: "cx", passos: [
      "**Pix e cartão**: Pix na tela e cartão na maquininha.",
      "**Só Pix**: débito e crédito não aparecem no caixa."], dica: "Use **Só Pix** enquanto a maquininha da loja não chega.", img: [["caixas-5-so-pix", 984, 1041]], k: "sem cartão desligar débito crédito maquininha não chegou" },
    { id: "quiosque-4-trava-antifurto", t: "Ligar a trava antifurto do tablet", cam: "Vender › Caixas e segurança › Quiosque", tela: "cx", passos: [
      "Em **Aparelhos**, abra o caixa e toque em **Quiosque**.",
      "Deixe o **quiosque ligado**. A trava só funciona com ele.",
      "Marque **Trava antifurto**.",
      "Toque em **Salvar**. O tablet recebe em até 10 minutos."], dica: "Vai mexer no tablet? Digite nele o PIN do quiosque: a trava fica 30 minutos em manutenção e a sirene não toca.", img: [["quiosque-4-trava-antifurto", 984, 1408]], k: "sirene alarme roubo tablet" },
    { id: "caixas-2-seguranca", t: "Ver ocorrências da loja", cam: "Vender › Caixas e segurança › Segurança", tela: "seg", passos: [
      "No menu, abra **Vender** e toque em **Caixas e segurança**.",
      "Toque em **Segurança**. Mostra compras canceladas, itens tirados e pagamentos recusados.",
      "Toque em **Ver gravações** para assistir."], menu: ["caixas-2-seguranca-menu", 396, 578], img: [["caixas-2-seguranca", 984, 924]], k: "O caixa está fora do ar? sem sinal, offline, tablet desligado, ocorrências" },
  ] },
  { nome: "Prevenção", itens: [
    { id: "prevencao-1-bloqueio-facial", t: "Bloquear quem já furtou", cam: "Vender › Prevenção › Bloqueio facial", tela: "rbl", passos: [
      "No menu, abra **Vender** e toque em **Prevenção**.",
      "Toque em **Bloqueio facial**.",
      "Marque as **lojas** onde vai usar.",
      "Toque em **Cadastrar pessoa**. É preciso ter o vídeo do ocorrido."], dica: "Só para furto comprovado em vídeo. O cadastro vale 12 meses e sai na hora quando o débito é pago.", menu: ["prevencao-1-bloqueio-facial-menu", 396, 578], img: [["prevencao-1-bloqueio-facial", 984, 1074]], k: "Como evito furto? bloqueio facial, câmera, prevenção, reconhecimento" },
    { id: "prevencao-2-cameras", t: "Cadastrar as câmeras da loja", cam: "Vender › Prevenção › Câmeras", tela: "cam", passos: [
      "No menu, abra **Vender** e toque em **Prevenção**.",
      "Toque em **Câmeras**.",
      "Toque em **Adicionar câmera** e marque onde ficam a porta e os produtos.",
      "Tem um computador ligado na loja? As visitas chegam sozinhas."], menu: ["prevencao-2-cameras-menu", 396, 578], img: [["prevencao-2-cameras", 984, 924]], k: "Como evito furto? bloqueio facial, câmera, prevenção, reconhecimento" },
  ] },
  { nome: "App do cliente", itens: [
    { id: "app-do-cliente-1-pagamento", t: "Liberar compra pelo aplicativo", cam: "Vender › App do cliente", tela: "app", passos: [
      "No menu, abra **Vender** e toque em **App do cliente**.",
      "**Apenas consulta**: o cliente vê preços e paga no caixa.",
      "**Aceita pagamento**: o cliente paga com Pix no celular.",
      "**Aceita pagamento com sistema offline**: se o caixa ficar sem internet, o aplicativo libera a compra sozinho."], menu: ["app-do-cliente-1-pagamento-menu", 396, 578], img: [["app-do-cliente-1-pagamento", 984, 1328]], k: "Como libero a compra pelo celular? app do cliente, liberar, QR da loja, cartaz" },
    { id: "app-do-cliente-2-qr-da-loja", t: "Imprimir o QR do aplicativo", cam: "Vender › App do cliente › QR da loja", tela: "app", passos: [
      "Em **App do cliente**, toque em **QR da loja**. Cada loja tem o seu.",
      "Toque em **Imprimir imagem** e cole perto do caixa. O cliente lê com a câmera e instala."], img: [["app-do-cliente-2-qr-da-loja", 984, 865]], k: "Como libero a compra pelo celular? app do cliente, liberar, QR da loja, cartaz" },
    { id: "cliente-5-gerar-codigo-de-senha", t: "Enviar senha nova ao cliente", cam: "Vender › App do cliente", tela: "app", passos: [
      "No menu, abra **Vender** e toque em **App do cliente**.",
      "Na lista de clientes, toque em **Nova senha** e envie o código que aparecer."], dica: "Confirme antes que está falando com o próprio cliente. O código vale uma vez, por 24 horas.", menu: ["cliente-5-gerar-codigo-de-senha-menu", 396, 578], img: [["cliente-5-gerar-codigo-de-senha", 984, 513]], k: "O morador esqueceu a senha senha do app, código, recuperar" },
  ] },
  { nome: "Anúncios", itens: [
    { id: "anuncios", t: "Vender espaço de anúncio", cam: "Vender › Anúncios", tela: "ads", passos: [
      "No menu, abra **Vender** e toque em **Anúncios**.",
      "**Nova campanha**: anúncio de uma empresa parceira, com valor e período.",
      "**Oferta da loja**: divulga um produto seu no aplicativo e na tela do caixa."], menu: ["anuncios-menu", 396, 578], img: [["anuncios", 984, 436]], k: "Como vendo anúncio no aplicativo? anúncio, patrocinado, campanha, banner" },
  ] },
] },
{ id: "cadastros", nome: "Cadastros", resumo: "Produtos, portfólios, fornecedores e equipe.", parte: "painel", grupos: [
  { nome: "Produtos", itens: [
    { id: "produto-1-novo", t: "Cadastrar um produto novo", cam: "Cadastros › Produtos", tela: "prod", passos: [
      "No menu, abra **Cadastros** e toque em **Produtos**.",
      "Toque em **Novo produto**. A ficha abre na mesma tela."], menu: ["produto-1-novo-menu", 396, 414], img: [["produto-1-novo", 984, 548]], k: "Como cadastro um produto? produto novo, cadastrar item" },
    { id: "produto-2-nome-codigo", t: "Preencher nome e código de barras", cam: "Cadastros › Produtos › Novo produto", tela: "prod", passos: [
      "Digite o **nome** como o cliente vai ler no caixa.",
      "Passe o produto no **leitor** ou digite o código de barras.",
      "Sem código na embalagem? Toque em **Gerar código de barras**.",
      "Bebida alcoólica: marque **Proibido para menores de 18 anos**."], img: [["produto-2-nome-codigo", 984, 753]], k: "Como cadastro um produto? produto novo, cadastrar item Meu produto não tem código de barras pão, artesanal, gerar código" },
    { id: "produto-3-foto", t: "Colocar a foto do produto", cam: "Cadastros › Produtos › Novo produto", tela: "prod", passos: [
      "A foto aparece aqui já no padrão: quadrada, fundo branco e produto no centro.",
      "Toque em **Enviar foto** ou **Trocar foto** e escolha a imagem do computador ou do celular."], dica: "Fotografe a embalagem de frente, em fundo claro. JPG, PNG ou WebP até 8 MB.", img: [["produto-3-foto", 984, 478]], k: "Como cadastro um produto? produto novo, cadastrar item Como coloco foto? foto, imagem do produto" },
    { id: "produto-4-preco-loja", t: "Colocar preço e liberar na loja", cam: "Cadastros › Produtos › Novo produto › Preço e mix", tela: "prod", passos: [
      "Digite quanto você **paga** pelo produto.",
      "Digite o **preço de venda** e toque em **Aplicar a todas**.",
      "Loja com preço diferente? Mude só na linha dela.",
      "Deixe marcado **À venda** nas lojas que vendem o produto.",
      "Toque em **Cadastrar produto**."], img: [["produto-4-preco-loja", 984, 725]], k: "Como cadastro um produto? produto novo, cadastrar item Como mudo o preço ou tiro de uma loja? preço, à venda, custo" },
    { id: "produto-5-editar", t: "Achar e editar um produto", cam: "Cadastros › Produtos", tela: "prod", passos: [
      "Digite o **nome** ou o **código de barras** na busca.",
      "Toque em **Editar**. Mude o que precisar e salve."], img: [["produto-5-editar", 984, 1249]], k: "Como mudo o preço ou tiro de uma loja? preço, à venda, custo" },
    { id: "ncm-1-achar-sem-ncm", t: "Achar produtos sem NCM", cam: "Cadastros › Produtos", tela: "prod", passos: [
      "No menu, abra **Cadastros** e toque em **Produtos**.",
      "Toque em **Sem NCM**. A lista mostra só os produtos que faltam.",
      "Toque em **Editar** no produto."], menu: ["ncm-1-achar-sem-ncm-menu", 396, 414], img: [["ncm-1-achar-sem-ncm", 984, 1185]], k: "Quais produtos estão sem NCM? Onde coloco? NCM, CEST, grupo fiscal, imposto" },
    { id: "ncm-2-preencher", t: "Preencher NCM e grupo fiscal", cam: "Cadastros › Produtos › Editar › Fiscal", tela: "prod", passos: [
      "Digite o **NCM**, com 8 números. Ele vem na nota de compra do produto.",
      "**CEST** só quando o produto tiver. Pode ficar vazio.",
      "Escolha o **grupo fiscal**. Ele define o imposto na nota."], dica: "Na dúvida, peça ao seu contador para confirmar o NCM e o grupo. O número da imagem é só exemplo.", img: [["ncm-2-preencher", 984, 487]], k: "Quais produtos estão sem NCM? Onde coloco? NCM, CEST, grupo fiscal, imposto O que é grupo fiscal? CFOP? CFOP, CSOSN, grupo, contador" },
    { id: "etiquetas", t: "Imprimir etiquetas de preço", cam: "Cadastros › Produtos › Etiquetas", tela: "etq", passos: [
      "No menu, abra **Cadastros** e toque em **Produtos**.",
      "Toque em **Etiquetas**.",
      "Marque os **produtos** e a quantidade de cada um.",
      "Escolha o **papel**.",
      "Toque em **Imprimir etiquetas**, em tamanho real e sem margens."], menu: ["etiquetas-menu", 396, 414], img: [["etiquetas", 984, 1790]], k: "Como imprimo etiqueta de preço? etiqueta, código de barras, QR, impressora" },
    { id: "produto-6-importar", t: "Cadastrar muitos produtos de uma vez", cam: "Cadastros › Produtos › Importar e organizar", tela: "ag", passos: [
      "Tem as notas de compra? Envie os **XMLs**. Nome, custo e NCM entram sozinhos.",
      "Sem as notas, toque em **Baixar planilha modelo** e preencha no Excel.",
      "Envie a **planilha** preenchida. Você revisa tudo antes de gravar."], img: [["produto-6-importar", 984, 1179]], k: "Tenho muitos produtos, preciso digitar um por um? planilha, Excel, XML, importar" },
    { id: "organizar-categorias", t: "Organizar as categorias", cam: "Cadastros › Produtos › Importar e organizar", tela: "ag", passos: [
      "Toque em **Marcar todos desta lista** ou marque um por um.",
      "A **categoria** sugerida já vem escrita. Mude se precisar.",
      "Toque em **Aprovar e gravar**. Nada muda antes disso."], img: [["organizar-categorias", 984, 1237]], k: "Como organizo categorias e o que cada loja vende? categoria, portfólio, mix, sortimento" },
  ] },
  { nome: "Portfólios", itens: [
    { id: "portfolio-1-loja", t: "Escolher o que cada loja vende", cam: "Cadastros › Portfólios", tela: "pf", passos: [
      "No menu, abra **Cadastros** e toque em **Portfólios**.",
      "**Portfólio** é uma lista pronta de produtos. Crie uma para cada tipo de loja.",
      "Escolha o portfólio de **cada loja**."], menu: ["portfolio-1-loja-menu", 396, 414], img: [["portfolio-1-loja", 984, 943]], k: "Como organizo categorias e o que cada loja vende? categoria, portfólio, mix, sortimento" },
  ] },
  { nome: "Fornecedores", itens: [
    { id: "fornecedor-1-cnpj", t: "Cadastrar um fornecedor", cam: "Cadastros › Fornecedores", tela: "forn", passos: [
      "No menu, abra **Cadastros** e toque em **Fornecedores**.",
      "Digite o **CNPJ** do fornecedor.",
      "Toque em **Buscar na Receita**. Os dados vêm sozinhos."], menu: ["fornecedor-1-cnpj-menu", 396, 414], img: [["fornecedor-1-cnpj", 984, 466]], k: "Como cadastro um fornecedor? fornecedor, CNPJ, distribuidora" },
    { id: "fornecedor-2-confirmar", t: "Confirmar o fornecedor", cam: "Cadastros › Fornecedores", tela: "forn", passos: [
      "Confira nome, CNPJ, endereço e telefone.",
      "Toque em **Cadastrar fornecedor**. Ele entra na lista logo abaixo."], img: [["fornecedor-2-confirmar", 984, 528]], k: "Como cadastro um fornecedor? fornecedor, CNPJ, distribuidora" },
    { id: "fornecedor-3-pelas-notas", t: "Cadastrar fornecedores pelas notas", cam: "Cadastros › Fornecedores", tela: "forn", passos: [
      "**Cadastrar fornecedores das notas**: cadastra quem já emitiu nota de compra para você.",
      "**Completar pelo CNPJ**: busca telefone e endereço de quem está incompleto."], dica: "O fornecedor também entra sozinho quando você lança uma nota de compra.", img: [["fornecedor-3-pelas-notas", 984, 703]], k: "Dá para puxar os fornecedores das notas? fornecedores automáticos, completar" },
  ] },
  { nome: "Equipe", itens: [
    { id: "equipe-1-colaborador", t: "Cadastrar um colaborador", cam: "Cadastros › Equipe", tela: "eq", passos: [
      "No menu, abra **Cadastros** e toque em **Equipe**.",
      "Toque em **Novo colaborador**. Informe nome, função, loja e o desconto dele no consumo."], menu: ["equipe-1-colaborador-menu", 396, 414], img: [["equipe-1-colaborador", 984, 627]], k: "Como cadastro um funcionário ou abastecedor? equipe, colaborador, convite, acesso" },
    { id: "equipe-2-abastecedor", t: "Dar acesso ao abastecedor", cam: "Cadastros › Equipe › Abastecedores", tela: "eqab", passos: [
      "No menu, abra **Cadastros** e toque em **Equipe**.",
      "Toque em **Abastecedores**.",
      "Toque em **Gerar convite**. O código vale 7 dias.",
      "Toque em **Copiar mensagem** e envie para a pessoa."], dica: "O abastecedor vê só estoque e movimentação. Ele não vê faturamento nem cadastros.", menu: ["equipe-2-abastecedor-menu", 396, 414], img: [["equipe-2-abastecedor", 984, 1097]], k: "Como cadastro um funcionário ou abastecedor? equipe, colaborador, convite, acesso" },
    { id: "equipe-3-convidar-dono", t: "Convidar dono(a) ou gerente", cam: "Cadastros › Equipe › Acesso ao Painel", tela: "eqac", passos: [
      "No menu, abra **Cadastros** e toque em **Equipe**.",
      "Toque em **Acesso ao Painel**.",
      "Toque em **Convidar dono(a) ou gerente**.",
      "Escreva o **nome da pessoa**.",
      "Escolha **Dono(a)** ou **Gerente**.",
      "Toque em **Gerar convite**.",
      "Toque em **Enviar no WhatsApp** ou em **Copiar mensagem**."], dica: "Só dono(a) convida. O código serve uma vez e vale 7 dias.", menu: ["equipe-3-convidar-dono-menu", 396, 426], img: [["equipe-3-convidar-dono", 984, 303], ["equipe-3-convidar-dono-2", 984, 798], ["equipe-3-convidar-dono-3", 984, 885]], k: "sócio funcionário acesso gerente login novo convite" },
    { id: "equipe-4-tirar-acesso", t: "Tirar o acesso de uma pessoa", cam: "Cadastros › Equipe › Acesso ao Painel", tela: "eqac", passos: [
      "Na linha da pessoa, toque em **Tirar acesso**.",
      "Confirme em **Tirar acesso**. Nada do que foi feito é apagado."], dica: "Vai trocar o(a) dono(a)? Convide a nova pessoa, espere ela entrar e só depois tire o acesso antigo.", img: [["equipe-4-tirar-acesso", 984, 222], ["equipe-4-tirar-acesso-2", 984, 412]], k: "demitido saiu bloquear login" },
  ] },
] },
{ id: "ajustes", nome: "Ajustes", resumo: "Marca, pagamento, nota fiscal, câmera, avisos e backup.", parte: "painel", grupos: [
  { nome: "Empresa e marca", itens: [
    { id: "config-1-logo", t: "Colocar o logo da sua loja", cam: "Ajustes › Configurações › Empresa e marca", tela: "cfg", passos: [
      "No menu, abra **Ajustes** e toque em **Configurações**.",
      "Toque na aba **Empresa e marca**.",
      "Toque em **Enviar logo**. Ele aparece no caixa e no aplicativo em até 10 minutos."], dica: "O ideal é um arquivo PNG ou SVG com fundo transparente.", menu: ["config-1-logo-menu", 396, 167], img: [["config-1-logo", 984, 590]], k: "Como coloco o logo e o preço sugerido? logo, marca, markup, margem" },
  ] },
  { nome: "Pagamento", itens: [
    { id: "mercado-pago-1-abrir", t: "Conectar o Mercado Pago", cam: "Ajustes › Configurações › Pagamento", tela: "cfg", passos: [
      "No menu, abra **Ajustes** e toque em **Configurações**.",
      "Toque na aba **Pagamento**.",
      "Aqui aparece se a conta já está **conectada**."], dica: "É a sua conta Mercado Pago. O dinheiro das vendas cai direto nela.", menu: ["mercado-pago-1-abrir-menu", 396, 167], img: [["mercado-pago-1-abrir", 984, 620]], k: "Como ligo o Mercado Pago? Pix, cartão, receber, token, credencial" },
    { id: "mercado-pago-2-credenciais", t: "Colar as credenciais do Mercado Pago", cam: "Ajustes › Configurações › Pagamento", tela: "cfg", passos: [
      "Cole o **Access Token** de produção.",
      "Cole a **assinatura secreta** do webhook.",
      "Toque em **Salvar e validar**."], dica: "Os dois ficam no site do Mercado Pago, em **Suas integrações**, dentro da sua aplicação: Credenciais de produção e Webhooks. São senhas: não envie por WhatsApp.", img: [["mercado-pago-2-credenciais", 984, 586]], k: "Como ligo o Mercado Pago? Pix, cartão, receber, token, credencial" },
    { id: "conta-1-connecttef", t: "Conectar a ConnectTEF", cam: "Ajustes › Configurações › Pagamento", tela: "cfg", passos: [
      "No menu, abra **Ajustes** e toque em **Configurações**. Abra a aba **Pagamento**.",
      "O nosso time faz esta parte com você. No cartão **ConnectTEF**, entra a **chave da API**. Ela fica no portal da ConnectTEF.",
      "Toque em **Salvar**. O Painel mostra o código do aviso uma única vez.",
      "No portal da ConnectTEF, em Webhook, cole o **endereço** e esse **código**."], dica: "É a conexão da Moderninha Smart 2. A chave é uma senha: não envie por WhatsApp.", menu: ["mercado-pago-1-abrir-menu", 396, 167], img: [["conta-1-connecttef", 984, 618]], k: "moderninha pagbank tef chave api webhook" },
  ] },
  { nome: "Nota fiscal", itens: [
    { id: "nota-fiscal-1-abrir", t: "Configurar a nota fiscal NFC-e", cam: "Ajustes › Configurações › Nota fiscal", tela: "cfg", passos: [
      "No menu, abra **Ajustes** e toque em **Configurações**.",
      "Toque na aba **Nota fiscal**.",
      "Aqui aparece a situação: desligada, em teste ou emitindo."], dica: "Tenha em mãos: **certificado digital A1** (arquivo .pfx), a senha dele, **inscrição estadual** e o **CSC** da SEFAZ. O contador fornece.", menu: ["nota-fiscal-1-abrir-menu", 396, 167], img: [["nota-fiscal-1-abrir", 984, 627]], k: "Como configuro a nota fiscal (NFC-e)? NFC-e, nota, cupom fiscal, certificado, CSC" },
    { id: "nota-fiscal-2-empresa", t: "Preencher a empresa que emite", cam: "Ajustes › Configurações › Nota fiscal", tela: "cfg", passos: [
      "Toque em **Preencher pelo CNPJ**. O endereço entra sozinho.",
      "Escolha o **regime tributário**. O contador confirma qual é.",
      "Digite a **inscrição estadual** e confira o endereço."], img: [["nota-fiscal-2-empresa", 984, 636]], k: "Como configuro a nota fiscal (NFC-e)? NFC-e, nota, cupom fiscal, certificado, CSC" },
    { id: "nota-fiscal-3-certificado-csc", t: "Enviar o certificado e o CSC", cam: "Ajustes › Configurações › Nota fiscal", tela: "cfg", passos: [
      "Escolha o arquivo do **certificado A1**, que termina em .pfx.",
      "Digite a **senha** do certificado.",
      "Digite o **ID do CSC**. Costuma ser 000001.",
      "Cole o **CSC**, o código que a SEFAZ do seu estado gera."], dica: "Coloque o certificado e as senhas só nesta tela. Nunca envie por WhatsApp, nem para o suporte.", img: [["nota-fiscal-3-certificado-csc", 984, 585]], k: "Como configuro a nota fiscal (NFC-e)? NFC-e, nota, cupom fiscal, certificado, CSC" },
    { id: "nota-fiscal-4-grupo-fiscal", t: "Conferir os grupos fiscais", cam: "Ajustes › Configurações › Nota fiscal › Grupos fiscais", tela: "cfg", passos: [
      "Cada produto usa um **grupo**. Ele define CFOP e impostos na nota. Peça ao contador para conferir.",
      "Falta algum? Toque em **Novo grupo** e preencha com o contador."], img: [["nota-fiscal-4-grupo-fiscal", 984, 600]], k: "O que é grupo fiscal? CFOP? CFOP, CSOSN, grupo, contador" },
    { id: "nota-fiscal-5-testar-ligar", t: "Testar e ligar a emissão", cam: "Ajustes › Configurações › Nota fiscal", tela: "cfg", passos: [
      "Marque **Emitir NFC-e automaticamente**.",
      "Toque em **Salvar**.",
      "Toque em **Testar conexão com a SEFAZ**.",
      "Faça uma venda de teste. Com a nota autorizada, **Ligar produção** é liberado e as notas passam a valer."], dica: "Já emitia nota em outro sistema? Combine com o contador a **série** e o **próximo número** antes de ligar.", img: [["nota-fiscal-5-testar-ligar", 984, 381]], k: "Como configuro a nota fiscal (NFC-e)? NFC-e, nota, cupom fiscal, certificado, CSC" },
  ] },
  { nome: "Câmera, preço e avisos", itens: [
    { id: "config-2-camera", t: "Escolher o que a câmera grava", cam: "Ajustes › Configurações › Câmera e LGPD", tela: "cfg", passos: [
      "No menu, abra **Ajustes** e toque em **Configurações**.",
      "Toque na aba **Câmera e LGPD**.",
      "Escolha gravar **só intercorrências**, tudo ou nada.",
      "Guarde os vídeos em um **HD portátil**.",
      "Ou em uma **pasta no computador**. O Painel precisa estar aberto nele."], dica: "O PagNow não guarda cópia dos vídeos. Eles são da sua empresa.", menu: ["config-2-camera-menu", 396, 167], img: [["config-2-camera", 984, 1542]], k: "O que a câmera do caixa grava? Onde ficam os vídeos? câmera, LGPD, HD, pasta, gravação" },
    { id: "config-3-preco-sugerido", t: "Definir o preço sugerido", cam: "Ajustes › Configurações › Preço", tela: "cfg", passos: [
      "No menu, abra **Ajustes** e toque em **Configurações**.",
      "Toque na aba **Preço**.",
      "**Markup** é quanto somar em cima do custo. No exemplo, custo de R$ 2,04 vira preço de R$ 3,90.",
      "Toque em **Salvar**. Vale só para produtos novos."], menu: ["config-3-preco-sugerido-menu", 396, 167], img: [["config-3-preco-sugerido", 984, 660]], k: "Como coloco o logo e o preço sugerido? logo, marca, markup, margem" },
    { id: "config-4-avisos", t: "Receber avisos no celular", cam: "Ajustes › Configurações › Avisos e IA", tela: "cfg", passos: [
      "No menu, abra **Ajustes** e toque em **Configurações**.",
      "Toque na aba **Avisos e IA**.",
      "Deixe **Ligar avisos** marcado, escolha os tipos e salve.",
      "No celular, abra esta mesma tela e toque em **Ativar neste aparelho**."], dica: "Deixe **Avisar também por e-mail** marcado: se um caixa parar, o aviso chega mesmo com o celular sem notificação.", menu: ["config-4-avisos-menu", 396, 167], img: [["config-4-avisos", 984, 597], ["config-4-avisos-2", 984, 382]], k: "Como recebo avisos no celular? notificação, alerta, aviso" },
  ] },
  { nome: "Backup e suporte", itens: [
    { id: "config-5-backup", t: "Baixar uma cópia dos dados", cam: "Ajustes › Configurações › Backup", tela: "cfg", passos: [
      "No menu, abra **Ajustes** e toque em **Configurações**.",
      "Toque na aba **Backup**.",
      "Toque em **Baixar cópia** para guardar agora.",
      "Ou toque em **Escolher pasta**. O Painel salva uma cópia por dia, quando você abre."], menu: ["config-5-backup-menu", 396, 167], img: [["config-5-backup", 984, 837]], k: "Como faço backup? cópia, salvar dados, segurança" },
    { id: "config-6-contatos-do-suporte", t: "Dizer quem fala com o suporte", cam: "Ajustes › Configurações › Suporte", tela: "cfg", passos: [
      "No menu, abra **Ajustes** e toque em **Configurações**.",
      "Toque na aba **Suporte**.",
      "Preencha **nome, WhatsApp e papel** de quem pode falar com o suporte.",
      "Toque em **Adicionar**. Só esses números consultam os dados da empresa."], menu: ["config-6-contatos-do-suporte-menu", 396, 167], img: [["config-6-contatos-do-suporte", 984, 952]], k: "Quem pode falar com o suporte? contato, WhatsApp, autorizado" },
  ] },
] },
{ id: "caixa", nome: "Caixa no tablet", resumo: "Como o cliente compra e o que o gerente faz no aparelho.", parte: "caixa", grupos: [
  { nome: "Compra do cliente", itens: [
    { id: "caixa-1-tela-inicial", t: "Começar uma compra", cam: "Caixa › Tela inicial", passos: [
      "Passe o **código de barras** no leitor. A compra começa sozinha.",
      "Sem leitor? Toque em **Escolher produtos pela tela**.",
      "Prefere falar? Toque em **Atendimento por voz**.",
      "O cliente lê este QR para instalar o **aplicativo da loja**."], img: [["caixa-1-tela-inicial", 700, 1121]], k: "Como o cliente compra no caixa? comprar, passar produto, carrinho, leitor" },
    { id: "caixa-2-escolher-produto", t: "Achar o produto na tela", cam: "Caixa › Produtos", passos: [
      "Digite o **nome** do produto.",
      "Ou escolha uma **categoria**.",
      "Toque no **produto** para colocar na compra.",
      "Toque em **Ver carrinho**."], img: [["caixa-2-escolher-produto", 700, 1121]], k: "Como o cliente compra no caixa? comprar, passar produto, carrinho, leitor" },
    { id: "caixa-3-carrinho", t: "Conferir e pagar", cam: "Caixa › Carrinho", passos: [
      "Mude a quantidade no **menos** e no **mais**. Com 1 unidade, o menos tira o item.",
      "**Produtos** volta para a lista.",
      "Conferiu? Toque em **Pagar**.",
      "**Cancelar compra** apaga tudo."], img: [["caixa-3-carrinho", 700, 1121]], k: "Como o cliente compra no caixa? comprar, passar produto, carrinho, leitor" },
    { id: "caixa-4-forma-de-pagamento", t: "Escolher como pagar", cam: "Caixa › Pagamento", passos: [
      "Tem cupom? Toque em **Tenho um cupom de desconto** antes de pagar.",
      "**Pix**: o QR aparece na tela.",
      "**Débito** ou **Crédito**: o valor vai para a maquininha ao lado."], dica: "Só aparece Pix? Veja se a loja está em **Só Pix** e se a maquininha foi ligada a este caixa.", img: [["caixa-4-forma-de-pagamento", 984, 1108]], k: "Como o cliente compra no caixa? comprar, passar produto, carrinho, leitor" },
    { id: "caixa-5-pix", t: "Pagar com Pix no caixa", cam: "Caixa › Pagamento › Pix", passos: [
      "O cliente abre o app do banco, escolhe Pix e lê o **QR**.",
      "Espere a tela ficar **verde**. Ela muda sozinha quando o Pix cai.",
      "Desistiu? Toque em **Cancelar**."], img: [["caixa-5-pix", 700, 1121]], k: "Como o cliente paga no caixa? Pix, QR, cartão, débito, crédito, maquininha, tela verde, tela vermelha" },
    { id: "caixa-6-cartao", t: "Pagar com cartão no caixa", cam: "Caixa › Pagamento › Débito ou Crédito", passos: [
      "Toque em **Débito** ou **Crédito**.",
      "Insira ou aproxime o cartão na **maquininha**.",
      "Desistiu? Toque em **Cancelar**."], dica: "A maquininha não recebeu o valor? Confira se ela está ligada e com internet.", img: [["caixa-6-cartao", 700, 1121]], k: "Como o cliente paga no caixa? Pix, QR, cartão, débito, crédito, maquininha, tela verde, tela vermelha" },
    { id: "caixa-7-tela-verde-ou-vermelha", t: "Saber se a compra foi paga", cam: "Caixa › Fim da compra", passos: [
      "**Verde**: compra paga. O cliente pode levar os produtos.",
      "**Vermelha**: a compra não foi paga. Os produtos voltam para a prateleira."], img: [["caixa-7-tela-verde-ou-vermelha", 480, 769], ["caixa-7-tela-verde-ou-vermelha-2", 480, 769]], k: "Como o cliente paga no caixa? Pix, QR, cartão, débito, crédito, maquininha, tela verde, tela vermelha" },
    { id: "caixa-8-bebida-alcoolica", t: "Vender produto para maiores", cam: "Caixa › Produto 18+", passos: [
      "O cliente confirma que tem **18 anos ou mais**.",
      "**Não tenho 18 anos** tira o produto da compra."], dica: "O aviso aparece nos produtos marcados como 18+ no cadastro.", img: [["caixa-8-bebida-alcoolica", 984, 938]], k: "Como funciona a venda de bebida alcoólica? 18 anos, cerveja, menor de idade" },
    { id: "caixa-9-sem-internet", t: "Vender com o caixa sem internet", cam: "Caixa › Sem internet", passos: [
      "O cliente lê o **QR** com o celular e abre o aplicativo da loja.",
      "Ele lê os produtos no aplicativo e **paga com Pix**."], dica: "Para funcionar, ligue no Painel, em App do cliente, a opção **Aceita pagamento com sistema offline**. O caixa volta sozinho com a internet.", img: [["caixa-9-sem-internet", 700, 1121]], k: "O caixa ficou sem internet, e agora? sem internet, contingência, offline" },
  ] },
  { nome: "Menu do gerente", itens: [
    { id: "caixa-gerente-1-abrir", t: "Abrir o menu do gerente", cam: "Caixa › Logo da loja › PIN do gerente", passos: [
      "Na tela inicial, toque **5 vezes** seguidas na **logo da loja**.",
      "Digite o **PIN do gerente** e toque em **OK**."], dica: "O PIN do gerente foi criado quando o tablet foi ativado. Depois de 3 erros, espere 5 minutos.", img: [["caixa-gerente-1-abrir", 480, 769], ["caixa-gerente-1-abrir-2", 480, 769]], k: "Como abro o menu do gerente no tablet? administração, atualizar produtos, preço não mudou, voz, trocar PIN, atualizar app" },
    { id: "caixa-gerente-2-menu", t: "Usar o menu do gerente", cam: "Caixa › Administração", passos: [
      "**Atualizar produtos e preços**: traz agora o que mudou no Painel.",
      "**Enviar vendas pendentes**: manda o que ficou guardado sem internet.",
      "**Voz**: liga ou desliga a fala do caixa.",
      "**Trocar PIN do gerente**.",
      "**Maquininha de cartão**: escolhe a maquininha deste caixa."], dica: "Não toque em Desativar este aparelho. Para voltar a vender, seria preciso um novo código de ativação.", img: [["caixa-gerente-2-menu", 396, 650]], k: "Como abro o menu do gerente no tablet? administração, atualizar produtos, preço não mudou, voz, trocar PIN, atualizar app" },
    { id: "caixa-gerente-3-atualizar-app", t: "Atualizar o aplicativo do tablet", cam: "Caixa › Administração", passos: [
      "Veja a **versão** instalada neste tablet.",
      "Toque em **Ver versão e atualizar** e siga a tela."], dica: "Para abrir este menu, toque 5 vezes na logo da loja e digite o PIN do gerente.", img: [["caixa-gerente-3-atualizar-app", 984, 647]], k: "Como abro o menu do gerente no tablet? administração, atualizar produtos, preço não mudou, voz, trocar PIN, atualizar app" },
  ] },
  { nome: "Modo quiosque", itens: [
    { id: "quiosque-sair", t: "Sair do modo quiosque", cam: "Caixa › Logo da loja › Modo quiosque", passos: [
      "Na tela inicial, toque **5 vezes** seguidas na **logo da loja**.",
      "Digite o **PIN do gerente** e toque em **OK**.",
      "Toque em **Modo quiosque deste tablet**.",
      "Digite o **PIN do quiosque** e toque em **OK**.",
      "Toque em **Desligar o quiosque**. O tablet fica livre para sair do PagNow."], dica: "São dois PINs diferentes, e só dono(a) ou gerente tem. O quiosque liga de novo sozinho em 5 minutos.", img: [["quiosque-1-abrir", 480, 769], ["quiosque-1-abrir-2", 480, 769], ["quiosque-2-pin", 480, 769], ["quiosque-2-pin-2", 480, 769], ["quiosque-3-desligar", 984, 724]], k: "sair do tablet travado fechar o caixa kiosk destravar pin" },
    { id: "wifi-trocar-no-tablet", t: "Trocar o Wi-Fi do tablet", cam: "Modo quiosque › Manutenção", passos: [
      "Na tela inicial, toque **5 vezes** na **logo da loja** e digite o **PIN do gerente**.",
      "Toque em **Modo quiosque deste tablet** e digite o **PIN do quiosque**.",
      "Toque em **Ajustes do Android por 5 minutos** e escolha o Wi-Fi."], dica: "Depois de 5 minutos o caixa volta sozinho, já travado.", img: [["wifi-trocar-no-tablet", 984, 631]], k: "Como troco o Wi-Fi do tablet? Wi-Fi, internet, rede, ajustes do Android" },
  ] },
] },
{ id: "cliente", nome: "App do cliente", resumo: "O que o cliente da loja vê no celular.", parte: "cliente", grupos: [
  { nome: "App do cliente", itens: [
    { id: "cliente-1-criar-acesso", t: "Criar o acesso", cam: "App do cliente › Primeiro acesso", passos: [
      "O cliente lê o **QR da loja** com a câmera do celular e toca em **Primeiro acesso**.",
      "Preenche nome, casa ou apartamento e **CPF**.",
      "Informa o **e-mail**. É nele que chega o código se a senha for esquecida.",
      "Cria uma **senha de 4 números** e aceita os termos.",
      "Toca em **Criar acesso**."], img: [["cliente-1-criar-acesso", 600, 1588]], k: "Como o morador usa o aplicativo? instalar, cadastro, comprar pelo celular, histórico" },
    { id: "cliente-2-escolher-produtos", t: "Escolher os produtos", cam: "App do cliente › Produtos", passos: [
      "Procure o produto pelo **nome**.",
      "Toque no **mais** para colocar no carrinho.",
      "Ou toque em **Ler código** e aponte para o código de barras.",
      "Abra o **Carrinho** para pagar."], img: [["cliente-2-escolher-produtos", 600, 1312]], k: "Como o morador usa o aplicativo? instalar, cadastro, comprar pelo celular, histórico" },
    { id: "cliente-3-pagar", t: "Pagar com Pix no celular", cam: "App do cliente › Carrinho", passos: [
      "Confira os produtos e toque em **Pagar**.",
      "Toque em **Copiar código Pix** e cole no app do banco.",
      "Volte ao aplicativo e espere a **tela verde** antes de sair da loja."], img: [["cliente-3-pagar", 480, 886], ["cliente-3-pagar-2", 480, 886]], k: "Como o morador usa o aplicativo? instalar, cadastro, comprar pelo celular, histórico" },
    { id: "cliente-7-maquininha", t: "Pagar na maquininha pelo celular", cam: "App do cliente › Ler código › Carrinho", passos: [
      "O cliente toca em **Ler código**.",
      "Aponta a câmera para o **código de barras**. O produto entra no carrinho.",
      "Toca em **Ver carrinho**.",
      "Escolhe **Maquininha** e depois **Crédito** ou **Débito**.",
      "Toca em **Pagar** e passa o cartão na maquininha ao lado do caixa."], dica: "A opção só aparece se a loja ligou em Vender, App do cliente.", img: [["cliente-7-maquininha", 480, 1096], ["cliente-7-maquininha-2", 480, 1096]], k: "cartão crédito débito" },
    { id: "cliente-6-conta-e-historico", t: "Ver compras e dados", cam: "App do cliente › Conta", passos: [
      "**Dados do cadastro** do cliente.",
      "**Histórico de compras** com data e valor.",
      "**Privacidade e meus dados**: baixar os dados ou excluir o cadastro."], img: [["cliente-6-conta-e-historico", 600, 1166]], k: "Como o morador usa o aplicativo? instalar, cadastro, comprar pelo celular, histórico" },
    { id: "cliente-4-esqueci-a-senha", t: "Cliente esqueceu a senha", cam: "App do cliente › Já tenho cadastro", passos: [
      "Em **Já tenho cadastro**, o cliente toca em **Esqueci minha senha**, digita o CPF e toca em **Enviar código**.",
      "O código chega no **e-mail do cadastro** e vale 30 minutos. Vale olhar o spam.",
      "Ele digita o **código de 6 números** e cria outra senha de 4 números.",
      "Toca em **Salvar e entrar**."], dica: "Sem e-mail no cadastro? A loja gera o código no Painel, em App do cliente, no botão **Nova senha**.", img: [["cliente-4-esqueci-a-senha", 480, 991], ["cliente-4-esqueci-a-senha-2", 480, 991]], k: "O morador esqueceu a senha senha do app, código, recuperar" },
  ] },
] },
{ id: "abastecedor", nome: "App do abastecedor", resumo: "Para quem leva os produtos até as lojas.", parte: "abastecedor", grupos: [
  { nome: "Entrar e abastecer", itens: [
    { id: "abastecedor-1-entrar", t: "Entrar com o convite", cam: "App do abastecedor › Tenho um convite", passos: [
      "Abra o link que o gerente enviou e toque em **Tenho um convite**.",
      "Digite o **código do convite** e o seu e-mail.",
      "Crie uma **senha** com 8 caracteres ou mais.",
      "Toque em **Criar meu acesso**."], img: [["abastecedor-1-entrar", 600, 1195]], k: "Como o abastecedor entra no aplicativo? convite, código, acesso do abastecedor" },
    { id: "abastecedor-2-menu", t: "Conhecer o aplicativo", cam: "App do abastecedor › Início", passos: [
      "**Abastecer loja**: levar produtos do estoque central para a loja.",
      "**Movimentação de produto**: retorno, vencido, avariado, consumo e troca de loja.",
      "**Histórico**: tudo o que você registrou."], dica: "Sem internet, o registro fica guardado no celular e vai sozinho depois.", img: [["abastecedor-2-menu", 396, 596]], k: "Como o abastecedor entra no aplicativo? convite, código, acesso do abastecedor" },
    { id: "abastecedor-3-lista-do-dia", t: "Abastecer pela lista do dia", cam: "Abastecer loja › Lista do dia", passos: [
      "Toque em **Gerar minha lista** ou espere o gerente enviar.",
      "Toque na **loja** que vai abastecer.",
      "Bipe cada produto ou digite o **nome**.",
      "No fim, toque em **Registrar**. O estoque muda na hora."], img: [["abastecedor-3-lista-do-dia", 480, 1049], ["abastecedor-3-lista-do-dia-2", 480, 1049]], k: "O que levar para cada loja? abastecimento, reposição, lista do abastecedor Como o abastecedor leva produtos para a loja? abastecer, bipar, levar do CD, prateleira" },
    { id: "abastecedor-4-levar-sem-lista", t: "Levar produtos sem lista", cam: "Abastecer loja › Levar do CD para a loja", passos: [
      "Escolha a **loja** que vai receber.",
      "Bipe o código ou digite o **nome** do produto.",
      "Ajuste a **quantidade**.",
      "Toque em **Registrar**. Sai do estoque central e entra na loja."], img: [["abastecedor-4-levar-sem-lista", 600, 1312]], k: "Como o abastecedor leva produtos para a loja? abastecer, bipar, levar do CD, prateleira" },
    { id: "abastecedor-5-ver-prateleira", t: "Conferir o produto na prateleira", cam: "Abastecer loja › Ver produto na prateleira", passos: [
      "Bipe o produto que está na prateleira.",
      "Veja o **mínimo e o máximo**, quanto deveria ter e quanto falta."], img: [["abastecedor-5-ver-prateleira", 600, 1312]], k: "Como o abastecedor leva produtos para a loja? abastecer, bipar, levar do CD, prateleira" },
  ] },
  { nome: "Movimentar e contar", itens: [
    { id: "abastecedor-6-movimentacao", t: "Escolher o tipo de movimentação", cam: "App do abastecedor › Movimentação de produto", passos: [
      "**Voltou da loja para o CD**, que é o estoque central.",
      "**Produto vencido**: entra como perda.",
      "**Produto avariado**: entra como perda.",
      "**Consumo de colaborador**: fica no nome de quem consumiu.",
      "**Trocar de loja**: sai de uma e entra na outra."], img: [["abastecedor-6-movimentacao", 700, 1156]], k: "Como registro vencido, avariado ou consumo? vencido, avaria, consumo, troca de loja, retorno, histórico" },
    { id: "abastecedor-7-registrar-vencido", t: "Registrar produto vencido", cam: "Movimentação de produto › Produto vencido", passos: [
      "Escolha **onde está** o produto.",
      "Bipe o código ou digite o **nome**.",
      "Informe **quantos** venceram.",
      "Toque em **Registrar**."], dica: "Avariado, consumo e retorno ao estoque central funcionam do mesmo jeito.", img: [["abastecedor-7-registrar-vencido", 600, 1312]], k: "Como registro vencido, avariado ou consumo? vencido, avaria, consumo, troca de loja, retorno, histórico" },
    { id: "abastecedor-11-conferencia", t: "Fazer a conferência pedida", cam: "Início › Conferência pedida pelo gerente", passos: [
      "Toque em **Contar produtos**.",
      "Bipe o código ou digite o **nome**.",
      "Informe **quantos tem** na loja. Se não tiver, toque em **Não tem nenhum**.",
      "Toque em **Enviar contagem**."], dica: "Pode parar e continuar depois. A contagem fica guardada no aparelho, mesmo sem internet.", img: [["abastecedor-11-conferencia", 480, 1036], ["abastecedor-11-conferencia-2", 480, 1109]], k: "contagem inventário" },
    { id: "abastecedor-9-gerencia", t: "Acertar o estoque pelo celular", cam: "Movimentação de produto › Gerência", passos: [
      "**Conferência de estoque**: faltou na prateleira? Registre a quebra.",
      "**Contagem de estoque**: o saldo passa a ser o contado."], dica: "Esta parte só aparece para dono(a) ou gerente, que entra no aplicativo com o mesmo login do Painel.", img: [["abastecedor-9-gerencia", 984, 1447]], k: "estoque errado corrigir" },
    { id: "abastecedor-10-contagem", t: "Contar e corrigir o saldo", cam: "Movimentação de produto › Contagem de estoque", passos: [
      "Escolha a **loja** ou o estoque central.",
      "Bipe o código ou digite o **nome** do produto.",
      "Informe **quantos tem**. A diferença aparece ao lado.",
      "Toque em **Registrar**. O saldo muda na hora."], dica: "É assim que se lança o estoque de uma loja nova.", img: [["abastecedor-10-contagem", 984, 2171]], k: "inventário saldo inicial loja nova corrigir estoque" },
    { id: "abastecedor-8-historico", t: "Conferir o que foi registrado", cam: "App do abastecedor › Histórico", passos: [
      "Filtre pelo **tipo** e pela loja.",
      "Toque em um **registro** para ver os produtos."], dica: "Registrou errado? O gerente desfaz no Painel, em Estoque, Movimentações.", img: [["abastecedor-8-historico", 600, 1312]], k: "Como registro vencido, avariado ou consumo? vencido, avaria, consumo, troca de loja, retorno, histórico" },
    { id: "abastecedor-12-sem-internet", t: "Trabalhar sem internet", cam: "App do abastecedor › Histórico", passos: [
      "Registre normalmente. O **Histórico** mostra quantos registros estão para enviar.",
      "Cada registro guardado aparece em **Neste aparelho, para enviar** e vai sozinho quando a internet volta."], dica: "Não registre de novo: nada se perde. Só não apague os dados do aplicativo antes de enviar.", img: [["abastecedor-12-sem-internet", 480, 910], ["abastecedor-12-sem-internet-2", 480, 499]], k: "offline sem sinal" },
  ] },
] },
{ id: "vendedor", nome: "App do vendedor", resumo: "Venda no balcão, com atendente.", parte: "vendedor", grupos: [
  { nome: "App do vendedor", itens: [
    { id: "vendedor-1-vender", t: "Vender no balcão", cam: "App do vendedor › Venda atual", passos: [
      "Bipe o código ou digite o **nome** do produto.",
      "Ou toque no **produto**.",
      "Confira a **quantidade** na venda.",
      "Escolha a **forma de pagamento** para cobrar."], img: [["vendedor-1-vender", 984, 681]], k: "Como vendo no balcão pelo celular? vendedor, PDV, Pix copia e cola, trocar de loja" },
    { id: "vendedor-2-pix-copia-e-cola", t: "Mandar o Pix para o cliente", cam: "App do vendedor › Copia e cola", passos: [
      "Toque em **Enviar para o cliente**.",
      "Ou use **Copiar código** ou **WhatsApp**.",
      "A venda fecha sozinha quando o Pix cai.",
      "Desistiu? Toque em **Cancelar cobrança**."], img: [["vendedor-2-pix-copia-e-cola", 984, 1207]], k: "Como vendo no balcão pelo celular? vendedor, PDV, Pix copia e cola, trocar de loja" },
    { id: "vendedor-3-trocar-loja-e-menu", t: "Trocar de loja e abrir o menu", cam: "App do vendedor › Topo da tela", passos: [
      "Toque no **nome da loja** para trocar de loja.",
      "Toque no **menu** e digite o PIN do gerente para atualizar produtos, escolher a maquininha ou trocar o PIN."], img: [["vendedor-3-trocar-loja-e-menu", 396, 93]], k: "Como vendo no balcão pelo celular? vendedor, PDV, Pix copia e cola, trocar de loja" },
  ] },
] },
];
// Caminho para uma loja começar a vender, na ordem. Aparece na abertura do manual.
export const TRILHA = [
{ t: 'Crie a conta', d: 'Teste grátis de 30 dias, pelo computador ou pelo celular.', ver: 'teste-gratis-1-escolher' },
{ t: 'Faça a venda teste', d: 'Um produto, o caixa em modo teste e nada cobrado.', ver: 'trilha-1-produto' },
{ t: 'Cadastre os produtos', d: 'Um por um, pelas notas de compra ou por planilha.', ver: 'produto-1-novo' },
{ t: 'Conte o estoque', d: 'O caixa só vende o que tem saldo na loja.', ver: 'abastecedor-10-contagem' },
{ t: 'Receba o pagamento', d: 'Escolha entre Moderninha, Point ou só Pix.', ver: 'maquininha-1-escolher' },
{ t: 'Ligue o tablet', d: 'Um código do Painel transforma o tablet em caixa.', ver: 'ativar-caixa-1-gerar-codigo' },
{ t: 'Configure a nota fiscal', d: 'Certificado, CSC e grupos, junto com o contador.', ver: 'nota-fiscal-1-abrir' },
{ t: 'Chame a equipe', d: 'Convide gerente e abastecedor, cada um com o seu acesso.', ver: 'equipe-3-convidar-dono' },
];

// Resolver problemas: p o que acontece, r o que fazer (em ordem), ver assuntos ligados, k palavras de busca.
export const PROBLEMAS = [
{ nome: 'Pagamento', itens: [
  { id: 'pix-pago-sem-tela-verde', p: 'O cliente pagou o Pix e a tela não ficou verde', r: ['Espere 1 minuto. O aviso do banco pode atrasar.', 'No caixa, toque em **Consultar de novo**. Se o Pix foi pago, a venda entra sozinha.', 'Confira em **Vender**, **Vendas**. Em 10 minutos não apareceu? Mande o horário e o valor para o suporte.', 'Só entregue o produto com a **tela verde**.'], ver: ['caixa-7-tela-verde-ou-vermelha', 'vendas-1-resumo'], k: 'pix não caiu paguei e não liberou' },
  { id: 'maquininha-nao-recebe', p: 'O valor não chega na maquininha', r: ['Veja se ela está **ligada, no Wi-Fi e com o aplicativo de pagamento aberto**. Quase sempre é o Wi-Fi.', 'Confira no Painel se ela está ligada a **este caixa**.', 'Desligue e ligue a maquininha e tente de novo.'], ver: ['caixas-3-maquininha', 'maquininha-3-point'], k: 'moderninha point cartão não passa não aparece' },
  { id: 'pagamento-indisponivel', p: 'O caixa mostra "Pagamento indisponível"', r: ['A maquininha não está ligada a este caixa ou a conta de pagamento não foi conectada.', 'Em **Configurações**, aba **Pagamento**, veja se a conta aparece como conectada.', 'Depois ligue a maquininha ao caixa.'], ver: ['mercado-pago-1-abrir', 'caixas-3-maquininha', 'maquininha-3-point'], k: 'erro pagamento' },
  { id: 'pagamento-recusado', p: 'O pagamento foi recusado', r: ['Quem recusa é o banco do cliente. Tente de novo ou use outra forma.', 'Nada foi cobrado enquanto a tela verde não aparecer.'], ver: ['caixa-6-cartao'], k: 'cartão negado' },
  { id: 'cobrou-duas-vezes', p: 'O cliente diz que pagou duas vezes', r: ['Procure as duas cobranças em **Vendas**, pelo horário e pelo valor.', 'Se houver duas vendas pagas, estorne uma delas.', 'Se só uma aparecer, mande o comprovante para o suporte.'], ver: ['vendas-2-estornar'], k: 'dobro duplicado' },
  { id: 'nao-consigo-estornar', p: 'Não consigo estornar uma venda', r: ['Só o login de **dono(a)** devolve o dinheiro. Gerente vê a venda, mas não estorna.'], ver: ['vendas-2-estornar'], k: 'devolver dinheiro gerente' },
] },
{ nome: 'Caixa e tablet', itens: [
  { id: 'preco-antigo', p: 'O produto não aparece ou está com preço antigo', r: ['As mudanças do Painel chegam em até **10 minutos**.', 'Para trazer na hora, abra o menu do gerente e toque em **Atualizar produtos e preços**.', 'Ainda falta? No cadastro, veja se o produto está **à venda** nesta loja, com preço e com estoque.'], ver: ['caixa-gerente-2-menu', 'produto-4-preco-loja'], k: 'produto sumiu valor errado' },
  { id: 'produto-nao-encontrado', p: 'O leitor lê, mas mostra "Produto não encontrado"', r: ['Busque o código em **Produtos**. Se não existir, cadastre.', 'Se existir, veja se está ativo, com preço e à venda nesta loja.', 'Código de caixa fechada serve só para compra. No caixa, leia o código da unidade.'], ver: ['produto-5-editar', 'produto-2-nome-codigo'], k: 'código de barras não cadastrado' },
  { id: 'leitor-nao-le', p: 'O leitor não lê nada', r: ['Tire e encaixe de novo o cabo e o adaptador.', 'Teste o leitor em outro aparelho para saber se o problema é nele.', 'Enquanto isso, o cliente escolhe os produtos **pela tela**.'], ver: ['caixa-2-escolher-produto'], k: 'pistola usb bluetooth adaptador otg' },
  { id: 'caixa-sem-sinal', p: 'O Painel mostra o caixa "Sem sinal"', r: ['Confira a **energia** e o **Wi-Fi** da loja.', 'Veja se o PagNow está aberto no tablet.', 'Quando a internet volta, o caixa volta sozinho.'], ver: ['caixas-1-situacao', 'wifi-trocar-no-tablet'], k: 'offline caiu fora do ar' },
  { id: 'tela-travada', p: 'A tela travou ou ficou branca', r: ['Desligue e ligue o tablet. O caixa abre sozinho.', 'Se ele abrir e continuar parado, entre no modo quiosque com o PIN e toque em **Recarregar o caixa**.', 'As vendas pagas não se perdem.'], ver: ['quiosque-sair'], k: 'congelou não responde' },
  { id: 'aparelho-desativado', p: 'Aparece "Aparelho desativado. Ative de novo."', r: ['Este caixa foi desativado no Painel. Gere um código novo e ative outra vez.'], ver: ['ativar-caixa-1-gerar-codigo', 'ativar-caixa-3-digitar'], k: 'código ativação' },
  { id: 'codigo-de-ativacao', p: 'O código de ativação não funciona', r: ['Cada código vale **uma vez**, por 72 horas. Gere outro.', 'Confira se digitou os 8 caracteres.'], ver: ['ativar-caixa-1-gerar-codigo'], k: 'código inválido expirou' },
  { id: 'loja-errada', p: 'Ativei o tablet na loja errada', r: ['Em **Caixas e segurança**, desative este aparelho.', 'Gere um código novo e, na ativação, escolha a loja certa.'], ver: ['ativar-caixa-4-loja-pin'], k: 'trocar loja do caixa' },
  { id: 'esqueci-pin', p: 'Esqueci o PIN', r: ['**PIN do quiosque**: crie outro no Painel, em Caixas e segurança, no botão **Quiosque** do caixa.', '**PIN do gerente**: desative o aparelho no Painel e ative de novo com um código novo. O PIN é criado nessa hora.', 'Errou 3 vezes? Espere 5 minutos.'], ver: ['quiosque-4-trava-antifurto', 'ativar-caixa-4-loja-pin'], k: 'senha tablet bloqueado' },
  { id: 'voz-do-caixa', p: 'Quero desligar a voz do caixa', r: ['Abra o menu do gerente e toque em **Voz**.'], ver: ['caixa-gerente-2-menu'], k: 'som volume falando' },
] },
{ nome: 'Internet', itens: [
  { id: 'caixa-sem-internet', p: 'O caixa mostra que está sem internet', r: ['Se a loja aceita pagamento com sistema offline, o cliente compra pelo aplicativo e paga com Pix.', 'O aplicativo libera a compra depois de **90 segundos** sem sinal do caixa.', 'Confira o Wi-Fi. O caixa volta sozinho.'], ver: ['caixa-9-sem-internet', 'app-do-cliente-1-pagamento'], k: 'wifi caiu contingência' },
] },
{ nome: 'App do cliente', itens: [
  { id: 'cliente-bloqueado', p: 'O cliente não consegue entrar no aplicativo', r: ['Depois de 5 senhas erradas, o acesso fica bloqueado por **15 minutos**.', 'Para liberar antes, abra **App do cliente** no Painel e toque em **Desbloquear**.', 'Esqueceu a senha? O próprio cliente cria outra pelo e-mail.'], ver: ['cliente-4-esqueci-a-senha', 'cliente-5-gerar-codigo-de-senha'], k: 'senha errada morador login' },
  { id: 'compra-nao-liberada', p: 'Aparece "A compra pelo celular não está liberada agora"', r: ['A loja está em **Apenas consulta** ou aceita pagamento só de alguns clientes.', 'Mude a opção da loja ou libere este cliente na lista.'], ver: ['app-do-cliente-1-pagamento'], k: 'morador não consegue pagar app' },
  { id: 'camera-nao-le', p: 'A câmera do celular não lê o código', r: ['Procure um lugar claro e mostre o código inteiro e reto.', 'Toque em **Ler por foto** ou digite o número que fica embaixo das barras.'], ver: ['cliente-7-maquininha'], k: 'scanner barras' },
] },
{ nome: 'Painel', itens: [
  { id: 'sem-acesso-painel', p: 'Não consigo entrar no Painel e o "Esqueci minha senha" não resolve', r: ['Vale para **e-mail esquecido ou trocado**, **celular do código perdido** ou se você não consegue usar o "Esqueci minha senha".', 'Chame o **suporte** no WhatsApp e diga o que aconteceu. Um técnico confirma quem é você antes de liberar.', 'Perdeu o celular? Entre com a mesma senha e leia o **QR novo**. Nos outros casos, abra o link e crie a senha.'], ver: ['entrar-3-esqueci-senha', 'entrar-2-codigo-celular'], k: 'perdi o celular troquei de celular autenticador esqueci o e-mail mudei de e-mail recuperar acesso login' },
  { id: 'nota-nao-chega', p: 'Toquei em "Atualizar notas" e a nota não veio', r: ['A SEFAZ libera uma busca nova só depois de um tempo, de **15 minutos a 1 hora**.', 'Com pressa? Busque pela **chave de 44 números** ou envie o **XML**.', 'Nota antiga: peça o XML ao fornecedor.'], ver: ['entrada-nota-1-atualizar', 'entrada-nota-2-outras-formas'], k: 'sefaz xml danfe fornecedor não chega não aparece' },
  { id: 'nota-rejeitada', p: 'A nota fiscal da venda foi rejeitada', r: ['Leia o motivo, que aparece embaixo da situação da nota.', 'Mande o motivo ao contador e corrija o cadastro do produto.', 'Toque em **Reenviar**.'], ver: ['nota-fiscal-6-ver-na-venda', 'ncm-2-preencher'], k: 'nfc-e erro ncm' },
  { id: 'estoque-negativo', p: 'O estoque está negativo', r: ['Houve venda sem entrada lançada. Falta uma nota de compra ou um abastecimento.', 'Lance o que faltou ou faça a contagem para acertar o saldo.'], ver: ['entrada-nota-1-atualizar', 'abastecedor-10-contagem'], k: 'saldo menos errado' },
  { id: 'sem-acesso', p: 'Aparece "Este login não tem acesso de dono(a) ou gerente"', r: ['Quem abastece usa o **app do abastecedor**, não o Painel.', 'Para dar acesso ao Painel, um(a) dono(a) envia o convite.'], ver: ['equipe-3-convidar-dono', 'abastecedor-1-entrar'], k: 'permissão entrar' },
  { id: 'aviso-nao-chega', p: 'Os avisos não chegam no celular', r: ['Instale o Painel no celular, pela opção **Adicionar à tela inicial** do navegador.', 'Abra **Configurações**, aba **Avisos e IA**, e toque em **Ativar neste aparelho**.', 'Um(a) dono(a) precisa marcar você em **Quem recebe**.', 'Enquanto isso, o aviso de caixa parado chega no e-mail do seu login. Olhe também a caixa de spam.'], ver: ['config-4-avisos'], k: 'notificação push' },
  { id: 'teste-acabou', p: 'O teste grátis terminou', r: ['Os caixas e o aplicativo do cliente pausam. Os dados ficam guardados.', 'Para continuar, assine pelo Painel. A liberação é na hora e o caixa volta sozinho, sem ativar de novo.'], ver: ['config-6-contatos-do-suporte'], k: 'assinar pausado licença' },
] },
];

export const PALAVRAS = [
['Abastecimento', 'Levar produtos do estoque central para a loja.'],
['Central de ações', 'Lista do Início com o que precisa de você, do mais urgente para o menos.'],
['Certificado A1', 'Arquivo que assina as notas fiscais da empresa. Quem fornece é a certificadora ou o contador.'],
['Código de ativação', '8 letras e números que ligam um tablet a uma loja. Vale uma vez.'],
['CSC', 'Código que a SEFAZ do estado gera para a nota do consumidor.'],
['Estoque central (CD)', 'Depósito de onde saem os produtos para as lojas.'],
['Grupo fiscal', 'Conjunto de regras de imposto que o produto usa na nota.'],
['Inteligência', 'Parte do Painel que cruza vendas, estoque e compras e diz o que fazer.'],
['Markup', 'Quanto somar em cima do custo para chegar ao preço.'],
['Mínimo e máximo', 'O menos que a prateleira pode ter e o que cabe nela.'],
['Modo quiosque', 'Trava o tablet no PagNow. Só sai com PIN.'],
['Modo teste', 'O caixa aceita um pagamento de mentira. Nada é cobrado.'],
['Movimentação', 'Entrada ou saída fora da venda: vencido, avariado, consumo, retorno e troca de loja.'],
['NCM', 'Número de 8 dígitos que classifica o produto na nota fiscal.'],
['NFC-e', 'Nota fiscal do consumidor, emitida em cada venda paga.'],
['PIN do gerente', '4 a 6 números criados na ativação do tablet. Abre o menu do gerente.'],
['PIN do quiosque', 'Números que tiram o tablet do modo quiosque. São diferentes do PIN do gerente.'],
['Portfólio', 'Lista pronta de produtos. Cada loja vende os produtos do seu portfólio.'],
['Quebra', 'Produto que sumiu da loja sem passar no caixa.'],
['Sistema offline', 'Com o caixa sem internet, o cliente compra pelo aplicativo e paga com Pix.'],
['Tela verde e tela vermelha', 'Verde: compra paga. Vermelha: não paga, os produtos voltam para a prateleira.'],
['Trava antifurto', 'Sirene, vídeo e aviso quando o tablet é retirado do lugar.'],
];
