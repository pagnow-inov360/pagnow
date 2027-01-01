// Conta em pausa: as funções do caixa respondem 423 e o aparelho não perde nada. Chama as funções de verdade, com banco de mentira.
// Rodar: node --experimental-transform-types --test supabase/tests/conta-pausada.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

let aparelho: any = null;
const tabela = (t: string) => {
  const q: any = {}; for (const m of ["select", "eq", "in", "is", "not", "or", "gte", "lte", "lt", "gt", "order", "limit", "update", "insert", "delete", "neq"]) q[m] = () => q;
  const r = () => ({ data: t === "dispositivos" ? aparelho : null, error: null });
  q.maybeSingle = q.single = async () => r(); q.then = (f: any) => Promise.resolve({ data: [], error: null, count: 0 }).then(f); return q;
};
(globalThis as any).BANCO = { from: tabela, rpc: async () => ({ data: null, error: null }), auth: { getUser: async () => ({ data: {} }) }, storage: { from: () => ({}) } };
registerHooks({ resolve: (s, c, n) => /^(jsr:|npm:|https:)/.test(s) ? { url: "data:text/javascript,export const createClient=()=>globalThis.BANCO;export default {}", shortCircuit: true } : n(s, c) });
let atende: any;
(globalThis as any).Deno = { env: { get: () => "x" }, serve: (f: any) => { atende = f; } };
globalThis.fetch = (async () => { throw new Error("sem rede no teste"); }) as any;
const prontas: Record<string, any> = {};
const carregar = async (f: string) => { if (!prontas[f]) { await import(`../functions/${f}/index.ts`); prontas[f] = atende; } const h = prontas[f]; return async (acao: string, x = {}) => { const r = await h(new Request("http://x/", { method: "POST", headers: { authorization: "Bearer " + "t".repeat(50), "content-type": "application/json" }, body: JSON.stringify({ acao, ...x }) })); return { s: r.status, b: await r.json().catch(() => null) }; }; };
const base = { id: "11111111-1111-4111-8111-111111111111", empresa_id: "22222222-2222-4222-8222-222222222222", local_id: "33333333-3333-4333-8333-333333333333", nome: "Caixa" };

for (const f of ["pdv", "cartao"]) test(f + ": ativo, em pausa e desligado", async () => {
  const chamar = await carregar(f), acao = f === "pdv" ? "catalogo" : "iniciar";
  aparelho = { ...base, ativo: false, pausado_licenca: true };
  const p = await chamar(acao, { forma: "credito", itens: [] });
  assert.equal(p.s, 423); assert.equal(p.b.pausada, true);
  aparelho = { ...base, ativo: false, pausado_licenca: false };
  assert.equal((await chamar(acao)).s, 401);
  aparelho = null;
  assert.equal((await chamar(acao)).s, 401);
  aparelho = { ...base, ativo: true, pausado_licenca: false };
  assert.ok(![401, 423].includes((await chamar(f === "pdv" ? "total" : "config", { itens: [] })).s));
});

test("cartao em pausa: a cobrança que já estava na maquininha é acompanhada e cancelada", async () => {
  const chamar = await carregar("cartao");
  aparelho = { ...base, ativo: false, pausado_licenca: true };
  for (const acao of ["status", "cancelar", "sem_resposta"]) { const r = await chamar(acao, { cobranca: base.id }); assert.ok(![401, 423, 500].includes(r.s), acao + " " + r.s + " " + JSON.stringify(r.b)); }
});
test("pdv em pausa: a venda guardada no aparelho ainda entra", async () => {
  const chamar = await carregar("pdv"); aparelho = { ...base, ativo: false, pausado_licenca: true };
  assert.ok(![401, 423].includes((await chamar("venda", { itens: [] })).s));
});
