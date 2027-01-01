// Regras dos avisos por e-mail (sem rede). Rodar: node --experimental-strip-types --test supabase/tests/avisos-email.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { backupAtrasado, cartaAviso, diaDeLembrar, diasParado, paradosDeVerdade } from "../functions/_shared/aviso-email.ts";

const agora = Date.parse("2027-01-01T11:00:00Z");
const cx = (id: string, local_id: string, ultimo_sinal: string) => ({ id, local_id, ultimo_sinal });

test("lembra no 1º, 3º e 7º dia e depois uma vez por semana", () => {
  assert.deepEqual(Array.from({ length: 22 }, (_, i) => i).filter(diaDeLembrar), [1, 3, 7, 14, 21]);
  assert.equal(diasParado("2026-12-23T22:04:14Z", agora), 8);
});
test("tablet trocado que ficou no cadastro não conta; a loja inteira parada conta uma vez só", () => {
  const l = [cx("umbria", "U", "2027-01-01T10:59:00Z"), cx("umbria-antigo", "U", "2026-12-13T21:05:00Z"),
    cx("smile", "S", "2026-12-21T21:24:00Z"), cx("solis", "V", "2026-12-23T22:04:00Z"), cx("solis-antigo", "V", "2026-12-20T10:00:00Z")];
  assert.deepEqual(paradosDeVerdade(l, agora).map((x) => x.id), ["smile", "solis"]);
  assert.deepEqual(paradosDeVerdade([], agora), []);
});
test("cópia do banco: atraso normal do GitHub não avisa, noite perdida avisa", () => {
  assert.equal(backupAtrasado("2026-12-31T14:49:00Z", agora), false);
  assert.equal(backupAtrasado("2026-12-30T14:41:00Z", agora), true);
  assert.equal(backupAtrasado(null, agora), true);
});
test("o e-mail escapa o texto que vem do cadastro e fica numa linha só no assunto", () => {
  const c = cartaAviso({ titulo: "Loja sem internet: <b>A&B</b>\r\nBcc: x@y.z", texto: "Confira \"já\"", itens: ["<img src=x>"], url: "https://app.pagnow.com.br/gestao/#cx", porque: "porque sim" });
  assert.ok(!/[\r\n]/.test(c.assunto)); assert.ok(c.assunto.length <= 120);
  assert.ok(!c.html.includes("<img src=x>")); assert.ok(!c.html.includes("<b>A&B</b>"));
  assert.ok(c.texto.includes("- <img src=x>")); assert.ok(c.html.includes("https://app.pagnow.com.br/gestao/"));
});
