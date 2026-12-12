import { fuso, hojeNoFuso, inicioDoDia } from './fuso.js?v=1';
// Cupons de desconto (Painel › Vendas › Cupons).
// O cliente digita o código no caixa ou no app; o servidor confere e calcula o desconto (rpc cupom_calcular).
// Cada cupom pode ter um beneficiário (síndico, subsíndico, unidade/casa, colaborador, parceiro) e uma
// bonificação: o Painel soma o que foi comprado com o cupom e mostra quanto o beneficiário tem a receber.
// Nada é apagado: cupom que não serve mais é desativado (o histórico fica).

const TIPOS_BEN = [
  ['sindico', 'Síndico'], ['subsindico', 'Subsíndico'], ['unidade', 'Unidade / casa'],
  ['colaborador', 'Colaborador'], ['parceiro', 'Parceiro'], ['outro', 'Outro'],
];
const NOME_BEN = Object.fromEntries(TIPOS_BEN);
// sugestão da Inteligência quando ainda não há cupom parecido para comparar
const PADRAO = { sindico: { v: 5, b: 3 }, subsindico: { v: 5, b: 2 }, unidade: { v: 3, b: 2 }, colaborador: { v: 10, b: 0 }, parceiro: { v: 10, b: 0 }, outro: { v: 5, b: 0 } };
const ALFA = 'ACDEFHJKMNPRTUVWXY34679';
const PERIODOS = [['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias'], ['tudo', 'Desde o início']];
const G = { lista: null, res: new Map(), colab: [], st: 'ativos', tipo: '', loja: '', q: '', ord: 'vendido', per: '30' };

const semAc = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nf = n => (+n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const dataC = iso => iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '';
const normCod = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
const aleatorio = n => { const r = crypto.getRandomValues(new Uint32Array(n)); return [...r].map(x => ALFA[x % ALFA.length]).join(''); };
const vencido = c => c.valido_ate && new Date(c.valido_ate) < new Date();
const esgotado = c => c.limite_total && (G.res.get(c.id)?.usosTotal || 0) >= c.limite_total;
const valorTxt = (c, brl) => c.tipo === 'percentual' ? nf(c.valor) + '%' : brl(c.valor);
const situacao = c => !c.ativo ? ['Inativo', ''] : vencido(c) ? ['Vencido', 'warn'] : esgotado(c) ? ['Esgotado', 'warn'] : ['Ativo', 'ok'];

export async function telaCupons(C) {
  const { $, esc, S } = C, M = $('#main'), t0 = S.tela;
  M.innerHTML = `<div class="head"><div><h1>Cupons de desconto</h1><p>O cliente digita o código no caixa ou no app, antes de pagar. Dê um cupom ao síndico, a uma unidade ou a um colaborador e acompanhe quanto foi comprado com ele para bonificar quem indicou.</p></div>
    <div class="row"><button class="btn" id="cuInt">Preencher com a Inteligência</button><button class="btn pri" id="cuNovo">Novo cupom</button></div></div>
    <div id="cuCorpo"><p class="vazio">Carregando…</p></div>`;
  $('#cuNovo').onclick = () => editar(C, null);
  $('#cuInt').onclick = () => editar(C, null, true);
  try { await carregar(C); } catch (e) { const el = $('#cuCorpo'); if (el) el.innerHTML = `<p class="vazio">Não foi possível carregar: ${esc(e.message)}</p>`; return; }
  if (S.tela !== t0) return;
  lista(C);
}

async function carregar(C) {
  const { sb, S } = C;
  const desde = G.per === 'tudo' ? null : new Date(Date.now() - (+G.per) * 864e5).toISOString();
  const [cu, rp, rt, co] = await Promise.all([
    sb.from('cupons').select('*').eq('empresa_id', S.emp.id).order('criado_em', { ascending: false }),
    sb.rpc('cupons_resumo', { p_desde: desde, p_ate: null }),
    sb.rpc('cupons_resumo', { p_desde: null, p_ate: null }),
    sb.from('colaboradores').select('id,nome,funcao,desconto_pct,ativo').eq('empresa_id', S.emp.id).order('nome'),
  ]);
  if (cu.error) throw cu.error;
  G.lista = cu.data || [];
  G.colab = co.data || [];
  G.res = new Map();
  for (const r of rp.data || []) G.res.set(r.cupom_id, { usos: +r.usos, desconto: +r.desconto, vendido: +r.vendido, ultimo: r.ultimo });
  for (const r of rt.data || []) { const a = G.res.get(r.cupom_id) || { usos: 0, desconto: 0, vendido: 0, ultimo: null }; a.usosTotal = +r.usos; a.ultimoTotal = r.ultimo; G.res.set(r.cupom_id, a); }
}

function lista(C) {
  const { $, esc, brl, S } = C, el = $('#cuCorpo'); if (!el) return;
  const R = id => G.res.get(id) || { usos: 0, desconto: 0, vendido: 0 };
  const bonus = c => c.bonus_pct ? Math.round(R(c.id).vendido * c.bonus_pct / 100) : 0;
  const q = semAc(G.q.trim());
  let L = G.lista.filter(c => {
    const st = situacao(c)[0];
    if (G.st === 'ativos' && st !== 'Ativo') return false;
    if (G.st === 'parados' && st === 'Ativo') return false;
    if (G.tipo && (c.beneficiario_tipo || '') !== G.tipo) return false;
    if (G.loja && c.locais?.length && !c.locais.includes(G.loja)) return false;
    return !q || semAc([c.codigo, c.nome, c.beneficiario, c.obs].join(' ')).includes(q);
  });
  L.sort({
    vendido: (a, b) => R(b.id).vendido - R(a.id).vendido || a.codigo.localeCompare(b.codigo),
    usos: (a, b) => R(b.id).usos - R(a.id).usos || a.codigo.localeCompare(b.codigo),
    bonus: (a, b) => bonus(b) - bonus(a) || a.codigo.localeCompare(b.codigo),
    nome: (a, b) => (a.beneficiario || a.nome || a.codigo).localeCompare(b.beneficiario || b.nome || b.codigo),
    novo: (a, b) => b.criado_em.localeCompare(a.criado_em),
    vence: (a, b) => (a.valido_ate || '9999').localeCompare(b.valido_ate || '9999'),
  }[G.ord]);
  const ativos = G.lista.filter(c => situacao(c)[0] === 'Ativo');
  const tot = [...G.res.values()].reduce((s, r) => ({ usos: s.usos + r.usos, vendido: s.vendido + r.vendido, desconto: s.desconto + r.desconto }), { usos: 0, vendido: 0, desconto: 0 });
  const bonTot = G.lista.reduce((s, c) => s + bonus(c), 0);
  const nPer = PERIODOS.find(p => p[0] === G.per)[1].toLowerCase();
  const lojas = S.locais.filter(l => l.ativo && l.tipo !== 'cd');
  const nomeLoja = id => S.locais.find(l => l.id === id)?.nome || '—';
  const cont = k => G.lista.filter(c => { const st = situacao(c)[0]; return k === 'todos' || (k === 'ativos' ? st === 'Ativo' : st !== 'Ativo'); }).length;
  el.innerHTML = `<div class="grid4" style="margin-bottom:18px">
      <div class="kpi"><span>Cupons ativos</span><b class="num">${ativos.length}</b><small>${G.lista.length} cadastrados</small></div>
      <div class="kpi"><span>Compras com cupom</span><b class="num">${tot.usos}</b><small>${nPer}</small></div>
      <div class="kpi"><span>Vendido com cupom</span><b class="num">${brl(tot.vendido)}</b><small>desconto dado ${brl(tot.desconto)}</small></div>
      <div class="kpi"><span>Bonificação a pagar</span><b class="num">${brl(bonTot)}</b><small>aos beneficiários, ${nPer}</small></div></div>
    <div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">
      ${[['ativos', 'Ativos'], ['parados', 'Inativos e vencidos'], ['todos', 'Todos']].map(([k, n]) => `<button class="prchip${G.st === k ? ' on' : ''}" data-st="${k}">${n}<span class="num">${cont(k)}</span></button>`).join('')}
      <span class="sp"></span>
      <select id="cuPer" style="width:160px" aria-label="Período">${PERIODOS.map(([k, n]) => `<option value="${k}" ${G.per === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap">
      <input type="search" id="cuQ" placeholder="Buscar código, nome ou beneficiário" value="${esc(G.q)}" style="max-width:280px">
      <select id="cuTipo" style="width:180px"><option value="">Todos os beneficiários</option>${TIPOS_BEN.map(([k, n]) => `<option value="${k}" ${G.tipo === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <select id="cuLoja" style="width:180px"><option value="">Todas as lojas</option>${lojas.map(l => `<option value="${l.id}" ${G.loja === l.id ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select>
      <select id="cuOrd" style="width:190px">${[['vendido', 'Mais vendido'], ['usos', 'Mais usado'], ['bonus', 'Maior bonificação'], ['nome', 'Beneficiário (A a Z)'], ['novo', 'Mais recentes'], ['vence', 'Vence primeiro']].map(([k, n]) => `<option value="${k}" ${G.ord === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Cupom</th><th>Beneficiário</th><th class="n">Desconto</th><th>Lojas</th><th class="n">Compras</th><th class="n">Vendido</th><th class="n">Bonificação</th><th>Situação</th><th></th></tr></thead><tbody>
    ${L.map(c => { const r = R(c.id), [st, cl] = situacao(c); return `<tr>
      <td><b class="num" style="letter-spacing:.06em">${esc(c.codigo)}</b>${c.nome && c.nome !== c.codigo ? `<div class="mu sm">${esc(c.nome)}</div>` : ''}</td>
      <td>${c.beneficiario ? `<b>${esc(c.beneficiario)}</b>` : '<span class="mu">—</span>'}${c.beneficiario_tipo ? `<div class="mu sm">${NOME_BEN[c.beneficiario_tipo] || ''}</div>` : ''}</td>
      <td class="n num"><b>${valorTxt(c, brl)}</b>${c.minimo ? `<div class="mu sm">a partir de ${brl(c.minimo)}</div>` : ''}</td>
      <td>${c.locais?.length ? esc(c.locais.map(nomeLoja).join(', ')) : '<span class="mu">Todas</span>'}</td>
      <td class="n num">${r.usos || '<span class="mu">—</span>'}${c.limite_total ? `<div class="mu sm">${r.usosTotal || 0} de ${c.limite_total}</div>` : ''}</td>
      <td class="n num">${r.vendido ? brl(r.vendido) : '<span class="mu">—</span>'}</td>
      <td class="n num">${c.bonus_pct ? `<b>${brl(bonus(c))}</b><div class="mu sm">${nf(c.bonus_pct)}% do vendido</div>` : '<span class="mu">—</span>'}</td>
      <td><span class="pill ${cl}">${st}</span>${c.valido_ate ? `<div class="mu sm">até ${dataC(c.valido_ate)}</div>` : ''}</td>
      <td class="n" style="white-space:nowrap"><button class="btn sm" data-uso="${c.id}">Compras</button> <button class="btn sm" data-ed="${c.id}">Editar</button></td></tr>`; }).join('')
      || `<tr><td colspan="9" class="vazio">${G.lista.length ? 'Nenhum cupom com esses filtros.' : 'Nenhum cupom ainda. Toque em "Novo cupom" ou em "Preencher com a Inteligência" para criar o primeiro, por exemplo o do síndico do condomínio.'}</td></tr>`}
    </tbody></table></div>
    <p class="mu sm" style="margin-top:12px">A bonificação é o percentual do que foi comprado com o cupom (já com o desconto) no período escolhido. O pagamento ao beneficiário é feito por fora; aqui fica o valor para conferir.</p>`;
  el.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { G.st = b.dataset.st; lista(C); });
  const qi = $('#cuQ'); qi.oninput = () => { G.q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { lista(C); const n = $('#cuQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  $('#cuTipo').onchange = e => { G.tipo = e.target.value; lista(C); };
  $('#cuLoja').onchange = e => { G.loja = e.target.value; lista(C); };
  $('#cuOrd').onchange = e => { G.ord = e.target.value; lista(C); };
  $('#cuPer').onchange = async e => { G.per = e.target.value; el.style.opacity = '.5'; try { await carregar(C); } finally { el.style.opacity = ''; } lista(C); };
  el.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editar(C, G.lista.find(c => c.id === b.dataset.ed)));
  el.querySelectorAll('[data-uso]').forEach(b => b.onclick = () => compras(C, G.lista.find(c => c.id === b.dataset.uso)));
}

// Inteligência: código, nome e valores a partir do beneficiário, olhando os cupons parecidos que já existem
function sugerir(tipo, nomeBen, colab) {
  const parecidos = G.lista.filter(c => c.beneficiario_tipo === tipo && c.ativo);
  const moda = k => { const m = new Map(); parecidos.forEach(c => { const v = +c[k] || 0; m.set(v, (m.get(v) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0]; };
  const p = PADRAO[tipo] || PADRAO.outro;
  let valor = parecidos.length ? moda('valor') : p.v, bonus = parecidos.length ? moda('bonus_pct') : p.b, por;
  if (tipo === 'colaborador' && colab) { valor = Math.max(1, Math.round(+colab.desconto_pct || 0)) || p.v; bonus = 0; por = `${colab.nome} tem ${nf(colab.desconto_pct)}% de desconto no cadastro de colaboradores.`; }
  else por = parecidos.length ? `${parecidos.length} ${parecidos.length === 1 ? 'cupom de' : 'cupons de'} ${NOME_BEN[tipo].toLowerCase()} já usam ${nf(valor)}% de desconto.` : `Primeiro cupom de ${NOME_BEN[tipo].toLowerCase()}: comece com ${nf(valor)}% e ajuste.`;
  const base = semAc(nomeBen).toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(/\s+/).filter(Boolean);
  const pref = { sindico: 'SIND', subsindico: 'SUB', unidade: 'CASA', colaborador: '', parceiro: 'PARC', outro: '' }[tipo] || '';
  // cupom de 100% (ou de colaborador) vale dinheiro: código aleatório, difícil de adivinhar
  let codigo = valor >= 50 || tipo === 'colaborador' ? (base[0] || 'EQ').slice(0, 6) + aleatorio(6) : (pref + (base[0] || '') + (tipo === 'unidade' ? (base.slice(1).join('') || '') : '')).slice(0, 14) + aleatorio(2);
  if (normCod(codigo).length < 6) codigo = normCod(codigo) + aleatorio(6 - normCod(codigo).length);
  const nome = nomeBen ? `${NOME_BEN[tipo]}: ${nomeBen}` : NOME_BEN[tipo];
  return { codigo: normCod(codigo), nome: nome.slice(0, 80), valor, bonus, por };
}

function editar(C, c, comInt) {
  const { esc, brl, modal, fechar, toast, sb, S } = C, novo = !c;
  c = c || { codigo: '', nome: '', tipo: 'percentual', valor: 10, minimo: null, locais: null, valido_ate: null, limite_total: null, beneficiario: '', beneficiario_tipo: 'sindico', colaborador_id: null, bonus_pct: null, obs: '', ativo: true };
  const lojas = S.locais.filter(l => l.ativo && l.tipo !== 'cd');
  const R = G.res.get(c.id);
  document.getElementById('modal').classList.add('wide');
  modal(`<h2>${novo ? 'Novo cupom' : 'Editar cupom'}</h2><p class="mu sm">O cliente digita o código no caixa ou no app. O desconto é conferido no servidor, com os preços da loja.</p>
    <div style="display:grid;gap:14px;margin-top:16px">
     <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <label class="f" style="flex:1;min-width:170px">Quem é bonificado<select id="cuBenT">${TIPOS_BEN.map(([k, n]) => `<option value="${k}" ${c.beneficiario_tipo === k ? 'selected' : ''}>${n}</option>`).join('')}<option value="" ${!c.beneficiario_tipo ? 'selected' : ''}>Ninguém (cupom geral)</option></select></label>
      <label class="f" style="flex:2;min-width:220px" id="cuBenL">Nome do beneficiário<input id="cuBen" maxlength="120" value="${esc(c.beneficiario || '')}" placeholder="Ex.: Maria, síndica do Village"></label>
      <label class="f" style="flex:2;min-width:220px;display:none" id="cuColL">Colaborador<select id="cuCol"><option value="">Escolha</option>${G.colab.filter(x => x.ativo || x.id === c.colaborador_id).map(x => `<option value="${x.id}" ${c.colaborador_id === x.id ? 'selected' : ''}>${esc(x.nome)}${x.funcao ? ' · ' + esc(x.funcao) : ''} (${nf(x.desconto_pct)}%)</option>`).join('')}</select></label></div>
     <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><button class="btn sm" id="cuIa" type="button">Preencher com a Inteligência</button><span class="mu sm" id="cuIaT" style="flex:1;min-width:200px"></span></div>
     <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <label class="f" style="flex:1;min-width:200px">Código do cupom<div class="row" style="gap:8px"><input id="cuCod" maxlength="20" value="${esc(c.codigo)}" placeholder="Ex.: SINDMARIA" style="text-transform:uppercase;letter-spacing:.08em;font-weight:700" ${novo ? '' : 'readonly'}>${novo ? '<button class="btn sm" id="cuGer" type="button" title="Gerar um código difícil de adivinhar">Gerar</button>' : ''}</div></label>
      <label class="f" style="flex:2;min-width:220px">Nome do cupom (aparece para o cliente)<input id="cuNome" maxlength="80" value="${esc(c.nome || '')}" placeholder="Ex.: Síndico: Maria"></label></div>
     <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <label class="f" style="flex:1;min-width:150px">Tipo de desconto<select id="cuTipoD"><option value="percentual" ${c.tipo === 'percentual' ? 'selected' : ''}>Percentual (%)</option><option value="valor" ${c.tipo === 'valor' ? 'selected' : ''}>Valor fixo (R$)</option></select></label>
      <label class="f" style="flex:1;min-width:120px">Desconto<input id="cuVal" inputmode="decimal" value="${c.tipo === 'valor' ? nf(c.valor / 100) : nf(c.valor)}"></label>
      <label class="f" style="flex:1;min-width:150px">Compra mínima (R$)<input id="cuMin" inputmode="decimal" value="${c.minimo ? nf(c.minimo / 100) : ''}" placeholder="Sem mínimo"></label>
      <label class="f" style="flex:1;min-width:150px">Bonificação ao beneficiário (%)<input id="cuBon" inputmode="decimal" value="${c.bonus_pct ? nf(c.bonus_pct) : ''}" placeholder="Sem bonificação"></label></div>
     <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <label class="f" style="flex:1;min-width:160px">Válido até<input id="cuAte" type="date" value="${c.valido_ate ? c.valido_ate.slice(0, 10) : ''}"></label>
      <label class="f" style="flex:1;min-width:160px">Limite de usos (total)<input id="cuLim" inputmode="numeric" value="${c.limite_total || ''}" placeholder="Sem limite"></label>
      <div class="f" style="flex:2;min-width:240px">Lojas onde vale<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${lojas.map(l => `<label class="prchip" style="cursor:pointer"><input type="checkbox" data-loja="${l.id}" ${c.locais?.includes(l.id) ? 'checked' : ''} style="accent-color:var(--y)"> ${esc(l.nome)}</label>`).join('')}</div><small class="mu">Nenhuma marcada: vale em todas.</small></div></div>
     <label class="f">Observação (só no Painel)<input id="cuObs" maxlength="300" value="${esc(c.obs || '')}" placeholder="Ex.: combinado com o condomínio em dezembro"></label>
     <div class="aviso" id="cuAviso" style="display:none"></div>
     ${novo ? '' : `<label class="lembrar"><input type="checkbox" id="cuAtv" ${c.ativo ? 'checked' : ''}> Ativo (desativado, o caixa e o app recusam o código; o histórico fica)</label>${R?.usosTotal ? `<p class="mu sm">Usado ${R.usosTotal} ${R.usosTotal === 1 ? 'vez' : 'vezes'}, a última em ${dataC(R.ultimoTotal)}.</p>` : ''}`}
     <p class="erro" id="cuErr" style="color:var(--badt);font-size:13px;min-height:18px"></p></div>
    <div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="cuOk">Salvar</button></div>`);
  const $m = s => document.getElementById(s);
  const colab = () => G.colab.find(x => x.id === $m('cuCol').value);
  const benNome = () => $m('cuBenT').value === 'colaborador' ? (colab()?.nome || '') : $m('cuBen').value.trim();
  const num = v => +String(v || '').replace(/\./g, '').replace(',', '.') || 0;
  const tipoBen = () => {
    const col = $m('cuBenT').value === 'colaborador';
    $m('cuColL').style.display = col ? '' : 'none';
    $m('cuBenL').style.display = col || !$m('cuBenT').value ? 'none' : '';
  };
  const aviso = () => {
    const pct = $m('cuTipoD').value === 'percentual' ? num($m('cuVal').value) : 0, a = $m('cuAviso');
    const curto = normCod($m('cuCod').value).length < 8;
    a.style.display = pct >= 50 ? '' : 'none';
    a.innerHTML = pct >= 50 ? `<b>Cupom de ${nf(pct)}% vale como dinheiro.</b>&nbsp;Use um código difícil de adivinhar${curto ? ' (toque em Gerar)' : ''}, marque só as lojas certas e não divulgue. ${pct >= 100 ? 'Com 100%, a compra sai sem pagamento e sem nota fiscal e entra no estoque como venda de R$ 0,00.' : ''}` : '';
  };
  tipoBen(); aviso();
  $m('cuBenT').onchange = () => { tipoBen(); };
  $m('cuCol').onchange = () => { const x = colab(); if (x && !$m('cuNome').value.trim()) $m('cuNome').value = `Colaborador: ${x.nome}`.slice(0, 80); };
  $m('cuTipoD').onchange = aviso; $m('cuVal').oninput = aviso; $m('cuCod').oninput = aviso;
  if ($m('cuGer')) $m('cuGer').onclick = () => { const b = semAc(benNome()).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); $m('cuCod').value = (b || 'BEEP') + aleatorio(6); aviso(); };
  const preencher = () => {
    const tipo = $m('cuBenT').value || 'outro', s = sugerir(tipo, benNome(), colab());
    if (novo) $m('cuCod').value = s.codigo;
    $m('cuNome').value = s.nome; $m('cuTipoD').value = 'percentual'; $m('cuVal').value = nf(s.valor); $m('cuBon').value = s.bonus ? nf(s.bonus) : '';
    $m('cuIaT').textContent = 'Sugestão: ' + s.por + ' Confira antes de salvar.'; aviso();
  };
  $m('cuIa').onclick = preencher;
  if (comInt) $m('cuIaT').textContent = 'Escolha quem é bonificado e o nome, depois toque em "Preencher com a Inteligência".';
  $m('cuOk').onclick = async e => {
    const err = $m('cuErr'); err.textContent = '';
    const codigo = normCod($m('cuCod').value), tipo = $m('cuTipoD').value, bt = $m('cuBenT').value || null;
    if (codigo.length < 4) { err.textContent = 'O código precisa ter de 4 a 20 letras ou números'; return; }
    let valor = num($m('cuVal').value);
    if (tipo === 'percentual') { if (valor <= 0 || valor > 100) { err.textContent = 'Desconto em % deve ser de 1 a 100'; return; } valor = Math.round(valor); }
    else { valor = Math.round(valor * 100); if (valor <= 0) { err.textContent = 'Digite o valor do desconto'; return; } }
    const bonus = num($m('cuBon').value); if (bonus < 0 || bonus > 100) { err.textContent = 'Bonificação deve ser de 0 a 100%'; return; }
    const lim = parseInt($m('cuLim').value, 10);
    if (bt === 'colaborador' && !$m('cuCol').value) { err.textContent = 'Escolha o colaborador'; return; }
    const locais = [...document.querySelectorAll('[data-loja]:checked')].map(x => x.dataset.loja);
    const ate = $m('cuAte').value;
    const row = {
      nome: $m('cuNome').value.trim() || null, tipo, valor, minimo: Math.round(num($m('cuMin').value) * 100) || null,
      locais: locais.length ? locais : null, valido_ate: ate ? new Date(inicioDoDia(ate).getTime() + 864e5 - 1000).toISOString() : null,
      limite_total: lim > 0 ? lim : null, beneficiario_tipo: bt, beneficiario: bt === 'colaborador' ? (colab()?.nome || null) : (bt ? $m('cuBen').value.trim() || null : null),
      colaborador_id: bt === 'colaborador' ? $m('cuCol').value : null, bonus_pct: bonus || null, obs: $m('cuObs').value.trim() || null,
      atualizado_em: new Date().toISOString(),
    };
    if (!novo) row.ativo = $m('cuAtv').checked;
    e.target.disabled = true;
    const r = novo ? await sb.from('cupons').insert({ ...row, codigo, empresa_id: S.emp.id, escopo: 'loja', criado_por: S.user?.id || null }) : await sb.from('cupons').update(row).eq('id', c.id);
    if (r.error) { e.target.disabled = false; err.textContent = /duplicate|unique/i.test(r.error.message) ? 'Já existe um cupom com este código. Escolha outro.' : r.error.message; return; }
    fechar(); toast(novo ? `Cupom ${codigo} criado` : 'Cupom salvo'); await carregar(C); lista(C);
  };
}

// compras feitas com o cupom (para conferir e bonificar)
async function compras(C, c) {
  const { esc, brl, modal, sb, S } = C;
  document.getElementById('modal').classList.add('wide');
  modal(`<h2>Compras com o cupom ${esc(c.codigo)}</h2><p class="mu sm">${c.beneficiario ? esc(c.beneficiario) + ' · ' : ''}${valorTxt(c, brl)} de desconto${c.bonus_pct ? ` · bonificação de ${nf(c.bonus_pct)}%` : ''}</p><div id="cuUsos" style="margin-top:14px"><p class="mu sm">Carregando…</p></div>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-close>Fechar</button></div>`);
  const r = await sb.from('cupom_usos').select('valor,usado_em,venda_id,vendas(total,local_id,status)').eq('cupom_id', c.id).order('usado_em', { ascending: false }).limit(500);
  const el = document.getElementById('cuUsos'); if (!el) return;
  if (r.error) { el.innerHTML = `<p class="vazio">Não foi possível carregar: ${esc(r.error.message)}</p>`; return; }
  const L = (r.data || []).filter(u => u.vendas?.status === 'paga');
  const nomeLoja = id => S.locais.find(l => l.id === id)?.nome || '—';
  const vend = L.reduce((s, u) => s + (u.vendas?.total || 0), 0), desc = L.reduce((s, u) => s + u.valor, 0);
  el.innerHTML = L.length ? `<div class="grid4" style="margin-bottom:14px"><div class="kpi"><span>Compras</span><b class="num">${L.length}</b></div><div class="kpi"><span>Vendido</span><b class="num">${brl(vend)}</b></div><div class="kpi"><span>Desconto dado</span><b class="num">${brl(desc)}</b></div><div class="kpi"><span>Bonificação</span><b class="num">${c.bonus_pct ? brl(Math.round(vend * c.bonus_pct / 100)) : '—'}</b></div></div>
    <div class="tblwrap" style="max-height:50vh;overflow:auto"><table class="tbl"><thead><tr><th>Quando</th><th>Loja</th><th class="n">Pago</th><th class="n">Desconto</th></tr></thead><tbody>
    ${L.map(u => `<tr><td class="num">${new Date(u.usado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(nomeLoja(u.vendas?.local_id))}</td><td class="n num">${brl(u.vendas?.total || 0)}</td><td class="n num">${brl(u.valor)}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="vazio">Nenhuma compra com este cupom ainda.</p>';
}
