// O pagamento dentro da NFC-e. Rodar: node --experimental-strip-types --test supabase/tests/nota-pagamento.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { autorizacaoMp, caminhoMp, processadora, terminalDaNota } from "../functions/_shared/nota-pagamento.ts";
import { CNPJ_MERCADO_PAGO, CNPJ_PAGBANK, montarInfNFe } from "../functions/_shared/nfce.ts";

const REF = "beep00000000000000000000000000000001";
const cartao = { forma: "credito", valor: 1800, referencia: REF };
const pix = { forma: "pix", valor: 1800, referencia: REF };
const E2E = "E18236120202701011030s0123456789";

test("quem processou o cartão: Moderninha é PagBank, Point é Mercado Pago", () => {
  assert.equal(processadora("connecttef", "123456789012"), "pagbank");
  assert.equal(processadora("mercadopago", "123456"), "mercadopago");
  assert.equal(processadora(null, "123456"), "pagbank"); // venda antiga, sem cobrança
  assert.equal(processadora(null, "123456789012"), "mercadopago");
});

test("terminal: só cartão passado em maquininha de verdade", () => {
  assert.equal(terminalDaNota("debito", "NEWLAND_N950__N950-1234567890"), "NEWLAND_N950__N950-1234567890");
  assert.equal(terminalDaNota("pix", "NEWLAND_N950__N950-1234567890"), null);
  assert.equal(terminalDaNota("credito", "TERMINAL_VIRTUAL"), null);
  assert.equal(terminalDaNota("credito", "x".repeat(41)), null);
  assert.equal(terminalDaNota("credito", null), null);
});

test("autorização do cartão no Mercado Pago", () => {
  const p = { status: "approved", external_reference: REF, transaction_amount: 18, authorization_code: "301299" };
  assert.equal(autorizacaoMp(p, cartao), "301299");
  assert.equal(autorizacaoMp({ ...p, external_reference: null }, cartao), "301299"); // achado pelo número, valor igual
  assert.equal(autorizacaoMp({ ...p, external_reference: "outro", transaction_amount: 19 }, cartao), null);
  assert.equal(autorizacaoMp({ ...p, status: "rejected" }, cartao), null);
  assert.equal(autorizacaoMp({ ...p, authorization_code: "" }, cartao), null);
  assert.equal(autorizacaoMp(null, cartao), null);
});

test("Pix: só aceita um EndToEndId bem formado", () => {
  const p = (d: unknown) => ({ status: "approved", external_reference: REF, transaction_amount: 18, point_of_interaction: { transaction_data: d } });
  assert.equal(E2E.length, 32);
  assert.equal(autorizacaoMp(p({ e2e_id: E2E }), pix), E2E);
  assert.equal(autorizacaoMp(p({ e2e_id: "qualquer" }), pix), null);
  assert.equal(autorizacaoMp(p({}), pix), null);
});

test("onde procurar", () => {
  assert.equal(caminhoMp({ ...cartao, nsu: "123456789012" }), "/v1/payments/123456789012");
  assert.equal(caminhoMp({ ...pix, nsu: "117abcdefg" }), "/v1/payments/search?external_reference=" + REF);
  assert.equal(caminhoMp({ ...cartao, nsu: "../x" }), "/v1/payments/search?external_reference=" + REF);
});

const nota = (pg: any) => montarInfNFe({
  emit: { cnpj: "12345678000195", razao: "EMPRESA TESTE", ie: "071893202", crt: 1, logradouro: "Rua", numero: "1", bairro: "Centro", cod_municipio: "2304285", municipio: "Eusebio", uf: "CE", cep: "61760000" } as any,
  itens: [{ codigo: "1", ean: null, nome: "Agua", ncm: "22011000", cfop: "5405", unidade: "UN", quantidade: 1, preco_unit: 1800, origem: 0, csosn: "500", cst_pis_cofins: "49" } as any],
  pagamentos: [pg], serie: 2, numero: 10, tpAmb: 2, dhEmi: "2027-03-02T10:00:00-03:00", cNF: "12345678",
}).xml;

test("na nota: CNPJ certo, autorização e terminal na ordem do esquema", () => {
  const a = nota({ forma: "credito", valor: 1800, bandeira: "visa", autorizacao: "301299", nsu: "123456789012", provedor: "pagbank", terminal: "PBA1234B56789" });
  assert.match(a, new RegExp(`<card><tpIntegra>1</tpIntegra><CNPJ>${CNPJ_PAGBANK}</CNPJ><tBand>01</tBand><cAut>301299</cAut><idTermPag>PBA1234B56789</idTermPag></card>`));
  // sem nada novo, sai exatamente como antes
  const b = nota({ forma: "debito", valor: 1800, nsu: "123456789012", provedor: "mercadopago" });
  assert.match(b, new RegExp(`<card><tpIntegra>1</tpIntegra><CNPJ>${CNPJ_MERCADO_PAGO}</CNPJ><cAut>123456789012</cAut></card>`));
});
