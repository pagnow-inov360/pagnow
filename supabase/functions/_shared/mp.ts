// Regras puras da integração com o Mercado Pago (API Orders / Point).
// Sem acesso a banco nem rede: dá para testar fora do Supabase (ver supabase/tests).

// Status do pedido (order) no Mercado Pago -> nosso status de cobrança
export const STATUS_MP: Record<string, string> = {
  created: "aguardando",
  at_terminal: "na_maquininha",
  processed: "aprovado",
  failed: "recusado",
  canceled: "cancelado",
  expired: "expirado",
  refunded: "estornado",
  action_required: "verificar",
};

// estados em que a cobrança não muda mais sozinha
export const FINAIS = new Set(["aprovado", "recusado", "cancelado", "expirado", "estornado", "falhou"]);
// estados em que a cobrança ainda pode virar aprovada na maquininha
export const ABERTOS = ["criando", "aguardando", "na_maquininha", "verificar"];

export type Ordem = {
  status: string;
  mp_status: string;
  status_detail: string | null;
  mp_payment_id: string | null;
  bandeira: string | null;
  autorizacao: string | null;
  nsu: string | null;
  valor_centavos: number | null;
  external_reference: string | null;
};

// traduz o pedido do Mercado Pago para o nosso status
// Pix: o pedido traz o EndToEndId com "PIX" na frente (PIXE + 20 números + 11 letras ou números). É ele que vai na nota.
// Pix entre contas do próprio Mercado Pago não passa pelo Banco Central e vem com outro código: fica sem, como antes.
export function e2eDoPix(v: unknown): string | null {
  return /^(?:PIX)?(E\d{20}[0-9A-Za-z]{11})$/.exec(String(v ?? "").trim())?.[1] ?? null;
}

export function lerOrdem(o: any): Ordem {
  const p = o?.transactions?.payments?.[0] ?? {};
  const st = String(o?.status ?? "");
  const det = String(p.status_detail ?? o?.status_detail ?? "");
  const valor = p.paid_amount ?? p.amount ?? o?.total_paid_amount ?? o?.total_amount;
  return {
    // Pix: o pedido fica em "action_required / waiting_transfer" enquanto o cliente não paga. Isso é espera, não problema.
    // Pix vencido pode vir como "failed / expired" ou "canceled / expired": é tempo esgotado, não recusa.
    status: st === "action_required" && /^waiting_/.test(det) ? "aguardando" : det === "expired" && (st === "failed" || st === "canceled") ? "expirado" : STATUS_MP[st] ?? "aguardando",
    mp_status: st,
    status_detail: det || null,
    mp_payment_id: p.id ? String(p.id) : null,
    bandeira: p.payment_method?.id ? String(p.payment_method.id) : null,
    autorizacao: p.authorization_code ?? p.reference?.authorization_code ?? e2eDoPix(p.payment_method?.e2e_id),
    nsu: p.reference_id ?? p.reference?.id ?? (p.id ? String(p.id) : null),
    valor_centavos: valor != null && valor !== "" && Number.isFinite(Number(valor)) ? Math.round(Number(valor) * 100) : null,
    external_reference: o?.external_reference ? String(o.external_reference) : null,
  };
}

export const MOTIVOS: Record<string, string> = {
  insufficient_amount: "Saldo ou limite insuficiente",
  rejected_by_issuer: "Recusado pelo banco do cartão",
  rejected_by_bank: "Recusado pelo banco do cartão",
  invalid_card: "Cartão inválido",
  card_expired: "Cartão vencido",
  invalid_pin: "Senha incorreta",
  canceled_by_api: "Cancelado",
  pagamento_em_dobro: "Esta compra já estava paga. Não pague de novo: fale com a loja para receber este segundo pagamento de volta",
  sem_confirmacao: "A maquininha não confirmou o pagamento",
  canceled_on_terminal: "Cancelado na maquininha",
  expired: "Tempo esgotado",
  waiting_transfer: "Aguardando o Pix",
  waiting_payment: "Aguardando o Pix",
};
// recusas do cartão online (app do cliente): o Mercado Pago manda variações do mesmo motivo
const MOTIVOS_PARECIDOS: [RegExp, string][] = [
  [/security_code/, "Código de segurança incorreto"],
  [/insufficient/, "Saldo ou limite insuficiente"],
  [/call_for_auth/, "O banco pediu autorização: libere a compra no app do banco e tente de novo"],
  [/high_risk|fraud|blacklist/, "Pagamento recusado pela análise de segurança. Tente outro cartão ou o Pix."],
  [/bad_filled|invalid_card|card_number/, "Confira os dados do cartão"],
  [/card_disabled|disabled/, "Cartão bloqueado ou desativado: fale com o banco"],
  [/duplicated/, "Pagamento repetido: confira o histórico antes de tentar de novo"],
  [/max_attempts/, "Muitas tentativas com este cartão. Use outro cartão ou o Pix."],
];
export function motivo(det: string | null, st: string) {
  return (det && MOTIVOS[det]) || (det && st === "recusado" && MOTIVOS_PARECIDOS.find(([re]) => re.test(det))?.[1]) ||
    ({ recusado: "Pagamento recusado", cancelado: "Pagamento cancelado", expirado: "Tempo esgotado na maquininha", verificar: "Confira a maquininha", estornado: "Pagamento estornado", falhou: "A maquininha não recebeu a cobrança" } as Record<string, string>)[st] || "";
}

// QR do Pix devolvido pelo Mercado Pago (texto "copia e cola" e imagem PNG em base64)
export function lerPix(o: any): { qr: string | null; img: string | null } {
  const pm = o?.transactions?.payments?.[0]?.payment_method ?? {};
  const qr = typeof pm.qr_code === "string" && pm.qr_code.length < 2000 ? pm.qr_code : null;
  const img = typeof pm.qr_code_base64 === "string" && /^[A-Za-z0-9+/=]{100,200000}$/.test(pm.qr_code_base64) ? pm.qr_code_base64 : null;
  return { qr, img };
}

export const reais = (centavos: number) => (centavos / 100).toFixed(2);

// referência externa do pedido: liga o aviso do Mercado Pago à nossa cobrança mesmo antes de gravarmos o id do pedido
export const referencia = (cobrancaId: string) => "beep" + cobrancaId.replace(/-/g, "");
export function cobrancaDaReferencia(ref: string | null | undefined): string | null {
  const m = /^beep([0-9a-f]{32})$/i.exec(String(ref ?? ""));
  if (!m) return null;
  const h = m[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// ---------- assinatura do aviso (webhook) ----------
// Cabeçalho x-signature: "ts=1704908010,v1=618c8534..."
export function lerAssinatura(cab: string | null) {
  const partes: Record<string, string> = {};
  for (const p of String(cab ?? "").split(",")) {
    const i = p.indexOf("=");
    if (i > 0) partes[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  }
  return { ts: partes.ts ?? "", v1: (partes.v1 ?? "").toLowerCase() };
}

// Modelo oficial: "id:[data.id];request-id:[x-request-id];ts:[ts];"
// O data.id vai em minúsculas quando é alfanumérico, e a parte que não veio fica de fora.
export function manifesto(dataId: string, requestId: string, ts: string) {
  let m = "";
  if (dataId) m += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`;
  if (requestId) m += `request-id:${requestId};`;
  if (ts) m += `ts:${ts};`;
  return m;
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export async function hmacHex(segredo: string, texto: string) {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(texto)));
}

// comparação em tempo constante (não vaza por tempo de resposta quantos caracteres bateram)
export function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Valida o aviso. toleranciaSeg limita reenvio de um aviso antigo capturado (0 = sem limite).
export async function assinaturaValida(o: { segredo: string; cabecalho: string | null; requestId: string | null; dataId: string; agoraMs?: number; toleranciaSeg?: number }) {
  const { ts, v1 } = lerAssinatura(o.cabecalho);
  if (!o.segredo || !ts || !v1 || !o.dataId) return false;
  if (o.toleranciaSeg && o.toleranciaSeg > 0) {
    const n = Number(ts);
    if (!Number.isFinite(n)) return false;
    const tsMs = n > 1e12 ? n : n * 1000; // aceita segundos ou milissegundos
    if (Math.abs((o.agoraMs ?? Date.now()) - tsMs) > o.toleranciaSeg * 1000) return false;
  }
  const esperado = await hmacHex(o.segredo, manifesto(o.dataId, o.requestId ?? "", ts));
  return iguais(esperado, v1);
}

// data ISO vinda do tablet: aceita só se for uma data válida e não muito no futuro
export function dataOk(s: unknown, agoraMs = Date.now()): string | null {
  if (typeof s !== "string" || s.length > 40) return null;
  const t = Date.parse(s);
  if (!Number.isFinite(t) || t > agoraMs + 5 * 60_000 || t < agoraMs - 2 * 86_400_000) return null;
  return new Date(t).toISOString();
}

// Nome da loja que aparece no app do Mercado Pago (no lugar do e-mail fixo do pagador, que virava "Clientecaixa").
// Só letras sem acento, números e espaços, com tamanho curto, para o Mercado Pago nunca recusar o pedido por causa do nome.
export function textoMp(s: unknown, max: number): string {
  return String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
}
export function pagadorLoja(loja: unknown): { first_name: string; last_name: string } | null {
  const t = textoMp(loja, 60);
  if (!t) return null;
  const i = t.indexOf(" ");
  const first = (i > 0 ? t.slice(0, i) : t).slice(0, 30);
  const last = (i > 0 ? t.slice(i + 1) : "").slice(0, 30).trim();
  return { first_name: first, last_name: last || first };
}
export function descricaoLoja(loja: unknown): string {
  const t = textoMp(loja, 50);
  return t ? `Compra ${t}` : "Compra";
}

// ---------- cartão salvo no app do cliente (Checkout Transparente, API Orders "online") ----------
// O número do cartão nunca passa pelo PagNow: o celular gera um token no Mercado Pago (campos seguros do SDK)
// e aqui só circulam o token, o id do cartão salvo no Mercado Pago e os 4 últimos dígitos.

// e-mail do cliente no Mercado Pago: único por cliente do app, nunca digitado (assim ninguém "puxa" o cadastro de outro pelo e-mail)
export const emailClienteMp = (clienteId: string) => `cliente.${clienteId.replace(/-/g, "")}@app.pagnow.com.br`;

export const metodoOk = (s: unknown) => typeof s === "string" && /^[a-z][a-z0-9_]{1,24}$/.test(s);
export const tipoCartaoOk = (s: unknown): s is "credit_card" | "debit_card" => s === "credit_card" || s === "debit_card";
export const tokenCartaoOk = (s: unknown) => typeof s === "string" && /^[A-Za-z0-9]{16,64}$/.test(s);
export const idMpOk = (s: unknown) => typeof s === "string" && /^[A-Za-z0-9-]{1,40}$/.test(s);
export function cpfOk(c: unknown): string | null {
  const d = String(c ?? "").replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return null;
  for (const n of [9, 10]) {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    if (((s * 10) % 11) % 10 !== Number(d[n])) return null;
  }
  return d;
}

// cartão salvo, só o que o app pode mostrar
export function lerCartaoSalvo(c: any) {
  const pm = c?.payment_method ?? {};
  return {
    id: String(c?.id ?? ""),
    final: String(c?.last_four_digits ?? "").slice(-4),
    bandeira: String(pm.id ?? ""),
    nome_bandeira: String(pm.name ?? pm.id ?? "Cartão"),
    tipo: tipoCartaoOk(pm.payment_type_id) ? pm.payment_type_id : "credit_card",
    validade: c?.expiration_month && c?.expiration_year ? `${String(c.expiration_month).padStart(2, "0")}/${String(c.expiration_year).slice(-2)}` : "",
    vencido: !!(c?.expiration_month && c?.expiration_year) && new Date(Number(c.expiration_year), Number(c.expiration_month), 1) <= new Date(),
    imagem: typeof pm.secure_thumbnail === "string" && /^https:\/\//.test(pm.secure_thumbnail) ? pm.secure_thumbnail : null,
  };
}

// pedido de pagamento online com cartão (à vista, 1x; o vendedor não oferece parcelas)
export function corpoCartaoOnline(c: { id: string; valor: number }, o: { token: string; metodo: string; tipo: "credit_card" | "debit_card"; email: string; customerId?: string | null; cpf?: string | null; loja?: string }) {
  return JSON.stringify({
    type: "online",
    processing_mode: "automatic",
    external_reference: referencia(c.id),
    description: o.loja ? descricaoLoja(o.loja) : "Compra",
    total_amount: reais(c.valor),
    payer: { email: o.email, ...(o.customerId ? { customer_id: o.customerId } : {}), ...(o.cpf ? { identification: { type: "CPF", number: o.cpf } } : {}) },
    transactions: { payments: [{ amount: reais(c.valor), payment_method: { id: o.metodo, type: o.tipo, token: o.token, installments: 1 } }] },
  });
}
