// Texto do contrato do PagNow e o desenho dele na tela. Usado pelo Painel (monta e mostra a prévia) e pela página /contrato/.
// A função "assinar" (venda pelo site) usa uma cópia igual em supabase/functions/_shared/contrato-texto.js: mudou aqui, copie para lá.
// O texto pronto é gravado no banco ao gerar o link: mudar aqui só vale para os próximos contratos.
const limpo = v => String(v ?? '').replace(/[|*#\[\]\\`]/g, ' ').replace(/\s+/g, ' ').trim();
const linhas = l => l.map(([a, b]) => `| ${a} | ${limpo(b)} |`).join('\n');

// opções de cartão do Quadro (cláusula 2.4). A venda pelo site não cobra a ConnectTEF: lá vai o texto "depois".
export const CONNECTTEF_MES = 30;
export const CARTAO = {
  connecttef: n => `ConnectTEF em ${n} ${n === 1 ? 'caixa' : 'caixas'}: R$ 30,00 por mês cada, já somados na mensalidade total`,
  mercadopago: 'Mercado Pago, maquininha Point Smart 2 (modelo N950), sem custo mensal de integração',
  pix: 'Não incluído: a loja recebe só por Pix',
  depois: 'Mercado Pago, maquininha Point Smart 2 (modelo N950), sem custo mensal de integração. A ConnectTEF pode ser incluída depois, por R$ 30,00 por mês por caixa',
};

export function montar(d) {
  return `# Contrato de prestação de serviço do sistema PagNow

Pelo presente contrato, a CONTRATADA licencia o uso do sistema PagNow e presta os serviços ligados a ele à CONTRATANTE, nas condições abaixo.

## Quadro de contratação

### Contratada

| Dado | Informação |
| --- | --- |
${linhas([['Razão social', 'INOV 360 CONSULTORIA, SISTEMAS E SITES LTDA'], ['CNPJ', '69.912.233/0001-67'], ['Endereço', d.contratada_endereco], ['Representante legal', `${limpo(d.contratada_rep)}, CPF ${d.contratada_rep_cpf}`], ['Contato', 'suporte@inov360.com.br · WhatsApp (85) 99901-7203']])}

### Contratante

| Dado | Informação |
| --- | --- |
${linhas([['Razão social ou nome', d.cliente_nome], ['CNPJ ou CPF', d.cliente_doc], ['Endereço completo', d.cliente_endereco], ['Representante legal', `${limpo(d.cliente_rep)}, CPF ${d.cliente_rep_cpf}`], ['E-mail', d.cliente_email], ['WhatsApp', d.cliente_whats]])}

### Condições comerciais

| Item | Condição |
| --- | --- |
${linhas([['Quantidade de caixas (PDVs)', d.caixas], ['Endereço de cada loja', d.lojas], ['Mensalidade por caixa', d.preco], ['Pagamento com cartão', d.cartao || CARTAO.depois], ['Mensalidade total', d.total], ['Taxa de implantação', 'Não há'], ['Forma de pagamento', d.pagamento], ['Vencimento', 'Dia 1º do mês de uso (pagamento antecipado)'], ['Início da cobrança', d.inicio], ['Emissão de NFC-e pelo PagNow', d.nfce]])}

## 1. Objeto

**1.1.** A CONTRATADA concede à CONTRATANTE licença de uso do PagNow, sistema de caixa e autoatendimento para lojas, na quantidade de caixas indicada no Quadro de contratação.

**1.2.** A licença é limitada ao período pago, não exclusiva e intransferível. Vale somente para as lojas da CONTRATANTE indicadas no Quadro.

**1.3.** Novos caixas ou lojas podem ser incluídos por escrito, inclusive por e-mail ou WhatsApp, com o valor combinado no pedido.

**1.4.** A CONTRATANTE contrata o PagNow para usar na sua atividade comercial. Quem assina por ela declara ter poderes para isso.

## 2. O que está incluído

**2.1.** A mensalidade inclui:

- o aplicativo de caixa para tablet, o Painel de gestão, o app do cliente e o app do abastecedor;
- a hospedagem do sistema;
- a orientação para instalar, configurar e começar a usar;
- as correções e atualizações do sistema;
- o suporte pelo WhatsApp e pelo e-mail da CONTRATADA;
- a emissão de NFC-e, quando marcada como incluída no Quadro.

**2.2.** A mensalidade não inclui:

- tablet e seu suporte físico, leitor de código de barras, maquininha, câmeras e outros equipamentos;
- internet e energia da loja;
- taxas de Pix e cartão, cobradas pela instituição de pagamento escolhida pela CONTRATANTE;
- certificado digital, serviços de contador e credenciamento na Secretaria da Fazenda;
- visitas ao local e desenvolvimentos sob medida, que dependem de orçamento aprovado antes.

**2.3.** O suporte começa por atendimento automático. O que ele não resolver segue para a equipe técnica da CONTRATADA.

**2.4.** **Pagamento com cartão.** Para receber cartão na loja, a CONTRATANTE escolhe uma destas opções, indicada no Quadro:

- **ConnectTEF:** integração do PagNow com a maquininha feita pela ConnectTEF, por R$ 30,00 por mês para cada caixa que receber cartão, somados à mensalidade;
- **Mercado Pago:** maquininha Point Smart 2 (modelo N950) ligada diretamente ao PagNow, sem custo mensal de integração.

**2.5.** Nas duas opções, a compra da maquininha e as taxas de cada venda são pagas pela CONTRATANTE. O valor da ConnectTEF segue as mesmas regras de pagamento, reajuste e cancelamento da mensalidade. A opção pode ser trocada depois, por escrito; ao retirar a ConnectTEF, a CONTRATANTE paga esse valor só até o mês seguinte ao do aviso.

## 3. Preço e pagamento antecipado

**3.1.** O PagNow funciona no modelo pré-pago: a CONTRATANTE primeiro paga e depois usa o período que pagou. Não há pagamento posterior ao uso nem prazo de 30 dias para pagar.

**3.2.** Cada mensalidade corresponde a um mês do calendário e vence no dia 1º desse mês. Se o dia 1º não for dia útil, o pagamento pode ser feito no primeiro dia útil seguinte.

**3.3.** O primeiro pagamento é feito antes da liberação do sistema. Se o uso começar no meio do mês, o primeiro valor é proporcional aos dias que restam até o fim do mês.

**3.4.** A CONTRATADA emite a nota fiscal de serviço de cada mensalidade.

**3.5.** Se a mensalidade não for paga em até 5 dias depois do vencimento, a CONTRATADA pode suspender o acesso, com aviso por e-mail ou WhatsApp pelo menos 2 dias antes. O acesso volta em até 1 dia útil após a confirmação do pagamento.

**3.6.** Não há multa por atraso. Sobre o valor vencido valem apenas a correção e os juros previstos em lei. A suspensão, sozinha, não apaga os dados nem cancela o contrato.

**3.7.** Se a mensalidade continuar sem pagamento por 30 dias depois do vencimento, o contrato é encerrado automaticamente, e a CONTRATADA comunica o encerramento por e-mail ou WhatsApp. O encerramento não isenta a CONTRATANTE dos débitos em aberto: as mensalidades vencidas até essa data continuam devidas. Nos 30 dias seguintes ao fim, ela pode pedir a liberação do Painel para baixar seus dados.

**3.8.** O preço só pode ser reajustado a cada 12 meses, contados da assinatura, pela variação do IPCA/IBGE no período. A CONTRATADA avisa o novo valor com 30 dias de antecedência.

## 4. Prazo e cancelamento sem multa

**4.1.** Este contrato começa na assinatura e vale por prazo indeterminado. Não há fidelidade nem prazo mínimo.

**4.2.** A CONTRATANTE pode cancelar quando quiser, sem dar motivo e **sem multa**. Basta avisar por escrito, pelo e-mail ou WhatsApp da CONTRATADA indicado no Quadro.

**4.3.** Feito o cancelamento, a CONTRATANTE paga apenas a mensalidade do mês seguinte ao do aviso, que é a última. O sistema continua liberado até o último dia desse mês, quando o contrato termina. Essa mensalidade paga o uso no período de aviso e não é multa.

| Aviso de cancelamento | Última mensalidade | Uso liberado até |
| --- | --- | --- |
| Qualquer dia de janeiro | Fevereiro | Último dia de fevereiro |
| Qualquer dia de fevereiro | Março | 31 de março |

**4.4.** Vale a data em que o aviso foi enviado. A CONTRATADA confirma o recebimento em até 2 dias úteis. A falta de confirmação não adia o cancelamento.

**4.5.** O cancelamento não dispensa o pagamento de mensalidades vencidas antes dele.

**4.6.** A CONTRATADA também pode encerrar o contrato sem multa, com aviso por escrito. Nesse caso, o contrato termina no último dia do mês seguinte ao do aviso, e a mensalidade desse mês só é devida se o sistema continuar disponível.

**4.7.** Se uma parte descumprir obrigação relevante e não corrigir a falha em 15 dias após aviso por escrito, a outra pode encerrar o contrato de imediato. Se a falha for da CONTRATADA, a mensalidade do mês seguinte não é devida, e os dias pagos e não usados são devolvidos.

## 5. Responsabilidades da contratada

**5.1.** A CONTRATADA deve:

- empregar os meios técnicos adequados para manter o sistema disponível e corrigir falhas do PagNow sem custo adicional;
- avisar com antecedência, sempre que possível, sobre manutenções que afetem o uso;
- proteger o sistema com controle de acesso e conexão cifrada;
- manter sigilo sobre as informações da CONTRATANTE.

## 6. Responsabilidades da contratante

**6.1.** A CONTRATANTE deve:

- pagar as mensalidades no vencimento;
- manter equipamentos, internet e energia em condições de uso;
- cadastrar corretamente produtos, preços, estoque e dados fiscais, com apoio do seu contador, e responder pelos tributos das suas vendas;
- manter conta própria na instituição de pagamento e certificado digital válido, quando emitir NFC-e;
- cuidar do próprio backup (cláusula 8.5), guardar as senhas, limitar os acessos à sua equipe e retirar o acesso de quem sair;
- cumprir as regras de venda de cada produto, como a proibição de vender bebida alcoólica a menores de 18 anos.

**6.2.** A CONTRATANTE não pode copiar, revender, sublicenciar, alterar ou tentar obter o código do PagNow.

## 7. Limites de responsabilidade

**7.1.** O dinheiro das vendas vai direto para a conta da CONTRATANTE na instituição de pagamento. A CONTRATADA não recebe nem guarda esses valores.

**7.2.** A CONTRATADA não responde por furtos, perdas de estoque ou falhas de internet, energia, equipamentos, instituições de pagamento, ConnectTEF ou Secretaria da Fazenda. Também não responde por erros nos dados cadastrados pela CONTRATANTE nem pela falta do backup que cabia a ela.

**7.3.** Os recursos de prevenção, como câmera e alertas, ajudam a reduzir perdas, mas não garantem que elas não ocorram.

**7.4.** Eventual indenização devida pela CONTRATADA fica limitada aos danos diretos comprovados e ao total pago pela CONTRATANTE nos 12 meses anteriores ao fato. O limite não vale para dolo, culpa grave ou casos em que a lei não permite limitação.

## 8. Dados pessoais (LGPD)

**8.1.** A CONTRATANTE é a responsável pelos dados pessoais e pelas imagens das suas lojas, nos termos da Lei nº 13.709/2018. Cabe a ela decidir sobre esses dados e atender os pedidos das pessoas a quem eles se referem.

**8.2.** **Imagens.** As imagens do caixa e das câmeras são tratadas somente pela CONTRATANTE. Ela decide o que gravar, por quanto tempo guardar, quem pode ver e com quem compartilhar, e responde por esse uso.

**8.3.** A CONTRATADA não guarda as imagens nem cópia delas, e também não as acessa nem as usa. Elas ficam no tablet da CONTRATANTE até serem entregues no lugar que ela cadastrar no Painel: Google Drive, HD portátil ou pasta no computador, conforme os recursos disponíveis. Imagem não entregue no prazo configurado é apagada do tablet.

**8.4.** **Clientes e faturamento.** Os dados de clientes, vendas e faturamento são de responsabilidade da CONTRATANTE, inclusive quanto ao conteúdo, ao uso e à guarda.

**8.5.** **Cópias de segurança (backup).** Cabe à CONTRATANTE cadastrar e manter suas opções de backup, como Google Drive, pasta no computador ou HD portátil, conforme os recursos disponíveis no Painel. Cabe também a ela conferir se as cópias estão sendo feitas e se as imagens estão chegando ao lugar cadastrado.

**8.6.** A CONTRATADA pode manter uma cópia dos dados do sistema, usada somente para restaurá-los em caso de falha. Essa cópia não inclui imagens de clientes e não substitui o backup da CONTRATANTE.

**8.7.** A CONTRATANTE decide se usa câmera, gravação ou bloqueio facial. Antes de ligar esses recursos, ela deve informar as pessoas na loja e ter base legal para esse uso. No bloqueio facial, deve cumprir também as regras da lei para dados sensíveis. Esse recurso guarda no sistema só as medidas do rosto de quem a CONTRATANTE cadastrar, sem foto nem vídeo.

**8.8.** Se a CONTRATADA for cobrada ou condenada por dados ou imagens que cabem à CONTRATANTE, esta deve ressarcir o prejuízo e as despesas de defesa, exceto na parte causada por falha da própria CONTRATADA.

## 9. Propriedade e dados ao fim do contrato

**9.1.** O PagNow, sua marca, seu código e suas telas pertencem à CONTRATADA. Este contrato não transfere esses direitos.

**9.2.** As imagens e os dados de produtos, vendas, faturamento e clientes pertencem à CONTRATANTE.

**9.3.** A CONTRATANTE deve baixar pelo Painel seus dados antes do fim do contrato ou, no caso da cláusula 3.7, no prazo previsto nela. O sistema apaga o que restar 30 dias depois do fim, exceto o que a lei mandar guardar.

**9.4.** A CONTRATANTE deve baixar e guardar os arquivos das suas notas fiscais pelo prazo exigido em lei.

## 10. Disposições gerais

**10.1.** Avisos por e-mail ou WhatsApp, nos contatos do Quadro, valem como comunicação por escrito. Cada parte deve informar quando mudar de contato.

**10.2.** Mudanças neste contrato dependem do acordo das duas partes por escrito.

**10.3.** Este contrato não cria sociedade, franquia nem vínculo de emprego entre as partes.

**10.4.** As partes aceitam a assinatura eletrônica como válida, inclusive o aceite em página ou link da CONTRATADA, com registro de nome, CPF, data, hora e endereço IP, nos termos do art. 10, § 2º, da Medida Provisória nº 2.200-2/2001.

**10.5.** Este contrato reúne tudo o que foi combinado e substitui propostas, anúncios e textos anteriores sobre o mesmo assunto.

**10.6.** Se uma cláusula for considerada inválida, as demais continuam valendo. Tolerar um descumprimento não muda o contrato nem impede cobrar depois.

**10.7.** Fica eleito o foro de São Paulo/SP, sede da CONTRATADA, para resolver questões deste contrato, salvo quando a lei garantir outro foro à CONTRATANTE.

## Assinatura eletrônica

${d.origem === 'site' ? 'A CONTRATADA assina este contrato ao publicá-lo na página de contratação do PagNow, por meio do seu representante legal. A CONTRATANTE assina ao marcar "Li e aceito" nessa página, com nome e CPF, antes do pagamento.' : 'A CONTRATADA assina este contrato ao emitir o link, por meio do seu representante legal. A CONTRATANTE assina ao marcar "Li e aceito" na página do contrato, com nome, CPF e o código de confirmação enviado a ela.'} O registro do aceite, com data, hora, endereço IP e código de verificação do texto, faz parte deste contrato.
`;
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const neg = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/NFC-e/g, 'NFC\u2011e');

// só o que o contrato usa: títulos, parágrafos, listas, tabelas e negrito
export function desenhar(md) {
  return String(md).split(/\n{2,}/).map(b => {
    b = b.trim(); if (!b) return '';
    const t = b.match(/^(#{1,3}) (.+)$/); if (t) return `<h${t[1].length}>${neg(t[2])}</h${t[1].length}>`;
    if (b.startsWith('|')) {
      const [cab, , ...resto] = b.split('\n').map(l => l.replace(/^\||\|$/g, '').split('|').map(c => neg(c.trim())));
      const quadro = cab.length === 2;
      return `<table class="${quadro ? 'quadro' : 'grade'}">${quadro ? '' : `<thead><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr></thead>`}<tbody>${resto.map(l => `<tr>${l.map((c, i) => quadro && !i ? `<th scope="row">${c}</th>` : `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    }
    if (b.startsWith('- ')) return `<ul>${b.split('\n').map(l => `<li>${neg(l.slice(2))}</li>`).join('')}</ul>`;
    return `<p>${neg(b)}</p>`;
  }).join('');
}

// aparência do papel do contrato (a mesma na prévia e na página)
export const PAPEL = `.papel{background:#fff;color:#141414;font:15px/1.6 Inter,system-ui,sans-serif;text-align:left}
.papel h1{font:700 26px/1.2 Sora,Manrope,Inter,sans-serif;letter-spacing:-.01em;margin:0 0 12px}.papel h2{font:700 18px/1.3 Sora,Manrope,Inter,sans-serif;margin:32px 0 10px}.papel h3{font:600 14px/1.4 Inter,system-ui,sans-serif;color:#5b606b;margin:20px 0 8px}
.papel p{margin:0 0 10px}.papel ul{margin:0 0 12px;padding-left:22px}.papel li{margin:0 0 4px}
.papel table{width:100%;border-collapse:collapse;margin:0 0 12px;font-size:14px}.papel th,.papel td{padding:9px 12px;border-bottom:1px solid #dcdfe6;text-align:left;vertical-align:top;overflow-wrap:anywhere}
.papel .quadro th{width:34%;background:#f4f5f7;font-weight:600}.papel .grade thead th{background:#FFD60A;color:#141414;font-weight:700}`;

export const cpfOk = v => { const c = String(v || '').replace(/\D/g, ''); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false; for (const n of [9, 10]) { let s = 0; for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i); if (s * 10 % 11 % 10 !== +c[n]) return false; } return true; };
export const fmtCpf = v => String(v || '').replace(/\D/g, '').slice(0, 11).replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2');
