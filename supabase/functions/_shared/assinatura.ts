// Regras puras da venda do PagNow pelo site (sem banco nem rede; testes em supabase/tests/assinatura.test.ts).
import { reais, textoMp } from "./mp.ts";

// referência no Mercado Pago: "pagnowfat" + id da fatura, ou "pagnowass" + id da assinatura
export const refFatura = (id: string) => "pagnowfat" + id.replace(/-/g, "");
export const refAssinatura = (id: string) => "pagnowass" + id.replace(/-/g, "");
export function faturaDaRef(ref: unknown): string | null {
  const m = /^pagnowfat([0-9a-f]{32})$/i.exec(String(ref ?? ""));
  if (!m) return null;
  const h = m[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function cnpjValido(c: string) {
  if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const calc = (n: number) => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +c[i] * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return calc(12) === +c[12] && calc(13) === +c[13];
}
export const fmtCnpj = (c: string) => c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
export const fmtCpf = (c: string) => c.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
export const brl = (centavos: number) => "R$ " + (centavos / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");

// "2027-01-01" -> primeiro dia do mês seguinte
export function mesSeguinte(dia: string) {
  const [a, m] = dia.split("-").map(Number);
  return m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
}
// mês da cobrança no horário de São Paulo
export function competenciaDe(iso: unknown): string | null {
  const t = Date.parse(String(iso ?? ""));
  if (!Number.isFinite(t)) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(t).slice(0, 7) + "-01";
}

type Pagador = { nome: string; email: string; cnpj?: string; cpf?: string | null };
const nomes = (n: string) => { const p = textoMp(n, 60).split(" "); return { first_name: p[0] || "Cliente", last_name: p.slice(1).join(" ") || p[0] || "PagNow" }; };

export function corpoPix(f: { id: string; valor: number }, p: Pagador, descricao: string) {
  return JSON.stringify({
    type: "online", processing_mode: "automatic", external_reference: refFatura(f.id), description: textoMp(descricao, 60), total_amount: reais(f.valor),
    payer: { email: p.email, ...nomes(p.nome), ...(p.cnpj ? { identification: { type: "CNPJ", number: p.cnpj } } : {}) },
    transactions: { payments: [{ amount: reais(f.valor), payment_method: { id: "pix", type: "bank_transfer" }, expiration_time: "P1D" }] },
  });
}
export function corpoCartao(f: { id: string; valor: number }, p: Pagador, descricao: string, token: string, metodo: string) {
  return JSON.stringify({
    type: "online", processing_mode: "automatic", external_reference: refFatura(f.id), description: textoMp(descricao, 60), total_amount: reais(f.valor),
    payer: { email: p.email, ...(p.cpf ? { identification: { type: "CPF", number: p.cpf } } : {}) },
    transactions: { payments: [{ amount: reais(f.valor), payment_method: { id: metodo, type: "credit_card", token, installments: 1 } }] },
  });
}
// cobrança automática dos meses seguintes: 1ª no dia 1º do mês que vem, ao meio-dia de São Paulo
export function corpoRecorrente(a: { id: string; valor: number; caixas: number }, email: string, token: string, inicio: string, volta: string) {
  return JSON.stringify({
    reason: `PagNow, ${a.caixas} ${a.caixas === 1 ? "caixa" : "caixas"}`, external_reference: refAssinatura(a.id), payer_email: email, card_token_id: token, back_url: volta, status: "authorized",
    auto_recurring: { frequency: 1, frequency_type: "months", start_date: `${inicio}T12:00:00.000-03:00`, transaction_amount: a.valor / 100, currency_id: "BRL" },
  });
}

// cobrança mensal do Mercado Pago (authorized_payments): "processed" não quer dizer aprovada, vale o status do pagamento
export function lerMensalidade(o: any) {
  const p = o?.payment ?? {};
  const st = String(p.status ?? "");
  return {
    preapproval: String(o?.preapproval_id ?? ""), competencia: competenciaDe(o?.debit_date), pagamento: p.id ? String(p.id) : null,
    situacao: st === "approved" ? "paga" : st === "refunded" || st === "charged_back" ? "estornada" : st === "rejected" || st === "cancelled" ? "recusada" : "andamento",
    detalhe: String(p.status_detail ?? ""), centavos: Number.isFinite(Number(o?.transaction_amount)) ? Math.round(Number(o.transaction_amount) * 100) : null,
  };
}
