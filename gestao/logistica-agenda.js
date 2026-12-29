// Agenda da Central de Logística: só contas de data, sem tela e sem internet.
// Os dados ficam em empresas.inteligencia.logistica:
//   compra_geral: { dias: [1..7], prazo }            dias de pedido de quem não tem agenda própria (1 = segunda … 7 = domingo)
//   fornecedores: [{ id, nome, fornecedor_id, modo: 'entrega'|'retirada', dias, prazo, minimo, zap, end }]
//                 modo entrega: o fornecedor traz ao CD; retirada: o carro busca (vira parada na rota)
//                 regra da chegada (entrega ou retirada): 'dia' = dia certo da semana (dias_entrega), 'apos' = X dias após o pedido,
//                 'ate' = até X dias (o aviso só sai depois do prazo), 'data' = data certa informada em cada pedido (planeja com X dias)
//   pedidos: [{ id, agenda, nome, feito, chega, itens: [[produto_id, qtd]], valor, recebido }]   pedidos feitos e a previsão de entrega
//   forn_end: { [fornecedor_id]: 'endereço' }         endereço dos fornecedores (veio do SAC), para quem retira
//   prod_forn: { [produto_id]: { [fornecedor_id]: { p: custo em centavos, d: 'AAAA-MM-DD' } } }  quem já vendeu cada produto (manual ou compras antigas)
//   escolha: { [produto_id]: fornecedor_id }          fornecedor escolhido na lista de compras por fornecedor
//   emb: { [produto_id]: 'fardo' | 'caixa' | … }      embalagem de compra do produto (as unidades por embalagem ficam em produtos.fator_embalagem)
//   emb_ok: { [produto_id]: true }                     embalagem conferida pelo dono (a da nota só vale depois do clique)
//   regra_pf: { [produto_id]: { [fornecedor_id]: { tipo, fator, min } } }  como cada fornecedor vende o produto e o mínimo (em embalagens)
//   fora_compra: { [produto_id]: 'AAAA-MM-DD' }        produtos que não entram mais nas listas de compra do CD (até voltar a contar)
//   lojas: { [local_id]: { dias } }                   dias em que o carro passa na loja
//   forn_inativo: { [8 primeiros dígitos do CNPJ]: { nome, desde } }   fornecedor de quem não compra mais (todas as filiais)
//   sem_rota: { [local_id]: true }   loja fora da logística (sem endereço, sem rota, sem pendência)
//   pontos: { [local_id | 'f:'+id da agenda]: { lat, lng } }   ponto no mapa (o texto da loja fica em locais.endereco)
//   rota: { saida: '09:00', parada: 12 }
// A Inteligência lê esta agenda; sem agenda, ela continua com os prazos fixos dos Ajustes.

const DIA = 864e5;
// embalagens de compra: nome no singular e plural e o código usado nas notas
export const EMB = { un: ['unidade', 'unidades', 'UN'], fardo: ['fardo', 'fardos', 'FD'], caixa: ['caixa', 'caixas', 'CX'], pacote: ['pacote', 'pacotes', 'PCT'], saco: ['saco', 'sacos', 'SC'], display: ['display', 'displays', 'DP'], palete: ['palete', 'paletes', 'PL'] };
const COD = { UN: 'un', UND: 'un', UNID: 'un', FD: 'fardo', FDO: 'fardo', FARDO: 'fardo', CX: 'caixa', CXA: 'caixa', CAIXA: 'caixa', PCT: 'pacote', PC: 'pacote', PT: 'pacote', PAC: 'pacote', PACOTE: 'pacote', SC: 'saco', SACO: 'saco', DP: 'display', DZ: 'caixa', PL: 'palete', PALETE: 'palete' };
export const embDoCodigo = c => COD[String(c || '').toUpperCase().trim()] || null;
// sem embalagem informada: bebida costuma vir em fardo, o resto em caixa
export const embPadrao = nome => (/\blata\b|\bpet\b|garraf|long ?neck|refri|cerveja|[áa]gua (mineral|de coco|com g[áa]s|sem g[áa]s)|^[áa]gua\b|\bsuco\b|energ[ée]tico|isot[ôo]nico|coca|guaran|pepsi|fanta|sprite|\bch[áa]\b/i.test(nome || '') ? 'fardo' : 'caixa');
// fator de compra de um item de NF-e: { fator, tipo, de }
// 1) qTrib/qCom da nota (ex.: 2 CX = 24 UN → 12); 2) número no código da unidade (CX010 → 10, FD12 → 12);
// 3) quantidade na descrição quando a unidade não é UN ("C/12", "12X350ML"). tipo vem do código da unidade.
const UNIT = /^(U|UN|UND|UNID|UNIDADE|UNI|KG|KGS|G|GR|L|LT|ML|M|MT|M2|M3|PAR|PR)$/;
export function fatorDaNota(it) {
  const u = String(it?.uCom || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), letras = u.replace(/\d+/g, ''), dig = +((u.match(/\d+/) || [0])[0]);
  const emb = !!letras && !UNIT.test(letras);
  let f = Math.round(+it?.fator || 1), de = f > 1 ? 'nota' : '';
  if (f <= 1 && emb && dig > 1 && dig <= 1000) { f = dig; de = 'unidade'; }
  if (f <= 1 && emb) {
    const d = String(it?.desc || '').toUpperCase(), m = d.match(/\bC\s?\/\s?(\d{1,3})\b/) || d.match(/\b(\d{1,3})\s?X\s?\d+(?:[.,]\d+)?\s?(?:ML|L|LT|G|GR|KG)\b/);
    if (m && +m[1] > 1 && +m[1] <= 500) { f = +m[1]; de = 'descricao'; }
  }
  const t = COD[letras] || (emb ? 'caixa' : null);
  return { fator: f > 1 ? f : 1, tipo: f > 1 ? (t && t !== 'un' ? t : null) : null, de };
}
export const raizCnpj = c => String(c || '').replace(/\D/g, '').slice(0, 8);
export const embNome = (t, n) => { const e = EMB[t] || EMB.caixa; return n === 1 ? e[0] : e[1]; };
export const DIAS_SEM = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const isoDow = d => ((d.getDay() + 6) % 7) + 1;
const meioDia = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
const somar = (d, k) => new Date(meioDia(d).getTime() + k * DIA);
export const diasEntre = (a, b) => Math.round((meioDia(b) - meioDia(a)) / DIA);

const limpaDias = v => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(x => x >= 1 && x <= 7))].sort((a, b) => a - b);
const inteiro = (v, min, max, pad) => { const x = Math.round(+v); return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : pad; };

// lê a agenda salva sem confiar no formato (dado vem do banco)
export function lerAgenda(intel) {
  const g = (intel && intel.logistica) || {};
  const cg = g.compra_geral || {};
  const forn = (Array.isArray(g.fornecedores) ? g.fornecedores : []).filter(f => f && f.id).map(f => ({
    id: String(f.id), nome: String(f.nome || '').slice(0, 80), fornecedor_id: f.fornecedor_id || null,
    modo: f.modo === 'retirada' ? 'retirada' : 'entrega',
    regra: ['dia', 'apos', 'ate', 'data'].includes(f.regra) ? f.regra : 'apos', dias_entrega: limpaDias(f.dias_entrega),
    dias: limpaDias(f.dias), prazo: inteiro(f.prazo, 0, 30, 1), minimo: Math.max(0, Math.round(+f.minimo || 0)), zap: String(f.zap || '').replace(/\D/g, '').slice(0, 15),
    end: String(f.end || '').slice(0, 200),
  }));
  const dataOk = v => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);
  const pedidos = (Array.isArray(g.pedidos) ? g.pedidos : []).filter(x => x && x.id && dataOk(x.feito)).map(x => ({
    id: String(x.id), agenda: String(x.agenda || ''), nome: String(x.nome || '').slice(0, 80), feito: x.feito, chega: dataOk(x.chega) || x.feito,
    itens: (Array.isArray(x.itens) ? x.itens : []).filter(i => Array.isArray(i) && i[0] && +i[1] > 0).map(i => [String(i[0]), Math.round(+i[1])]),
    valor: Math.max(0, Math.round(+x.valor || 0)), recebido: dataOk(x.recebido),
  }));
  const prod_forn = {};
  for (const [pid, m] of Object.entries(g.prod_forn || {})) {
    if (!m || typeof m !== 'object') continue;
    const o = {}; for (const [fid, v] of Object.entries(m)) o[fid] = { p: Math.max(0, Math.round(+v?.p || 0)), d: dataOk(v?.d) };
    prod_forn[pid] = o;
  }
  const escolha = {}; for (const [pid, fid] of Object.entries(g.escolha || {})) if (typeof fid === 'string' && fid) escolha[pid] = fid;
  const emb = {}; for (const [pid, t] of Object.entries(g.emb || {})) if (EMB[t]) emb[pid] = t;
  const emb_ok = {}; for (const [pid, v] of Object.entries(g.emb_ok || {})) if (v) emb_ok[pid] = true;
  const regra_pf = {};
  for (const [pid, m] of Object.entries(g.regra_pf || {})) {
    if (!m || typeof m !== 'object') continue; const o = {};
    for (const [fid, v] of Object.entries(m)) o[fid] = { tipo: EMB[v?.tipo] ? v.tipo : null, fator: Math.max(0, Math.min(10000, Math.round(+v?.fator || 0))), min: Math.max(0, Math.min(10000, Math.round(+v?.min || 0))) };
    regra_pf[pid] = o;
  }
  const fora_compra = {}; for (const [pid, v] of Object.entries(g.fora_compra || {})) if (v) fora_compra[pid] = dataOk(v) || '2026-01-01';
  const forn_inativo = {}; for (const [k, v] of Object.entries(g.forn_inativo || {})) if (/^\d{8}$/.test(k) && v) forn_inativo[k] = { nome: String(v.nome || '').slice(0, 120), desde: dataOk(v.desde) || '2026-01-01' };
  const sem_rota = {}; for (const [id, v] of Object.entries(g.sem_rota || {})) if (v) sem_rota[id] = true;
  const forn_end = {};
  for (const [k, v] of Object.entries(g.forn_end || {})) if (typeof v === 'string' && v.trim()) forn_end[k] = v.trim().slice(0, 200);
  const lojas = {};
  for (const [id, v] of Object.entries(g.lojas || {})) { const d = limpaDias(v && v.dias); if (d.length) lojas[id] = { dias: d }; }
  const pontos = {};
  for (const [id, v] of Object.entries(g.pontos || {})) { const la = +v?.lat, ln = +v?.lng; if (Math.abs(la) <= 90 && Math.abs(ln) <= 180 && (la || ln)) pontos[id] = { lat: la, lng: ln }; }
  const r = g.rota || {};
  return {
    compra_geral: { dias: limpaDias(cg.dias), prazo: inteiro(cg.prazo, 0, 30, 2) },
    fornecedores: forn, lojas, pontos, pedidos, forn_end, prod_forn, escolha, emb, emb_ok, regra_pf, fora_compra, sem_rota, forn_inativo,
    rota: { saida: /^\d{2}:\d{2}$/.test(r.saida || '') ? r.saida : '09:00', parada: inteiro(r.parada, 0, 120, 12) },
  };
}

export const temAgendaCompra = ag => !!ag && (ag.compra_geral.dias.length > 0 || ag.fornecedores.some(f => f.dias.length));
export const temAgendaLojas = ag => !!ag && Object.keys(ag.lojas).length > 0;

// primeiro dia (a partir de "desde", incluído) que cai num dos dias da semana marcados
export function proximo(dias, desde) {
  if (!dias || !dias.length) return null;
  for (let k = 0; k < 14; k++) { const d = somar(desde, k); if (dias.includes(isoDow(d))) return d; }
  return null;
}

// pedido de agora (P1) e o seguinte (P2), com as entregas. A compra de agora precisa durar até chegar a próxima (A2).
// quando chega (ou é retirado) um pedido feito no dia "ped", pela regra do fornecedor
export function chegada(row, ped, dataCerta) {
  // dia certo da semana: o primeiro dia de entrega depois de "prazo" dias do pedido (prazo 0 = pode ser no mesmo dia)
  if (row && row.regra === 'dia' && row.dias_entrega && row.dias_entrega.length) return proximo(row.dias_entrega, somar(ped, row.prazo || 0));
  if (row && row.regra === 'data' && dataCerta) return meioDia(dataCerta);
  return somar(ped, (row && row.prazo) || 0);
}
// "desde": a partir de quando procurar o pedido de agora (amanhã, se o pedido de hoje já foi feito)
export function janelaCompra(row, hoje, desde = hoje) {
  if (!row || !row.dias.length) return null;
  const p1 = proximo(row.dias, desde), p2 = proximo(row.dias, somar(p1, 1));
  const a1 = chegada(row, p1), a2 = chegada(row, p2);
  return { p1, p2, a1, a2, ateP1: diasEntre(hoje, p1), ateA1: diasEntre(hoje, a1), ateA2: diasEntre(hoje, a2) };
}

// próxima passada do carro na loja (V1) e a seguinte (V2): o que se leva agora precisa durar até V2
export function janelaLoja(ag, lojaId, hoje) {
  const d = ag && ag.lojas[lojaId] && ag.lojas[lojaId].dias;
  if (!d || !d.length) return null;
  const v1 = proximo(d, hoje), v2 = proximo(d, somar(v1, 1));
  return { v1, v2, ateV1: diasEntre(hoje, v1), ateV2: diasEntre(hoje, v2) };
}

export const isoDe = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dataDe = iso => new Date(iso + 'T12:00:00');
// pedidos ainda não recebidos: o que está a caminho de cada produto e se o pedido de hoje daquela agenda já foi feito
export function aCaminho(ag, hoje) {
  const porProd = new Map(), feitoHoje = new Set(), h = isoDe(hoje);
  for (const p of (ag && ag.pedidos) || []) {
    if (p.feito === h) feitoHoje.add(p.agenda);
    if (p.recebido || p.recebidoNota) continue;
    for (const [pid, q] of p.itens) porProd.set(pid, (porProd.get(pid) || 0) + q);
  }
  return { porProd, feitoHoje };
}

// pedido recebido pela nota: nota de entrada do mesmo fornecedor (CNPJ) lançada no dia do pedido ou depois
export function conciliarPedidos(ag, notas, fornecedores) {
  if (!ag) return;
  const cnpjDe = new Map((fornecedores || []).map(f => [f.id, String(f.cnpj || '').replace(/\D/g, '')]));
  for (const p of ag.pedidos) {
    if (p.recebido) continue;
    const row = ag.fornecedores.find(f => f.id === p.agenda), c = row && cnpjDe.get(row.fornecedor_id);
    if (!c) continue;
    const n = (notas || []).filter(x => String(x.fornecedor_cnpj || '').replace(/\D/g, '') === c && (x.lancada_em || x.emissao || '').slice(0, 10) >= p.feito)
      .sort((a, b) => String(a.lancada_em || a.emissao).localeCompare(String(b.lancada_em || b.emissao)))[0];
    if (n) p.recebidoNota = { dia: String(n.lancada_em || n.emissao).slice(0, 10), numero: n.numero || '' };
  }
}
// situação de um pedido em aberto: 'ok' (no prazo), 'hoje' (chega hoje), 'atrasado'
export function situacaoPedido(p, hoje) {
  if (p.recebido || p.recebidoNota) return 'recebido';
  const k = diasEntre(hoje, dataDe(p.chega));
  return k < 0 ? 'atrasado' : k === 0 ? 'hoje' : 'ok';
}

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\b(ltda|me|eireli|epp|sa|s\/a|comercio|com|distribuidora|dist|de|da|do|e)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
// agenda que vale para o produto: a do fornecedor (pelo cadastro ou pelo nome da última nota) ou a compra geral
export function agendaDoProduto(ag, p, fornecedorNota) {
  if (!ag) return null;
  const comDias = ag.fornecedores.filter(f => f.dias.length);
  // 1º o fornecedor escolhido na lista por fornecedor, 2º o do cadastro do produto, 3º o nome da última nota
  const esc = p && ag.escolha && ag.escolha[p.id];
  let f = esc ? comDias.find(x => x.fornecedor_id === esc) : null;
  if (!f && p && p.fornecedor_id) f = comDias.find(x => x.fornecedor_id && x.fornecedor_id === p.fornecedor_id);
  if (!f && fornecedorNota) {
    const a = norm(fornecedorNota);
    if (a) f = comDias.find(x => { const b = norm(x.nome); return b && b.length >= 3 && (a === b || a.includes(b) || b.includes(a)); });
  }
  if (f) return f;
  return ag.compra_geral.dias.length ? { id: 'geral', nome: 'Compra geral', modo: 'entrega', dias: ag.compra_geral.dias, prazo: ag.compra_geral.prazo, minimo: 0, zap: '' } : null;
}

// "hoje", "amanhã" ou "qui 04/12"
export function diaTxt(d, hoje) {
  if (!d) return '—';
  const k = diasEntre(hoje, d);
  if (k === 0) return 'hoje';
  if (k === 1) return 'amanhã';
  return `${DIAS_SEM[isoDow(d) - 1].toLowerCase()} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// grava a agenda: lê o que está no banco agora, aplica a mudança e salva (não apaga o que outra tela gravou em inteligencia)
export async function salvarLogistica(C, mudar) {
  const { sb, S } = C;
  const { data: atual, error: e1 } = await sb.from('empresas').select('inteligencia').eq('id', S.emp.id).maybeSingle();
  if (e1) throw new Error(e1.message);
  const intel = atual?.inteligencia || {};
  const log = mudar(JSON.parse(JSON.stringify(intel.logistica || {}))) || {};
  // pedidos: guarda só os dos últimos 120 dias
  if (Array.isArray(log.pedidos)) { const lim = isoDe(new Date(Date.now() - 120 * DIA)); log.pedidos = log.pedidos.filter(p => p.feito >= lim).slice(-300); }
  const r = await sb.from('empresas').update({ inteligencia: { ...intel, logistica: log } }).eq('id', S.emp.id).select('id');
  if (r.error || !r.data?.length) throw new Error(r.error?.message || 'sem permissão (só dono(a) ou gerente)');
  return lerAgenda({ logistica: log });
}
export const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).slice(0, 18);

// ---------------- "Preencher com a Inteligência" ----------------
// Tudo aqui é sugestão: a tela mostra, o dono confere e só então salva.
const dataLocal = v => { if (!v) return null; const d = new Date(v); return Number.isNaN(+d) ? null : meioDia(d); };
const mediana = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
// dias da semana que aparecem em pelo menos `corte` das datas (ou o mais comum, se nenhum passar)
function diasFrequentes(datas, corte = 0.2) {
  const n = new Array(8).fill(0); for (const d of datas) n[isoDow(d)]++;
  const tot = datas.length; if (!tot) return [];
  let dias = n.map((c, i) => [i, c]).filter(([i, c]) => i && c / tot >= corte).map(([i]) => i);
  if (!dias.length) dias = [n.indexOf(Math.max(...n.slice(1)))];
  return dias.sort((a, b) => a - b);
}
// agenda de cada fornecedor pelas notas de compra: emissão ≈ dia do pedido, lançamento no CD ≈ chegada
// notas: [{ fornecedor_cnpj, emissao, lancada_em }]; fornecedores: [{ id, cnpj, nome_fantasia, razao_social, telefone, pedido_minimo }]
export function sugerirAgendaFornecedores(notas, fornecedores, hoje = new Date()) {
  const lim = somar(hoje, -180), so = s => String(s || '').replace(/\D/g, '');
  const por = new Map();
  for (const x of notas || []) {
    const c = so(x.fornecedor_cnpj), e = dataLocal(x.emissao); if (!c || !e || e < lim) continue;
    const g = por.get(c) || []; g.push({ e, l: dataLocal(x.lancada_em) }); por.set(c, g);
  }
  const out = [];
  for (const f of fornecedores || []) {
    const g = por.get(so(f.cnpj)); if (!g || !g.length) continue;
    const emis = g.map(x => x.e), cheg = g.filter(x => x.l && x.l >= x.e).map(x => x.l);
    const prazos = g.filter(x => x.l && x.l >= x.e).map(x => Math.min(30, diasEntre(x.e, x.l)));
    const dias = diasFrequentes(emis);
    const dEnt = cheg.length >= 3 ? diasFrequentes(cheg, 0.25) : [];
    // chegada sempre nos mesmos 1 ou 2 dias da semana: regra "dia certo"; senão, X dias após o pedido
    const pz = mediana(prazos), fixo = pz > 0 && dEnt.length && dEnt.length <= 2 && cheg.filter(d => dEnt.includes(isoDow(d))).length / cheg.length >= 0.8;
    const t = so(f.telefone);
    out.push({
      fornecedor_id: f.id, nome: String(f.nome_fantasia || f.razao_social || 'Fornecedor').slice(0, 80), notas: g.length,
      dias, regra: fixo ? 'dia' : 'apos', dias_entrega: fixo ? dEnt : [], prazo: Math.max(0, pz ?? 1), pouco: g.length < 3,
      minimo: Math.max(0, Math.round(+f.pedido_minimo || 0)), zap: t.length >= 10 && /^\d{2}9/.test(t) ? t : '',
      base: `${g.length} ${g.length === 1 ? 'nota' : 'notas'} em 6 meses${prazos.length ? (pz === 0 ? '' : `, chegada em ${pz} ${pz === 1 ? 'dia' : 'dias'} (mediana)`) : ', sem data de chegada no CD'}${g.length < 3 ? '. Pouco histórico: confira' : ''}`,
    });
  }
  return out.sort((a, b) => b.notas - a.notas);
}
// dias de abastecimento de cada loja pelas transferências do CD que já entraram nela
// movs: [{ local_id, criado_em }] (tipo transferencia_entrada)
export function sugerirDiasLojas(movs, hoje = new Date()) {
  const lim = somar(hoje, -60), por = new Map();
  for (const m of movs || []) { const d = dataLocal(m.criado_em); if (!d || d < lim) continue; const s = por.get(m.local_id) || new Map(); s.set(isoDe(d), d); por.set(m.local_id, s); }
  const out = {};
  for (const [id, s] of por) { const datas = [...s.values()]; if (datas.length >= 2) out[id] = { dias: diasFrequentes(datas, 0.2), visitas: datas.length }; }
  return out;
}
// embalagem de cada produto pelas notas: o fator mais recente maior que 1 (e por fornecedor)
// itens: [{ produto_id, fator, quantidade, notas_entrada: { fornecedor_cnpj, emissao } }], ordenados do mais novo
export function sugerirEmbalagens(itens, porCnpj) {
  const prod = {}, pf = {};
  for (const x of itens || []) {
    const fat = Math.round(+x.fator || 0); if (!x.produto_id || fat <= 1) continue;
    if (!prod[x.produto_id]) prod[x.produto_id] = { fator: fat, d: String(x.notas_entrada?.emissao || '').slice(0, 10), ...(x.tipo ? { tipo: x.tipo } : {}) };
    const fid = porCnpj && porCnpj.get(String(x.notas_entrada?.fornecedor_cnpj || '').replace(/\D/g, ''));
    // quantidade vem em unidades: o mínimo do fornecedor é contado em embalagens
    const q = Math.max(1, Math.round(x.emb_qtd != null ? +x.emb_qtd : (+x.quantidade || fat) / fat));
    if (fid) { const m = pf[x.produto_id] || (pf[x.produto_id] = {}); if (!m[fid]) m[fid] = { fator: fat, min: q }; else m[fid].min = Math.min(m[fid].min, q); }
  }
  return { prod, pf };
}
// quantidade a pedir num fornecedor, respeitando a embalagem e o mínimo dele (em embalagens)
export function qtdNoFornecedor(precisaUn, fatorProd, regra) {
  const fator = Math.max(1, Math.round(+(regra?.fator) || +fatorProd || 1)), min = Math.max(0, Math.round(+(regra?.min) || 0));
  const emb = Math.max(min, Math.ceil(Math.max(0, precisaUn) / fator));
  return { fator, emb, qtd: emb * fator, subiu: min > 0 && emb === min && Math.ceil(precisaUn / fator) < min };
}
