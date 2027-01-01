// Regras da venda pelo site. Rodar: node --experimental-strip-types --test supabase/tests/assinatura.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NFCE_PROVADA, nfceContrato } from "../../contrato/estados.js";
import { brl, cnpjValido, competenciaDe, corpoPix, corpoRecorrente, faturaDaRef, lerMensalidade, mesSeguinte, refFatura } from "../functions/_shared/assinatura.ts";

const id = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
test("o contrato do site é o mesmo do Painel", () => {
  assert.equal(readFileSync(new URL("../functions/_shared/contrato-texto.js", import.meta.url), "utf8"), readFileSync(new URL("../../contrato/texto.js", import.meta.url), "utf8"));
});
test("nota fiscal: o servidor e a página usam a mesma lista e só prometem onde foi provada", () => {
  assert.equal(readFileSync(new URL("../functions/_shared/nfce-estados.js", import.meta.url), "utf8"), readFileSync(new URL("../../contrato/estados.js", import.meta.url), "utf8"));
  assert.deepEqual(NFCE_PROVADA, ["CE"]);
  assert.equal(nfceContrato("ce"), "Incluída");
  for (const uf of ["SP", "MG"]) assert.match(nfceContrato(uf), new RegExp(`^Incluída. No estado da loja \\(${uf}\\), a emissão só é ligada depois`));
});
test("referência da fatura vai e volta e não se confunde com a das vendas", () => {
  assert.equal(faturaDaRef(refFatura(id)), id);
  assert.equal(faturaDaRef("beep" + id.replace(/-/g, "")), null);
});
test("datas: virada do ano e horário de São Paulo", () => {
  assert.equal(mesSeguinte("2026-12-24"), "2027-01-01");
  assert.equal(mesSeguinte("2027-01-31"), "2027-02-01");
  assert.equal(competenciaDe("2027-02-01T01:00:00Z"), "2027-01-01");
  assert.equal(competenciaDe("x"), null);
});
test("valores", () => {
  assert.equal(brl(123456789), "R$ 1.234.567,89");
  assert.equal(JSON.parse(corpoPix({ id, valor: 4361 }, { nome: "Mercado Teste", email: "a@b.co" }, "x")).total_amount, "43.61");
  const r = JSON.parse(corpoRecorrente({ id, valor: 33800, caixas: 2 }, "a@b.co", "t", "2027-01-01", "https://x"));
  assert.equal(r.auto_recurring.transaction_amount, 338);
  assert.ok(r.reason.length <= 60);
});
test("mensalidade: processed sem pagamento aprovado não é paga", () => {
  assert.equal(lerMensalidade({ status: "processed", payment: { id: 1, status: "rejected" } }).situacao, "recusada");
  assert.equal(lerMensalidade({ status: "processed", payment: { id: 1, status: "approved" } }).situacao, "paga");
  assert.equal(lerMensalidade({ status: "scheduled" }).situacao, "andamento");
});
test("CNPJ", () => { assert.ok(cnpjValido("69912233000167")); assert.ok(!cnpjValido("69912233000168")); });
