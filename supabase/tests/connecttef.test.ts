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

// ---------- cobrança aprovada nunca pode virar cancelada (20/12/2026, Villa Umbria) ----------
import { decidirRemocao, maquininhaMuda, msgCtef } from "../functions/_shared/connecttef.ts";
const aceita = { ok: true, status: 202, corpo: { status: "remocao_solicitada", targets: [{ smartposId: "P", status: "enviado" }] } };
const naoChegou = { ok: true, status: 202, corpo: { status: "falha_remocao", targets: [{ smartposId: "P", status: "falha" }] } };
const erroApi = (status: number, codigo: string) => ({ ok: false, status, corpo: { erro: { codigo } } });

test("retirada: só é cancelado quando o cliente desiste antes de dar tempo de aprovar", () => {
  assert.equal(decidirRemocao(aceita, 5_000), "cancelado");
  assert.equal(decidirRemocao(aceita, 10_000), "sem_confirmacao");
  assert.equal(decidirRemocao(aceita, 66_000), "sem_confirmacao"); // o caso das 10h56 de 20/12
});
test("retirada: o 202 com falha na maquininha não é cancelamento", () => {
  assert.equal(decidirRemocao(naoChegou, 3_000), "sem_confirmacao");
  assert.equal(decidirRemocao({ ok: true, status: 202, corpo: { status: "remocao_solicitada", targets: [{ status: "enviado" }, { status: "falha" }] } }, 3_000), "sem_confirmacao");
});
test("retirada: já executada espera o aviso e depois solta a maquininha", () => {
  assert.equal(decidirRemocao(erroApi(409, "OPERACAO_JA_EXECUTADA"), 30_000), "esperar");
  assert.equal(decidirRemocao(erroApi(409, "OPERACAO_JA_EXECUTADA"), 80_000), "sem_confirmacao");
  assert.equal(decidirRemocao({ ok: false, status: 0, corpo: {} }, 60_000), "esperar");
  assert.equal(decidirRemocao(erroApi(404, "OPERACAO_NAO_ENCONTRADA"), 5_000), "sem_confirmacao");
  assert.equal(decidirRemocao({ ok: false, status: 0, corpo: {} }, 240_000), "sem_confirmacao");
});
test("lerCtef: sem confirmação não é cancelado, e o aprovado atrasado continua valendo", () => {
  const o = lerCtef({ status: "sem_confirmacao" });
  assert.deepEqual([o.status, o.status_detail], ["falhou", "sem_confirmacao"]);
  assert.equal(lerCtef(APROVADO).status, "aprovado");
});
const T = Date.parse("2026-12-20T14:20:00Z");
const cob = (min: number, dur: number, det: string | null = "sem_confirmacao", wh: boolean | null = null) => ({ criado_em: new Date(T - min * 60_000).toISOString(), atualizado_em: new Date(T - min * 60_000 + dur * 1000).toISOString(), status: wh ? "aprovado" : "falhou", status_detail: det, webhook_ok: wh });
test("maquininha muda: duas seguidas param o cartão por 30 minutos", () => {
  assert.equal(maquininhaMuda([cob(3, 77)], T), false);
  assert.equal(maquininhaMuda([cob(3, 77), cob(23, 66)], T), true);
  assert.equal(maquininhaMuda([cob(33, 77), cob(53, 66)], T), false, "depois de 30 min deixa uma compra testar");
  assert.equal(maquininhaMuda([cob(3, 77), cob(5, 20, null, true), cob(23, 66)], T), false, "respondeu no meio: está viva");
  assert.equal(maquininhaMuda([cob(3, 12), cob(4, 15)], T), false, "desistência rápida não conta");
  assert.equal(maquininhaMuda([cob(1, 5, "canceled_by_api"), cob(3, 77), cob(23, 66)], T), true);
  assert.equal(maquininhaMuda([cob(3, 77), cob(130, 66)], T), false, "só olha as últimas 2 horas");
  assert.equal(maquininhaMuda([], T), false);
  assert.equal(maquininhaMuda([cob(3, 32), cob(5, 34)], T), true, "trocou para o Pix aos 30 s");
  const viu = { ...cob(3, 12), erro: "cliente viu APROVADO [falha do sistema]" };
  assert.equal(maquininhaMuda([viu, { ...viu, criado_em: cob(6, 1).criado_em, atualizado_em: cob(6, 12).atualizado_em }], T), true);
  assert.equal(maquininhaMuda([{ ...cob(3, 77), cliente_app_id: "x" }, { ...cob(9, 77), cliente_app_id: "x" }], T), false, "celular do cliente não para o cartão da loja");
});
test("msgCtef: erro em objeto vira texto", () => assert.equal(msgCtef({ status: 409, corpo: { erro: { codigo: "X", mensagem: "Terminal ocupado" } } }), "Terminal ocupado"));
