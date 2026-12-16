// Testes das regras do ConnectTEF. Rodar: node --experimental-strip-types --test supabase/tests/connecttef.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { corpoCtef, lerCtef, tokenValido } from "../functions/_shared/connecttef.ts";

// aviso real recebido em 16/12/2026 (venda de R$ 1 na Moderninha Smart 2), com a referência trocada
const APROVADO = { id: "evt_1", tipo: "pagamento.aprovado", dados: { referencia: "1bc9d5a7-4fe5-4997-af7e-026aa5662727", documentoCliente: "55008427000128", valorCentavos: 100, formaPagamento: "credito", parcelas: 1, smartposId: "PBA1242S74615", bandeiraCartao: "MASTERCARD", status: "aprovado", resultadoSmartPOS: { executado: true, codigoStatus: "0" }, autorizacao: { codigo: "094861", numeroTransacao: "121689815981", tipoPagamento: "credito" } } };

test("lerCtef: aprovado com bandeira, autorização e valor", () => {
  const o = lerCtef(APROVADO);
  assert.equal(o.status, "aprovado");
  assert.equal(o.bandeira, "mastercard");
  assert.equal(o.autorizacao, "094861");
  assert.equal(o.nsu, "121689815981");
  assert.equal(o.valor_centavos, 100);
  assert.equal(o.external_reference, "1bc9d5a7-4fe5-4997-af7e-026aa5662727");
});

test("lerCtef: recusado, pedido aceito e cancelamento", () => {
  const r = lerCtef({ tipo: "pagamento.recusado", dados: { referencia: "x", status: "recusado", resultadoSmartPOS: { executado: true, codigoStatus: "1", mensagemOperador: "Operacao cancelada" } } });
  assert.equal(r.status, "recusado");
  assert.equal(r.status_detail, "Operacao cancelada");
  assert.equal(r.valor_centavos, null);
  assert.equal(lerCtef({ referencia: "x", status: "processando", id: "x" }).status, "na_maquininha");
  assert.equal(lerCtef({ status: "cancelado_api" }).status, "cancelado");
  assert.equal(lerCtef({}).status, "na_maquininha");
});

test("corpoCtef: crédito à vista, débito e sem comprovante", () => {
  const c = corpoCtef({ id: "u1", valor: 350, forma: "credito", terminal_id: "PBA1" }, "55008427000128");
  assert.equal(c.referencia, "u1");
  assert.equal(c.smartposId, "PBA1");
  assert.equal(c.valorCentavos, 350);
  assert.equal(c.formaPagamento, "credito");
  assert.equal(c.parcelas, 1);
  assert.equal(c.modoExecucao, "imediato");
  assert.equal(c.comprovante.imprimir.cliente, false);
  assert.equal(corpoCtef({ id: "u1", valor: 350, forma: "debito", terminal_id: "PBA1" }, "1").formaPagamento, "debito");
});

test("tokenValido", () => {
  assert.equal(tokenValido("abc", "abc"), true);
  assert.equal(tokenValido("abd", "abc"), false);
  assert.equal(tokenValido("", ""), false);
  assert.equal(tokenValido("ab", "abc"), false);
});
