// Regras puras da conciliação de recebíveis (Financeiro › Recebíveis).
// Cada adquirente (Mercado Pago, Stone, ...) vira a mesma linha: quanto vendeu, quanto pagou de taxa,
// quanto sobra, quando cai na conta e se já caiu. Sem banco nem rede: testes em supabase/tests/recebiveis.test.ts.

// referência "beep<id da cobrança sem hífens>" que o PagNow manda ao cobrar (mesma regra de mp.ts)
export function cobrancaDaReferencia(ref: string | null | undefined): string | null {
  const m = /^beep([0-9a-f]{32})$/i.exec(String(ref ?? ""));
  if (!m) return null;
  const h = m[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export type Recebivel = {
  provedor: string;
  id_externo: string;
  cobranca_id: string | null;
  forma: string;
  bandeira: string | null;
  parcelas: number;
  data_venda: string | null;
  valor_bruto: number; // centavos
  taxa: number;
  liquido: number;
  previsto_para: string | null;
  liberado_em: string | null;
  status: "a_receber" | "liberado" | "estornado" | "contestado" | "em_disputa";
  status_origem: string;
};

const cent = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
const dataIso = (v: unknown) => {
  if (typeof v !== "string" || !v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};

// pagamentos que entram na conciliação: vendas aprovadas e o que aconteceu com elas depois
const STATUS_MP: Record<string, Recebivel["status"]> = {
  approved: "a_receber",
  refunded: "estornado",
  charged_back: "contestado",
  in_mediation: "em_disputa",
};
// movimentos da conta que não são venda (transferência, depósito, assinatura paga pela conta)
const NAO_VENDA = new Set(["money_transfer", "account_fund", "recurring_payment", "investment", "cellphone_recharge"]);

export function formaMp(p: any): string {
  const t = String(p?.payment_type_id ?? ""), m = String(p?.payment_method_id ?? "");
  if (m === "pix" || t === "bank_transfer") return "pix";
  if (t === "credit_card") return "credito";
  if (t === "debit_card" || t === "prepaid_card") return "debito";
  if (t === "account_money") return "saldo";
  if (t === "ticket") return "boleto";
  return "outro";
}

// pagamento do Mercado Pago (GET /v1/payments) -> recebível. null = não entra (recusado, pendente, transferência).
export function lerPagamentoMp(p: any, agoraMs = Date.now()): Recebivel | null {
  if (!p || p.id == null) return null;
  const st = String(p.status ?? "");
  const nosso = STATUS_MP[st];
  if (!nosso) return null;
  if (NAO_VENDA.has(String(p.operation_type ?? ""))) return null;
  // taxa paga pela loja (fee_payer = collector); juros pagos pelo cliente não são custo da loja
  const taxa = (Array.isArray(p.fee_details) ? p.fee_details : [])
    .filter((f: any) => !f?.fee_payer || f.fee_payer === "collector")
    .reduce((s: number, f: any) => s + cent(f?.amount), 0);
  const bruto = cent(p.transaction_amount);
  const netMp = p.transaction_details?.net_received_amount;
  const liquido = netMp != null && Number(netMp) > 0 ? cent(netMp) : Math.max(0, bruto - taxa);
  const previsto = dataIso(p.money_release_date);
  let status = nosso;
  let liberado: string | null = null;
  if (nosso === "a_receber" && String(p.money_release_status ?? "") === "released" && (!previsto || Date.parse(previsto) <= agoraMs)) {
    status = "liberado";
    liberado = previsto ?? dataIso(p.date_approved);
  }
  return {
    provedor: "mercadopago",
    id_externo: String(p.id),
    cobranca_id: cobrancaDaReferencia(p.external_reference),
    forma: formaMp(p),
    bandeira: p.payment_method_id && formaMp(p) !== "pix" ? String(p.payment_method_id) : null,
    parcelas: Math.max(1, Number(p.installments) || 1),
    data_venda: dataIso(p.date_approved) ?? dataIso(p.date_created),
    valor_bruto: bruto,
    taxa,
    liquido: status === "estornado" ? 0 : liquido,
    previsto_para: previsto,
    liberado_em: liberado,
    status,
    status_origem: st + (p.money_release_status ? "/" + p.money_release_status : ""),
  };
}

// Confere o recebível com a venda do PagNow.
// ok · valor_diferente · pago_sem_venda (cobrou mas a venda não vale no PagNow) ·
// estornado_so_na_adquirente · fora_do_pagnow (venda feita direto na maquininha / Pix na chave)
export function conferir(r: Pick<Recebivel, "status" | "valor_bruto">, cob: { status: string; valor: number; desconto?: number | null } | null): string {
  if (!cob) return "fora_do_pagnow";
  const devolvido = r.status === "estornado";
  if (cob.status === "estornado") return devolvido ? "ok" : "estornado_so_no_pagnow";
  if (devolvido) return cob.status === "aprovado" ? "estornado_so_na_adquirente" : "ok";
  if (cob.status !== "aprovado") return "pago_sem_venda";
  return Math.abs((cob.valor ?? 0) - r.valor_bruto) <= 1 ? "ok" : "valor_diferente";
}

// A Point Pro 3 (PAX Q92) devolve o pagamento sem a referência "beep<id>": nesse caso vale o número do pagamento (nsu),
// desde que a referência esteja vazia e o valor seja o mesmo da cobrança.
export function casaPeloNsu(p: { id_externo: string; valor_bruto: number }, referencia: string | null | undefined, cob: { nsu: string | null; valor: number }): boolean {
  return !referencia && !!cob.nsu && cob.nsu === p.id_externo && Math.abs(cob.valor - p.valor_bruto) <= 1;
}

// janela de busca: desde a última sincronização (com folga de 3 dias para pegar estornos e liberações)
export function inicioBusca(ultimaIso: string | null, diasPedido: number | null, agoraMs = Date.now()): string {
  const d = diasPedido && diasPedido > 0 ? Math.min(diasPedido, 120) : null;
  if (d) return new Date(agoraMs - d * 86_400_000).toISOString();
  const ult = ultimaIso ? Date.parse(ultimaIso) : NaN;
  if (Number.isFinite(ult)) return new Date(Math.max(ult - 3 * 86_400_000, agoraMs - 120 * 86_400_000)).toISOString();
  return new Date(agoraMs - 60 * 86_400_000).toISOString();
}
