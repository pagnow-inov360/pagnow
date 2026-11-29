// Comando da operação: transforma a análise da Inteligência em ordens do dia, metas por loja,
// vigilância (caixas e ocorrências) e respostas a perguntas escritas.
// Só regras e contas, sem IA externa: cada resposta diz de onde veio o número.

const DIA = 864e5;
const n = v => (v == null || v === '' ? 0 : +v);
const nf = (v, c = 0) => (+v || 0).toLocaleString('pt-BR', { maximumFractionDigits: c, minimumFractionDigits: 0 });
// Fortaleza não tem horário de verão: UTC−3 o ano todo
const TZ = 3 * 36e5;
export const diaDe = t => new Date(new Date(t).getTime() - TZ).toISOString().slice(0, 10);
export const horaAgora = () => { const d = new Date(Date.now() - TZ); return d.getUTCHours() + d.getUTCMinutes() / 60; };
const somaDia = (iso, k) => new Date(new Date(iso + 'T12:00:00Z').getTime() + k * DIA).toISOString().slice(0, 10);
const dow = iso => new Date(iso + 'T12:00:00Z').getUTCDay();
const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const dataBr = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';

// quanto do dia de venda já passou, pela hora (mercadinho de condomínio: pouco de manhã, pico no fim da tarde e à noite)
const CURVA = [0, 0, 0, 0, 0, 0, 1, 2.5, 3.5, 4, 4, 4.5, 5.5, 5, 4.5, 5, 6, 8, 10, 11, 10, 8, 5, 2.5];
function fracaoDoDia(h, curva = CURVA) {
  const tot = curva.reduce((a, b) => a + b, 0);
  let s = 0;
  for (let k = 0; k < 24; k++) { if (h >= k + 1) s += curva[k]; else if (h > k) s += curva[k] * (h - k); }
  return tot ? s / tot : 0;
}

// ---------------- vendas por dia (histórico + PagNow) ----------------
// diario: Map loja -> Map dia -> { v: centavos, t: tickets, pdv: bool }
export function montarDiario(hist, pdv) {
  const d = new Map();
  const pega = (l, dia) => { const m = d.get(l) ?? d.set(l, new Map()).get(l); return m.get(dia) ?? m.set(dia, { v: 0, t: 0, h: 0, p: 0 }).get(dia); };
  for (const r of hist || []) pega(r.local_id, r.dia).h += n(r.valor);
  for (const r of pdv || []) { const x = pega(r.local_id, diaDe(r.finalizada_em)); x.p += n(r.total); x.t++; }
  // no mesmo dia vale o maior dos dois (a loja que começou a usar o PagNow no meio do dia ainda tinha venda no outro sistema)
  for (const m of d.values()) for (const x of m.values()) x.v = Math.max(x.h, x.p);
  return d;
}

// curva de horas real, quando o PagNow já tem venda suficiente
function curvaReal(pdv) {
  if (!pdv || pdv.length < 150) return null;
  const c = Array(24).fill(0);
  for (const r of pdv) { const h = new Date(new Date(r.finalizada_em).getTime() - TZ).getUTCHours(); c[h] += n(r.total); }
  return c;
}

// ---------------- metas do dia ----------------
// Meta = média do mesmo dia da semana nas últimas 4 semanas com venda. "Esperado agora" segue a curva de horas.
export function metas(A, X) {
  const hoje = X.hoje, h = horaAgora(), curva = curvaReal(X.pdv) || CURVA, frac = fracaoDoDia(h, curva);
  const out = [];
  for (const l of A.lojas) {
    const m = X.diario.get(l.id) || new Map();
    const mesmos = [1, 2, 3, 4].map(k => m.get(somaDia(hoje, -7 * k))?.v || 0).filter(v => v > 0);
    const ult7 = [0, 1, 2, 3, 4, 5, 6].map(k => m.get(somaDia(hoje, -k))?.v || 0);
    const meta = mesmos.length ? Math.round(mesmos.reduce((a, b) => a + b, 0) / mesmos.length) : 0;
    const hj = m.get(hoje)?.v || 0, ontem = m.get(somaDia(hoje, -1))?.v || 0;
    const metaOntem = (() => { const a = [1, 2, 3, 4].map(k => m.get(somaDia(hoje, -1 - 7 * k))?.v || 0).filter(v => v > 0); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; })();
    // a loja só é "acompanhada ao vivo" se vendeu pelo PagNow nos últimos 7 dias
    const aoVivo = [0, 1, 2, 3, 4, 5, 6, 7].some(k => (m.get(somaDia(hoje, -k))?.p || 0) > 0);
    const esperado = Math.round(meta * frac);
    const proj = frac > 0.15 ? Math.round(hj / frac) : null;
    let st = 'sem';
    if (aoVivo && meta) st = frac < 0.12 ? 'cedo' : hj >= esperado * 0.9 ? 'ok' : hj >= esperado * 0.6 ? 'abaixo' : 'muito';
    else if (aoVivo) st = 'novo';
    const sem7 = ult7.reduce((a, b) => a + b, 0), semAnt = [7, 8, 9, 10, 11, 12, 13].reduce((s, k) => s + (m.get(somaDia(hoje, -k))?.v || 0), 0);
    out.push({ loja: l, meta, hoje: hj, esperado, proj, frac, st, aoVivo, ontem, metaOntem, sem7, semAnt, base: mesmos.length, ultimo: [...m.keys()].sort().pop() || null });
  }
  return { lojas: out, frac, hora: h, curvaReal: curva !== CURVA, dia: SEM[dow(hoje)] };
}

// ---------------- vigilância: caixas e ocorrências ----------------
const ROT_EV = { venda_cancelada: 'compras canceladas', item_removido: 'itens tirados do carrinho', pagamento_negado: 'pagamentos recusados' };
export function vigilancia(A, X) {
  const agora = Date.now(), lojaN = id => A.lojas.find(l => l.id === id)?.nome || 'Loja';
  const caixas = (X.disp || []).filter(d => A.lojas.some(l => l.id === d.local_id)).map(d => {
    const min = d.ultimo_sinal ? (agora - new Date(d.ultimo_sinal)) / 6e4 : Infinity;
    return { ...d, loja: lojaN(d.local_id), min, st: min < 3 ? 'on' : min < 90 ? 'oscila' : min < 1440 ? 'off' : 'velho' };
  });
  const abertas = (X.cont || []).filter(c => !c.fim);
  const ev = X.ev || [], hoje = X.hoje, d7 = somaDia(hoje, -6), d30 = somaDia(hoje, -29);
  const vendasLoja = l => { const m = X.diario.get(l) || new Map(); let t = 0; for (const [dia, x] of m) if (dia >= d30) t += x.t; return t; };
  const porLoja = [];
  for (const l of A.lojas) {
    const e = ev.filter(x => x.local_id === l.id);
    if (!e.length) continue;
    const conta = (filtro) => { const o = { venda_cancelada: 0, item_removido: 0, pagamento_negado: 0 }; e.filter(filtro).forEach(x => { if (x.tipo in o) o[x.tipo]++; }); return o; };
    const hj = conta(x => diaDe(x.ocorrido_em) === hoje), s7 = conta(x => diaDe(x.ocorrido_em) >= d7), s30 = conta(x => diaDe(x.ocorrido_em) >= d30);
    const tot = o => o.venda_cancelada + o.item_removido + o.pagamento_negado;
    const vendas = vendasLoja(l.id);
    // fora do normal: hoje mais que o dobro da média diária dos 30 dias e pelo menos 3 ocorrências
    const mediaDia = tot(s30) / 30, fora = tot(hj) >= 3 && tot(hj) > 2 * mediaDia;
    const taxa = vendas ? s30.venda_cancelada / (vendas + s30.venda_cancelada) : null;
    porLoja.push({ loja: l, hoje: hj, s7, s30, totHoje: tot(hj), tot7: tot(s7), tot30: tot(s30), fora, taxaCancel: taxa, vendas30: vendas });
  }
  porLoja.sort((a, b) => (b.fora - a.fora) || (b.tot7 - a.tot7));
  return { caixas, abertas, porLoja, ROT_EV };
}

// ---------------- plano do dia: ordens para cada área ----------------
// Cada ordem tem um id estável no dia, para marcar como feita. "ir" diz onde resolver.
export const AREAS = { loja: 'Lojas', abs: 'Abastecimento', compra: 'Compras', cx: 'Caixas e segurança', fin: 'Financeiro', cad: 'Cadastro e preços' };
export function plano(A, X, M, V, brl, bonito) {
  const T = [], add = o => T.push(o), R = A.resumo;
  // caixas parados agora: a loja não vende
  for (const c of V.caixas.filter(c => c.st === 'off')) add({ id: 'cx:' + c.id, area: 'cx', nivel: 'bad', quem: 'Responsável da loja', titulo: `Religar o caixa "${c.nome}" da ${c.loja}`, texto: `Sem sinal há ${c.min < 60 ? Math.round(c.min) + ' min' : Math.round(c.min / 60) + ' h'}. Confira se o tablet está ligado, carregando e com internet.`, ir: { tela: 'cx' } });
  if (V.abertas.length) add({ id: 'cont:' + V.abertas.map(c => c.id).join(','), area: 'cx', nivel: 'warn', quem: 'Responsável da loja', titulo: `${V.abertas.length === 1 ? 'Uma loja vendendo' : V.abertas.length + ' lojas vendendo'} pelo app do cliente (caixa sem internet)`, texto: 'A venda continua por Pix no celular do cliente. Resolva a internet do tablet para voltar ao normal.', ir: { tela: 'cx' } });
  for (const s of V.porLoja.filter(s => s.fora)) add({ id: 'seg:' + s.loja.id, area: 'cx', nivel: 'bad', quem: 'Dono', titulo: `Ocorrências fora do normal hoje na ${s.loja.nome}`, texto: `${s.totHoje} hoje (${[['venda_cancelada', s.hoje.venda_cancelada], ['item_removido', s.hoje.item_removido], ['pagamento_negado', s.hoje.pagamento_negado]].filter(x => x[1]).map(x => x[1] + ' ' + V.ROT_EV[x[0]]).join(', ')}). Assista às gravações.`, ir: { tela: 'vid' } });
  // faltas e "parou de vender": conferir prateleira, por loja
  const porLoja = new Map();
  for (const x of [...A.falta, ...A.sumiram]) (porLoja.get(x.loja.id) ?? porLoja.set(x.loja.id, []).get(x.loja.id)).push(x);
  for (const [lid, L] of porLoja) {
    const loja = L[0].loja, ess = L.filter(x => x.essencial).length, perda = L.reduce((s, x) => s + (x.status === 'sumiu' ? x.rPrev : x.r) * x.preco, 0);
    const nomes = L.sort((a, b) => !!b.essencial - !!a.essencial).slice(0, 3).map(x => bonito(x.p.nome)).join(', ');
    add({ id: 'falta:' + lid, area: 'loja', nivel: 'bad', quem: 'Responsável da loja', titulo: `Conferir prateleira da ${loja.nome}: ${L.length} ${L.length === 1 ? 'produto' : 'produtos'} em falta`, texto: `${nomes}${L.length > 3 ? '…' : ''}${ess ? ` (${ess} "não pode faltar")` : ''}. Deixa de vender ~${brl(Math.round(perda))} por dia.`, ir: { aba: 'loja', loja: lid }, valor: perda });
  }
  // abastecimento por loja
  for (const l of A.lojas) {
    const L = A.itensLoja.filter(x => x.loja.id === l.id && x.levar > 0 && x.status !== 'parado');
    if (!L.length) continue;
    const urg = L.filter(x => x.status === 'falta' || x.status === 'sumiu' || (x.status === 'acaba' && x.dias <= 1)).length;
    if (!urg && L.length < 5) continue;
    add({ id: 'abs:' + l.id, area: 'abs', nivel: urg ? 'warn' : 'info', quem: 'CD', titulo: `Separar e levar ${L.length} produtos para a ${l.nome}`, texto: `${nf(L.reduce((s, x) => s + x.levar, 0))} unidades${urg ? `, ${urg} urgentes` : ''}. A lista já está pronta para imprimir.`, ir: { aba: 'abs', loja: l.id } });
  }
  // compras
  if (A.compra.length) {
    const urg = A.compra.filter(x => x.urgente);
    add({ id: 'compra', area: 'compra', nivel: urg.length ? 'warn' : 'info', quem: 'Compras', titulo: `Fazer o pedido de compra: ${brl(Math.round(R.compraValor))}`, texto: `${A.compra.length} produtos${urg.length ? `, ${urg.length} urgentes (o CD não aguenta o prazo do fornecedor)` : ''}. Já em caixas fechadas.`, ir: { aba: 'compra' } });
  }
  if (X.notas) add({ id: 'nfe', area: 'compra', nivel: 'warn', quem: 'CD', titulo: `Dar entrada em ${X.notas} ${X.notas === 1 ? 'nota de compra' : 'notas de compra'}`, texto: 'Sem a entrada, o estoque do CD e o custo dos produtos ficam desatualizados e a compra sugerida erra.', ir: { tela: 'nf' } });
  // financeiro
  const cp = X.contas;
  if (cp?.vencidas) add({ id: 'cp-venc', area: 'fin', nivel: 'bad', quem: 'Financeiro', titulo: `Pagar ${cp.vencidas} ${cp.vencidas === 1 ? 'conta vencida' : 'contas vencidas'}`, texto: `${brl(cp.vencidasValor)} em atraso. Juros e multa correm todo dia.`, ir: { tela: 'cp' } });
  if (cp?.hoje) add({ id: 'cp-hoje', area: 'fin', nivel: 'warn', quem: 'Financeiro', titulo: `Pagar ${cp.hoje} ${cp.hoje === 1 ? 'conta que vence' : 'contas que vencem'} hoje`, texto: `${brl(cp.proximasValor)} até os próximos 3 dias.`, ir: { tela: 'cp' } });
  if (!X.taxasSalvas) add({ id: 'taxas', area: 'fin', nivel: 'info', quem: 'Dono', titulo: 'Conferir as taxas de cartão e Pix', texto: 'A margem está usando a taxa padrão. Com a taxa do seu plano no Mercado Pago o lucro fica exato.', ir: { tela: 'fin' } });
  // metas: loja ao vivo muito abaixo do esperado
  for (const m of M.lojas.filter(m => m.st === 'muito')) add({ id: 'meta:' + m.loja.id, area: 'loja', nivel: 'warn', quem: 'Dono', titulo: `${m.loja.nome} vendendo bem abaixo do normal para ${M.dia}`, texto: `${brl(m.hoje)} até agora; o normal a esta hora é ${brl(m.esperado)}. Veja se o caixa está funcionando e se falta produto de giro.`, ir: { aba: 'meta' } });
  // preço e cadastro
  if (A.abaixoCusto.length) add({ id: 'abaixo', area: 'cad', nivel: 'bad', quem: 'Dono', titulo: `Corrigir preço ou custo de ${new Set(A.abaixoCusto.map(x => x.p.id)).size} ${new Set(A.abaixoCusto.map(x => x.p.id)).size === 1 ? 'produto vendido' : 'produtos vendidos'} abaixo do custo`, texto: [...new Map(A.abaixoCusto.map(x => [x.p.id, x.p])).values()].slice(0, 3).map(p => bonito(p.nome)).join(', ') + (new Set(A.abaixoCusto.map(x => x.p.id)).size > 3 ? '…' : '.') + ' Às vezes o custo cadastrado é do fardo e não da unidade.', ir: { aba: 'margem' } });
  if (A.custoSubiu.length) add({ id: 'custo', area: 'cad', nivel: 'warn', quem: 'Dono', titulo: `Rever preço de ${A.custoSubiu.length} ${A.custoSubiu.length === 1 ? 'produto que ficou' : 'produtos que ficaram'} mais caro na nota`, texto: A.custoSubiu.slice(0, 2).map(x => `${bonito(x.p.nome)} +${nf(x.alta * 100)}%`).join(', ') + '. O preço pode ter sido feito com o custo antigo.', ir: { aba: 'margem' } });
  const sub = A.ajustes.filter(x => x.ajuste.tipo === 'subir' || x.ajuste.tipo === 'definir');
  if (sub.length >= 3) add({ id: 'minmax', area: 'cad', nivel: 'info', quem: 'Dono', titulo: `Aplicar ${sub.length} ajustes de mínimo e máximo`, texto: 'Produtos que faltam antes do próximo abastecimento ou vendem sem padrão definido.', ir: { aba: 'minmax' } });
  if (R.parado > 0 && R.paradoItens >= 3) add({ id: 'parado', area: 'cad', nivel: 'info', quem: 'Dono', titulo: `Fazer promoção ou trocar de loja: ${brl(Math.round(R.parado))} parados`, texto: `${R.paradoItens} itens sem venda há ${A.cfg.parado_dias}+ dias.`, ir: { aba: 'parado' } });
  const ord = { bad: 0, warn: 1, info: 2 };
  T.sort((a, b) => (ord[a.nivel] - ord[b.nivel]) || ((b.valor || 0) - (a.valor || 0)));
  return T;
}

// ---------------- perguntas em texto livre ----------------
const sa = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const PARADAS = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'na', 'no', 'nas', 'nos', 'em', 'e', 'que', 'qual', 'quais', 'quanto', 'quantos', 'quantas', 'como', 'esta', 'tem', 'para', 'pra', 'loja', 'lojas', 'um', 'uma', 'me', 'mostra', 'mostre', 'diz', 'ver', 'hoje', 'ontem', 'semana', 'mes', 'vendeu', 'vende', 'vendas', 'venda', 'acaba', 'quando', 'falta', 'faltando', 'margem', 'lucro', 'preco', 'custo', 'comprar', 'compra', 'levar', 'repor', 'produto', 'produtos', 'beep', 'rede', 'mais', 'menos', 'melhor', 'pior', 'esse', 'essa', 'tudo', 'todos', 'ta', 'estao', 'sao', 'foi', 'vai', 'dura', 'estoque', 'cd', 'parado', 'parados', 'meta', 'metas', 'caixa', 'caixas', 'com', 'sem', 'ou', 'por', 'pelo', 'pela', 'algum', 'alguma', 'alguns', 'algumas', 'abaixo', 'acima', 'menor', 'maior', 'vendendo', 'vendido', 'vendidos', 'existe', 'existem', 'ainda', 'agora', 'outro', 'outros', 'quero', 'saber', 'voce', 'favor', 'sobre', 'isso', 'isto', 'aqui', 'onde', 'qualquer', 'cada', 'muito', 'pouco', 'valor', 'total', 'dia', 'dias', 'item', 'itens', 'unidade', 'unidades', 'quantidade', 'nosso', 'nossa', 'minha', 'meu', 'tambem', 'ate', 'entre', 'depois', 'antes', 'tiver', 'teve', 'tenho', 'temos', 'estoque', 'acabar', 'acabando', 'prejuizo', 'barato', 'caro', 'subiu']);
export const SUGESTOES = ['Quanto vendeu ontem?', 'O que falta na loja?', 'Quando acaba a coca?', 'O que comprar?', 'Qual loja vende mais?', 'Margem por loja', 'Cancelamentos da semana', 'Produtos parados'];

function acharLoja(q, lojas) {
  let best = null, bs = 0;
  for (const l of lojas) {
    const ws = sa(l.nome).split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !['condominio', 'club', 'loja', 'beep'].includes(w));
    const s = ws.filter(w => new RegExp('\\b' + w + '\\b').test(q)).length;
    if (s > bs) { bs = s; best = l; }
  }
  return best;
}
// tira da pergunta as palavras do nome da loja, para não confundir loja com produto
const semLoja = (q, l) => (l ? sa(l.nome).split(/[^a-z0-9]+/).filter(w => w.length >= 3).reduce((t, w) => t.replace(new RegExp('\\b' + w + '\\b', 'g'), ' '), q) : q);
function acharProduto(q, A) {
  const ws = q.split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !PARADAS.has(w));
  if (!ws.length) return null;
  const giro = new Map();
  for (const x of A.itensLoja) giro.set(x.p.id, (giro.get(x.p.id) || 0) + x.r);
  const vistos = new Map();
  for (const x of A.itensLoja) vistos.set(x.p.id, x.p);
  let best = null, bs = 0;
  for (const p of vistos.values()) {
    const nm = sa(p.nome);
    const s = ws.reduce((t, w) => t + (new RegExp('\\b' + w).test(nm) ? (w.length >= 5 ? 2 : 1) : 0), 0);
    const sc = s + Math.min(0.9, (giro.get(p.id) || 0) / 20);
    if (s > 0 && sc > bs) { bs = sc; best = p; }
  }
  return best;
}
function periodo(q, hoje) {
  if (/\bontem\b/.test(q)) return { de: somaDia(hoje, -1), ate: somaDia(hoje, -1), nome: 'ontem' };
  if (/anteontem/.test(q)) return { de: somaDia(hoje, -2), ate: somaDia(hoje, -2), nome: 'anteontem' };
  const nd = q.match(/(\d{1,3})\s*dias?/);
  if (nd) { const k = Math.min(90, +nd[1]); return { de: somaDia(hoje, -k + 1), ate: hoje, nome: `nos últimos ${k} dias` }; }
  if (/\bsemana\b/.test(q)) return { de: somaDia(hoje, -6), ate: hoje, nome: 'nos últimos 7 dias' };
  if (/\bmes\b|30 dias/.test(q)) return { de: somaDia(hoje, -29), ate: hoje, nome: 'nos últimos 30 dias' };
  if (/\bhoje\b/.test(q)) return { de: hoje, ate: hoje, nome: 'hoje' };
  return null;
}
const somaPer = (X, lojaId, per) => { let v = 0, t = 0; const m = X.diario.get(lojaId); if (!m) return { v, t }; for (const [d, x] of m) if (d >= per.de && d <= per.ate) { v += x.v; t += x.t; } return { v, t }; };

// devolve { titulo, linhas: [[rótulo, valor, nível?]], nota, ir }
export function responder(pergunta, A, X, M, V, brl, bonito) {
  const q = sa(pergunta).trim();
  if (!q) return null;
  const loja = acharLoja(q, A.lojas), per = periodo(q, X.hoje), qp = semLoja(q, loja);
  const L = loja ? [loja] : A.lojas, onde = loja ? `na ${loja.nome}` : 'na rede';
  const fonte = (l) => { const u = A.infoLoja.get(l.id); return u && u.lag >= 2 ? ` (dados até ${dataBr(u.ultima)})` : ''; };
  const ritmo = r => (r >= 1 ? nf(r, 1) + '/dia' : r > 0 ? nf(r * 7, 1) + '/semana' : 'sem venda');
  const quando = d => (d == null ? '—' : d === 0 ? 'hoje' : d === 1 ? 'amanhã' : d > 120 ? '+4 meses' : `em ${d} dias`);

  // ranking de lojas
  if (/(qual|que) loja|ranking|melhor loja|pior loja|lojas (que )?mais|vende mais/.test(q) && !acharProduto(qp, A)) {
    const p = per || { de: somaDia(X.hoje, -29), ate: X.hoje, nome: 'nos últimos 30 dias' };
    const r = A.lojas.map(l => ({ l, ...somaPer(X, l.id, p) })).sort((a, b) => b.v - a.v);
    return { titulo: `Vendas por loja ${p.nome}`, linhas: r.map((x, i) => [`${i + 1}. ${x.l.nome}${fonte(x.l)}`, brl(x.v)]), nota: 'Soma das vendas do PagNow com o histórico importado.', ir: { tela: 'fin' } };
  }
  // vendas / faturamento
  if (/vend(eu|eram|emos|a\b|as\b)|fatur|quanto (ja )?entrou|movimento/.test(q) && !/mais vend|acaba|margem/.test(q)) {
    const p = per || { de: X.hoje, ate: X.hoje, nome: 'hoje' };
    const r = L.map(l => ({ l, ...somaPer(X, l.id, p) })).filter(x => x.v || loja).sort((a, b) => b.v - a.v);
    const tot = r.reduce((s, x) => s + x.v, 0);
    const linhas = loja ? [[`${loja.nome}${fonte(loja)}`, brl(tot)]] : [...r.map(x => [`${x.l.nome}${fonte(x.l)}`, brl(x.v)]), ['Total', brl(tot), 'tot']];
    const semDados = loja ? [] : A.lojas.filter(l => !r.some(x => x.l.id === l.id));
    let nota = 'Soma das vendas do PagNow com o histórico importado.' + (semDados.length ? ` Sem venda registrada no período: ${semDados.map(l => l.nome + fonte(l)).join(', ')}.` : '');
    if (p.de === X.hoje) { const m = M.lojas.filter(m => L.includes(m.loja)), meta = m.reduce((s, x) => s + x.meta, 0), esp = m.reduce((s, x) => s + x.esperado, 0); if (meta) nota = `Meta de hoje (${M.dia}): ${brl(meta)}. O normal até esta hora seria ${brl(esp)}.` + (semDados.length ? ` Sem venda hoje no PagNow: ${semDados.map(l => l.nome).join(', ')}.` : ''); }
    return { titulo: `Vendas ${onde} ${p.nome}`, linhas: linhas.length ? linhas : [['Nenhuma venda registrada', '—']], nota, ir: { tela: 'vend' } };
  }
  // meta
  if (/\bmetas?\b|ritmo de hoje|como (esta|vai) (o dia|hoje)/.test(q)) {
    const m = M.lojas.filter(m => L.includes(m.loja) && m.meta);
    return { titulo: `Meta de hoje ${onde}`, linhas: m.map(x => [x.loja.nome, x.aoVivo ? `${brl(x.hoje)} de ${brl(x.meta)}` : `meta ${brl(x.meta)} (sem venda no PagNow)`, x.st === 'muito' ? 'bad' : x.st === 'abaixo' ? 'warn' : '']), nota: `Meta = média ${['domingo', 'sábado'].includes(M.dia) ? 'dos últimos 4' : 'das últimas 4'} ${M.dia}s. A esta hora o normal é ter feito ${nf(M.frac * 100)}% do dia.`, ir: { aba: 'meta' } };
  }
  // segurança
  if (/cancel|furto|roub|seguran|ocorr|removid|tirou|recusad|negad/.test(q)) {
    const p = /hoje/.test(q) ? 'hoje' : /mes|30/.test(q) ? 's30' : 's7', nm = { hoje: 'hoje', s7: 'nos últimos 7 dias', s30: 'nos últimos 30 dias' }[p];
    const s = V.porLoja.filter(x => !loja || x.loja.id === loja.id);
    return { titulo: `Ocorrências ${onde} ${nm}`, linhas: s.length ? s.map(x => [x.loja.nome, `${x[p].venda_cancelada} canceladas · ${x[p].item_removido} itens tirados · ${x[p].pagamento_negado} recusados`, x.fora ? 'bad' : '']) : [['Nenhuma ocorrência registrada', '—']], nota: 'Toda compra cancelada, item tirado do carrinho ou pagamento recusado fica registrado e, quando ligado, gravado pela câmera.', ir: { tela: 'vid' } };
  }
  // caixas
  if (/caixa|tablet|sinal|offline|internet|desligad/.test(q)) {
    const c = V.caixas.filter(x => !loja || x.local_id === loja.id);
    const st = { on: ['online', ''], oscila: ['sem sinal há pouco', 'warn'], off: ['sem sinal', 'bad'], velho: ['parado há mais de 1 dia', 'warn'] };
    return { titulo: `Caixas ${onde}`, linhas: c.length ? c.map(x => [`${x.nome} · ${x.loja}`, st[x.st][0] + (x.min < Infinity && x.st !== 'on' ? ` (${x.min < 60 ? Math.round(x.min) + ' min' : Math.round(x.min / 60) + ' h'})` : ''), st[x.st][1]]) : [['Nenhum caixa ativado', '—']], nota: V.abertas.length ? `${V.abertas.length} em contingência agora (venda pelo app do cliente).` : 'O caixa manda sinal a cada 30 segundos.', ir: { tela: 'cx' } };
  }
  // contas
  if (/conta|pagar|boleto|venc/.test(q)) {
    const c = X.contas;
    return { titulo: 'Contas a pagar', linhas: c ? [['Vencidas', c.vencidas ? `${c.vencidas} · ${brl(c.vencidasValor)}` : 'nenhuma', c.vencidas ? 'bad' : ''], ['Vencem hoje', String(c.hoje || 0), c.hoje ? 'warn' : ''], ['Até 3 dias', c.proximas ? `${c.proximas} · ${brl(c.proximasValor)}` : 'nenhuma']] : [['Sem acesso às contas', '—']], ir: { tela: 'cp' } };
  }
  // abaixo do custo e margem menor que X (aceita 0,65 ou 65%)
  const lim = q.match(/margem[^0-9]{0,40}?(menor|abaixo|inferior|menos)[^0-9]{0,12}([0-9]+(?:[.,][0-9]+)?)\s*(%|por ?cento)?/);
  const pedeCusto = /abaixo do (preco de )?custo|menor que o custo|prejuizo|abaixo de custo/.test(q);
  if (lim || pedeCusto) {
    let t = lim ? +lim[2].replace(',', '.') : null;
    if (t != null && t <= 1) t *= 100;
    const porProd = new Map();
    for (const x of A.itensLoja) {
      if (loja && x.loja.id !== loja.id) continue;
      if (!(x.preco > 0 && x.custo > 0)) continue;
      const m = (x.preco - x.custo) / x.preco * 100;
      if (!(x.preco < x.custo || (t != null && m < t))) continue;
      const a = porProd.get(x.p.id) ?? porProd.set(x.p.id, { p: x.p, min: m, lojas: 0, r: 0, preco: x.preco, custo: x.custo }).get(x.p.id);
      a.lojas++; a.r += x.r; if (m < a.min) { a.min = m; a.preco = x.preco; a.custo = x.custo; }
    }
    const L = [...porProd.values()].sort((a, b) => (a.min < 0 ? 0 : 1) - (b.min < 0 ? 0 : 1) || b.r - a.r);
    const neg = L.filter(x => x.min < 0).length, nTot = new Set(A.itensLoja.filter(x => x.preco > 0 && x.custo > 0).map(x => x.p.id)).size;
    const tit = t != null ? `Margem menor que ${nf(t, 1)}% ${onde}` + (pedeCusto ? ' (e abaixo do custo)' : '') : `Vendendo abaixo do custo ${onde}`;
    return { titulo: tit, linhas: L.length ? L.slice(0, 20).map(x => [bonito(x.p.nome) + (loja ? '' : ` · ${x.lojas} ${x.lojas === 1 ? 'loja' : 'lojas'}`), `${nf(x.min, 1)}% · preço ${brl(x.preco)} · custo ${brl(x.custo)}`, x.min < 0 ? 'bad' : 'warn']) : [['Nenhum produto', '—']],
      nota: `${L.length} de ${nTot} produtos com preço e custo${neg ? `, ${neg} abaixo do custo` : ''}${L.length > 20 ? '. Mostrando os 20 que mais vendem' : ''}. Margem = (preço − custo) ÷ preço. Custo da última nota ou do cadastro.`, ir: { aba: 'margem' } };
  }
  const prod = acharProduto(qp, A);
  // quando acaba / quanto tem de um produto
  if (prod && /acaba|dura|quanto tem|tem quanto|estoque|saldo|falta|tem\b/.test(q)) {
    const it = A.itensLoja.filter(x => x.p.id === prod.id && (!loja || x.loja.id === loja.id)).sort((a, b) => (a.dias ?? 999) - (b.dias ?? 999));
    const cd = A.cd ? A.saldoDe(A.cd.id, prod.id) : { q: null };
    const linhas = it.map(x => [x.loja.nome, x.status === 'falta' ? 'em falta' : x.status === 'sumiu' ? 'parou de vender (provável falta)' : x.saldo == null ? `vende ${ritmo(x.r)} · sem saldo` : `tem ${nf(x.saldo)} · vende ${ritmo(x.r)} · acaba ${quando(x.dias)}`, x.status === 'falta' || x.status === 'sumiu' ? 'bad' : x.status === 'acaba' ? 'warn' : '']);
    if (cd.q != null) linhas.push(['CD', `${nf(cd.q)} em estoque`, 'tot']);
    return { titulo: bonito(prod.nome), linhas: linhas.length ? linhas : [['Fora do mix das lojas', '—']], nota: 'Ritmo pesa mais a última semana e o dia da semana.', ir: { aba: 'loja', loja: it[0]?.loja.id } };
  }
  // margem / lucro
  if (/margem|lucro|ganh|markup/.test(q)) {
    if (prod) {
      const it = A.itensLoja.filter(x => x.p.id === prod.id && x.preco > 0);
      const c = it[0]?.custo || 0;
      return { titulo: `Margem de ${bonito(prod.nome)}`, linhas: c ? it.map(x => [x.loja.nome, `${brl(x.preco)} · margem ${nf((x.preco - c) / x.preco * 100, 1)}%`, x.preco < c ? 'bad' : (x.preco - c) / x.preco * 100 < A.cfg.margem_alvo ? 'warn' : '']) : [['Produto sem custo cadastrado', '—']], nota: c ? `Custo ${brl(c)} (última nota ou cadastro). Meta: ${A.cfg.margem_alvo}%.` : '', ir: { aba: 'margem' } };
    }
    const m = A.margemLoja.filter(x => !loja || x.loja.id === loja.id);
    return { titulo: `Margem ${onde} (90 dias)`, linhas: m.map(x => [x.loja.nome, x.margem == null ? 'sem custo' : `${nf(x.margem * 100, 1)}% · lucro ${brl(x.lucro)}`, x.margem != null && x.margem * 100 < A.cfg.margem_alvo ? 'warn' : '']), nota: `Já desconta custo das mercadorias e taxa média de ${nf(A.cfg.taxa_media, 2)}% de cartão e Pix. Sem aluguel e salários.`, ir: { aba: 'margem' } };
  }
  // o que falta
  if (/falt|zerad|acabou|ruptura|sem estoque/.test(q)) {
    const f = [...A.falta, ...A.sumiram].filter(x => !loja || x.loja.id === loja.id).sort((a, b) => !!b.essencial - !!a.essencial);
    return { titulo: `Em falta ${onde}`, linhas: f.length ? f.slice(0, 15).map(x => [`${bonito(x.p.nome)}${loja ? '' : ' · ' + x.loja.nome}`, x.status === 'sumiu' ? 'parou de vender' : 'zerado', x.essencial ? 'bad' : 'warn']) : [['Nada em falta', '—']], nota: f.length > 15 ? `E mais ${f.length - 15}.` : '', ir: { aba: 'loja', loja: loja?.id } };
  }
  // abastecer
  if (/levar|abastec|repor|reposi|mandar/.test(q)) {
    const l = loja || A.lojas[0];
    const it = A.itensLoja.filter(x => x.loja.id === l.id && x.levar > 0 && x.status !== 'parado').sort((a, b) => b.levar - a.levar);
    return { titulo: `Levar para a ${l.nome}`, linhas: it.length ? it.slice(0, 15).map(x => [bonito(x.p.nome), nf(x.levar)]) : [['Nada para levar agora', '—']], nota: it.length > 15 ? `E mais ${it.length - 15}. A lista completa está em Abastecimento.` : '', ir: { aba: 'abs', loja: l.id } };
  }
  // comprar
  if (/compr|pedido|fornecedor/.test(q)) {
    return { titulo: 'Pedido de compra sugerido', linhas: A.compra.length ? [...A.compra.slice(0, 12).map(x => [bonito(x.p.nome), `${nf(x.qtd)}${x.fator > 1 ? ` (${nf(x.caixas)} cx)` : ''} · ${brl(Math.round(x.valor))}`, x.urgente ? 'warn' : '']), ['Total', brl(Math.round(A.resumo.compraValor)), 'tot']] : [['O CD está coberto', '—']], ir: { aba: 'compra' } };
  }
  // parados
  if (/parad|encalh|nao vende|sem venda|tirar do/.test(q)) {
    const p = A.parados.filter(x => !loja || x.loja.id === loja.id).sort((a, b) => b.preso - a.preso);
    return { titulo: `Parados ${onde}`, linhas: p.length ? p.slice(0, 12).map(x => [`${bonito(x.p.nome)}${loja ? '' : ' · ' + x.loja.nome}`, `${nf(x.saldo)} un · ${brl(Math.round(x.preso))}`]) : [['Nenhum produto parado', '—']], ir: { aba: 'parado' } };
  }
  // mais vendidos
  if (/mais vend|top|campe|carro.chefe|giro/.test(q)) {
    const m = new Map();
    for (const v of X.base.produtos || []) if (!loja || v.local_id === loja.id) m.set(v.produto_id, (m.get(v.produto_id) || 0) + n(v.bruto90));
    const r = [...m].sort((a, b) => b[1] - a[1]).slice(0, 10), nome = id => A.itensLoja.find(x => x.p.id === id)?.p.nome;
    return { titulo: `Mais vendidos ${onde} (90 dias)`, linhas: r.filter(x => nome(x[0])).map(([id, v], i) => [`${i + 1}. ${bonito(nome(id))}`, brl(v)]), ir: { tela: 'fin' } };
  }
  // produto sozinho: ficha rápida
  if (prod) return responder('quando acaba ' + pergunta, A, X, M, V, brl, bonito);
  // loja sozinha: resumo da loja
  if (loja) {
    const m = M.lojas.find(x => x.loja.id === loja.id), f = [...A.falta, ...A.sumiram].filter(x => x.loja.id === loja.id).length;
    const mg = A.margemLoja.find(x => x.loja.id === loja.id), s = V.porLoja.find(x => x.loja.id === loja.id);
    return { titulo: loja.nome, linhas: [['Hoje', m?.aoVivo ? `${brl(m.hoje)} (meta ${brl(m.meta)})` : 'sem venda no PagNow hoje'], ['Últimos 7 dias', brl(m?.sem7 || 0) + (m?.aoVivo && m?.semAnt ? ` (${m.sem7 >= m.semAnt ? '+' : ''}${nf((m.sem7 / m.semAnt - 1) * 100)}% vs semana anterior)` : '')], ['Em falta', String(f), f ? 'bad' : ''], ['Margem 90 dias', mg?.margem != null ? nf(mg.margem * 100, 1) + '%' : '—'], ['Ocorrências 7 dias', String(s?.tot7 || 0)]], nota: fonte(loja) ? 'Esta loja ainda vende pelo sistema antigo' + fonte(loja) + '.' : '', ir: { aba: 'loja', loja: loja.id } };
  }
  return { titulo: 'Não entendi a pergunta', linhas: [], nota: 'Pergunte sobre vendas, metas, faltas, quando um produto acaba, o que levar ou comprar, margem, parados, caixas, ocorrências ou contas. Pode citar a loja e o período (hoje, ontem, semana, mês).', sugestoes: true };
}
