// Cartas da assinatura do PagNow (cláusulas 3.5, 3.7 e 4.4 do contrato: aviso por e-mail). Só texto, sem rede.
import { cartaAviso } from "./aviso-email.ts";
import { brl } from "./assinatura.ts";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const mesDe = (d: string) => MESES[Number(d.slice(5, 7)) - 1] + " de " + d.slice(0, 4);
export const diaDe = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
export type Fatura = { competencia: string; vencimento: string; valor: number };
const PORQUE = "Você recebe este e-mail porque assina o PagNow. Dúvidas? Responda pelo WhatsApp (85) 99901-7203.";

export const CARTAS = {
  boasVindas: (url: string) => cartaAviso({
    titulo: "Sua conta do PagNow está aberta", url: "https://app.pagnow.com.br/instalar/", botao: "Instalar o primeiro caixa", porque: PORQUE,
    texto: "O pagamento foi confirmado e sua conta já funciona. O guia abaixo leva você do tablet na caixa até a primeira venda, pelo celular.",
    itens: ["Painel: https://app.pagnow.com.br/gestao/ (entre com este e-mail)", "Pagamentos e cartão: " + url],
  }),
  fatura: (f: Fatura, url: string) => cartaAviso({
    titulo: `Mensalidade de ${mesDe(f.competencia)}: ${brl(f.valor)}`, url, botao: "Pagar com Pix", porque: PORQUE,
    texto: `Sua mensalidade do PagNow vence em ${diaDe(f.vencimento)}. No link você paga com Pix ou deixa no cartão automático. Se já pagou, é só ignorar este e-mail.`,
  }),
  atraso: (f: Fatura, url: string, suspende: string) => cartaAviso({
    titulo: `Mensalidade de ${mesDe(f.competencia)} em atraso`, url, botao: `Pagar ${brl(f.valor)}`, porque: PORQUE,
    texto: `A mensalidade de ${brl(f.valor)} venceu em ${diaDe(f.vencimento)} e ainda não foi paga. Para os caixas não pararem de vender, pague até ${diaDe(suspende)}. Não há multa.`,
  }),
  suspensa: (f: Fatura, url: string) => cartaAviso({
    titulo: "Seus caixas estão em pausa", url, botao: `Pagar ${brl(f.valor)}`, porque: PORQUE,
    texto: `A mensalidade de ${mesDe(f.competencia)} continua em aberto e os caixas pararam de vender. Nada foi apagado: assim que o pagamento for confirmado, tudo volta sozinho, sem precisar ir à loja.`,
  }),
  encerrada: (url: string) => cartaAviso({
    titulo: "Sua assinatura do PagNow terminou", url, botao: "Ver a assinatura", porque: PORQUE,
    texto: "O contrato foi encerrado. Você tem 30 dias para pedir a liberação do Painel e baixar seus dados. Depois disso eles são apagados, menos o que a lei manda guardar. Para voltar, é só assinar de novo com o mesmo login.",
  }),
  cancelada: (ultima: string, url: string) => cartaAviso({
    titulo: "Recebemos seu cancelamento", url, botao: "Ver a assinatura", porque: PORQUE,
    texto: `Sem multa. A última mensalidade é a de ${mesDe(ultima)}, e o sistema continua liberado até o último dia desse mês. Baixe seus dados pelo Painel antes dessa data.`,
  }),
};
// dia em que a suspensão pode acontecer: mais de 5 dias depois do vencimento e pelo menos 2 depois do aviso
export function diaDaSuspensao(vencimento: string, hoje: string) {
  const d = (s: string, n: number) => new Date(Date.parse(s + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const a = d(vencimento, 5), b = d(hoje, 2);
  return a > b ? a : b;
}
