// Stone Connect 2.0: o servidor cria um pedido na API da Stone (Pagar.me core v5) com o número de série da
// maquininha Stone Smart, e o app de pagamento da Stone abre a cobrança sozinho na tela dela.
// Doc: https://connect-stone.stone.com.br (criar pedido, cancelamento, webhook).
// - A chave secreta (sk_...) de cada empresa fica só no servidor (tabela integracoes_pagamento, provedor "stone").
// - O identificador de parceiro (ServiceRefererName) é do PagNow, não do cliente: segredo STONE_SERVICE_REFERER.
// - A Stone não tem estorno pela API no Connect: estorno é feito na maquininha ou no portal da Stone;
//   o aviso (charge.refunded) faz o sistema registrar o estorno sozinho.
import type { Ordem } from "./mp.ts";

export const STONE = "https://api.pagar.me/core/v5";

export async function stone(sk: string, path: string, init: RequestInit = {}, idem?: string) {
  const headers: Record<string, string> = {
    Authorization: "Basic " + btoa(sk + ":"),
    "Content-Type": "application/json",
    ServiceRefererName: (Deno.env.get("STONE_SERVICE_REFERER") ?? "").trim(),
    ...(init.headers as Record<string, string> ?? {}),
  };
  if (idem) headers["Idempotency-Key"] = idem;
  try {
    const r = await fetch(STONE + path, { ...init, headers, signal: AbortSignal.timeout(12_000) });
    const corpo = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, corpo };
  } catch (e) {
    return { ok: false, status: 0, corpo: { message: "sem resposta da Stone: " + String((e as Error)?.message ?? e).slice(0, 120) } };
  }
}

export const msgStone = (r: { status: number; corpo: any }) => {
  const c = r.corpo ?? {};
  const errs = c.errors && typeof c.errors === "object" ? Object.values(c.errors).flat().map(String).join("; ") : "";
  return String(errs || c.message || `erro ${r.status}`).slice(0, 300);
};

// pedido "direto": a maquininha sai da espera e abre a tela de pagamento já com o tipo escolhido.
// Crédito sempre à vista (1x), como na Point.
export function corpoStone(c: { valor: number; forma: string; terminal_id: string }, ref: string, loja = "") {
  const desc = (loja ? `Compra ${loja}` : "Compra").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 .\-]/g, "").slice(0, 60) || "Compra";
  return JSON.stringify({
    code: ref,
    customer: { name: (loja || "Cliente PagNow").slice(0, 64), email: "cliente.caixa@beepsmart.com.br" },
    items: [{ amount: c.valor, description: desc, quantity: 1, code: "compra" }],
    closed: false,
    metadata: { ref },
    poi_payment_settings: {
      visible: true,
      print_order_receipt: false,
      display_name: desc.slice(0, 30),
      devices_serial_number: [c.terminal_id],
      payment_setup: c.forma === "debito" ? { type: "debit" } : { type: "credit", installments: 1, installment_type: "merchant" },
    },
  });
}

const PAGO = new Set(["paid", "overpaid"]);

// traduz o pedido da Stone para o mesmo formato do Mercado Pago (lerOrdem), para usar a mesma regra de gravação
export function lerStone(o: any): Ordem {
  const charges: any[] = Array.isArray(o?.charges) ? o.charges : [];
  const paga = charges.find((ch) => PAGO.has(String(ch?.status)));
  const devolvida = charges.find((ch) => (String(ch?.status) === "canceled" || String(ch?.status) === "chargedback") && Number(ch?.paid_amount ?? 0) > 0)
    ?? charges.find((ch) => String(ch?.last_transaction?.status) === "refunded");
  const ch = paga ?? devolvida ?? charges[charges.length - 1] ?? {};
  const t = ch.last_transaction ?? {};
  const md = ch.metadata ?? {};
  const st = String(o?.status ?? "");
  let status = "na_maquininha";
  let det: string | null = null;
  if (devolvida && !paga) { status = "estornado"; det = "refunded"; }
  else if (paga || st === "paid") status = "aprovado";
  else if (st === "canceled") { status = "cancelado"; det = "canceled_by_api"; }
  else if (st === "failed") { status = "recusado"; det = String(t.acquirer_message ?? t.status ?? "failed").slice(0, 80); }
  else if (String(ch.status) === "failed") det = "tentativa_recusada"; // pedido continua aberto: o cliente pode tentar de novo na maquininha
  const valor = paga ? (paga.paid_amount ?? paga.amount) : null;
  return {
    status,
    mp_status: st,
    status_detail: det,
    mp_payment_id: ch.id ? String(ch.id) : null,
    bandeira: md.scheme_name ? String(md.scheme_name).toLowerCase() : t.card?.brand ? String(t.card.brand).toLowerCase() : null,
    autorizacao: md.authorization_code ?? t.acquirer_auth_code ?? null,
    nsu: md.initiator_transaction_key ?? t.acquirer_nsu ?? (ch.id ? String(ch.id) : null),
    valor_centavos: valor != null && Number.isFinite(Number(valor)) ? Math.round(Number(valor)) : null,
    external_reference: o?.code ? String(o.code) : null,
  } as Ordem;
}
