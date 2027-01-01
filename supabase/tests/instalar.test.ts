// Guia de instalação. Rodar: node --experimental-strip-types --test supabase/tests/instalar.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// @ts-ignore
import { ETAPAS, MAQ, conta, passosDe } from "../../instalar/passos.js";

test("todo assunto do guia existe no manual e nenhum passo se repete", () => {
  const manual = readFileSync(new URL("../../manual/conteudo.js", import.meta.url), "utf8"), ids = new Set();
  for (const e of ETAPAS) for (const p of e.passos) {
    assert.ok(!ids.has(e.id + "." + p.id)); ids.add(e.id + "." + p.id);
    if (p.m) assert.ok(manual.includes(`id: "${p.m}"`), p.m);
    assert.doesNotMatch(p.t + p.d, /[—–]/);
  }
});

test("dá para chegar ao fim com cada forma de receber", () => {
  for (const maq of Object.keys(MAQ)) {
    const f = new Set<string>();
    assert.equal(conta(f, maq).atual, "ter");
    for (const e of ETAPAS) for (const p of passosDe(e, maq)) f.add(e.id + "." + p.id);
    const c = conta(f, maq);
    assert.equal(c.atual, null); assert.equal(c.n, c.de);
  }
  assert.ok(!passosDe(ETAPAS[5], "pix").some((p: any) => p.id === "cartao"));
  assert.ok(passosDe(ETAPAS[3], "mod").some((p: any) => p.id === "mod1") && !passosDe(ETAPAS[3], "mod").some((p: any) => p.id === "point"));
});
