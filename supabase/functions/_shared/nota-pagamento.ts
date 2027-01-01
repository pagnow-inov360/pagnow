// O pagamento que vai dentro da NFC-e (grupo "card"): quem processou, a autorização e a maquininha.
// Ceará (IN SEFAZ 87/2025, art. 1º, prazos da IN 107/2026): a nota leva o número da autorização do cartão
// (no Pix, o EndToEndId), o CNPJ de quem processou e o identificador do terminal, sem digitação.
// Regras puras: sem banco e sem rede (ver supabase/tests/nota-pagamento.test.ts).

// Cada maquininha -> quem processa o cartão. Na Moderninha (ConnectTEF) é o PagBank, não o Mercado Pago.
// Sem a cobrança (venda antiga), vale a regra de antes: NSU de 6 números era PagBank.
export function processadora(provedor: unknown, nsu: unknown): "pagbank" | "mercadopago" {
  if (provedor === "connecttef") return "pagbank";
  if (provedor) return "mercadopago";
  return /^\d{6}$/.test(String(nsu ?? "")) ? "pagbank" : "mercadopago";
}

// identificador do terminal (idTermPag, até 40 letras). Pix na tela e app não têm maquininha.
export function terminalDaNota(forma: string, terminal: unknown) {
  const t = String(terminal ?? "").trim();
  return forma !== "pix" && /^[\w.\-]{1,40}$/.test(t) && !/virtual/i.test(t) ? t : null;
}

const AUT_CARTAO = /^[0-9A-Z]{4,20}$/i;
const E2E = /^E\d{20}[0-9A-Z]{11}$/i; // E + banco (8) + data e hora (12) + 11 letras ou números

// pagamento do Mercado Pago (GET /v1/payments) -> número da autorização, só se for mesmo desta cobrança
export function autorizacaoMp(p: any, c: { forma: string; valor: number; referencia: string }): string | null {
  if (!p || p.status !== "approved") return null;
  if (String(p.external_reference ?? "") !== c.referencia && Math.round(Number(p.transaction_amount) * 100) !== c.valor) return null;
  if (c.forma === "pix") {
    const d = p.point_of_interaction?.transaction_data ?? {};
    const e = String(d.e2e_id ?? d.end_to_end_id ?? "").trim();
    return E2E.test(e) ? e : null;
  }
  const a = String(p.authorization_code ?? "").trim();
  return AUT_CARTAO.test(a) ? a : null;
}

// onde procurar: o cartão tem o número do pagamento; o Pix é achado pela referência da cobrança
export function caminhoMp(c: { forma: string; nsu: unknown; referencia: string }) {
  const nsu = String(c.nsu ?? "");
  return c.forma !== "pix" && /^\d{8,}$/.test(nsu) ? "/v1/payments/" + nsu : "/v1/payments/search?external_reference=" + encodeURIComponent(c.referencia);
}
