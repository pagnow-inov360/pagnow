// Comando da operação: transforma a análise da Inteligência em ordens do dia, metas por loja,
// vigilância (caixas e ocorrências) e respostas a perguntas escritas.
// Só regras e contas, sem IA externa: cada resposta diz de onde veio o número.

const DIA = 864e5;
const n = v => (v == null || v === '' ? 0 : +v);
const nf = (v, c = 0) => (+v || 0).toLocaleString('pt-BR', { maximumFractionDigits: c, minimumFractionDigits: 0 });
// regra do dono: recomendação conta PRODUTOS; a quantidade aparece no detalhe de cada um (nunca soma de unidades)
const urgente_ = x => x.status === 'falta' || x.status === 'sumiu' || (x.dias != null && x.dias <= 2);
export function qtdPorProduto(L, bonito, n = 3, q = x => x.levar) {
  const o = [...L].sort((a, b) => urgente_(b) - urgente_(a) || q(b) - q(a));
  return o.slice(0, n).map(x => `${bonito(x.p.nome)} ${nf(q(x))} un`).join(', ') + (o.length > n ? ` e mais ${o.length - n}` : '');
}
// Fortaleza não tem horário de verão: UTC−3 o ano todo
const TZ = 3 * 36e5;
export const diaDe = t => new Date(new Date(t).getTime() - TZ).toISOString().slice(0, 10);
export const horaAgora = () => { const d = new Date(Date.now() - TZ); return d.getUTCHours() + d.getUTCMinutes() / 60; };
const somaDia = (iso, k) => new Date(new Date(iso + 'T12:00:00Z').getTime() + k * DIA).toISOString().slice(0, 10);
const dow = iso => new Date(iso + 'T12:00:00Z').getUTCDay();
const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const dataBr = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
import { diaTxt, embNome } from './logistica-agenda.js?v=5';

// quantidade em fardos quando o produto tem embalagem cadastrada ("10 fardos (120 un)"), senão em unidades
export const qtdCompra = x => (x.fator > 1 ? `${nf(x.caixas)} ${embNome(x.emb || 'fardo', x.caixas)} de ${nf(x.fator)} (${nf(x.qtd)} un)` : `${nf(x.qtd)} un`);
// a frase da compra pelo ritmo até a próxima data (usada na tela de Compras e no Pergunte)
export function fraseCompra(x, hojeIso, bonito) {
  const hoje = new Date(hojeIso + 'T12:00:00'), g = x.agenda, r = x.r >= 1 ? nf(x.r, 1) + ' por dia' : nf(x.r * 7, 1) + ' por semana';
  const base = `Baseado no ritmo de vendas de ${bonito(x.p.nome)}, que é de ${r} somando as lojas, você precisa comprar ${qtdCompra(x)}`;
  if (!g) return `${base} para cobrir ${x.diasCobrir} dias (prazos fixos dos Ajustes; cadastre os dias de compra na Logística para usar a data real).`;
  return `${base}${g.ateP1 ? ` no pedido de ${diaTxt(g.p1, hoje)}` : ''} para durar até a próxima compra, que só será ${diaTxt(g.p2, hoje)}, com entrega ${diaTxt(g.a2, hoje)}.`;
}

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
    add({ id: 'abs:' + l.id, area: 'abs', nivel: urg ? 'warn' : 'info', quem: 'CD', titulo: `Separar e levar ${L.length} produtos para a ${l.nome}`, texto: `${urg ? `${urg} ${urg === 1 ? 'urgente' : 'urgentes'}. ` : ''}${qtdPorProduto(L, bonito)}. A lista com a quantidade de cada um já está pronta para imprimir.`, ir: { aba: 'abs', loja: l.id } });
  }
  // compras
  if (A.compra.length) {
    const urg = A.compra.filter(x => x.urgente);
    add({ id: 'compra', area: 'compra', nivel: urg.length ? 'warn' : 'info', quem: 'Compras', titulo: `Fazer o pedido de compra: ${brl(Math.round(R.compraValor))}`, texto: `${A.compra.length} produtos${urg.length ? `, ${urg.length} urgentes (o CD não aguenta o prazo do fornecedor)` : ''}. Já em caixas fechadas.`, ir: { aba: 'compra' } });
  }
  if (X.notas) add({ id: 'nfe', area: 'compra', nivel: 'warn', quem: 'CD', titulo: `Dar entrada em ${X.notas} ${X.notas === 1 ? 'nota de compra' : 'notas de compra'}`, texto: 'Sem a entrada, o estoque do CD e o custo dos produtos ficam desatualizados e a compra sugerida erra.', ir: { tela: 'nf' } });
  // financeiro
  // perdas e consumo registrados no app do abastecedor (últimos 30 dias)
  const mv = X.mov;
  if (mv?.perdaValor > 0) { const top = mv.produtos.slice(0, 3);
    add({ id: 'perdas:' + Math.round(mv.perdaValor), area: 'fin', nivel: mv.perdaValor > 20000 ? 'warn' : 'info', quem: 'Dono', titulo: `Rever ${mv.produtos.length} ${mv.produtos.length === 1 ? 'produto' : 'produtos'} com perda: ${brl(mv.perdaValor)} em 30 dias`, texto: `${mv.vencidoValor ? `Vencido ${brl(mv.vencidoValor)}` : ''}${mv.vencidoValor && mv.avariadoValor ? ', ' : ''}${mv.avariadoValor ? `avariado ${brl(mv.avariadoValor)}` : ''}. ${top.map(x => `${bonito(x.nome)} ${x.q.toLocaleString('pt-BR')} un`).join(', ')}${mv.produtos.length > 3 ? ' e outros' : ''}. Produto que vence muito pede máximo menor na loja.`, ir: { tela: 'mov' }, valor: mv.perdaValor }); }
  if (mv?.pendenteCobrar > 0) add({ id: 'consumo:' + Math.round(mv.pendenteCobrar), area: 'fin', nivel: 'info', quem: 'Financeiro', titulo: `Descontar consumo de ${mv.pendentePessoas} ${mv.pendentePessoas === 1 ? 'colaborador' : 'colaboradores'}: ${brl(mv.pendenteCobrar)}`, texto: 'Já com o desconto de cada um. Depois de descontar na folha ou receber, marque como descontado em Movimentações.', ir: { tela: 'mov' } });
  const cp = X.contas;
  if (cp?.vencidas) add({ id: 'cp-venc', area: 'fin', nivel: 'bad', quem: 'Financeiro', titulo: `Pagar ${cp.vencidas} ${cp.vencidas === 1 ? 'conta vencida' : 'contas vencidas'}`, texto: `${brl(cp.vencidasValor)} em atraso. Juros e multa correm todo dia.`, ir: { tela: 'cp' } });
  if (cp?.hoje) add({ id: 'cp-hoje', area: 'fin', nivel: 'warn', quem: 'Financeiro', titulo: `Pagar ${cp.hoje} ${cp.hoje === 1 ? 'conta que vence' : 'contas que vencem'} hoje`, texto: `${brl(cp.proximasValor)} até os próximos 3 dias.`, ir: { tela: 'cp' } });
  if (!X.taxasSalvas) add({ id: 'taxas', area: 'fin', nivel: 'info', quem: 'Dono', titulo: 'Conferir as taxas de cartão e Pix', texto: 'A margem está usando a taxa padrão. Com a taxa do seu plano no Mercado Pago o lucro fica exato.', ir: { tela: 'fin' } });
  // metas: loja ao vivo muito abaixo do esperado
  for (const m of M.lojas.filter(m => m.st === 'muito')) add({ id: 'meta:' + m.loja.id, area: 'loja', nivel: 'warn', quem: 'Dono', titulo: `${m.loja.nome} vendendo bem abaixo do normal para ${M.dia}`, texto: `${brl(m.hoje)} até agora; o normal a esta hora é ${brl(m.esperado)}. Veja se o caixa está funcionando e se falta produto de giro.`, ir: { aba: 'meta' } });
  // preço e cadastro
  if (A.abaixoProd?.length) { const P = A.abaixoProd, fardo = P.filter(x => x.diag.tipo === 'fardo').length, troca = P.filter(x => x.diag.tipo === 'trocado').length, perda = P.reduce((s, x) => s + x.perdaMes, 0);
    add({ id: 'abaixo', area: 'cad', nivel: 'bad', quem: 'Dono', titulo: `Corrigir ${P.length} ${P.length === 1 ? 'produto vendido' : 'produtos vendidos'} abaixo do preço de compra`, texto: `${perda > 0 ? `Tiram cerca de ${brl(Math.round(perda))} por mês. ` : ''}${fardo ? `${fardo === P.length ? (P.length === 1 ? 'É' : 'Todos são') : fardo === 1 ? '1 é' : fardo + ' são'} custo de fardo cadastrado como unidade: ajuste o fator de embalagem. ` : ''}${troca ? `${troca === 1 ? '1 parece ter' : troca + ' parecem ter'} preço e custo trocados: confira na nota. ` : ''}${P.slice(0, 3).map(x => bonito(x.p.nome) + (x.diag.k ? ` (fardo de ${x.diag.k}?)` : x.diag.sugerido ? ` (preço sugerido ${brl(x.diag.sugerido)})` : '')).join(', ')}${P.length > 3 ? ' e outros.' : '.'}`, ir: { aba: 'margem' } }); }
  if (A.custoSubiu.length) add({ id: 'custo', area: 'cad', nivel: 'warn', quem: 'Dono', titulo: `Rever preço de ${A.custoSubiu.length} ${A.custoSubiu.length === 1 ? 'produto que ficou' : 'produtos que ficaram'} mais caro na nota`, texto: A.custoSubiu.slice(0, 2).map(x => `${bonito(x.p.nome)} +${nf(x.alta * 100)}%`).join(', ') + '. O preço pode ter sido feito com o custo antigo.', ir: { aba: 'margem' } });
  const sub = A.ajustes.filter(x => x.ajuste.tipo === 'subir' || x.ajuste.tipo === 'definir');
  if (sub.length >= 3) add({ id: 'minmax', area: 'cad', nivel: 'info', quem: 'Dono', titulo: `Aplicar ${sub.length} ajustes de mínimo e máximo`, texto: 'Produtos que faltam antes do próximo abastecimento ou vendem sem padrão definido.', ir: { aba: 'minmax' } });
  if (R.parado > 0 && R.paradoItens >= 3) add({ id: 'parado', area: 'cad', nivel: 'info', quem: 'Dono', titulo: `Fazer promoção ou trocar de loja: ${brl(Math.round(R.parado))} parados`, texto: `${R.paradoItens} produtos sem venda há ${A.cfg.parado_dias}+ dias.`, ir: { aba: 'parado' } });
  const ord = { bad: 0, warn: 1, info: 2 };
  T.sort((a, b) => (ord[a.nivel] - ord[b.nivel]) || ((b.valor || 0) - (a.valor || 0)));
  return T;
}

// ---------------- perguntas em texto livre ----------------
const sa = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const PARADAS = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'na', 'no', 'nas', 'nos', 'em', 'e', 'que', 'qual', 'quais', 'quanto', 'quantos', 'quantas', 'como', 'esta', 'tem', 'para', 'pra', 'loja', 'lojas', 'um', 'uma', 'me', 'mostra', 'mostre', 'diz', 'ver', 'hoje', 'ontem', 'semana', 'mes', 'vendeu', 'vende', 'vendas', 'venda', 'acaba', 'quando', 'falta', 'faltando', 'margem', 'lucro', 'preco', 'custo', 'comprar', 'compra', 'levar', 'repor', 'produto', 'produtos', 'beep', 'rede', 'mais', 'menos', 'melhor', 'pior', 'esse', 'essa', 'tudo', 'todos', 'ta', 'estao', 'sao', 'foi', 'vai', 'dura', 'estoque', 'cd', 'parado', 'parados', 'meta', 'metas', 'caixa', 'caixas', 'com', 'sem', 'ou', 'por', 'pelo', 'pela', 'algum', 'alguma', 'alguns', 'algumas', 'abaixo', 'acima', 'menor', 'maior', 'vendendo', 'vendido', 'vendidos', 'existe', 'existem', 'ainda', 'agora', 'outro', 'outros', 'quero', 'saber', 'voce', 'favor', 'sobre', 'isso', 'isto', 'aqui', 'onde', 'qualquer', 'cada', 'muito', 'pouco', 'valor', 'total', 'dia', 'dias', 'item', 'itens', 'unidade', 'unidades', 'quantidade', 'nosso', 'nossa', 'minha', 'meu', 'tambem', 'ate', 'entre', 'depois', 'antes', 'tiver', 'teve', 'tenho', 'temos', 'estoque', 'acabar', 'acabando', 'prejuizo', 'barato', 'caro', 'subiu', 'ele', 'ela', 'dele', 'dela', 'nele', 'nela', 'desse', 'dessa', 'deste', 'desta', 'nessa', 'nesse', 'nesta', 'neste', 'esse', 'este', 'esta', 'tambem', 'mesma', 'coisa', 'como', 'ficou', 'fica', 'anda', 'andando', 'certo', 'bem', 'mal']);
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
const somaPer = (X, lojaId, per) => { let v = 0, t = 0, p = 0; const m = X.diario.get(lojaId); if (!m) return { v, t, p }; for (const [d, x] of m) if (d >= per.de && d <= per.ate) { v += x.v; t += x.t; p += x.p; } return { v, t, p }; };
// período anterior do mesmo tamanho (ontem compara com o mesmo dia da semana passada)
const perAnt = per => { const k = Math.round((new Date(per.ate) - new Date(per.de)) / DIA) + 1; const s = k === 1 ? 7 : k; return { de: somaDia(per.de, -s), ate: somaDia(per.ate, -s), nome: k === 1 ? `na ${SEM[dow(somaDia(per.de, -7))]} passada` : `nos ${k} dias anteriores`, cmp: k === 1 ? `${['domingo', 'sábado'].includes(SEM[dow(per.de)]) ? 'o' : 'a'} ${SEM[dow(per.de)]} passad${['domingo', 'sábado'].includes(SEM[dow(per.de)]) ? 'o' : 'a'}` : `os ${k} dias anteriores` }; };
const de_ = c => c.replace(/^os /, 'dos ').replace(/^o /, 'do ').replace(/^a /, 'da ');
const varia = (a, b) => (b > 0 ? Math.round((a / b - 1) * 100) : null);
const sobe = v => (v == null ? '' : v > 0 ? `${v}% acima` : v < 0 ? `${-v}% abaixo` : 'igual');

// devolve { titulo, linhas: [[rótulo, valor, nível?]], nota, ir }
export function responder(pergunta, A, X, M, V, brl, bonito) {
  const q = sa(pergunta).trim();
  if (!q) return null;
  const loja = acharLoja(q, A.lojas), per = periodo(q, X.hoje), qp = semLoja(q, loja);
  const L = loja ? [loja] : A.lojas, onde = loja ? `na ${loja.nome}` : 'na rede';
  const fonte = (l) => { const u = A.infoLoja.get(l.id); return u && u.lag >= 2 ? ` (dados até ${dataBr(u.ultima)})` : ''; };
  const ritmo = r => (r >= 1 ? nf(r, 1) + '/dia' : r > 0 ? nf(r * 7, 1) + '/semana' : 'sem venda');
  const quando = d => (d == null ? '—' : d === 0 ? 'hoje' : d === 1 ? 'amanhã' : d > 120 ? '+4 meses' : `em ${d} dias`);

  const pedeCusto = /abaixo d[aoe] (preco de )?(custo|compra)|prejuizo|(menor|abaixo|inferior|mais barat\w*) (do )?(que |a )?(o )?(preco |valor )?(de )?(custo|compra|comprado|pago|nota)|(custo|compra|preco de compra|valor de compra|custo de compra) (maior|acima|superior|mais car\w*) (do )?(que )?(o )?(preco|venda|valor)|compr\w* mais caro|vend\w* (por )?menos do que (compr|cust|pag)|vend\w* mais barato/.test(q);
  // ranking de lojas
  if (/(qual|que) loja|ranking|melhor loja|pior loja|lojas (que )?mais|vende mais/.test(q) && !acharProduto(qp, A) && !pedeCusto) {
    const p = per || { de: somaDia(X.hoje, -29), ate: X.hoje, nome: 'nos últimos 30 dias' };
    const r = A.lojas.map(l => ({ l, ...somaPer(X, l.id, p) })).sort((a, b) => b.v - a.v);
    const tot = r.reduce((s, x) => s + x.v, 0), pa = perAnt(p), an = [];
    if (tot && r[0]) an.push(`${r[0].l.nome} lidera com ${nf(r[0].v / tot * 100)}% das vendas da rede.`);
    const mov = r.map(x => ({ ...x, va: varia(x.v, somaPer(X, x.l.id, pa).v) })).filter(x => x.va != null && x.v > 0 && !fonte(x.l));
    const cai = mov.filter(x => x.va <= -10).sort((a, b) => a.va - b.va)[0], cre = mov.filter(x => x.va >= 10).sort((a, b) => b.va - a.va)[0];
    if (cre) an.push(`${cre.l.nome} cresceu ${cre.va}% sobre ${pa.cmp}.`);
    if (cai) an.push(`${cai.l.nome} caiu ${-cai.va}% sobre ${pa.cmp}: vale olhar faltas e caixas dessa loja.`);
    const zero = r.filter(x => !x.v); if (zero.length) an.push(`Sem venda no período: ${zero.map(x => x.l.nome).join(', ')}.`);
    return { tipo: 'ranking', titulo: `Vendas por loja ${p.nome}`, analise: an, linhas: r.map((x, i) => [`${i + 1}. ${x.l.nome}${fonte(x.l)}`, brl(x.v)]), nota: 'Soma das vendas do PagNow com o histórico importado.', ir: { tela: 'fin' } };
  }
  // vendas / faturamento
  if (/vend(eu|eram|emos|a\b|as\b)|fatur|quanto (ja )?entrou|movimento/.test(q) && !/mais vend|acaba|margem/.test(q) && !pedeCusto) {
    const p = per || { de: X.hoje, ate: X.hoje, nome: 'hoje' };
    const r = L.map(l => ({ l, ...somaPer(X, l.id, p) })).filter(x => x.v || loja).sort((a, b) => b.v - a.v);
    const tot = r.reduce((s, x) => s + x.v, 0);
    const linhas = loja ? [[`${loja.nome}${fonte(loja)}`, brl(tot)]] : [...r.map(x => [`${x.l.nome}${fonte(x.l)}`, brl(x.v)]), ['Total', brl(tot), 'tot']];
    const semDados = loja ? [] : A.lojas.filter(l => !r.some(x => x.l.id === l.id));
    let nota = 'Soma das vendas do PagNow com o histórico importado.' + (semDados.length ? ` Sem venda registrada no período: ${semDados.map(l => l.nome + fonte(l)).join(', ')}.` : '');
    if (p.de === X.hoje) { const m = M.lojas.filter(m => L.includes(m.loja)), meta = m.reduce((s, x) => s + x.meta, 0), esp = m.reduce((s, x) => s + x.esperado, 0); if (meta) nota = `Meta de hoje (${M.dia}): ${brl(meta)}. O normal até esta hora seria ${brl(esp)}.` + (semDados.length ? ` Sem venda hoje no PagNow: ${semDados.map(l => l.nome).join(', ')}.` : ''); }
    const an = [], pa = perAnt(p), emDia = L.filter(l => !fonte(l)), atras = L.filter(l => fonte(l));
    const agoraEmDia = emDia.reduce((s, l) => s + somaPer(X, l.id, p).v, 0), antes = emDia.reduce((s, l) => s + somaPer(X, l.id, pa).v, 0), va = varia(agoraEmDia, antes);
    if (atras.length && atras.some(l => A.infoLoja.get(l.id)?.ultima < p.ate)) an.push(loja ? `A ${loja.nome} ainda vende pelo sistema antigo: o último dia importado é ${dataBr(A.infoLoja.get(loja.id).ultima)}, então o período pode aparecer incompleto.` : `${atras.map(l => l.nome).join(', ')} ainda ${atras.length === 1 ? 'vende' : 'vendem'} pelo sistema antigo, com dados só até ${dataBr(A.infoLoja.get(atras[0].id).ultima)}.`);
    if (p.de === X.hoje) {
      const m = M.lojas.filter(m => L.includes(m.loja) && m.aoVivo && m.meta), esp = m.reduce((s, x) => s + x.esperado, 0), hj = m.reduce((s, x) => s + x.hoje, 0), meta = m.reduce((s, x) => s + x.meta, 0);
      if (esp && M.frac >= 0.12) an.push(hj >= esp * 0.9 ? `O dia está no ritmo: ${brl(hj)} contra ${brl(esp)} esperados até agora.` : `O dia está ${nf((1 - hj / esp) * 100)}% abaixo do normal para esta hora (${brl(hj)} de ${brl(esp)} esperados).`);
      if (meta && M.frac >= 0.15) an.push(`Nesse ritmo fecha o dia perto de ${brl(Math.round(hj / M.frac))}, para uma meta de ${brl(meta)}.`);
    } else if (va != null && agoraEmDia) an.push(`${va === 0 ? 'Igual ao nível' : sobe(va).replace(/^./, c => c.toUpperCase())} ${de_(pa.cmp)} (${brl(antes)})${atras.length && !loja ? ', sem contar as lojas do sistema antigo' : ''}.`);
    const pTot = r.reduce((s, x) => s + x.p, 0), tTot = r.reduce((s, x) => s + x.t, 0);
    if (tTot >= 3) an.push(`${nf(tTot)} compras pelo PagNow, ticket médio de ${brl(pTot / tTot)}.`);
    if (!loja && r.length > 1 && tot) {
      const mov = r.map(x => ({ ...x, va: varia(x.v, somaPer(X, x.l.id, pa).v) })).filter(x => x.va != null && !fonte(x.l)).sort((a, b) => a.va - b.va);
      if (mov[0] && mov[0].va <= -15) an.push(`A maior queda é da ${mov[0].l.nome}: ${-mov[0].va}% abaixo ${de_(pa.cmp)}.`);
      else if (r[0]) an.push(`${r[0].l.nome} responde por ${nf(r[0].v / tot * 100)}% do total.`);
    }
    return { tipo: 'vendas', titulo: `Vendas ${onde} ${p.nome}`, analise: an, linhas: linhas.length ? linhas : [['Nenhuma venda registrada', '—']], nota, ir: { tela: 'vend' } };
  }
  // meta
  if (/\bmetas?\b|ritmo de hoje|como (esta|vai) (o dia|hoje)/.test(q)) {
    const m = M.lojas.filter(m => L.includes(m.loja) && m.meta);
    const an = [], viv = m.filter(x => x.aoVivo);
    if (M.frac < 0.12) an.push('Ainda é cedo para avaliar o dia.');
    else if (viv.length) {
      const ok = viv.filter(x => x.st === 'ok').length, atr = viv.filter(x => x.st === 'abaixo' || x.st === 'muito').sort((a, b) => (b.esperado - b.hoje) - (a.esperado - a.hoje));
      an.push(`${ok} de ${viv.length} ${viv.length === 1 ? 'loja está' : 'lojas estão'} no ritmo da meta.`);
      if (atr[0]) an.push(`${atr[0].loja.nome} é a mais atrasada: faltam ${brl(atr[0].esperado - atr[0].hoje)} para o normal desta hora. Confira se o caixa está no ar e se falta algum campeão de venda.`);
      const proj = viv.reduce((s, x) => s + (x.proj || 0), 0), meta = viv.reduce((s, x) => s + x.meta, 0);
      if (proj && M.frac >= 0.15) an.push(`Projeção do dia: ${brl(proj)} para ${brl(meta)} de meta (${nf(proj / meta * 100)}%).`);
    } else an.push('Nenhuma loja vendeu pelo PagNow nos últimos 7 dias, então a meta ao vivo ainda não roda.');
    return { tipo: 'meta', titulo: `Meta de hoje ${onde}`, analise: an, linhas: m.map(x => [x.loja.nome, x.aoVivo ? `${brl(x.hoje)} de ${brl(x.meta)}` : `meta ${brl(x.meta)} (sem venda no PagNow)`, x.st === 'muito' ? 'bad' : x.st === 'abaixo' ? 'warn' : '']), nota: `Meta = média ${['domingo', 'sábado'].includes(M.dia) ? 'dos últimos 4' : 'das últimas 4'} ${M.dia}s. A esta hora o normal é ter feito ${nf(M.frac * 100)}% do dia.`, ir: { aba: 'meta' } };
  }
  // segurança
  if (/cancel|furto|roub|seguran|ocorr|removid|tirou|recusad|negad/.test(q)) {
    const p = /hoje/.test(q) ? 'hoje' : /mes|30/.test(q) ? 's30' : 's7', nm = { hoje: 'hoje', s7: 'nos últimos 7 dias', s30: 'nos últimos 30 dias' }[p];
    const s = V.porLoja.filter(x => !loja || x.loja.id === loja.id);
    const an = [];
    for (const x of s) {
      const sem = x.tot7, normal = x.tot30 / 30 * 7;
      if (x.fora) an.push(`${x.loja.nome} está fora do normal hoje: ${x.totHoje} ocorrências. Veja as gravações.`);
      else if (sem >= 3 && normal > 0 && sem > normal * 1.5) an.push(`${x.loja.nome} teve ${sem} ocorrências na semana, ${nf((sem / normal - 1) * 100)}% acima do seu normal.`);
      if (x.taxaCancel != null && x.taxaCancel >= 0.05 && x.s30.venda_cancelada >= 3) an.push(`${x.loja.nome} cancela ${nf(x.taxaCancel * 100, 1)}% das compras em 30 dias. Acima de 5% costuma ser cliente desistindo ou tentativa de furto.`);
    }
    if (s.length && !an.length) an.push('Nada fora do normal: as ocorrências estão no padrão de cada loja.');
    return { tipo: 'seguranca', titulo: `Ocorrências ${onde} ${nm}`, analise: an.slice(0, 4), linhas: s.length ? s.map(x => [x.loja.nome, `${x[p].venda_cancelada} canceladas · ${x[p].item_removido} itens tirados · ${x[p].pagamento_negado} recusados`, x.fora ? 'bad' : '']) : [['Nenhuma ocorrência registrada', '—']], nota: 'Toda compra cancelada, item tirado do carrinho ou pagamento recusado fica registrado e, quando ligado, gravado pela câmera.', ir: { tela: 'vid' } };
  }
  // caixas
  if (/caixa|tablet|sinal|offline|internet|desligad/.test(q)) {
    const c = V.caixas.filter(x => !loja || x.local_id === loja.id);
    const st = { on: ['online', ''], oscila: ['sem sinal há pouco', 'warn'], off: ['sem sinal', 'bad'], velho: ['parado há mais de 1 dia', 'warn'] };
    const off = c.filter(x => x.st === 'off' || x.st === 'oscila'), an = [];
    if (c.length) an.push(off.length ? `${off.length} de ${c.length} sem sinal agora: ${off.map(x => x.nome + ' (' + x.loja + ')').join(', ')}. Veja tomada e internet do tablet.` : `Os ${c.length} caixas estão mandando sinal.`);
    return { tipo: 'caixas', titulo: `Caixas ${onde}`, analise: an, linhas: c.length ? c.map(x => [`${x.nome} · ${x.loja}`, st[x.st][0] + (x.min < Infinity && x.st !== 'on' ? ` (${x.min < 60 ? Math.round(x.min) + ' min' : Math.round(x.min / 60) + ' h'})` : ''), st[x.st][1]]) : [['Nenhum caixa ativado', '—']], nota: V.abertas.length ? `${V.abertas.length} em contingência agora (venda pelo app do cliente).` : 'O caixa manda sinal a cada 30 segundos.', ir: { tela: 'cx' } };
  }
  // contas
  if (/conta|pagar|boleto|venc/.test(q)) {
    const c = X.contas;
    const an = c ? [c.vencidas ? `Comece pelas ${c.vencidas} vencidas (${brl(c.vencidasValor)}): juros e multa correm por dia.` : 'Nada vencido.'] : [];
    if (c && c.proximas) an.push(`Separe ${brl(c.proximasValor)} para os próximos 3 dias.`);
    return { tipo: 'contas', titulo: 'Contas a pagar', analise: an, linhas: c ? [['Vencidas', c.vencidas ? `${c.vencidas} · ${brl(c.vencidasValor)}` : 'nenhuma', c.vencidas ? 'bad' : ''], ['Vencem hoje', String(c.hoje || 0), c.hoje ? 'warn' : ''], ['Até 3 dias', c.proximas ? `${c.proximas} · ${brl(c.proximasValor)}` : 'nenhuma']] : [['Sem acesso às contas', '—']], ir: { tela: 'cp' } };
  }
  // abaixo do custo e margem menor que X (aceita 0,65 ou 65%)
  const lim = q.match(/margem[^0-9]{0,40}?(menor|abaixo|inferior|menos)[^0-9]{0,12}([0-9]+(?:[.,][0-9]+)?)\s*(%|por ?cento)?/);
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
    const an = [], alvo = A.cfg.margem_alvo || 30;
    const perda = L.filter(x => x.min < 0).reduce((s, x) => s + (x.custo - x.preco) * x.r * 30, 0);
    if (neg) an.push(`${neg} ${neg === 1 ? 'produto vende' : 'produtos vendem'} abaixo do custo e ${neg === 1 ? 'tira' : 'tiram'} cerca de ${brl(Math.round(perda))} por mês do lucro, no ritmo atual.`);
    const fardo = L.filter(x => x.custo >= x.preco * 2);
    if (fardo.length) an.push(`${fardo.length === 1 ? bonito(fardo[0].p.nome) + ' tem' : fardo.length + ' deles têm'} custo 2 vezes ou mais acima do preço: quase sempre é o custo do fardo ou da caixa cadastrado como unidade. Corrija o fator de embalagem antes de mexer no preço.`);
    const dg = new Map((A.abaixoProd || []).map(x => [x.p.id, x.diag]));
    for (const x of L.filter(x => x.min < 0).slice(0, 3)) { const d = dg.get(x.p.id); if (d) an.push(`${bonito(x.p.nome)}: ${d.texto} ${d.correcao}`); }
    const x0 = L.find(x => x.min >= 0 && x.custo < x.preco * 2);
    const mira = t != null ? Math.max(t, alvo) : alvo;
    if (x0 && mira < 100) an.push(`Para ${bonito(x0.p.nome)} chegar a ${nf(mira, 1)}% de margem, o preço precisa ser ${brl(x0.custo / (1 - mira / 100))}.`);
    return { tipo: 'margemx', titulo: tit, analise: an, linhas: L.length ? L.slice(0, 20).map(x => [bonito(x.p.nome) + (loja ? '' : ` · ${x.lojas} ${x.lojas === 1 ? 'loja' : 'lojas'}`), `${nf(x.min, 1)}% · preço ${brl(x.preco)} · custo ${brl(x.custo)}`, x.min < 0 ? 'bad' : 'warn']) : [['Nenhum produto', '—']],
      nota: `${L.length} de ${nTot} produtos com preço e custo${neg ? `, ${neg} abaixo do custo` : ''}${L.length > 20 ? '. Mostrando os 20 que mais vendem' : ''}. Margem = (preço − custo) ÷ preço. Custo da última nota ou do cadastro.`, ir: { aba: 'margem' } };
  }
  const prod = acharProduto(qp, A);
  // quanto comprar de um produto: a frase pelo ritmo até a próxima data de compra
  if (prod && /compr|pedi|pedido|fardo|caixa/.test(q) && !/acaba|dura|quanto tem/.test(q)) {
    const x = A.compra.find(c => c.p.id === prod.id), cd = A.cd ? A.saldoDe(A.cd.id, prod.id) : { q: null };
    if (x) return { tipo: 'comprar', titulo: `Compra de ${bonito(prod.nome)}`, analise: [fraseCompra(x, X.hoje, bonito)], linhas: [['Ritmo da rede', ritmo(x.r)], ['CD tem', nf(x.saldoCD)], ['Comprar', qtdCompra(x), x.urgente ? 'warn' : ''], ['Valor', brl(Math.round(x.valor)), 'tot']], ir: { aba: 'compra' } };
    const rTot = A.itensLoja.filter(i => i.p.id === prod.id).reduce((s, i) => s + i.r, 0);
    return { tipo: 'comprar', titulo: `Compra de ${bonito(prod.nome)}`, analise: [rTot <= 0 ? 'Não vende nas lojas nos últimos dias: não precisa comprar.' : cd.q == null ? 'O CD ainda não tem estoque confiável deste produto, então não dá para calcular a compra. Dê entrada nas notas de compra.' : `O CD tem ${nf(cd.q)} e isso cobre a venda até a próxima entrega. Não precisa comprar agora.`], linhas: [['Ritmo da rede', ritmo(rTot)], ['CD tem', cd.q == null ? '—' : nf(cd.q)]], ir: { aba: 'compra' } };
  }
  // quando acaba / quanto tem de um produto
  if (prod && /acaba|dura|quanto tem|tem quanto|estoque|saldo|falta|tem\b/.test(q)) {
    const it = A.itensLoja.filter(x => x.p.id === prod.id && (!loja || x.loja.id === loja.id)).sort((a, b) => (a.dias ?? 999) - (b.dias ?? 999));
    const cd = A.cd ? A.saldoDe(A.cd.id, prod.id) : { q: null };
    const linhas = it.map(x => [x.loja.nome, x.status === 'falta' ? 'em falta' : x.status === 'sumiu' ? 'parou de vender (provável falta)' : x.saldo == null ? (x.r > 0 ? `vende ${ritmo(x.r)} · sem saldo` : 'sem venda recente · sem saldo') : x.r > 0 ? `tem ${nf(x.saldo)} · vende ${ritmo(x.r)} · acaba ${quando(x.dias)}` : `tem ${nf(x.saldo)} · sem venda recente`, x.status === 'falta' || x.status === 'sumiu' ? 'bad' : x.status === 'acaba' ? 'warn' : '']);
    if (cd.q != null) linhas.push(['CD', `${nf(cd.q)} em estoque`, 'tot']);
    const an = [], rTot = it.reduce((s, x) => s + (x.status === 'sumiu' ? x.rPrev : x.r), 0);
    if (rTot > 0) an.push(`A ${loja ? 'loja' : 'rede'} vende ${ritmo(rTot)} de ${bonito(prod.nome)}${it[0]?.preco ? `, cerca de ${brl(rTot * 30 * it[0].preco)} por mês` : ''}.`);
    const crit = it.filter(x => x.status === 'falta' || x.status === 'sumiu' || x.status === 'acaba');
    const perde = it.filter(x => x.status === 'falta' || x.status === 'sumiu').reduce((s, x) => s + (x.status === 'sumiu' ? x.rPrev : x.r) * x.preco, 0);
    if (perde > 0) an.push(`Em falta, deixa de vender cerca de ${brl(perde)} por dia.`);
    if (crit.length) {
      const prec = crit.reduce((s, x) => s + Math.max(x.levar, 1), 0);
      an.push(cd.q == null ? `Leve logo para ${crit.map(x => x.loja.nome).join(', ')}.` : cd.q >= prec ? `O CD tem ${nf(cd.q)}: dá para levar ${nf(prec)} hoje para ${crit.map(x => x.loja.nome).join(', ')}.` : cd.q > 0 ? `O CD só tem ${nf(cd.q)} e as lojas precisam de ${nf(prec)}: compre já.` : 'O CD está sem estoque: precisa comprar antes de abastecer.');
    } else if (it.length && rTot > 0) an.push(loja ? 'Não corre risco de faltar antes do próximo abastecimento.' : 'Nenhuma loja corre risco de faltar antes do próximo abastecimento.');
    else if (it.length) an.push(`Não teve venda ${loja ? 'nessa loja' : 'na rede'} nas últimas semanas. Se tem na prateleira, confira a exposição ou o preço.`);
    const rRede = A.itensLoja.filter(x => x.p.id === prod.id).reduce((s, x) => s + (x.status === 'sumiu' ? x.rPrev : x.r), 0);
    if (cd.q > 0 && rRede > 0) an.push(`O estoque do CD cobre ${nf(cd.q / rRede)} dias de venda da rede.`);
    return { tipo: 'produto', prod, titulo: bonito(prod.nome), analise: an, linhas: linhas.length ? linhas : [['Fora do mix das lojas', '—']], nota: 'Ritmo pesa mais a última semana e o dia da semana.', ir: { aba: 'loja', loja: it[0]?.loja.id } };
  }
  // margem / lucro
  if (/margem|lucro|ganh|markup/.test(q)) {
    if (prod) {
      const it = A.itensLoja.filter(x => x.p.id === prod.id && x.preco > 0);
      const c = it[0]?.custo || 0;
      const alvo = A.cfg.margem_alvo || 30, an = [];
      if (c) {
        const lucro = it.reduce((s, x) => s + (x.preco - c) * x.r * 30, 0);
        an.push(`Rende cerca de ${brl(Math.round(lucro))} de lucro bruto por mês no ritmo atual.`);
        const baixo = it.filter(x => (x.preco - c) / x.preco * 100 < alvo);
        if (baixo.length) an.push(`Para ${alvo}% de margem, o preço deveria ser ${brl(c / (1 - alvo / 100))}${c >= (it[0]?.preco || 0) * 3 ? '. Mas o custo parece de fardo: confira o fator de embalagem' : ''}.`);
        const pr = [...new Set(it.map(x => x.preco))]; if (pr.length > 1) an.push(`O preço muda entre as lojas (de ${brl(Math.min(...pr))} a ${brl(Math.max(...pr))}).`);
      }
      return { tipo: 'margemprod', prod, titulo: `Margem de ${bonito(prod.nome)}`, analise: an, linhas: c ? it.map(x => [x.loja.nome, `${brl(x.preco)} · margem ${nf((x.preco - c) / x.preco * 100, 1)}%`, x.preco < c ? 'bad' : (x.preco - c) / x.preco * 100 < A.cfg.margem_alvo ? 'warn' : '']) : [['Produto sem custo cadastrado', '—']], nota: c ? `Custo ${brl(c)} (última nota ou cadastro). Meta: ${A.cfg.margem_alvo}%.` : '', ir: { aba: 'margem' } };
    }
    const m = A.margemLoja.filter(x => !loja || x.loja.id === loja.id);
    const an = [], cm = m.filter(x => x.margem != null).sort((a, b) => b.margem - a.margem), alvo = A.cfg.margem_alvo || 30;
    if (cm.length) {
      const lucro = cm.reduce((s, x) => s + x.lucro, 0);
      an.push(`Lucro bruto de ${brl(lucro)} em 90 dias, perto de ${brl(lucro / 3)} por mês.`);
      if (cm.length > 1) an.push(`Melhor margem: ${cm[0].loja.nome} (${nf(cm[0].margem * 100, 1)}%). Pior: ${cm.at(-1).loja.nome} (${nf(cm.at(-1).margem * 100, 1)}%).`);
      const pior = cm.at(-1);
      if (pior.margem * 100 < alvo) {
        const it = A.itensLoja.filter(x => x.loja.id === pior.loja.id && x.preco > 0 && x.custo > 0 && x.r > 0 && x.custo < x.preco * 3).map(x => ({ x, peso: (alvo / 100 - (x.preco - x.custo) / x.preco) * x.r * x.preco })).filter(y => y.peso > 0).sort((a, b) => b.peso - a.peso)[0];
        if (it) an.push(`O que mais puxa a margem da ${pior.loja.nome} para baixo é ${bonito(it.x.p.nome)} (${nf((it.x.preco - it.x.custo) / it.x.preco * 100, 1)}%, vende bem).`);
      }
      const sc = m.filter(x => x.cobertura < 0.8); if (sc.length) an.push(`Atenção: ${sc.map(x => x.loja.nome).join(', ')} ${sc.length === 1 ? 'tem' : 'têm'} mais de 20% das vendas sem custo cadastrado, o número real pode mudar.`);
    }
    return { tipo: 'margem', titulo: `Margem ${onde} (90 dias)`, analise: an, linhas: m.map(x => [x.loja.nome, x.margem == null ? 'sem custo' : `${nf(x.margem * 100, 1)}% · lucro ${brl(x.lucro)}`, x.margem != null && x.margem * 100 < A.cfg.margem_alvo ? 'warn' : '']), nota: `Já desconta custo das mercadorias e taxa média de ${nf(A.cfg.taxa_media, 2)}% de cartão e Pix. Sem aluguel e salários.`, ir: { aba: 'margem' } };
  }
  // o que falta
  if (/falt|zerad|acabou|ruptura|sem estoque/.test(q)) {
    const f = [...A.falta, ...A.sumiram].filter(x => !loja || x.loja.id === loja.id).sort((a, b) => !!b.essencial - !!a.essencial);
    const an = [];
    if (f.length) {
      const perde = f.reduce((s, x) => s + (x.status === 'sumiu' ? x.rPrev : x.r) * x.preco, 0), ess = f.filter(x => x.essencial).length;
      an.push(`${f.length} ${f.length === 1 ? 'produto' : 'produtos'} em falta, deixando de vender cerca de ${brl(Math.round(perde))} por dia${ess ? `. ${ess} ${ess === 1 ? 'é' : 'são'} da lista "não pode faltar"` : ''}.`);
      if (A.cd) { const tem = f.filter(x => (A.saldoDe(A.cd.id, x.p.id).q || 0) > 0).length; an.push(tem ? `${tem} ${tem === 1 ? 'tem' : 'têm'} estoque no CD: dá para resolver hoje no abastecimento.` : 'Nenhum deles tem estoque no CD: precisa comprar.'); }
      if (!loja) { const c = new Map(); f.forEach(x => c.set(x.loja.nome, (c.get(x.loja.nome) || 0) + 1)); const t = [...c].sort((a, b) => b[1] - a[1])[0]; if (t && t[1] > 1) an.push(`A loja com mais faltas é a ${t[0]} (${t[1]}).`); }
    }
    return { tipo: 'falta', titulo: `Em falta ${onde}`, analise: an, linhas: f.length ? f.slice(0, 15).map(x => [`${bonito(x.p.nome)}${loja ? '' : ' · ' + x.loja.nome}`, x.status === 'sumiu' ? 'parou de vender' : 'zerado', x.essencial ? 'bad' : 'warn']) : [['Nada em falta', '—']], nota: f.length > 15 ? `E mais ${f.length - 15}.` : '', ir: { aba: 'loja', loja: loja?.id } };
  }
  // abastecer
  if (/levar|abastec|repor|reposi|mandar/.test(q)) {
    const l = loja || A.lojas[0];
    const it = A.itensLoja.filter(x => x.loja.id === l.id && x.levar > 0 && x.status !== 'parado').sort((a, b) => b.levar - a.levar);
    const an = [];
    if (it.length) {
      const val = it.reduce((s, x) => s + x.levar * (x.custo || 0), 0), urg = it.filter(x => x.status === 'falta' || x.status === 'sumiu' || (x.dias != null && x.dias <= 2));
      an.push(`São ${it.length} ${it.length === 1 ? 'produto' : 'produtos'}${val ? `, cerca de ${brl(Math.round(val))} a preço de custo` : ''}: ${qtdPorProduto(it, bonito)}.`);
      if (urg.length) an.push(`Priorize ${urg.length} que já faltam ou acabam em até 2 dias: ${urg.slice(0, 3).map(x => bonito(x.p.nome)).join(', ')}${urg.length > 3 ? ' e outros' : ''}.`);
    }
    return { tipo: 'levar', titulo: `Levar para a ${l.nome}`, analise: an, linhas: it.length ? it.slice(0, 15).map(x => [bonito(x.p.nome), nf(x.levar)]) : [['Nada para levar agora', '—']], nota: it.length > 15 ? `E mais ${it.length - 15}. A lista completa está em Abastecimento.` : '', ir: { aba: 'abs', loja: l.id } };
  }
  // comprar
  if (/compr|pedido|fornecedor/.test(q)) {
    const an = [];
    if (A.compra.length) {
      const top = [...A.compra].sort((a, b) => (b.urgente - a.urgente) || (b.valor - a.valor))[0];
      an.push(fraseCompra(top, X.hoje, bonito));
      const hj = new Date(X.hoje + 'T12:00:00'), grupos = new Map();
      for (const x of A.compra) if (x.agenda) { const g = grupos.get(x.agenda.id) || { nome: x.agenda.nome, p1: x.agenda.p1, n: 0, v: 0 }; g.n++; g.v += x.valor; grupos.set(x.agenda.id, g); }
      for (const g of grupos.values()) an.push(`${g.nome}: pedir ${diaTxt(g.p1, hj)}, ${g.n} ${g.n === 1 ? 'produto' : 'produtos'}, ${brl(Math.round(g.v))}.`);
      const urg = A.compra.filter(x => x.urgente), tot = A.resumo.compraValor || 1, top3 = [...A.compra].sort((a, b) => b.valor - a.valor).slice(0, 3);
      if (urg.length) an.push(`${urg.length} ${urg.length === 1 ? 'item é urgente' : 'itens são urgentes'}: o CD não aguenta até o fornecedor entregar.`);
      an.push(`${top3.map(x => bonito(x.p.nome)).join(', ')} somam ${nf(top3.reduce((s, x) => s + x.valor, 0) / tot * 100)}% do valor do pedido.`);
      const fs = new Set(A.compra.map(x => x.fornecedor).filter(Boolean)); if (fs.size) an.push(`Envolve ${fs.size} ${fs.size === 1 ? 'fornecedor' : 'fornecedores'} pelas últimas notas.`);
    }
    return { tipo: 'comprar', titulo: 'Lista de compras do CD', analise: an, linhas: A.compra.length ? [...A.compra.slice(0, 12).map(x => [bonito(x.p.nome), `${qtdCompra(x)} · ${brl(Math.round(x.valor))}`, x.urgente ? 'warn' : '']), ['Total', brl(Math.round(A.resumo.compraValor)), 'tot']] : [['O CD está coberto', '—']], ir: { aba: 'compra' } };
  }
  // parados
  if (/parad|encalh|nao vende|sem venda|tirar do/.test(q)) {
    const p = A.parados.filter(x => !loja || x.loja.id === loja.id).sort((a, b) => b.preso - a.preso);
    const an = [];
    if (p.length) { const preso = p.reduce((s, x) => s + x.preso, 0); an.push(`${brl(Math.round(preso))} de dinheiro parado na prateleira em ${p.length} ${p.length === 1 ? 'produto' : 'produtos'}.`); an.push(`Comece por ${bonito(p[0].p.nome)} (${brl(Math.round(p[0].preso))}): leve para uma loja onde ele vende ou faça uma promoção.`); }
    return { tipo: 'parados', titulo: `Parados ${onde}`, analise: an, linhas: p.length ? p.slice(0, 12).map(x => [`${bonito(x.p.nome)}${loja ? '' : ' · ' + x.loja.nome}`, `${nf(x.saldo)} un · ${brl(Math.round(x.preso))}`]) : [['Nenhum produto parado', '—']], ir: { aba: 'parado' } };
  }
  // mais vendidos
  if (/mais vend|top|campe|carro.chefe|giro/.test(q)) {
    const m = new Map();
    for (const v of X.base.produtos || []) if (!loja || v.local_id === loja.id) m.set(v.produto_id, (m.get(v.produto_id) || 0) + n(v.bruto90));
    const r = [...m].sort((a, b) => b[1] - a[1]).slice(0, 10), nome = id => A.itensLoja.find(x => x.p.id === id)?.p.nome;
    const an = [], tot = [...m.values()].reduce((s, v) => s + v, 0);
    if (tot && r.length >= 3) an.push(`Os 3 primeiros fazem ${nf(r.slice(0, 3).reduce((s, x) => s + x[1], 0) / tot * 100)}% do faturamento ${onde}.`);
    const risco = r.map(([id]) => A.itensLoja.find(x => x.p.id === id && (!loja || x.loja.id === loja.id) && ['falta', 'sumiu', 'acaba'].includes(x.status))).filter(Boolean);
    if (risco.length) an.push(`Cuidado: ${risco.slice(0, 3).map(x => `${bonito(x.p.nome)} (${x.status === 'acaba' ? 'acabando' : 'em falta'} na ${x.loja.nome})`).join(', ')}.`);
    else if (r.length) an.push('Nenhum dos campeões está em falta agora.');
    return { tipo: 'top', titulo: `Mais vendidos ${onde} (90 dias)`, analise: an, linhas: r.filter(x => nome(x[0])).map(([id, v], i) => [`${i + 1}. ${bonito(nome(id))}`, brl(v)]), ir: { tela: 'fin' } };
  }
  // produto sozinho: ficha rápida
  if (prod) return { ...responder('quando acaba ' + pergunta, A, X, M, V, brl, bonito), solo: true };
  // loja sozinha: resumo da loja
  if (loja) {
    const m = M.lojas.find(x => x.loja.id === loja.id), f = [...A.falta, ...A.sumiram].filter(x => x.loja.id === loja.id).length;
    const mg = A.margemLoja.find(x => x.loja.id === loja.id), s = V.porLoja.find(x => x.loja.id === loja.id);
    const an = [], rede = A.margemLoja.filter(x => x.margem != null), mr = rede.length ? rede.reduce((s, x) => s + x.lucro, 0) / rede.reduce((s, x) => s + x.bruto - x.semCusto, 0) : null;
    if (m?.aoVivo && m.semAnt) { const v = varia(m.sem7, m.semAnt); an.push(v >= 0 ? `Semana ${v}% melhor que a anterior.` : `Semana ${-v}% pior que a anterior.`); }
    if (m?.aoVivo && m.meta && M.frac >= 0.12) an.push(m.st === 'ok' ? 'Hoje está no ritmo da meta.' : `Hoje está abaixo do normal para esta hora (${brl(m.hoje)} de ${brl(m.esperado)}).`);
    if (f) { const ff = [...A.falta, ...A.sumiram].filter(x => x.loja.id === loja.id); an.push(`${f} em falta, perdendo perto de ${brl(Math.round(ff.reduce((s, x) => s + (x.status === 'sumiu' ? x.rPrev : x.r) * x.preco, 0)))} por dia.`); }
    if (mg?.margem != null && mr != null) an.push(`Margem ${mg.margem >= mr ? 'acima' : 'abaixo'} da média da rede (${nf(mr * 100, 1)}%).`);
    return { tipo: 'loja', titulo: loja.nome, analise: an, linhas: [['Hoje', m?.aoVivo ? `${brl(m.hoje)} (meta ${brl(m.meta)})` : 'sem venda no PagNow hoje'], ['Últimos 7 dias', brl(m?.sem7 || 0) + (m?.aoVivo && m?.semAnt ? ` (${m.sem7 >= m.semAnt ? '+' : ''}${nf((m.sem7 / m.semAnt - 1) * 100)}% vs semana anterior)` : '')], ['Em falta', String(f), f ? 'bad' : ''], ['Margem 90 dias', mg?.margem != null ? nf(mg.margem * 100, 1) + '%' : '—'], ['Ocorrências 7 dias', String(s?.tot7 || 0)]], nota: fonte(loja) ? 'Esta loja ainda vende pelo sistema antigo' + fonte(loja) + '.' : '', ir: { aba: 'loja', loja: loja.id } };
  }
  return { tipo: 'nada', titulo: 'Não entendi a pergunta', linhas: [], nota: 'Pergunte sobre vendas, metas, faltas, quando um produto acaba, o que levar ou comprar, margem, parados, caixas, ocorrências ou contas. Para dúvidas de uso, comece com "como" (ex.: como estorno uma venda?). Pode citar a loja e o período (hoje, ontem, semana, mês).', sugestoes: true };
}

// ---------------- bate-papo: a conversa lembra a loja, o produto, o período e o assunto da pergunta anterior ----------------
// "Quanto vendeu ontem na Tríade?" → "e na Smile?" → "e a semana?" → "qual a margem dela?"
const SEGUE = /^(e|tambem|agora|mesma coisa)\b/;
const PRON_LOJA = /\b(dela|nela|nessa loja|dessa loja|desta loja|nesta loja|essa loja|la)\b/;
const PRON_PROD = /\b(dele|nele|desse|deste|esse produto|desse produto|ele|dessa|deste item)\b/;
const PER_RE = /\b(anteontem|ontem|hoje|semana|mes)\b|\d{1,3}\s*dias?/g;
const PEDE_PER = new Set(['vendas', 'ranking']);
function palavrasProd(q, p) {
  if (!p) return '';
  const nm = sa(p.nome);
  return q.split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !PARADAS.has(w) && new RegExp('\\b' + w).test(nm)).join(' ');
}
export function conversar(pergunta, ctx, A, X, M, V, brl, bonito) {
  const resp = t => responder(t, A, X, M, V, brl, bonito);
  const q = sa(pergunta).trim().replace(/[?!.]+$/, '');
  let r = resp(pergunta), ef = q;
  if (r && ctx && ctx.tipo && ctx.tipo !== 'nada') {
    const loja = acharLoja(q, A.lojas), per = periodo(q, X.hoje), segue = SEGUE.test(q), curta = q.split(/\s+/).length <= 6;
    const fraco = r.tipo === 'nada' || r.solo || (r.tipo === 'loja' && ctx.tipo !== 'loja');
    const resto = q.replace(SEGUE, '').trim();
    if (fraco && (segue || curta) && (loja || per || r.solo || segue)) {
      // mesma pergunta de antes, trocando o que foi dito agora
      const soProduto = r.solo && !loja && !per;
      if (!(soProduto && !['produto', 'margemprod'].includes(ctx.tipo))) {
        let base = ctx.q;
        if (loja && ctx.loja) base = semLoja(base, ctx.loja);
        if (per) base = base.replace(PER_RE, ' ');
        if (r.solo && ctx.prodTxt) base = base.replace(new RegExp('\\b(' + ctx.prodTxt.split(' ').join('|') + ')\\b', 'g'), ' ');
        ef = (base + ' ' + resto).replace(/\s+/g, ' ').trim();
      }
    } else if (r.tipo !== 'nada') {
      // assunto novo, mas falando da mesma loja/produto ("qual a margem dela?", "e o que falta?")
      let add = '';
      if (!loja && ctx.loja && (PRON_LOJA.test(q) || segue)) add += ' na ' + sa(ctx.loja.nome);
      if (!r.prod && ctx.prodTxt && PRON_PROD.test(q)) add += ' ' + ctx.prodTxt;
      if (segue && !per && ctx.perTxt && PEDE_PER.has(r.tipo)) add += ' ' + ctx.perTxt;
      if (add) ef = (resto + add).trim();
    }
    if (ef !== q) { const r2 = resp(ef); if (r2 && r2.tipo !== 'nada') { r = r2; r.contexto = true; } else ef = q; }
  }
  if (!r) return null;
  const lojaEf = acharLoja(ef, A.lojas), perEf = (ef.match(PER_RE) || []).join(' ');
  r.ctx = { q: ef, tipo: r.tipo, loja: lojaEf, prodTxt: palavrasProd(semLoja(ef, lojaEf), r.prod), perTxt: perEf };
  r.seguir = seguir(r, lojaEf, A).filter(t => !(/ontem/i.test(t) && /ontem/.test(perEf)) && !(/semana/i.test(t) && /semana/.test(perEf)) && !(/m[eê]s/i.test(t) && /\bmes\b/.test(perEf)));
  return r;
}
// próximas perguntas que fazem sentido depois desta resposta
function seguir(r, loja, A) {
  const outra = A.lojas.find(l => l.id !== loja?.id && !/lira/i.test(l.nome)) || null;
  const nomeCurto = l => l.nome.split(/\s+/)[0];
  const S = {
    vendas: ['E ontem?', 'E a semana?', loja ? 'O que falta nela?' : 'Qual loja vende mais?'],
    ranking: ['E a margem por loja?', 'Como está a meta?', 'Mais vendidos'],
    meta: ['Quanto vendeu hoje?', 'Os caixas estão no ar?', 'O que falta na rede?'],
    seguranca: ['E no mês?', 'Os caixas estão no ar?'],
    caixas: ['Cancelamentos de hoje', 'Quanto vendeu hoje?'],
    contas: ['Margem por loja', 'Quanto vendeu no mês?'],
    margemx: ['Produtos abaixo do custo', 'Margem por loja', 'Margem menor que 20%'],
    produto: ['Qual a margem dele?', outra ? `E na ${nomeCurto(outra)}?` : 'O que comprar?'],
    margemprod: ['Quando acaba ele?', 'Produtos abaixo do custo'],
    margem: ['Margem menor que 20%', 'Produtos abaixo do custo', 'Qual loja vende mais?'],
    falta: [loja ? `O que levar para a ${nomeCurto(loja)}?` : 'O que comprar?', 'Mais vendidos'],
    levar: ['O que falta nela?', 'O que comprar?'],
    comprar: ['O que falta na rede?', 'Produtos parados'],
    parados: ['Mais vendidos', 'Margem por loja'],
    top: ['O que falta na rede?', 'Margem por loja'],
    loja: ['O que falta nela?', 'Quanto vendeu ontem nela?', 'Qual a margem dela?'],
  };
  return (S[r.tipo] || []).filter(Boolean).slice(0, 3);
}

// "quais itens foram vendidos no Benvinda às 21h17?", "o que vendeu hoje na Tríade?", "venda das 21:17"
// devolve { loja, dia, hora: { h, m } | null } quando a pergunta pede os produtos de vendas; a busca é feita na tela
export function pedidoItens(pergunta, lojas, hoje) {
  const q = sa(pergunta).replace(/[?!.]+$/, '').trim();
  if (!q || /mais vend|menos vend|acaba|margem|parad|ranking|comprar|falta/.test(q)) return null;
  const hm = q.match(/\b(?:as|a|das|de|pelas|perto das)?\s*(\d{1,2})\s*(?:h|:|horas?\b)\s*(\d{2})?\b/);
  const hora = hm && +hm[1] < 24 && (!hm[2] || +hm[2] < 60) ? { h: +hm[1], m: hm[2] != null ? +hm[2] : null } : null;
  const pedeProd = /\b(itens?|produtos?|o que|que coisas?)\b/.test(q) && /\b(vend|compr|lev|sai)\w*/.test(q);
  const pedeVenda = hora && /\b(vendas?|compras?|vendid\w*|vendeu|comprou|comprad\w*)\b/.test(q);
  if (!pedeProd && !pedeVenda) return null;
  const per = periodo(q, hoje);
  if (per && per.de !== per.ate) return null; // período longo fica com o resumo de vendas
  return { loja: acharLoja(q, lojas), dia: per ? per.de : hoje, hora };
}
