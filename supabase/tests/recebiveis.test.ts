// Testes da conciliação de recebíveis. Rodar: node --experimental-strip-types --test supabase/tests/recebiveis.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { casaPeloNsu, conferir, formaMp, inicioBusca, lerPagamentoMp } from "../functions/_shared/recebiveis.ts";

const AGORA = Date.parse("2026-12-06T12:00:00Z");
// formato real devolvido pelo Mercado Pago em 06/12/2026 (crédito na Point)
const credito = { id: 193669872294, status: "approved", operation_type: "pos_payment", payment_method_id: "master", payment_type_id: "credit_card", transaction_amount: 7.5, external_reference: "beep5474bfb193284304a1d7d73e59618c11", fee_details: [{ type: "mercadopago_fee", amount: 0.06, fee_payer: "collector" }], transaction_details: { net_received_amount: 7.44 }, money_release_date: "2026-12-06T05:21:54.000-04:00", money_release_status: "released", installments: 1, date_created: "2026-12-06T05:21:53.000-04:00", date_approved: "2026-12-06T05:21:54.000-04:00" };

test("crédito na Point: taxa real, líquido, liberado e ligado à cobrança", () => {
  const r = lerPagamentoMp(credito, AGORA)!;
  assert.equal(r.valor_bruto, 750);
  assert.equal(r.taxa, 6);
  assert.equal(r.liquido, 744);
  assert.equal(r.status, "liberado");
  assert.equal(r.forma, "credito");
  assert.equal(r.bandeira, "master");
  assert.equal(r.cobranca_id, "5474bfb1-9328-4304-a1d7-d73e59618c11");
  assert.equal(r.liberado_em, "2026-12-06T09:21:54.000Z");
});

test("liberação futura fica a receber", () => {
  const r = lerPagamentoMp({ ...credito, money_release_date: "2027-01-05T10:00:00.000-03:00", money_release_status: "pending" }, AGORA)!;
  assert.equal(r.status, "a_receber");
  assert.equal(r.liberado_em, null);
  assert.equal(r.previsto_para, "2027-01-05T13:00:00.000Z");
});

test("Pix, estorno e o que não entra", () => {
  const pix = lerPagamentoMp({ id: 1, status: "approved", operation_type: "regular_payment", payment_method_id: "pix", payment_type_id: "bank_transfer", transaction_amount: 3.9, fee_details: [{ amount: 0.04, fee_payer: "collector" }], transaction_details: { net_received_amount: 3.86 }, money_release_status: "released", money_release_date: "2026-12-05T22:36:40.000-04:00" }, AGORA)!;
  assert.equal(pix.forma, "pix");
  assert.equal(pix.bandeira, null);
  assert.equal(pix.cobranca_id, null);
  const est = lerPagamentoMp({ ...credito, status: "refunded" }, AGORA)!;
  assert.equal(est.status, "estornado");
  assert.equal(est.liquido, 0);
  assert.equal(lerPagamentoMp({ ...credito, status: "cancelled" }, AGORA), null);
  assert.equal(lerPagamentoMp({ ...credito, status: "rejected" }, AGORA), null);
  assert.equal(lerPagamentoMp({ ...credito, operation_type: "money_transfer" }, AGORA), null);
  // juros do parcelado pagos pelo cliente não são taxa da loja
  const parc = lerPagamentoMp({ ...credito, fee_details: [{ amount: 0.3, fee_payer: "collector" }, { amount: 1.2, fee_payer: "payer" }] }, AGORA)!;
  assert.equal(parc.taxa, 30);
});

test("formas", () => {
  assert.equal(formaMp({ payment_type_id: "debit_card" }), "debito");
  assert.equal(formaMp({ payment_type_id: "prepaid_card" }), "debito");
  assert.equal(formaMp({ payment_type_id: "account_money" }), "saldo");
  assert.equal(formaMp({}), "outro");
});

test("conferência com a venda do PagNow", () => {
  const ok = { status: "a_receber" as const, valor_bruto: 750 };
  assert.equal(conferir(ok, { status: "aprovado", valor: 750 }), "ok");
  assert.equal(conferir(ok, { status: "aprovado", valor: 700 }), "valor_diferente");
  assert.equal(conferir(ok, { status: "cancelado", valor: 750 }), "pago_sem_venda");
  assert.equal(conferir(ok, null), "fora_do_pagnow");
  assert.equal(conferir({ status: "estornado", valor_bruto: 750 }, { status: "aprovado", valor: 750 }), "estornado_so_na_adquirente");
  assert.equal(conferir({ status: "estornado", valor_bruto: 750 }, { status: "estornado", valor: 750 }), "ok");
  assert.equal(conferir(ok, { status: "estornado", valor: 750 }), "estornado_so_no_pagnow");
});

test("janela de busca", () => {
  assert.equal(inicioBusca(null, null, AGORA), new Date(AGORA - 60 * 864e5).toISOString());
  assert.equal(inicioBusca("2026-12-06T10:00:00Z", null, AGORA), "2026-12-03T10:00:00.000Z");
  assert.equal(inicioBusca("2026-12-06T10:00:00Z", 7, AGORA), new Date(AGORA - 7 * 864e5).toISOString());
  assert.equal(inicioBusca(null, 999, AGORA), new Date(AGORA - 120 * 864e5).toISOString());
});

test("Point Pro 3 sem referência: liga pelo número do pagamento", () => {
  const p = { id_externo: "194006559843", valor_bruto: 290 };
  assert.equal(casaPeloNsu(p, null, { nsu: "194006559843", valor: 290 }), true);
  assert.equal(casaPeloNsu(p, "", { nsu: "194006559843", valor: 290 }), true);
  assert.equal(casaPeloNsu(p, "outra-loja-123", { nsu: "194006559843", valor: 290 }), false);
  assert.equal(casaPeloNsu(p, null, { nsu: "194006559843", valor: 390 }), false);
  assert.equal(casaPeloNsu(p, null, { nsu: null, valor: 290 }), false);
});
