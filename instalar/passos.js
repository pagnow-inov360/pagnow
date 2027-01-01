// Guia de instalação do PagNow: do tablet na caixa até a primeira venda. Base: gestao/docs/protocolo-instalacao.pdf.
// Passo: id (fica salvo no celular), t título, d texto curto, m assunto do manual (../manual/#...), so: só para essa maquininha, op: pode pular.
// Regra: nada aqui pede ajuda de técnico; quando um passo depende da equipe PagNow, o texto diz e o botão já abre a conversa.
export const ETAPAS = [
  { id: 'ter', t: 'O que ter em mãos', onde: 'Antes de ir à loja', passos: [
    { id: 'tablet', t: 'Tablet Android de 10 polegadas', d: 'Android 11 ou mais novo. Use um só para o caixa, sem conta Google e sem senha na tela.' },
    { id: 'leitor', t: 'Leitor de código de barras Bluetooth', d: 'Em modo teclado, com Enter no fim do código. Deixe a base dele em outro carregador.' },
    { id: 'suporte', t: 'Suporte fixo e carregador original', d: 'Tablet direto na tomada, sem adaptador de várias portas no meio.' },
    { id: 'maq', t: 'Maquininha na tomada e no Wi-Fi da loja', d: 'Deixe perto do tablet, com a conexão automática ligada.', fora: 'pix' },
    { id: 'wifi', t: 'Nome e senha do Wi-Fi da loja', d: 'A mesma rede serve para o tablet e para a maquininha.' },
  ] },
  { id: 'painel', t: 'Painel e primeiro produto', onde: 'No celular ou no computador', acao: ['Abrir o Painel', '../gestao/'], passos: [
    { id: 'conta', t: 'Entre no Painel e confira a loja', d: 'Nome que aparece no caixa, nome da loja e endereço.', m: 'primeiros-passos-2-empresa-loja' },
    { id: 'produto', t: 'Cadastre os produtos', d: 'Comece por um, com nome e preço. Depois traga todos de uma vez pelas notas de compra ou por planilha.', m: 'trilha-1-produto' },
    { id: 'estoque', t: 'Diga quantas unidades há na loja', d: 'O caixa só mostra o que tem preço e estoque naquela loja.', m: 'trilha-2-unidades' },
    { id: 'avisos', t: 'Ligue os avisos neste celular', d: 'É por aqui que você fica sabendo se a loja parar. Toque em Ativar neste aparelho.', m: 'config-4-avisos' },
  ] },
  { id: 'tab', t: 'Tablet vira caixa', onde: 'Na loja, com o tablet na tomada', passos: [
    { id: 'senha', t: 'Tire a senha da tela do Android', d: 'Ajustes › Segurança › Bloqueio de tela › Nenhum. Com senha, depois de faltar luz o caixa não abre sozinho.' },
    { id: 'rede', t: 'Ligue no Wi-Fi da loja', d: 'Marque Conectar automaticamente. Se houver outras redes salvas, apague.', m: 'wifi-trocar-no-tablet' },
    { id: 'app', t: 'Instale o aplicativo do caixa', d: 'Aponte a câmera do tablet para este código e toque em Instalar.', qr: 'https://github.com/pagnow-inov360/pagnow/releases/download/android-teste/pagnow.apk' },
    { id: 'codigo', t: 'Gere o código no Painel', d: 'Vender › Caixas e segurança › Ativar caixa novo. O código vale uma vez, por 72 horas.', m: 'ativar-caixa-1-gerar-codigo' },
    { id: 'ativar', t: 'Digite o código no tablet', d: 'Escolha a loja e crie o PIN do gerente, com 4 a 6 números. Permita a câmera e o microfone.', m: 'ativar-caixa-3-digitar' },
    { id: 'quiosque', t: 'Ligue o modo quiosque', d: 'No Painel, na linha do caixa, toque em Quiosque. Crie um PIN e guarde com você, nunca no tablet.', m: 'quiosque-4-trava-antifurto' },
    { id: 'preparar', t: 'Deixe o tablet pronto para voltar sozinho', d: 'No tablet, toque 5 vezes no logo da loja › PIN do gerente › Modo quiosque deste tablet › PIN do quiosque › Preparar este tablet. Siga até os 5 passos ficarem verdes.' },
  ] },
  { id: 'pagar', t: 'Como a loja recebe', onde: 'No Painel, com a maquininha ligada', escolha: true, passos: [
    { id: 'mp', t: 'Conecte a conta do Mercado Pago', d: 'É a conta da sua empresa. O dinheiro das vendas cai direto nela. O Pix na tela do tablet também usa essa conta.', m: 'mercado-pago-1-abrir' },
    { id: 'sopix', t: 'Escolha Só Pix', d: 'Débito e crédito deixam de aparecer no caixa. Você liga o cartão quando quiser.', m: 'caixas-5-so-pix', so: 'pix' },
    { id: 'point', t: 'Ligue a Point ao caixa', d: 'No tablet: 5 toques no logo › PIN do gerente › Maquininha de cartão › Procurar maquininhas da conta. Toque na sua e reinicie a Point.', m: 'caixas-3-maquininha', so: 'point' },
    { id: 'mod1', t: 'Peça a ativação da Moderninha', d: 'Esta parte é com a gente. Mande o CNPJ da empresa e o número de série, que fica na etiqueta de trás. Custa R$ 30 por mês por caixa.', so: 'mod', zap: 'Quero ativar a Moderninha Smart 2 no PagNow. CNPJ e número de série:' },
    { id: 'mod2', t: 'Ligue a Moderninha ao caixa', d: 'No Painel, na linha do caixa, toque em Maquininha, digite o número de série e escolha Moderninha como principal. Deixe o aplicativo ConnectTEF aberto nela.', m: 'caixas-3-maquininha', so: 'mod' },
  ] },
  { id: 'nota', t: 'Nota fiscal', onde: 'Com os dados do seu contador', acao: ['Abrir o Painel', '../gestao/'], nota: 'A emissão já está em uso no Ceará. Em outro estado, a nota só é ligada depois de um teste aprovado na SEFAZ. Até lá, combine com seu contador como vender.', passos: [
    { id: 'dados', t: 'Inscrição estadual e empresa', d: 'Preencha no Painel os dados de quem emite a nota.', m: 'nota-fiscal-2-empresa' },
    { id: 'cert', t: 'Certificado A1 e código CSC', d: 'O certificado é um arquivo com senha. O CSC o contador gera no site da SEFAZ.', m: 'nota-fiscal-3-certificado-csc' },
    { id: 'ncm', t: 'NCM e grupo fiscal dos produtos', d: 'Produto sem NCM não sai na nota. O Painel mostra quais faltam.', m: 'ncm-1-achar-sem-ncm' },
    { id: 'teste', t: 'Emita a nota de teste e ligue a emissão', d: 'A SEFAZ precisa autorizar o teste antes de liberar a nota de verdade.', m: 'nota-fiscal-5-testar-ligar' },
  ] },
  { id: 'prova', t: 'Prova final', onde: 'Na loja, antes de abrir', passos: [
    { id: 'venda', t: 'Faça uma compra de verdade', d: 'Passe um produto barato e pague. A tela fica verde e a venda aparece no Painel.', m: 'caixa-1-tela-inicial' },
    { id: 'cartao', t: 'Repita no débito e no crédito', d: 'A cobrança precisa aparecer sozinha na maquininha.', m: 'caixa-6-cartao', fora: 'pix' },
    { id: 'estorno', t: 'Devolva o dinheiro pelo Painel', d: 'Assim você já aprende a estornar.', m: 'vendas-2-estornar' },
    { id: 'luz', t: 'Simule uma queda de energia', d: 'Desligue o tablet e tire tudo da tomada por 2 minutos. Ligue de novo sem tocar na tela: o caixa tem que voltar sozinho.' },
    { id: 'aviso', t: 'Cole os dois avisos perto do caixa', d: 'Ambiente monitorado por câmera e o QR do aplicativo da loja, que vende até sem internet.', m: 'app-do-cliente-2-qr-da-loja' },
  ] },
];
export const MAQ = { point: ['Mercado Pago Point', 'Sem custo mensal de integração'], mod: ['Moderninha Smart 2', 'R$ 30 por mês por caixa'], pix: ['Só Pix', 'Sem maquininha'] };
const vale = (p, maq) => (!p.so || p.so === maq) && p.fora !== maq;
export const passosDe = (e, maq) => e.passos.filter(p => vale(p, maq));
export function conta(feitos, maq) {
  const e = ETAPAS.map(x => { const ps = passosDe(x, maq), n = ps.filter(p => feitos.has(x.id + '.' + p.id)).length; return { id: x.id, n, de: ps.length, ok: n === ps.length }; });
  return { etapas: e, n: e.reduce((s, x) => s + x.n, 0), de: e.reduce((s, x) => s + x.de, 0), atual: e.find(x => !x.ok)?.id ?? null };
}
