// Promoções (Painel › Vender › Promoções).
// Tipos: De/Por, % de desconto, A partir de N, Leve N pague M, Kit/Combo e Perto de vencer.
// A conta é a de promocoes.js (raiz), a mesma do caixa, do app do cliente e do servidor (funções pdv e cartao).
// Perto de vencer: vale para os produtos que o abastecedor marcou com vencimento próximo em cada loja
// (Estoque › Vencimentos). O aviso diário das 8h ao dono e ao gerente lembra de criar ou de conferir a promoção.
// Nada é apagado: promoção que não serve mais é pausada ou encerrada (o resultado fica).
import { fuso, hojeNoFuso, inicioDoDia } from './fuso.js?v=1';
import '../promocoes.js?v=1'; // mesma conta do caixa e do servidor (define window.PagNowPromo)

const TIPOS = [
  { k: 'preco_fixo', n: 'De/Por', d: 'O produto sai por um preço menor. O caixa mostra o "de" riscado.', ic: '<path d="M4 7h11M4 12h7M4 17h11"/><path d="M15 15l5 5M20 15l-5 5"/>' },
  { k: 'percentual', n: '% de desconto', d: 'Desconto em % nos produtos ou categorias escolhidos.', ic: '<circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/><path d="M19 5L5 19"/>' },
  { k: 'progressivo', n: 'A partir de', d: 'Levando a quantidade mínima, cada unidade sai mais barata.', ic: '<path d="M4 20V14M10 20V10M16 20V6M22 20V3"/>' },
  { k: 'leve_pague', n: 'Leve e pague', d: 'Leve 3, pague 2: a mais barata sai de graça. Pode misturar os produtos da promoção.', ic: '<rect x="3" y="8" width="5" height="12" rx="1"/><rect x="10" y="8" width="5" height="12" rx="1"/><rect x="17" y="8" width="5" height="12" rx="1" stroke-dasharray="2 2"/><path d="M5.5 4v2M12.5 4v2"/>' },
  { k: 'combo', n: 'Kit/Combo', d: 'Um conjunto de produtos por um preço fechado. O desconto entra quando o kit está completo.', ic: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>' },
  { k: 'vencer', n: 'Perto de vencer', d: 'Desconto automático nos produtos que vencem em poucos dias em cada loja, pela data do abastecimento.', ic: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>' },
];
const TIPO = Object.fromEntries(TIPOS.map(t => [t.k, t]));
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const PERIODOS = [['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias'], ['tudo', 'Desde o início']];
const G = { lista: null, res: new Map(), cats: [], venc: [], st: 'ativas', tipo: '', loja: '', q: '', ord: 'vendido', per: '30' };

const semAc = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nf = n => (+n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const num = v => +String(v ?? '').replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.') || 0;
const cent = v => Math.round(num(v) * 100);
const reais = c => c ? (c / 100).toFixed(2).replace('.', ',') : '';
const dataC = iso => iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '';
const diaLocal = iso => iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: fuso() }) : '';
const svg = (ic, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic}</svg>`;

function situacao(p) {
  const agora = Date.now();
  if (p.fim && Date.parse(p.fim) < agora) return ['Encerrada', ''];
  if (!p.ativa) return ['Pausada', ''];
  if (Date.parse(p.inicio) > agora) return ['Agendada', 'new'];
  return ['No ar', 'ok'];
}

// texto da regra para a lista e para o caixa
function regraTxt(p, brl) {
  const r = p.regra || {};
  switch (p.tipo) {
    case 'preco_fixo': return `Por ${brl(r.preco || 0)}`;
    case 'percentual': return `${nf(r.pct)}% de desconto`;
    case 'progressivo': return `A partir de ${r.min}: ${brl(r.preco || 0)} cada`;
    case 'leve_pague': return `Leve ${r.leve}, pague ${r.pague}`;
    case 'combo': return `Kit por ${brl(r.preco || 0)}`;
    case 'vencer': return `${nf(r.pct)}% vencendo em até ${r.dias} dias`;
  }
  return '';
}

export async function telaPromocoes(C) {
  const { $, esc, S } = C, M = $('#main'), t0 = S.tela;
  M.innerHTML = `<div class="head"><div><h1>Promoções</h1><p>De/Por, % de desconto, A partir de, Leve e pague, Kit/Combo e Perto de vencer. O caixa e o app mostram a aba Promoções, as Ofertas do Dia e o selo em cada produto; o desconto sai na hora e vai na nota fiscal.</p></div>
    <div class="row"><button class="btn" id="prInt">Preencher com a Inteligência</button><button class="btn pri" id="prNova">Nova promoção</button></div></div>
    <div id="prCorpo"><p class="vazio">Carregando…</p></div>`;
  $('#prNova').onclick = () => escolherTipo(C);
  $('#prInt').onclick = () => escolherTipo(C, true);
  try { await carregar(C); } catch (e) { const el = $('#prCorpo'); if (el) el.innerHTML = `<p class="vazio">Não foi possível carregar: ${esc(e.message)}</p>`; return; }
  if (S.tela !== t0) return;
  lista(C);
  // vindo de Estoque › Vencimentos ou do aviso: abre a promoção Perto de vencer
  if (sessionStorage.getItem('prAbrir') === 'vencer') { sessionStorage.removeItem('prAbrir'); abrirVencer(C); }
}

async function carregar(C) {
  const { sb, S } = C;
  const desde = G.per === 'tudo' ? null : new Date(Date.now() - (+G.per) * 864e5).toISOString();
  const hoje = hojeNoFuso(), ate = new Date(Date.parse(hoje + 'T12:00:00Z') + 30 * 864e5).toISOString().slice(0, 10);
  const [pr, rs, ct, vc] = await Promise.all([
    sb.from('promocoes').select('*').eq('empresa_id', S.emp.id).order('criado_em', { ascending: false }),
    sb.rpc('promocoes_resumo', { p_desde: desde }),
    sb.from('categorias').select('id,nome,pai_id').eq('empresa_id', S.emp.id).order('nome'),
    sb.from('produto_validades').select('produto_id,local_id,validade,qtd,movimentacoes(desfeita_em)').eq('empresa_id', S.emp.id).is('resolvido_em', null).gte('validade', hoje).lte('validade', ate).order('validade').limit(2000),
  ]);
  if (pr.error) throw pr.error;
  G.lista = pr.data || [];
  G.cats = ct.data || [];
  G.venc = (vc.data || []).filter(v => !v.movimentacoes?.desfeita_em);
  G.res = new Map();
  for (const r of rs.data || []) G.res.set(r.promocao_id, { vendas: +r.vendas, unidades: +r.unidades, desconto: +r.desconto, vendido: +r.vendido, ultimo: r.ultimo });
}

const lojasDe = S => S.locais.filter(l => l.ativo && l.tipo !== 'cd');
const precoEm = (S, prod, loja) => {
  const l = S.precos.filter(x => x.produto_id === prod && (!loja || x.local_id === loja) && x.preco > 0);
  if (!l.length) return 0;
  const m = new Map(); l.forEach(x => m.set(x.preco, (m.get(x.preco) || 0) + 1));
  return [...m].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
};
const nomeProd = (S, id) => S.produtos.find(p => p.id === id)?.nome || 'Produto';
const diasAte = v => Math.round((Date.parse(v + 'T12:00:00Z') - Date.parse(hojeNoFuso() + 'T12:00:00Z')) / 864e5);

function lista(C) {
  const { $, esc, brl, S } = C, el = $('#prCorpo'); if (!el) return;
  const R = id => G.res.get(id) || { vendas: 0, unidades: 0, desconto: 0, vendido: 0 };
  const q = semAc(G.q.trim());
  const nomeLoja = id => S.locais.find(l => l.id === id)?.nome || '—';
  const passa = (p, st) => {
    const s = situacao(p)[0];
    if (st === 'ativas' && !(s === 'No ar' || s === 'Agendada')) return false;
    if (st === 'paradas' && (s === 'No ar' || s === 'Agendada')) return false;
    return true;
  };
  let L = G.lista.filter(p => passa(p, G.st) && (!G.tipo || p.tipo === G.tipo) && (!G.loja || !p.locais?.length || p.locais.includes(G.loja))
    && (!q || semAc([p.nome, regraTxt(p, brl), (p.escopo_ids || []).map(id => nomeProd(S, id)).join(' ')].join(' ')).includes(q)));
  L.sort({
    vendido: (a, b) => R(b.id).vendido - R(a.id).vendido || a.nome.localeCompare(b.nome),
    desconto: (a, b) => R(b.id).desconto - R(a.id).desconto || a.nome.localeCompare(b.nome),
    vendas: (a, b) => R(b.id).vendas - R(a.id).vendas || a.nome.localeCompare(b.nome),
    nome: (a, b) => a.nome.localeCompare(b.nome),
    novo: (a, b) => b.criado_em.localeCompare(a.criado_em),
    fim: (a, b) => (a.fim || '9999').localeCompare(b.fim || '9999'),
  }[G.ord]);
  const noAr = G.lista.filter(p => situacao(p)[0] === 'No ar');
  const tot = [...G.res.values()].reduce((s, r) => ({ vendas: s.vendas + r.vendas, vendido: s.vendido + r.vendido, desconto: s.desconto + r.desconto }), { vendas: 0, vendido: 0, desconto: 0 });
  const nPer = PERIODOS.find(p => p[0] === G.per)[1].toLowerCase();
  const base = G.lista.filter(p => passa(p, G.st) && (!G.loja || !p.locais?.length || p.locais.includes(G.loja)));
  const lojas = lojasDe(S);

  // Perto de vencer: o que vence nos próximos dias e se já tem promoção
  const pv = G.lista.find(p => p.tipo === 'vencer' && situacao(p)[0] === 'No ar');
  const diasPv = pv ? +pv.regra?.dias || 7 : 7;
  const lotes = G.venc.filter(v => diasAte(v.validade) <= diasPv);
  const prods = new Set(lotes.map(v => v.produto_id));
  const venc = `<section class="card prv${pv ? ' on' : prods.size ? ' alerta' : ''}">
    <span class="prv-ic">${svg(TIPO.vencer.ic, 22)}</span>
    <div class="prv-tx"><b>${prods.size ? `${prods.size} ${prods.size === 1 ? 'produto vence' : 'produtos vencem'} em até ${diasPv} dias nas lojas` : `Nenhum produto vencendo em até ${diasPv} dias`}</b>
    <span class="mu sm">${pv ? `Promoção "${esc(pv.nome)}" no ar: ${nf(pv.regra?.pct)}% de desconto sai sozinho no caixa e no app para esses produtos.`
      : prods.size ? 'Crie a promoção Perto de vencer para girar antes de perder. O desconto entra e sai sozinho, conforme a data de cada lote.'
      : 'A data vem do abastecimento (Estoque › Vencimentos). Com a promoção criada, o desconto entra sozinho quando um produto chegar perto de vencer.'}</span>
    ${prods.size ? `<span class="prv-l mu sm">${[...prods].slice(0, 6).map(id => { const v = lotes.find(x => x.produto_id === id); return `${esc(nomeProd(S, id))} (${esc(nomeLoja(v.local_id))}, ${diasAte(v.validade) === 0 ? 'vence hoje' : dataC(v.validade + 'T12:00:00Z')})`; }).join(' · ')}${prods.size > 6 ? ` e mais ${prods.size - 6}` : ''}</span>` : ''}</div>
    <button class="btn ${pv ? '' : 'pri'}" id="prVenc">${pv ? 'Ajustar' : 'Criar promoção'}</button></section>`;

  el.innerHTML = `${venc}
    <div class="grid4" style="margin:18px 0">
      <div class="kpi"><span>Promoções no ar</span><b class="num">${noAr.length}</b><small>${G.lista.length} cadastradas</small></div>
      <div class="kpi"><span>Compras com promoção</span><b class="num">${nf(tot.vendas)}</b><small>${nPer}</small></div>
      <div class="kpi"><span>Vendido em promoção</span><b class="num">${brl(tot.vendido)}</b><small>já com o desconto</small></div>
      <div class="kpi"><span>Desconto dado</span><b class="num">${brl(tot.desconto)}</b><small>${nPer}</small></div></div>
    <div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">
      ${[['ativas', 'No ar e agendadas'], ['paradas', 'Pausadas e encerradas'], ['todas', 'Todas']].map(([k, n]) => `<button class="prchip${G.st === k ? ' on' : ''}" data-st="${k}">${n}<span class="num">${G.lista.filter(p => passa(p, k)).length}</span></button>`).join('')}
      <span class="sp"></span>
      <select id="prPer" style="width:160px" aria-label="Período do resultado">${PERIODOS.map(([k, n]) => `<option value="${k}" ${G.per === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <button class="prchip${!G.tipo ? ' on' : ''}" data-tp="">Todos os tipos<span class="num">${base.length}</span></button>
      ${TIPOS.map(t => `<button class="prchip${G.tipo === t.k ? ' on' : ''}" data-tp="${t.k}">${t.n}<span class="num">${base.filter(p => p.tipo === t.k).length}</span></button>`).join('')}</div>
    <div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap">
      <input type="search" id="prQ" placeholder="Buscar promoção ou produto" value="${esc(G.q)}" style="max-width:280px">
      <select id="prLoja" style="width:180px" aria-label="Loja"><option value="">Todas as lojas</option>${lojas.map(l => `<option value="${l.id}" ${G.loja === l.id ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select>
      <select id="prOrd" style="width:190px" aria-label="Ordenar">${[['vendido', 'Mais vendido'], ['desconto', 'Maior desconto dado'], ['vendas', 'Mais compras'], ['nome', 'Nome (A a Z)'], ['novo', 'Mais recentes'], ['fim', 'Termina primeiro']].map(([k, n]) => `<option value="${k}" ${G.ord === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Promoção</th><th>Tipo</th><th>Produtos</th><th>Lojas</th><th>Quando</th><th class="n">Compras</th><th class="n">Vendido</th><th class="n">Desconto</th><th>Situação</th><th></th></tr></thead><tbody>
    ${L.map(p => { const r = R(p.id), [st, cl] = situacao(p); return `<tr>
      <td><b>${esc(p.nome)}</b><div class="mu sm">${esc(regraTxt(p, brl))}${p.no_carrossel ? ' · Ofertas do Dia' : ''}</div></td>
      <td><span class="prtp">${svg(TIPO[p.tipo]?.ic || '', 15)}${esc(TIPO[p.tipo]?.n || p.tipo)}</span></td>
      <td class="prps">${esc(produtosTxt(p, S))}</td>
      <td>${p.locais?.length ? esc(p.locais.map(nomeLoja).join(', ')) : '<span class="mu">Todas</span>'}</td>
      <td class="sm">${quandoTxt(p)}</td>
      <td class="n num">${r.vendas || '<span class="mu">—</span>'}</td>
      <td class="n num">${r.vendido ? brl(r.vendido) : '<span class="mu">—</span>'}</td>
      <td class="n num">${r.desconto ? brl(r.desconto) : '<span class="mu">—</span>'}</td>
      <td><span class="pill ${cl}">${st}</span></td>
      <td class="n"><button class="btn sm" data-ed="${p.id}">Editar</button></td></tr>`; }).join('')
      || `<tr><td colspan="10" class="vazio">${G.lista.length ? 'Nenhuma promoção com esses filtros.' : 'Nenhuma promoção ainda. Toque em "Nova promoção" para criar a primeira.'}</td></tr>`}
    </tbody></table></div>
    <p class="mu sm" style="margin-top:12px">Cada produto entra em uma promoção só: se duas valem para o mesmo item, o caixa aplica a que dá mais desconto ao cliente. O cupom de desconto vale por cima do preço da promoção. Vendas de teste não entram no resultado.</p>`;
  el.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { G.st = b.dataset.st; lista(C); });
  el.querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { G.tipo = b.dataset.tp; lista(C); });
  const qi = $('#prQ'); qi.oninput = () => { G.q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { lista(C); const n = $('#prQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  $('#prLoja').onchange = e => { G.loja = e.target.value; lista(C); };
  $('#prOrd').onchange = e => { G.ord = e.target.value; lista(C); };
  $('#prPer').onchange = async e => { G.per = e.target.value; el.style.opacity = '.5'; try { await carregar(C); } finally { el.style.opacity = ''; } lista(C); };
  $('#prVenc').onclick = () => abrirVencer(C);
  el.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editar(C, G.lista.find(p => p.id === b.dataset.ed)));
}

function produtosTxt(p, S) {
  if (p.tipo === 'vencer') return 'Os que vencem logo em cada loja';
  if (p.tipo === 'combo') return (p.regra?.itens || []).map(i => `${i.qtd}× ${nomeProd(S, i.produto_id)}`).join(' + ');
  if (p.escopo === 'loja') return 'Loja inteira';
  if (p.escopo === 'categorias') return (p.escopo_ids || []).map(id => G.cats.find(c => c.id === id)?.nome || 'Categoria').join(', ');
  const n = (p.escopo_ids || []).map(id => nomeProd(S, id));
  return n.slice(0, 3).join(', ') + (n.length > 3 ? ` e mais ${n.length - 3}` : '');
}
function quandoTxt(p) {
  const t = [];
  if (Date.parse(p.inicio) > Date.now()) t.push('de ' + dataC(p.inicio));
  t.push(p.fim ? 'até ' + dataC(p.fim) : 'sem data para acabar');
  if (p.dias?.length && p.dias.length < 7) t.push(p.dias.map(d => DIAS[d]).join(', '));
  if (p.hora_inicio && p.hora_fim) t.push(`${p.hora_inicio.slice(0, 5)} às ${p.hora_fim.slice(0, 5)}`);
  return t.join(' · ');
}

function abrirVencer(C) {
  const pv = G.lista.find(p => p.tipo === 'vencer' && situacao(p)[0] !== 'Encerrada');
  editar(C, pv || null, 'vencer', !pv);
}

function escolherTipo(C, comInt) {
  const { modal, esc } = C;
  document.getElementById('modal').classList.add('wide');
  modal(`<h2>Nova promoção</h2><p class="mu sm">Escolha o tipo. Dá para mudar os detalhes depois.</p>
    <div class="prtipos">${TIPOS.map(t => `<button class="prtipo" data-k="${t.k}">${svg(t.ic, 24)}<b>${esc(t.n)}</b><span>${esc(t.d)}</span></button>`).join('')}</div>
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-close>Cancelar</button></div>`);
  document.querySelectorAll('.prtipo').forEach(b => b.onclick = () => editar(C, null, b.dataset.k, comInt));
}

// Inteligência: sugestão de regra a partir do preço, do custo e do que já existe
function sugerir(C, tipo, ids, loja) {
  const { S, brl } = C;
  const p0 = ids[0], preco = p0 ? precoEm(S, p0, loja) : 0, custo = p0 ? (S.produtos.find(p => p.id === p0)?.custo || 0) : 0;
  const piso = custo ? Math.ceil(custo * 1.1) : 0; // nunca abaixo de custo + 10%
  const r = {}, por = [];
  if (tipo === 'vencer') {
    const ja = G.venc.length;
    Object.assign(r, { pct: 30, dias: 7 });
    por.push(`30% para produtos que vencem em até 7 dias é o padrão do varejo para girar antes de perder.${ja ? ` Hoje há ${ja} ${ja === 1 ? 'lote' : 'lotes'} vencendo em até 30 dias.` : ''} Depois de vencido, o produto sai da promoção e o aviso manda retirar.`);
  } else if (tipo === 'preco_fixo') {
    const alvo = preco ? Math.max(piso, Math.round(preco * 0.9 / 10) * 10 - 10) : 0;
    if (alvo && alvo < preco) { r.preco = alvo; por.push(`${brl(preco)} por ${brl(alvo)} (cerca de 10% abaixo${custo ? `, ainda ${brl(alvo - custo)} acima do custo` : ''}).`); }
    else por.push('Escolha um produto para a sugestão de preço.');
  } else if (tipo === 'percentual') { r.pct = 10; por.push('10% é o desconto que mais vende sem apertar a margem nos mercadinhos.'); }
  else if (tipo === 'progressivo') {
    r.min = 3; const alvo = preco ? Math.max(piso, Math.round(preco * 0.9 / 10) * 10 - 1) : 0;
    if (alvo && alvo < preco) { r.preco = alvo; por.push(`A partir de 3 unidades, ${brl(alvo)} cada (de ${brl(preco)}). Funciona bem para bebidas.`); }
    else por.push('A partir de 3 unidades. Escolha o produto para a sugestão de preço.');
  } else if (tipo === 'leve_pague') { Object.assign(r, { leve: 3, pague: 2 }); por.push('Leve 3, pague 2 dá 33% de desconto: use em produto com margem alta ou parado.'); }
  else if (tipo === 'combo') {
    const base = ids.reduce((s, id) => s + precoEm(S, id, loja), 0);
    if (base) { r.preco = Math.round(base * 0.85 / 10) * 10 - 9; por.push(`Os itens somam ${brl(base)}; o kit por ${brl(r.preco)} dá 15% de desconto.`); }
    else por.push('Escolha os produtos do kit para a sugestão de preço.');
  }
  return { r, por: por.join(' ') };
}

function editar(C, p, tipoNovo, comInt) {
  const { esc, brl, modal, fechar, toast, sb, S } = C, novo = !p;
  const tipo = p?.tipo || tipoNovo || 'preco_fixo';
  p = p || { nome: '', tipo, regra: {}, escopo: tipo === 'percentual' ? 'produtos' : 'produtos', escopo_ids: [], locais: null, dias: null, hora_inicio: null, hora_fim: null, inicio: new Date().toISOString(), fim: null, limite_por_venda: null, no_carrossel: true, ativa: true };
  const lojas = lojasDe(S);
  const r = { ...(p.regra || {}) };
  const itensKit = (r.itens || []).map(i => ({ ...i }));
  let ids = tipo === 'combo' ? itensKit.map(i => i.produto_id) : [...(p.escopo_ids || [])];
  let escopo = p.escopo || 'produtos';
  const t = TIPO[tipo];
  const usaEscopo = ['percentual', 'leve_pague'].includes(tipo); // podem ser categoria ou loja inteira
  const lojaRef = () => (p.locais?.[0]) || lojas[0]?.id;
  document.getElementById('modal').classList.add('wide');
  const campos = {
    preco_fixo: `<label class="f" style="flex:1;min-width:160px">Preço "Por" (R$)<input id="rPreco" inputmode="decimal" value="${reais(r.preco)}" placeholder="Ex.: 9,90"></label>`,
    percentual: `<label class="f" style="flex:1;min-width:140px">Desconto (%)<input id="rPct" inputmode="numeric" value="${r.pct || ''}" placeholder="Ex.: 10"></label>`,
    progressivo: `<label class="f" style="flex:1;min-width:140px">A partir de (unidades)<input id="rMin" inputmode="numeric" value="${r.min || 3}"></label><label class="f" style="flex:1;min-width:160px">Preço de cada (R$)<input id="rPreco" inputmode="decimal" value="${reais(r.preco)}" placeholder="Ex.: 8,99"></label>`,
    leve_pague: `<label class="f" style="flex:1;min-width:120px">Leve<input id="rLeve" inputmode="numeric" value="${r.leve || 3}"></label><label class="f" style="flex:1;min-width:120px">Pague<input id="rPague" inputmode="numeric" value="${r.pague || 2}"></label>`,
    combo: `<label class="f" style="flex:1;min-width:160px">Preço do kit (R$)<input id="rPreco" inputmode="decimal" value="${reais(r.preco)}" placeholder="Ex.: 16,31"></label>`,
    vencer: `<label class="f" style="flex:1;min-width:140px">Desconto (%)<input id="rPct" inputmode="numeric" value="${r.pct || 30}"></label><label class="f" style="flex:1;min-width:180px">Vencendo em até (dias)<input id="rDias" inputmode="numeric" value="${r.dias || 7}"></label>`,
  }[tipo];
  modal(`<h2><span class="prtp big">${svg(t.ic, 20)}${esc(t.n)}</span> ${novo ? '' : '· editar'}</h2><p class="mu sm">${esc(t.d)}</p>
    <div style="display:grid;gap:14px;margin-top:16px">
     <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><button class="btn sm" id="prIa" type="button">Preencher com a Inteligência</button><span class="mu sm" id="prIaT" style="flex:1;min-width:200px"></span></div>
     <label class="f">Nome (aparece no caixa e no app)<input id="prNome" maxlength="60" value="${esc(p.nome)}" placeholder="${tipo === 'vencer' ? 'Ex.: Últimos dias' : tipo === 'combo' ? 'Ex.: Kit café da manhã' : 'Ex.: Cerveja gelada'}"></label>
     <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">${campos}</div>
     ${tipo === 'vencer' ? `<div class="aviso">Vale para os produtos que o abastecedor registrou com vencimento próximo em cada loja. O desconto entra sozinho no dia certo e sai quando o lote é marcado como Vendido ou Retirado em Estoque › Vencimentos. Produto vencido não entra: o aviso manda retirar da loja.</div>` : `
     <div class="f">${tipo === 'combo' ? 'Produtos do kit' : 'Produtos'}
      ${usaEscopo ? `<div class="row" style="gap:6px;margin:6px 0 8px;flex-wrap:wrap">${[['produtos', 'Produtos escolhidos'], ['categorias', 'Categorias'], ['loja', 'Loja inteira']].map(([k, n]) => `<button type="button" class="prchip${escopo === k ? ' on' : ''}" data-esc="${k}">${n}</button>`).join('')}</div>` : ''}
      <div id="prEscopo"></div></div>`}
     <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <label class="f" style="flex:1;min-width:150px">Começa em<input id="prIni" type="date" value="${diaLocal(p.inicio) || hojeNoFuso()}"></label>
      <label class="f" style="flex:1;min-width:150px">Termina em<input id="prFim" type="date" value="${p.fim ? diaLocal(p.fim) : ''}"></label>
      <label class="f" style="flex:1;min-width:120px">Das<input id="prH1" type="time" value="${p.hora_inicio ? p.hora_inicio.slice(0, 5) : ''}"></label>
      <label class="f" style="flex:1;min-width:120px">Até<input id="prH2" type="time" value="${p.hora_fim ? p.hora_fim.slice(0, 5) : ''}"></label></div>
     <div class="f">Dias da semana<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${DIAS.map((d, i) => `<label class="prchip" style="cursor:pointer"><input type="checkbox" data-dia="${i}" ${!p.dias?.length || p.dias.includes(i) ? 'checked' : ''} style="accent-color:var(--y)"> ${d}</label>`).join('')}</div><small class="mu">Sem horário: vale o dia todo. Termina em vazio: sem data para acabar.</small></div>
     <div class="f">Lojas onde vale<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${lojas.map(l => `<label class="prchip" style="cursor:pointer"><input type="checkbox" data-loja="${l.id}" ${p.locais?.includes(l.id) ? 'checked' : ''} style="accent-color:var(--y)"> ${esc(l.nome)}</label>`).join('')}</div><small class="mu">Nenhuma marcada: vale em todas.</small></div>
     <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      ${tipo === 'vencer' || tipo === 'leve_pague' ? '' : `<label class="f" style="flex:1;min-width:200px">Limite por compra (${tipo === 'combo' ? 'kits' : 'unidades'})<input id="prLim" inputmode="numeric" value="${p.limite_por_venda || ''}" placeholder="Sem limite"></label>`}
      <label class="lembrar" style="flex:2;min-width:240px;min-height:42px"><input type="checkbox" id="prDest" ${p.no_carrossel ? 'checked' : ''}> Mostrar nas Ofertas do Dia (faixa de destaque no caixa e no app)</label></div>
     <div id="prPrev"></div>
     ${novo ? '' : `<label class="lembrar"><input type="checkbox" id="prAtv" ${p.ativa ? 'checked' : ''}> No ar (desmarcado, a promoção fica pausada; o resultado continua aqui)</label>`}
     <p class="erro" id="prErr" style="color:var(--badt);font-size:13px;min-height:18px"></p></div>
    <div class="row" style="justify-content:space-between;margin-top:6px">${novo ? '<span></span>' : '<button class="btn" id="prEnc">Encerrar agora</button>'}<div class="row"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="prOk">${novo ? 'Criar promoção' : 'Salvar'}</button></div></div>`);
  const $m = s => document.getElementById(s);
  const lojasSel = () => [...document.querySelectorAll('[data-loja]:checked')].map(x => x.dataset.loja);

  // escolha de produtos (busca + lista marcada) ou categorias
  const desenharEscopo = () => {
    const box = $m('prEscopo'); if (!box) return;
    if (escopo === 'loja') { box.innerHTML = '<p class="mu sm">Vale para todos os produtos à venda nas lojas escolhidas.</p>'; previa(); return; }
    if (escopo === 'categorias') {
      const pais = G.cats.filter(c => !c.pai_id);
      box.innerHTML = G.cats.length ? `<div class="row" style="gap:6px;flex-wrap:wrap">${pais.map(c => `<label class="prchip" style="cursor:pointer"><input type="checkbox" data-cat="${c.id}" ${ids.includes(c.id) ? 'checked' : ''} style="accent-color:var(--y)"> ${esc(c.nome)}</label>`).join('')}</div><small class="mu">A categoria leva junto as subcategorias.</small>` : '<p class="mu sm">Nenhuma categoria cadastrada. Use "Produtos escolhidos".</p>';
      box.querySelectorAll('[data-cat]').forEach(x => x.onchange = () => { ids = [...box.querySelectorAll('[data-cat]:checked')].map(y => y.dataset.cat); previa(); });
      previa(); return;
    }
    const loja = lojaRef();
    box.innerHTML = `<div class="prsel">${ids.map(id => { const kit = itensKit.find(i => i.produto_id === id); return `<span class="prsel-i"><b>${esc(nomeProd(S, id))}</b><span class="mu sm num">${brl(precoEm(S, id, loja))}</span>${tipo === 'combo' ? `<input class="prq" data-q="${id}" inputmode="numeric" value="${kit?.qtd || 1}" aria-label="Quantidade no kit">` : ''}<button type="button" class="prx" data-rm="${id}" aria-label="Tirar">×</button></span>`; }).join('') || '<span class="mu sm">Nenhum produto escolhido.</span>'}</div>
      <div class="prpbusca"><input type="search" id="prBusca" placeholder="Buscar produto pelo nome ou código de barras" autocomplete="off"><div id="prRes" class="prres"></div></div>`;
    const res = $m('prRes'), bi = $m('prBusca');
    bi.oninput = () => {
      const q = semAc(bi.value.trim());
      if (q.length < 2) { res.innerHTML = ''; return; }
      const ws = q.split(/\s+/);
      const achados = S.produtos.filter(x => x.ativo && !ids.includes(x.id) && (ws.every(w => semAc(x.nome).includes(w)) || String(x.ean || '').includes(bi.value.trim()))).slice(0, 8);
      res.innerHTML = achados.map(x => `<button type="button" data-add="${x.id}"><span>${esc(x.nome)}</span><span class="mu num">${brl(precoEm(S, x.id, loja))}</span></button>`).join('') || '<p class="mu sm" style="padding:8px 10px">Nada encontrado.</p>';
      res.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { ids.push(b.dataset.add); if (tipo === 'combo') itensKit.push({ produto_id: b.dataset.add, qtd: 1 }); desenharEscopo(); $m('prBusca')?.focus(); });
    };
    box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { ids = ids.filter(x => x !== b.dataset.rm); const k = itensKit.findIndex(i => i.produto_id === b.dataset.rm); if (k >= 0) itensKit.splice(k, 1); desenharEscopo(); });
    box.querySelectorAll('[data-q]').forEach(x => x.oninput = () => { const i = itensKit.find(k => k.produto_id === x.dataset.q); if (i) i.qtd = Math.max(1, parseInt(x.value, 10) || 1); previa(); });
    previa();
  };
  document.querySelectorAll('[data-esc]').forEach(b => b.onclick = () => { if (escopo === b.dataset.esc) return; escopo = b.dataset.esc; ids = []; document.querySelectorAll('[data-esc]').forEach(x => x.classList.toggle('on', x === b)); desenharEscopo(); });

  const lerRegra = () => {
    const o = {};
    if ($m('rPreco')) o.preco = cent($m('rPreco').value);
    if ($m('rPct')) o.pct = Math.round(num($m('rPct').value));
    if ($m('rMin')) o.min = parseInt($m('rMin').value, 10) || 0;
    if ($m('rLeve')) { o.leve = parseInt($m('rLeve').value, 10) || 0; o.pague = parseInt($m('rPague').value, 10) || 0; }
    if ($m('rDias')) o.dias = parseInt($m('rDias').value, 10) || 0;
    if (tipo === 'combo') o.itens = itensKit.map(i => ({ produto_id: i.produto_id, qtd: i.qtd }));
    return o;
  };

  // prévia: como fica no caixa e aviso de margem
  const previa = () => {
    const box = $m('prPrev'); if (!box) return;
    const rg = lerRegra(), loja = lojasSel()[0] || lojaRef(), P = window.PagNowPromo;
    if (!P) { box.innerHTML = ''; return; }
    const linhas = [];
    const alvo = tipo === 'combo' ? itensKit : (escopo === 'produtos' ? ids : []).slice(0, 4).map(id => ({ produto_id: id, qtd: tipo === 'progressivo' ? (rg.min || 1) : tipo === 'leve_pague' ? (rg.leve || 1) : 1 }));
    alvo.forEach((i, k) => linhas.push({ seq: k + 1, produto_id: i.produto_id, quantidade: i.qtd, preco_unit: precoEm(S, i.produto_id, loja) }));
    if (!linhas.length || tipo === 'vencer') {
      if (tipo === 'vencer') { const n = new Set(G.venc.filter(v => diasAte(v.validade) <= (rg.dias || 7) && (!lojasSel().length || lojasSel().includes(v.local_id))).map(v => v.produto_id)).size; box.innerHTML = `<div class="prprev"><b>Hoje</b><span>${n ? `${n} ${n === 1 ? 'produto entraria' : 'produtos entrariam'} com ${rg.pct || 0}% de desconto.` : 'Nenhum produto vencendo nesse prazo agora. A promoção fica pronta para quando houver.'}</span></div>`; }
      else box.innerHTML = '';
      return;
    }
    const pr = { id: 'x', nome: '', tipo, regra: rg, ids: linhas.map(l => l.produto_id), todos: escopo === 'loja' };
    const res = P.calcular(linhas, [pr], { ms: Date.now(), dow: new Date().getDay(), min: 0 });
    const bruto = linhas.reduce((s, l) => s + l.quantidade * l.preco_unit, 0);
    const custo = linhas.reduce((s, l) => s + l.quantidade * (S.produtos.find(x => x.id === l.produto_id)?.custo || 0), 0);
    const liq = bruto - res.desconto;
    const abaixo = custo && liq < custo;
    const qtxt = linhas.map(l => `${l.quantidade}× ${nomeProd(S, l.produto_id)}`).join(' + ');
    box.innerHTML = `<div class="prprev${abaixo ? ' mal' : ''}"><b>No caixa</b><span>${esc(qtxt)}: <s class="mu">${brl(bruto)}</s> por <b class="num">${brl(liq)}</b>${res.desconto ? ` (−${brl(res.desconto)})` : ' (sem desconto: confira a regra)'}</span>${custo ? `<span class="${abaixo ? 'bad' : 'mu'}">${abaixo ? `Abaixo do custo (${brl(custo)}): vende com prejuízo.` : `Margem depois do desconto: ${brl(liq - custo)}.`}</span>` : ''}</div>`;
  };
  ['rPreco', 'rPct', 'rMin', 'rLeve', 'rPague', 'rDias'].forEach(k => { if ($m(k)) $m(k).oninput = previa; });
  document.querySelectorAll('[data-loja]').forEach(x => x.addEventListener('change', () => { desenharEscopo(); }));
  if (tipo !== 'vencer') desenharEscopo(); else previa();

  const preencher = () => {
    const s = sugerir(C, tipo, tipo === 'combo' ? itensKit.map(i => i.produto_id) : ids, lojasSel()[0] || lojaRef());
    if (s.r.preco != null && $m('rPreco')) $m('rPreco').value = reais(s.r.preco);
    if (s.r.pct != null && $m('rPct')) $m('rPct').value = s.r.pct;
    if (s.r.min != null && $m('rMin')) $m('rMin').value = s.r.min;
    if (s.r.leve != null && $m('rLeve')) { $m('rLeve').value = s.r.leve; $m('rPague').value = s.r.pague; }
    if (s.r.dias != null && $m('rDias')) $m('rDias').value = s.r.dias;
    if (!$m('prNome').value.trim()) {
      const n0 = ids[0] && tipo !== 'vencer' ? nomeProd(S, ids[0]).split(/\s+/).slice(0, 3).join(' ') : '';
      $m('prNome').value = ({ vencer: 'Últimos dias', combo: n0 ? 'Kit ' + n0 : 'Kit da casa', leve_pague: n0 ? `Leve ${s.r.leve || 3}: ${n0}` : `Leve ${s.r.leve || 3}, pague ${s.r.pague || 2}` }[tipo] || n0 || TIPO[tipo].n).slice(0, 60);
    }
    $m('prIaT').textContent = 'Sugestão: ' + s.por + ' Confira antes de salvar.';
    previa();
  };
  $m('prIa').onclick = preencher;
  if (comInt) preencher();

  if ($m('prEnc')) $m('prEnc').onclick = async e => {
    e.target.disabled = true;
    const r1 = await sb.from('promocoes').update({ fim: new Date().toISOString(), atualizado_em: new Date().toISOString() }).eq('id', p.id);
    if (r1.error) { e.target.disabled = false; $m('prErr').textContent = r1.error.message; return; }
    fechar(); toast('Promoção encerrada'); await carregar(C); lista(C);
  };

  $m('prOk').onclick = async e => {
    const err = $m('prErr'); err.textContent = '';
    const nome = $m('prNome').value.trim(), rg = lerRegra();
    if (nome.length < 3) { err.textContent = 'Dê um nome à promoção (aparece no caixa)'; return; }
    const P = window.PagNowPromo;
    if (tipo === 'preco_fixo' && !rg.preco) { err.textContent = 'Digite o preço "Por"'; return; }
    if ((tipo === 'percentual' || tipo === 'vencer') && (rg.pct < 1 || rg.pct > 90)) { err.textContent = 'Desconto de 1% a 90%'; return; }
    if (tipo === 'vencer' && (rg.dias < 1 || rg.dias > 60)) { err.textContent = 'Prazo de 1 a 60 dias'; return; }
    if (tipo === 'progressivo' && (rg.min < 2 || !rg.preco)) { err.textContent = 'A partir de 2 unidades ou mais, com o preço de cada'; return; }
    if (tipo === 'leve_pague' && !(rg.leve >= 2 && rg.pague >= 1 && rg.pague < rg.leve)) { err.textContent = 'Leve precisa ser maior que pague (ex.: leve 3, pague 2)'; return; }
    if (tipo === 'combo' && (!rg.preco || !itensKit.length || (itensKit.length === 1 && itensKit[0].qtd < 2))) { err.textContent = 'O kit precisa de 2 produtos ou mais (ou 2 unidades do mesmo) e do preço do kit'; return; }
    if (tipo !== 'vencer' && tipo !== 'combo' && escopo !== 'loja' && !ids.length) { err.textContent = escopo === 'categorias' ? 'Escolha ao menos uma categoria' : 'Escolha ao menos um produto'; return; }
    if (P && !P.regraOk({ tipo, regra: rg })) { err.textContent = 'Confira os valores da regra'; return; }
    // preço "Por" acima do preço da loja não é promoção
    if ((tipo === 'preco_fixo' || tipo === 'progressivo') && ids.some(id => precoEm(S, id, lojaRef()) && rg.preco >= precoEm(S, id, lojaRef()))) { err.textContent = 'O preço da promoção precisa ser menor que o preço do produto na loja'; return; }
    const ini = $m('prIni').value, fim = $m('prFim').value, h1 = $m('prH1').value, h2 = $m('prH2').value;
    if (fim && ini && fim < ini) { err.textContent = 'A data de fim é antes do começo'; return; }
    if ((h1 && !h2) || (!h1 && h2)) { err.textContent = 'Preencha os dois horários, ou deixe os dois vazios'; return; }
    const dias = [...document.querySelectorAll('[data-dia]:checked')].map(x => +x.dataset.dia);
    if (!dias.length) { err.textContent = 'Marque ao menos um dia da semana'; return; }
    const lim = parseInt($m('prLim')?.value || '', 10);
    const hoje = hojeNoFuso();
    const row = {
      nome, tipo, regra: rg,
      escopo: tipo === 'vencer' ? 'loja' : tipo === 'combo' ? 'produtos' : escopo,
      escopo_ids: tipo === 'vencer' || escopo === 'loja' ? [] : tipo === 'combo' ? itensKit.map(i => i.produto_id) : ids,
      locais: lojasSel().length ? lojasSel() : null,
      dias: dias.length === 7 ? null : dias,
      hora_inicio: h1 || null, hora_fim: h2 || null,
      inicio: !ini || ini <= hoje ? (novo || Date.parse(p.inicio) > Date.now() ? new Date().toISOString() : p.inicio) : inicioDoDia(ini).toISOString(),
      fim: fim ? new Date(inicioDoDia(fim).getTime() + 864e5 - 1000).toISOString() : null,
      limite_por_venda: lim > 0 ? lim : null,
      no_carrossel: $m('prDest').checked,
      atualizado_em: new Date().toISOString(),
    };
    if (!novo) row.ativa = $m('prAtv').checked;
    e.target.disabled = true;
    const r1 = novo ? await sb.from('promocoes').insert({ ...row, empresa_id: S.emp.id, ativa: true, criado_por: S.user?.id || null }) : await sb.from('promocoes').update(row).eq('id', p.id);
    if (r1.error) { e.target.disabled = false; err.textContent = /invalid input value for enum/i.test(r1.error.message) ? 'Este tipo de promoção ainda não está liberado no servidor.' : r1.error.message; return; }
    fechar(); toast(novo ? 'Promoção criada. Os caixas recebem em até 1 minuto.' : 'Promoção salva'); await carregar(C); lista(C);
  };
}
