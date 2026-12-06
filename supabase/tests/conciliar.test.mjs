import test from 'node:test';
import assert from 'node:assert/strict';
import { conciliar, textoDaRegra } from '../../gestao/extrato.js';

const L = (id, conta_id, data, valor, descricao = '', extra = {}) => ({ id, conta_id, data, valor, descricao, conciliacao: 'pendente', ...extra });

test('recebível pelo id do pagamento', () => {
  const { auto } = conciliar([L(1, 'a', '2026-12-01', 97.5, 'Venda', { id_externo: '123' })], { recebiveis: new Set(['123']) });
  assert.equal(auto[0].conciliacao, 'recebivel');
});

test('transferência entre contas em até 1 dia', () => {
  const { auto } = conciliar([L(1, 'a', '2026-12-01', -500), L(2, 'b', '2026-12-02', '500.00')]);
  assert.deepEqual(auto.map(a => [a.id, a.par_id]), [[1, 2], [2, 1]]);
});

test('conta já paga liga sozinha; em aberto vira sugestão', () => {
  const contas = [
    { id: 'p', valor: 120.1, valor_pago: 120.1, pago_em: '2026-12-02', vencimento: '2026-12-02', categoria: 'Energia' },
    { id: 'q', valor: 80, pago_em: null, vencimento: '2026-12-10' },
  ];
  const { auto, sugestoes } = conciliar([L(1, 'a', '2026-12-03', -120.1), L(2, 'a', '2026-12-05', -80)], { contas });
  assert.equal(auto[0].conta_pagar_id, 'p');
  assert.equal(auto[0].categoria, 'Energia');
  assert.equal(sugestoes.get(2).id, 'q');
});

test('conta aberta longe da data não sugere', () => {
  const { sugestoes } = conciliar([L(1, 'a', '2026-12-01', -80)], { contas: [{ id: 'q', valor: 80, vencimento: '2026-12-20' }] });
  assert.equal(sugestoes.size, 0);
});

test('regra lembrada classifica, ignora e respeita sinal', () => {
  const regras = [{ contem: 'tarifa pacote', categoria: 'Tarifas bancárias', sinal: -1 }, { contem: 'rendimento', categoria: '__ignorar' }];
  const { auto } = conciliar([L(1, 'a', '2026-12-01', -29.9, 'TARIFA PACOTE SERVIÇOS'), L(2, 'a', '2026-12-01', 1.2, 'Rendimento'), L(3, 'a', '2026-12-01', 5, 'Tarifa pacote estorno')], { regras });
  assert.deepEqual(auto.map(a => [a.id, a.conciliacao, a.categoria]), [[1, 'classificado', 'Tarifas bancárias'], [2, 'ignorado', null]]);
});

test('já conciliado não entra', () => {
  const { auto } = conciliar([{ ...L(1, 'a', '2026-12-01', 10, '', { id_externo: '9' }), conciliacao: 'recebivel' }], { recebiveis: new Set(['9']) });
  assert.equal(auto.length, 0);
});

test('texto da regra tira datas e números', () => {
  assert.equal(textoDaRegra('PIX ENVIADO 03/12 12345 JOAO'), 'PIX ENVIADO JOAO');
});
