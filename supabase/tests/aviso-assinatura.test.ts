// Cartas da assinatura. Rodar: node --experimental-strip-types --test supabase/tests/aviso-assinatura.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { CARTAS, diaDaSuspensao } from "../functions/_shared/aviso-assinatura.ts";

const f = { competencia: "2027-02-01", vencimento: "2027-02-01", valor: 16900 };
const url = "https://app.pagnow.com.br/assinar/?a=" + "0".repeat(48);

test("a data da carta nunca vem antes da suspensão de verdade", () => {
  assert.equal(diaDaSuspensao("2027-02-01", "2027-02-04"), "2027-02-06"); // suspende a partir do dia 07
  assert.equal(diaDaSuspensao("2027-02-01", "2027-02-10"), "2027-02-12"); // aviso atrasou: 2 dias depois dele
  assert.equal(diaDaSuspensao("2027-02-26", "2027-02-27"), "2027-03-03");
});

test("cartas dizem o valor, o mês, o dia e levam ao link certo", () => {
  const a = CARTAS.atraso(f, url, "2027-02-06");
  assert.equal(a.assunto, "Mensalidade de fevereiro de 2027 em atraso");
  assert.match(a.texto, /venceu em 01\/02\/2027/);
  assert.match(a.texto, /até 06\/02\/2027/);
  assert.match(a.texto.replace(/\s/g, " "), /R\$ 169,00/);
  for (const c of [CARTAS.boasVindas(url), CARTAS.fatura(f, url), a, CARTAS.suspensa(f, url), CARTAS.encerrada(url), CARTAS.cancelada("2027-03-01", url)]) {
    assert.ok(c.texto.includes(url));
    assert.doesNotMatch(c.texto, /[—–]|undefined|NaN/);
  }
  assert.match(CARTAS.cancelada("2027-03-01", url).texto, /março de 2027/);
});
