// Lista do abastecedor: o que tirar do CD e levar a cada loja, na ordem da rota.
// Usada pelo Painel (Abastecimento › Enviar para o abastecedor) e pelo app do abastecedor
// ("Gerar minha lista", quando o dono libera). Os dois usam a mesma Inteligência (inteligencia-motor.js).
import { analisar, CFG_PADRAO } from './inteligencia-motor.js?v=14';
import { lerAgenda, janelaLoja, dataDe } from './logistica-agenda.js?v=5';
import { ordenarPeloCD } from './rota.js?v=1';

const ORD = { sumiu: 0, falta: 0, acaba: 1, ok: 2, sem_saldo: 2, novo: 2, parado: 3 };

// itens de uma loja: o mesmo critério da aba Abastecimento (levar > 0 e não parado), urgentes primeiro
export function itensDaLoja(A, lojaId, qtd = x => x.levar) {
  return A.itensLoja.filter(x => x.loja.id === lojaId && x.levar > 0 && x.status !== 'parado')
    .map(x => ({ x, q: Math.max(0, Math.round(+qtd(x) || 0)) }))
    .filter(o => o.q > 0)
    .sort((a, b) => (ORD[a.x.status] - ORD[b.x.status]) || (!!b.x.essencial - !!a.x.essencial) || (b.x.r - a.x.r))
    .map(({ x, q }) => ({ produto_id: x.p.id, nome: x.p.nome, qtd: q, urgente: x.status === 'falta' || x.status === 'sumiu', novo: x.status === 'novo' }));
}

// lojas em que o carro passa hoje (agenda da Logística), sem as que estão fora da logística
export const lojasDeHoje = (A, ag, hoje) => A.lojas.filter(l => !ag?.sem_rota?.[l.id] && janelaLoja(ag, l.id, hoje)?.ateV1 === 0);

// monta a lista: só lojas com algo para levar, na ordem da rota saindo do CD
export async function montarLista(A, ag, lojas, qtd) {
  const L = lojas.map(l => ({ local_id: l.id, nome: l.nome, itens: itensDaLoja(A, l.id, qtd ? x => qtd(l.id, x) : undefined), pt: ag?.pontos?.[l.id] || null }))
    .filter(l => l.itens.length);
  let ord = L;
  try { ord = await ordenarPeloCD(L.map(l => ({ ...l })), A.cd ? ag?.pontos?.[A.cd.id] : null); } catch (e) { /* fica na ordem das lojas */ }
  return ord.map((l, i) => ({ local_id: l.local_id, nome: l.nome, ordem: i + 1, itens: l.itens }));
}

// no celular do abastecedor: carrega o mínimo e roda a Inteligência no aparelho
// rpc inteligencia_base_abastecedor: só quantidades, e só para quem o dono liberou
export async function gerarNoAparelho(sb, empId, { todas = false } = {}) {
  const pag = async (t, sel, f = c => c) => { const out = []; for (let de = 0; ; de += 1000) { const r = await f(sb.from(t).select(sel).eq('empresa_id', empId)).range(de, de + 999); if (r.error) throw r.error; out.push(...r.data); if (r.data.length < 1000) return out; } };
  const [b, e, locais, produtos, precos] = await Promise.all([
    sb.rpc('inteligencia_base_abastecedor', { p_empresa: empId }),
    sb.from('empresas').select('inteligencia').eq('id', empId).maybeSingle(),
    pag('locais', 'id,nome,tipo,ativo', c => c.order('nome')),
    pag('produtos', 'id,nome,custo,ativo,fator_embalagem,unidade_compra,nao_controla_estoque', c => c.order('id')),
    pag('precos_local', 'produto_id,local_id,preco,ativo_no_mix,estoque_min,estoque_max,minmax_ajustado', c => c.order('produto_id').order('local_id')),
  ]);
  if (b.error) throw new Error(b.error.message);
  const intel = e.data?.inteligencia || {}, ag = lerAgenda(intel);
  const cfg = { ...CFG_PADRAO, ...(intel.cfg || {}), essenciais: intel.essenciais || [], agenda: ag };
  const A = analisar(b.data, { locais, produtos, precos, sacEstoque: intel.sac_estoque || null }, cfg);
  const hoje = dataDe(b.data.hoje);
  const deHoje = lojasDeHoje(A, ag, hoje);
  const alvo = todas || !deHoje.length ? A.lojas.filter(l => !ag?.sem_rota?.[l.id]) : deHoje;
  return { dia: b.data.hoje, deHoje: deHoje.length, todas: todas || !deHoje.length, lojas: await montarLista(A, ag, alvo) };
}
