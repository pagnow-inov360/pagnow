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
  // deve: soma do que venceu e não foi pago (cláusula 3.7). Zero = acabou porque o cliente cancelou
  encerrada: (url: string, deve: number) => cartaAviso({
    titulo: "Sua assinatura do PagNow terminou", url, botao: deve ? `Pagar ${brl(deve)}` : "Ver a assinatura", porque: PORQUE,
    texto: deve
      ? `O contrato foi encerrado porque a mensalidade ficou 30 dias sem pagamento. Continua em aberto o valor de ${brl(deve)}, sem multa. Você tem 30 dias para pedir a liberação do Painel e baixar seus dados. Depois disso eles são apagados, menos o que a lei manda guardar. Para voltar, pague o valor em aberto e assine de novo com o mesmo login.`
      : "O último mês do seu contrato terminou. Obrigado por usar o PagNow. Seus dados são apagados 30 dias depois do fim, menos o que a lei manda guardar. Para voltar, é só assinar de novo com o mesmo login.",
  }),
  // para a equipe PagNow: dinheiro devolvido ou contestado
  devolvida: (cliente: string, f: Fatura) => cartaAviso({
    titulo: "Pagamento do PagNow devolvido ou contestado", url: "https://app.pagnow.com.br/pagnow/", botao: "Abrir Assinaturas", porque: "Este aviso vai para a equipe PagNow.",
    texto: `${cliente}: a mensalidade de ${mesDe(f.competencia)}, de ${brl(f.valor)}, foi devolvida ou contestada no Mercado Pago. A conta continua ligada. Fale com o cliente e decida o que fazer.`,
  }),
  cancelada: (ultima: string, url: string, hoje: string) => cartaAviso({
    titulo: "Recebemos seu cancelamento", url, botao: "Ver a assinatura", porque: PORQUE,
    texto: `Sem multa. A última mensalidade é a de ${mesDe(ultima)}` + (ultima.slice(0, 7) >= hoje.slice(0, 7) ? ", e o sistema continua liberado até o último dia desse mês. Baixe seus dados pelo Painel antes dessa data." : ". Esse mês já terminou, então o contrato se encerra agora. Se ainda precisar baixar seus dados, fale com a gente."),
  }),
};
// dia em que a suspensão pode acontecer: mais de 5 dias depois do vencimento e pelo menos 2 depois do aviso
export function diaDaSuspensao(vencimento: string, hoje: string) {
  const d = (s: string, n: number) => new Date(Date.parse(s + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const a = d(vencimento, 5), b = d(hoje, 2);
  return a > b ? a : b;
}
