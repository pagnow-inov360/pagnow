// Testes da conferência de localização. Rodar: node --experimental-strip-types --test supabase/tests/local.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { conferirLocal, distanciaM } from "../functions/_shared/local.ts";

const loja = { latitude: -3.8, longitude: -38.5, raio: 150 };
const a = (metros: number, precisao: number) => ({ latitude: loja.latitude + metros / 111195, longitude: loja.longitude, precisao });

test("distância em metros", () => {
  assert.ok(Math.abs(distanciaM(loja, a(1000, 0)) - 1000) < 1);
  assert.equal(distanciaM(loja, loja), 0);
});
test("dentro da loja e com o erro normal de prédio: pode", () => {
  assert.equal(conferirLocal(loja, a(10, 15)), null);
  assert.equal(conferirLocal(loja, a(200, 60)), null);
});
test("longe: não pode, nem alegando precisão ruim", () => {
  assert.equal(conferirLocal(loja, a(400, 10))?.local, "longe");
  assert.equal(conferirLocal(loja, a(290, 299))?.local, "longe");
  assert.equal(conferirLocal(loja, a(5000, 2000))?.local, "longe");
  assert.equal(conferirLocal(loja, a(400, 10))?.distancia, 400);
});
test("localização aproximada perto da loja: pede precisão, não libera", () => {
  assert.equal(conferirLocal(loja, a(100, 2000))?.local, "impreciso");
});
test("sem posição ou posição inválida: não pode", () => {
  for (const p of [null, undefined, {}, "x", { latitude: "-3.8", longitude: -38.5, precisao: 5 }, { ...a(0, 5), precisao: -1 }, { ...a(0, 5), latitude: NaN }, { ...a(0, 5), longitude: 999 }]) assert.equal(conferirLocal(loja, p)?.local, "sem_local");
});
