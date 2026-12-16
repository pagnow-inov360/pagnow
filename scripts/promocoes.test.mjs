// Teste da conta das promoções (node scripts/promocoes.test.mjs). Confere também que a cópia do servidor é igual.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const raiz = new URL('..', import.meta.url);
const a = readFileSync(new URL('promocoes.js', raiz), 'utf8'), b = readFileSync(new URL('supabase/functions/_shared/promocoes-motor.js', raiz), 'utf8');
assert.equal(a, b, 'promocoes.js e _shared/promocoes-motor.js precisam ser iguais');
new Function(a)();
const P = globalThis.PagNowPromo;
const agora = P.agoraEm(new Date('2026-12-16T15:00:00Z'), 'America/Fortaleza'); // quarta 12:00
assert.equal(agora.dow, 3); assert.equal(agora.min, 720);
const A = 'a', B = 'b', C = 'c';
const L = (id, q, p) => ({ produto_id: id, quantidade: q, preco_unit: p });
const pr = (id, tipo, regra, x = {}) => ({ id, nome: id, tipo, regra, ids: [A, B, C], ...x });
let r;
// De/Por
r = P.calcular([L(A, 2, 1100)], [pr('p1', 'preco_fixo', { preco: 990 })], agora);
assert.equal(r.desconto, 220); assert.equal(r.linhas[0].promocao_id, 'p1');
// %
r = P.calcular([L(A, 3, 1299)], [pr('p2', 'percentual', { pct: 10 })], agora);
assert.equal(r.desconto, Math.round(3 * 1299 * 0.1));
// a partir de 3
r = P.calcular([L(A, 2, 999)], [pr('p3', 'progressivo', { min: 3, preco: 899 })], agora); assert.equal(r.desconto, 0);
r = P.calcular([L(A, 3, 999)], [pr('p3', 'progressivo', { min: 3, preco: 899 })], agora); assert.equal(r.desconto, 300);
// leve 3 pague 2 misturando produtos: a mais barata sai de graça
r = P.calcular([L(A, 2, 1050), L(B, 1, 800)], [pr('p4', 'leve_pague', { leve: 3, pague: 2 })], agora);
assert.equal(r.desconto, 800); assert.equal(r.linhas[1].desconto, 800); assert.equal(r.linhas[0].desconto, 0);
r = P.calcular([L(A, 7, 1000)], [pr('p4', 'leve_pague', { leve: 3, pague: 2 })], agora); assert.equal(r.desconto, 2000);
// kit: água + salgadinho por 16,31 (base 19,19)
const kit = pr('k', 'combo', { preco: 1631, itens: [{ produto_id: A, qtd: 1 }, { produto_id: B, qtd: 1 }] });
r = P.calcular([L(A, 2, 500), L(B, 1, 1419), L(C, 1, 300)], [kit], agora);
assert.equal(r.desconto, 288); assert.equal(r.linhas[0].desconto + r.linhas[1].desconto, 288); assert.equal(r.linhas[2].desconto, 0);
// melhor promoção vence e cada linha entra numa só
r = P.calcular([L(A, 3, 1000)], [pr('x', 'percentual', { pct: 10 }), pr('y', 'leve_pague', { leve: 3, pague: 2 })], agora);
assert.equal(r.desconto, 1000); assert.equal(r.aplicadas.length, 1);
// perto de vencer só nos ids que o servidor mandou
r = P.calcular([L(A, 1, 1000), L(B, 1, 1000)], [{ id: 'v', nome: 'v', tipo: 'vencer', regra: { pct: 30, dias: 7 }, ids: [B] }], agora);
assert.equal(r.desconto, 300); assert.equal(r.linhas[1].promocao_id, 'v');
// fora do horário / do dia / vencida
assert.equal(P.calcular([L(A, 1, 1000)], [pr('h', 'percentual', { pct: 10 }, { hora_inicio: '18:00', hora_fim: '22:00' })], agora).desconto, 0);
assert.equal(P.calcular([L(A, 1, 1000)], [pr('h', 'percentual', { pct: 10 }, { hora_inicio: '22:00', hora_fim: '13:00' })], agora).desconto, 100);
assert.equal(P.calcular([L(A, 1, 1000)], [pr('d', 'percentual', { pct: 10 }, { dias: [0, 6] })], agora).desconto, 0);
assert.equal(P.calcular([L(A, 1, 1000)], [pr('f', 'percentual', { pct: 10 }, { fim: '2026-12-01T00:00:00Z' })], agora).desconto, 0);
// limite por venda
assert.equal(P.calcular([L(A, 5, 1000)], [pr('l', 'preco_fixo', { preco: 800 }, { limite_por_venda: 2 })], agora).desconto, 400);
// loja inteira
assert.equal(P.calcular([L('z', 1, 1000)], [{ id: 't', nome: 't', tipo: 'percentual', regra: { pct: 5 }, todos: true }], agora).desconto, 50);
// regra inválida não vale
assert.equal(P.calcular([L(A, 1, 1000)], [pr('i', 'percentual', { pct: 95 })], agora).desconto, 0);
// selo
assert.equal(P.selo({ id: A, preco: 1100 }, [pr('p1', 'preco_fixo', { preco: 990 })], agora).por, 990);
assert.match(P.selo({ id: A, preco: 999 }, [pr('p3', 'progressivo', { min: 3, preco: 899 })], agora).cada, /A partir de 3: R\$ 8,99 cada/);
// aleatório: desconto nunca passa do valor da linha e soma bate
for (let n = 0; n < 3000; n++) {
  const ids = ['a', 'b', 'c', 'd'], rnd = k => Math.floor(Math.random() * k);
  const lin = ids.slice(0, 1 + rnd(4)).map(id => L(id, 1 + rnd(6), 100 + rnd(3000)));
  const ps = [pr('1', 'percentual', { pct: 1 + rnd(50) }), pr('2', 'leve_pague', { leve: 2 + rnd(3), pague: 1 }), pr('3', 'combo', { preco: 500 + rnd(3000), itens: [{ produto_id: 'a', qtd: 1 }, { produto_id: 'b', qtd: 1 + rnd(2) }] }), pr('4', 'preco_fixo', { preco: 100 + rnd(2000) }), pr('5', 'progressivo', { min: 2 + rnd(3), preco: 100 + rnd(2000) })].filter(() => Math.random() < 0.7);
  const x = P.calcular(lin, ps, agora);
  x.linhas.forEach(l => { assert.ok(l.desconto >= 0 && l.desconto <= l.quantidade * l.preco_unit, JSON.stringify({ lin, ps, x })); assert.ok(Number.isInteger(l.desconto)); });
  assert.equal(x.linhas.reduce((s, l) => s + l.desconto, 0), x.desconto);
  assert.equal(x.aplicadas.reduce((s, a) => s + a.desconto, 0), x.desconto);
}
console.log('promoções: ok');

// "perto de vencer" nunca mostra esse nome ao cliente (pedido de Tom 16/12)
{
  const pv = [{ id: 'v', nome: 'Perto de vencer', tipo: 'vencer', regra: { pct: 30, dias: 7 }, ids: [B] }];
  const rv = P.calcular([L(B, 1, 1000)], pv, agora);
  assert.equal(rv.aplicadas[0].nome, 'Promoção');
  const sv = P.selo({ id: B, preco: 1000 }, pv, agora);
  assert.equal(sv.selo, '-30%'); assert.equal(sv.nome, 'Promoção');
}
