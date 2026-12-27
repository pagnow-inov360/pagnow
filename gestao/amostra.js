import { MOTIVOS } from './movimentos.js?v=11';
import { hojeNoFuso } from './fuso.js?v=1';
// Conferência por amostragem (Estoque › Conferências): o gestor pede a contagem de alguns produtos de uma loja,
// quem abastece conta no app sem ver o saldo do sistema e o resultado aparece aqui.
// O estoque só muda quando o gestor toca em "Acertar estoque" (falta vira quebra, sobra vira contagem; as duas se desfazem em Movimentações).

const CRIT = {
  risco: { n: 'Maior risco', t: 'Produtos com mais diferença nos últimos 90 dias, os mais caros e os que mais giram' },
  aleatorio: { n: 'Sorteados', t: 'Sorteio entre os produtos com saldo ou venda na loja' },
  mais_vendidos: { n: 'Mais vendidos', t: 'Os que mais saíram nos últimos 30 dias' },
  maior_valor: { n: 'Maior valor', t: 'Onde há mais dinheiro parado na prateleira' },
  escolhidos: { n: 'Eu escolho', t: 'Você monta a lista, produto por produto' },
};
const CSS = '.catb th:last-child,.catb td:last-child{position:sticky;right:0;background:var(--p1);z-index:1;box-shadow:-10px 0 10px -10px rgba(0,0,0,.28)}@media(min-width:1366px){.catb th:last-child,.catb td:last-child{box-shadow:none}}.cagr{display:grid;gap:8px;font-size:13px;color:var(--mu);font-weight:500}.cagr .prchip{font-size:13px}.casub{display:none}@media(max-width:700px){.casub{display:block}.camo th:nth-child(2),.camo td:nth-child(2),.camo th:nth-child(3),.camo td:nth-child(3){display:none}}';
const PRAZOS = [[0, 'Hoje'], [1, 'Amanhã'], [2, 'Em 2 dias'], [3, 'Em 3 dias'], [7, 'Em 7 dias']];
const G = { st: '', loc: '', q: '', ord: 'rec', dados: null };
const nf = n => (+n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const dataH = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const dia = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}`;
const semAc = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plu = (n, a, b) => `${nf(n)} ${n === 1 ? a : b}`;
const curto = e => String(e || '').split('@')[0];
const pode = S => ['dono', 'gerente'].includes(S.papel);
const nomeLoja = (S, id) => S.locais.find(l => l.id === id)?.nome || 'Loja removida';
const ligando = m => /conferencias_amostra|conferencia_amostra|schema cache|relation|function/i.test(m || '');

const situacao = (a) => a.status === 'cancelada' ? 'cancelada' : a.status === 'aberta' ? (a.prazo < hojeNoFuso() ? 'atrasada' : 'aberta') : a.acertada_em ? 'acertada' : a.com_diferenca ? 'diferenca' : 'confere';
const SIT = {
  aberta: ['', 'Esperando contagem'], atrasada: ['warn', 'Atrasada'], diferenca: ['bad', 'Com diferença'], confere: ['ok', 'Tudo confere'], acertada: ['ok', 'Estoque acertado'], cancelada: ['', 'Cancelada'],
};
const pill = a => { const [c, t] = SIT[situacao(a)]; return `<span class="pill ${c}">${t}</span>`; };

export async function telaAmostra(C) {
  const { $, S, sb, esc } = C, t0 = S.tela;
  $('#main').innerHTML = `<div class="head"><div><h1>Conferências por amostragem</h1><p>Peça a contagem de alguns produtos de uma loja. Quem abastece conta pelo app, sem ver o saldo do sistema, e a diferença aparece aqui. O estoque só muda quando você tocar em Acertar estoque.</p></div>
    <div class="row">${pode(S) ? '<button class="btn pri" id="caNovo">Pedir conferência</button>' : ''}<button class="btn" id="caApp">App do abastecedor</button></div></div>
    <div id="caCorpo"><p class="vazio">Carregando…</p></div>`;
  $('#caApp').onclick = () => C.ir('eqab');
  if ($('#caNovo')) $('#caNovo').onclick = () => pedir(C);
  const r = await sb.from('conferencias_amostra').select('*').eq('empresa_id', S.emp.id).order('criado_em', { ascending: false }).limit(1000);
  if (S.tela !== t0) return;
  if (r.error) { $('#caCorpo').innerHTML = `<p class="vazio">${ligando(r.error.message) ? 'As conferências estão sendo ligadas no sistema. Volte em alguns minutos.' : 'Não foi possível carregar: ' + esc(r.error.message)}</p>`; return; }
  G.dados = r.data; desenhar(C);
}

function desenhar(C) {
  const { $, S, esc, brl, bonito } = C, el = $('#caCorpo'); if (!el) return;
  const T = G.dados, q = semAc(G.q.trim()), daLoja = T.filter(a => !G.loc || a.local_id === G.loc);
  const FL = { '': ['Todas', () => true], esp: ['Esperando contagem', a => a.status === 'aberta'], dif: ['Com diferença', a => situacao(a) === 'diferenca'], ok: ['Tudo confere', a => situacao(a) === 'confere'], ace: ['Acertadas', a => situacao(a) === 'acertada'], can: ['Canceladas', a => a.status === 'cancelada'] };
  const L = daLoja.filter(FL[G.st][1]).filter(a => !q || semAc(a.itens.map(i => i.nome).join(' ') + ' ' + (a.observacao || '') + ' ' + (a.criado_por_nome || '') + ' ' + (a.concluida_por_nome || '')).includes(q))
    .sort({ rec: (a, b) => b.criado_em.localeCompare(a.criado_em), prazo: (a, b) => (a.status !== 'aberta') - (b.status !== 'aberta') || a.prazo.localeCompare(b.prazo), falta: (a, b) => (b.valor_falta || 0) - (a.valor_falta || 0), loja: (a, b) => nomeLoja(S, a.local_id).localeCompare(nomeLoja(S, b.local_id), 'pt-BR') || b.criado_em.localeCompare(a.criado_em) }[G.ord]);
  const M = daLoja.filter(a => a.status === 'concluida' && Date.now() - new Date(a.concluida_em) < 30 * 864e5), ab = daLoja.filter(a => a.status === 'aberta');
  const cont = M.reduce((s, a) => s + a.resultado.length, 0), dif = M.reduce((s, a) => s + a.com_diferenca, 0), falta = M.reduce((s, a) => s + a.valor_falta, 0), sobra = M.reduce((s, a) => s + a.valor_sobra, 0), atr = ab.filter(a => situacao(a) === 'atrasada').length;
  const lojas = S.locais.filter(l => l.tipo === 'loja' && l.ativo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  el.innerHTML = `<div class="grid4" style="margin-bottom:16px">
    <div class="kpi"><span>Esperando</span><b class="num">${ab.length}</b><small>${atr ? plu(atr, 'atrasada', 'atrasadas') : 'nenhuma atrasada'}</small></div>
    <div class="kpi"><span>Acerto em 30 dias</span><b class="num">${cont ? nf(Math.round((cont - dif) / cont * 100)) + '%' : '—'}</b><small>${cont ? `${nf(cont - dif)} de ${plu(cont, 'produto confere', 'produtos conferem')}` : 'nenhuma contagem ainda'}</small></div>
    <div class="kpi"><span>Falta em 30 dias</span><b class="num"${falta ? ' style="color:var(--badt)"' : ''}>${brl(falta)}</b><small>pelo custo</small></div>
    <div class="kpi"><span>Sobra em 30 dias</span><b class="num">${brl(sobra)}</b><small>pelo custo</small></div></div>
   <div class="row" style="gap:8px;margin-bottom:10px">${Object.entries(FL).map(([k, [n, f]]) => `<button class="prchip${G.st === k ? ' on' : ''}" data-st="${k}">${n}<span class="num">${daLoja.filter(f).length}</span></button>`).join('')}</div>
   <div class="row" style="gap:8px;margin-bottom:12px"><input type="search" id="caQ" placeholder="Buscar produto, pessoa ou recado" value="${esc(G.q)}" style="flex:1 1 220px;max-width:340px"><span class="sp"></span>
    <select id="caLoc" style="width:190px" aria-label="Loja"><option value="">Todas as lojas</option>${lojas.map(l => `<option value="${l.id}" ${G.loc === l.id ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select>
    <select id="caOrd" style="width:170px" aria-label="Ordenar">${[['rec', 'Mais recentes'], ['prazo', 'Prazo mais perto'], ['falta', 'Maior falta'], ['loja', 'Loja A a Z']].map(([k, n]) => `<option value="${k}" ${G.ord === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
   <style>${CSS}</style><div class="tblwrap"><table class="tbl mid catb"><thead><tr><th>Pedida em</th><th style="min-width:170px">Loja</th><th>Situação</th><th class="n">Produtos</th><th class="n">Diferença</th><th class="n">Falta</th><th class="n">Sobra</th><th>Quem contou</th><th></th></tr></thead><tbody>
    ${L.map(a => `<tr${a.status === 'cancelada' ? ' style="opacity:.55"' : ''}><td class="num" style="white-space:nowrap">${dataH(a.criado_em)}<div class="mu sm">${a.origem === 'suporte' ? 'pelo suporte' : esc(curto(a.criado_por_nome))}</div></td>
     <td><b>${esc(nomeLoja(S, a.local_id))}</b><div class="mu sm">${CRIT[a.criterio].n}</div></td>
     <td>${pill(a)}${a.status === 'aberta' ? `<div class="mu sm" style="margin-top:4px">prazo ${dia(a.prazo)}</div>` : ''}</td>
     <td class="n num">${a.status === 'concluida' && a.resultado.length < a.itens.length ? `${a.resultado.length} de ${a.itens.length}` : a.itens.length}</td>
     <td class="n num">${a.status === 'concluida' ? nf(a.com_diferenca) : '—'}</td>
     <td class="n num">${a.status === 'concluida' ? (a.valor_falta ? `<b style="color:var(--badt)">${brl(a.valor_falta)}</b>` : brl(0)) : '—'}</td>
     <td class="n num">${a.status === 'concluida' ? brl(a.valor_sobra) : '—'}</td>
     <td>${a.status === 'concluida' ? `${esc(curto(a.concluida_por_nome))}<div class="mu sm num" style="white-space:nowrap">${dataH(a.concluida_em)}</div>` : '<span class="mu">—</span>'}</td>
     <td class="n"><button class="btn sm" data-ver="${a.id}">Ver</button></td></tr>`).join('') || `<tr><td colspan="9" class="vazio">${T.length ? 'Nenhuma conferência com esses filtros.' : 'Nenhuma conferência pedida ainda. Toque em "Pedir conferência", escolha a loja e quantos produtos contar.'}</td></tr>`}
   </tbody></table></div>`;
  el.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { G.st = b.dataset.st; desenhar(C); });
  $('#caLoc').onchange = e => { G.loc = e.target.value; desenhar(C); };
  $('#caOrd').onchange = e => { G.ord = e.target.value; desenhar(C); };
  const qi = $('#caQ'); qi.oninput = () => { G.q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { desenhar(C); const n = $('#caQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); };
  el.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => ver(C, G.dados.find(a => a.id === b.dataset.ver)));
}

// ---------- pedido novo: à mão ou preenchido pela Inteligência ----------
function pedir(C) {
  const { esc, modal, fechar, toast, sb, S, bonito } = C;
  const lojas = S.locais.filter(l => l.tipo === 'loja' && l.ativo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  if (!lojas.length) { toast('Cadastre uma loja primeiro'); return; }
  const N = { loc: (lojas.find(l => l.id === G.loc) || lojas[0]).id, crit: 'risco', qtd: 15, dias: 1, prods: [], por: '' };
  const prods = S.produtos.filter(p => p.ativo !== false && !p.nao_controla_estoque), porCod = new Map(prods.filter(p => p.ean).map(p => [p.ean, p]));
  for (const c of S.codigos || []) { const p = prods.find(x => x.id === c.produto_id); if (p) porCod.set(c.ean, p); }
  const $m = s => document.querySelector('#mbox ' + s);
  modal(`<h2>Pedir conferência por amostragem</h2><p class="mu sm">O pedido aparece na hora no app do abastecedor de quem atende a loja. A contagem é às cegas: o app não mostra o saldo do sistema.</p>
   <button type="button" class="btn" id="cnInt">Preencher com a Inteligência</button><div class="mu sm" id="cnPor" hidden></div>
   <label class="f">Loja<select id="cnLoc">${lojas.map(l => `<option value="${l.id}">${esc(l.nome)}</option>`).join('')}</select></label>
   <div class="cagr"><span>Quais produtos</span><div class="row" style="gap:8px" id="cnCrit">${Object.entries(CRIT).map(([k, c]) => `<button type="button" class="prchip" data-k="${k}">${c.n}</button>`).join('')}</div><span id="cnCritT"></span></div>
   <div id="cnEsc" hidden><label class="f" style="position:relative">Produto<input id="cnBusca" placeholder="Bipe o código ou digite o nome" autocomplete="off"><div id="cnSug" class="casug"></div></label><div id="cnProds" class="calst"></div></div>
   <div class="ca2" id="cnNum"><label class="f" id="cnQtdF">Quantos produtos<input type="number" id="cnQtd" inputmode="numeric" min="1" max="100" step="1"></label>
    <label class="f">Prazo<select id="cnDias">${PRAZOS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label></div>
   <label class="f">Recado para quem vai contar (opcional)<input id="cnObs" maxlength="300" placeholder="Ex.: conte também o que está no estoque dos fundos"></label>
   <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="cnOk">Enviar pedido</button></div>
   <style>${CSS}.ca2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.ca2.um{grid-template-columns:minmax(0,1fr)}
   .casug{position:absolute;left:0;right:0;top:100%;z-index:5;background:var(--p2);border:1px solid var(--line);border-radius:12px;margin-top:4px;max-height:220px;overflow:auto}.casug:empty{display:none}.casug button{display:flex;justify-content:space-between;gap:10px;width:100%;padding:10px 12px;background:none;border:0;border-bottom:1px solid var(--line);color:var(--ink);text-align:left;font:inherit}.casug button:last-child{border-bottom:0}.casug small{color:var(--mu)}
   .calst{max-height:210px;overflow:auto;margin-top:8px}.calst div{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)}.calst div:last-child{border-bottom:0}</style>`);
  const pintar = () => {
    $m('#cnLoc').value = N.loc; $m('#cnQtd').value = N.qtd; $m('#cnDias').value = String(N.dias);
    $m('#cnCrit').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === N.crit)); $m('#cnCritT').textContent = CRIT[N.crit].t;
    const esq = N.crit === 'escolhidos'; $m('#cnEsc').hidden = !esq; $m('#cnQtdF').hidden = esq; $m('#cnQtdF').style.display = esq ? 'none' : ''; $m('#cnNum').classList.toggle('um', esq);
    $m('#cnPor').hidden = !N.por; $m('#cnPor').textContent = N.por;
    const ul = $m('#cnProds'); ul.innerHTML = N.prods.map((p, i) => `<div><span>${esc(bonito(p.nome))}</span><button type="button" class="btn sm" data-rm="${i}" aria-label="Tirar ${esc(bonito(p.nome))}">✕</button></div>`).join('') || '<p class="mu sm">Nenhum produto escolhido ainda.</p>';
    ul.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { N.prods.splice(+b.dataset.rm, 1); pintar(); });
    $m('#cnOk').textContent = esq && N.prods.length ? `Enviar pedido com ${plu(N.prods.length, 'produto', 'produtos')}` : 'Enviar pedido'; $m('#cnOk').disabled = esq && !N.prods.length;
  };
  const add = p => { if (!p) return; $m('#cnSug').innerHTML = ''; $m('#cnBusca').value = ''; if (N.prods.some(x => x.id === p.id)) toast('Esse produto já está na lista'); else if (N.prods.length >= 100) toast('No máximo 100 produtos'); else N.prods.unshift(p); pintar(); $m('#cnBusca').focus(); };
  $m('#cnLoc').onchange = e => { N.loc = e.target.value; N.por = ''; pintar(); };
  $m('#cnCrit').querySelectorAll('button').forEach(b => b.onclick = () => { N.crit = b.dataset.k; pintar(); });
  $m('#cnQtd').onchange = e => { N.qtd = Math.min(100, Math.max(1, Math.round(+e.target.value) || 15)); pintar(); };
  $m('#cnDias').onchange = e => { N.dias = +e.target.value; };
  const bi = $m('#cnBusca');
  bi.oninput = () => { const v = bi.value.trim(), el = $m('#cnSug'); if (v.length < 2 || porCod.has(v)) { el.innerHTML = ''; return; } const t = semAc(v).split(/\s+/);
    el.innerHTML = prods.filter(p => t.every(w => semAc(p.nome).includes(w)) || (p.ean || '').includes(v)).slice(0, 10).map(p => `<button type="button" data-p="${p.id}"><span>${esc(bonito(p.nome))}</span><small>${esc(p.ean || '')}</small></button>`).join('') || '<button type="button" disabled><span class="mu">Nenhum produto</span></button>';
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => add(prods.find(p => p.id === b.dataset.p))); };
  bi.onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); const p = porCod.get(bi.value.trim()); if (p) add(p); else { const f = $m('#cnSug [data-p]'); if (f) f.click(); else if (bi.value.trim()) toast('Código não cadastrado'); } };
  $m('#cnInt').onclick = async e => { e.target.disabled = true; e.target.textContent = 'Analisando as lojas…'; const s = await sugerir(C, lojas); if (!$m('#cnInt')) return; Object.assign(N, s); e.target.disabled = false; e.target.textContent = 'Preencher com a Inteligência'; pintar(); };
  $m('#cnOk').onclick = async e => {
    const v = Math.round(+$m('#cnQtd').value); if (N.crit !== 'escolhidos' && !(v >= 1 && v <= 100)) { toast('Escolha de 1 a 100 produtos'); return; } N.qtd = v;
    e.target.disabled = true; e.target.textContent = 'Enviando…';
    const r = await sb.rpc('criar_conferencia_amostra', { p: { local_id: N.loc, criterio: N.crit, quantidade: N.qtd, prazo_dias: N.dias, observacao: $m('#cnObs').value.trim() || null, produtos: N.crit === 'escolhidos' ? N.prods.map(p => p.id) : [] } });
    if (r.error) { toast(ligando(r.error.message) ? 'As conferências estão sendo ligadas no sistema. Tente em alguns minutos.' : r.error.message); pintar(); return; }
    fechar(); toast(`Pedido enviado: ${plu(r.data.n, 'produto', 'produtos')} para contar em ${nomeLoja(S, N.loc)}`); telaAmostra(C);
  };
  pintar();
}

// a loja que mais precisa: perdeu mais em 90 dias ou está há mais tempo sem conferência
async function sugerir(C, lojas) {
  const { sb, S, brl } = C, r = await sb.from('movimentacoes').select('origem_id,valor_custo').eq('empresa_id', S.emp.id).eq('tipo', 'quebra').is('desfeita_em', null).gte('criado_em', new Date(Date.now() - 90 * 864e5).toISOString()).limit(5000);
  const perda = new Map(); for (const m of r.data || []) perda.set(m.origem_id, (perda.get(m.origem_id) || 0) + (m.valor_custo || 0));
  const max = Math.max(1, ...perda.values());
  const L = lojas.map(l => { const u = (G.dados || []).find(a => a.local_id === l.id && a.status !== 'cancelada'), d = u ? Math.floor((Date.now() - new Date(u.criado_em)) / 864e5) : null; return { l, p: perda.get(l.id) || 0, d, ab: u?.status === 'aberta', nota: (perda.get(l.id) || 0) / max + Math.min(d ?? 60, 60) / 60 - (u?.status === 'aberta' ? 2 : 0) }; }).sort((a, b) => b.nota - a.nota || a.l.nome.localeCompare(b.l.nome, 'pt-BR'));
  const e = L[0], pq = [e.d === null ? 'ainda não teve conferência' : e.d === 0 ? 'a última foi hoje' : `a última foi há ${plu(e.d, 'dia', 'dias')}`]; if (e.p) pq.unshift(`perdeu ${brl(e.p)} em quebras nos últimos 90 dias`);
  return { loc: e.l.id, crit: 'risco', qtd: e.p ? 20 : 15, dias: 1, por: `Sugestão: ${e.l.nome}, porque ${pq.join(' e ')}. Confira e ajuste o que quiser.` };
}

// ---------- ver uma conferência ----------
function ver(C, a) {
  const { esc, brl, modal, fechar, toast, sb, S, bonito } = C, fim = a.status === 'concluida', V = { so: fim && a.com_diferenca > 0, mot: 'furto' };
  const $m = s => document.querySelector('#mbox ' + s);
  document.getElementById('modal').classList.add('wide');
  const contou = new Set((a.resultado || []).map(x => x.produto_id)), fora = fim ? a.itens.filter(i => !contou.has(i.produto_id)) : [];
  const podeAcertar = fim && a.com_diferenca > 0 && !a.acertada_em && pode(S);
  modal(`<div class="row" style="justify-content:space-between"><h2>${esc(nomeLoja(S, a.local_id))}</h2>${pill(a)}</div>
   <p class="mu sm">Pedida em ${dataH(a.criado_em)}${a.origem === 'suporte' ? ' pelo suporte' : a.criado_por_nome ? ' por ' + esc(curto(a.criado_por_nome)) : ''} · ${CRIT[a.criterio].n} · prazo ${dia(a.prazo)}${fim ? ` · contada por ${esc(curto(a.concluida_por_nome))} em ${dataH(a.concluida_em)}` : ''}</p>
   ${a.observacao ? `<p class="sm">Recado: ${esc(a.observacao)}</p>` : ''}
   ${fim ? `<div class="grid4"><div class="kpi"><span>Contados</span><b class="num">${a.resultado.length}</b><small>de ${a.itens.length} pedidos</small></div><div class="kpi"><span>Conferem</span><b class="num">${a.resultado.length - a.com_diferenca}</b><small>iguais ao sistema</small></div><div class="kpi"><span>Falta</span><b class="num"${a.valor_falta ? ' style="color:var(--badt)"' : ''}>${brl(a.valor_falta)}</b><small>pelo custo</small></div><div class="kpi"><span>Sobra</span><b class="num">${brl(a.valor_sobra)}</b><small>pelo custo</small></div></div>
    <div class="row" style="gap:8px"><button class="prchip" data-so="1">Com diferença<span class="num">${a.com_diferenca}</span></button><button class="prchip" data-so="">Todos<span class="num">${a.resultado.length}</span></button></div>` : ''}
   <style>${CSS}</style><div class="tblwrap" style="max-height:44vh;overflow:auto" id="cvT"></div>
   ${fora.length ? `<p class="mu sm">${fora.length === 1 ? 'Ficou sem contar' : 'Ficaram sem contar'}: ${fora.map(i => esc(bonito(i.nome))).join(', ')}.</p>` : ''}
   ${podeAcertar ? `<div class="cagr"><span>Motivo do que falta</span><div class="row" style="gap:8px" id="cvMot">${Object.entries(MOTIVOS).map(([k, n]) => `<button type="button" class="prchip${V.mot === k ? ' on' : ''}" data-m="${k}">${n}</button>`).join('')}</div></div>
    <p class="mu sm">Acertar estoque leva a diferença da contagem para o saldo: o que falta vira quebra e o que sobra entra como contagem. Dá para desfazer em Movimentações.</p>` : ''}
   ${a.acertada_em ? `<p class="mu sm">Estoque acertado em ${dataH(a.acertada_em)} por ${esc(curto(a.acertada_por_nome))}. Para desfazer, abra Estoque › Movimentações.</p>` : ''}
   <div class="row" style="justify-content:flex-end">${a.status === 'aberta' && pode(S) ? '<button class="btn dang" id="cvCan">Cancelar pedido</button><span class="sp"></span>' : ''}${a.acertada_em ? '<button class="btn" id="cvMov">Ver em Movimentações</button>' : ''}<button class="btn" data-close>Fechar</button>${podeAcertar ? '<button class="btn pri" id="cvAce">Acertar estoque</button>' : ''}</div>`);
  const tabela = () => {
    if (!fim) { $m('#cvT').innerHTML = `<table class="tbl"><thead><tr><th>Produto para contar</th></tr></thead><tbody>${a.itens.map(i => `<tr><td>${esc(bonito(i.nome))}</td></tr>`).join('')}</tbody></table>`; return; }
    document.querySelectorAll('#mbox [data-so]').forEach(b => b.classList.toggle('on', !!b.dataset.so === V.so));
    const L = a.resultado.filter(x => !V.so || +x.dif).sort((x, y) => x.dif * x.custo_unit - y.dif * y.custo_unit || x.nome.localeCompare(y.nome, 'pt-BR'));
    $m('#cvT').innerHTML = `<table class="tbl mid camo"><thead><tr><th>Produto</th><th class="n">Sistema</th><th class="n">Contado</th><th class="n">Diferença</th><th class="n">Valor</th></tr></thead><tbody>${L.map(x => `<tr><td><b>${esc(bonito(x.nome))}</b><div class="mu sm casub num">sistema ${nf(x.sistema)} · contado ${nf(x.contado)}</div></td><td class="n num">${nf(x.sistema)}</td><td class="n num">${nf(x.contado)}</td><td class="n num"><b${+x.dif < 0 ? ' style="color:var(--badt)"' : ''}>${+x.dif > 0 ? '+' : ''}${nf(x.dif)}</b></td><td class="n num">${+x.dif ? (x.custo_unit ? brl(Math.round(Math.abs(x.dif) * x.custo_unit)) : '<span class="mu">sem custo</span>') : '—'}</td></tr>`).join('') || '<tr><td colspan="5" class="vazio">Nenhuma diferença.</td></tr>'}</tbody></table>`;
  };
  document.querySelectorAll('#mbox [data-so]').forEach(b => b.onclick = () => { V.so = !!b.dataset.so; tabela(); });
  tabela();
  if (podeAcertar) {
    $m('#cvMot').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { V.mot = b.dataset.m; $m('#cvMot').querySelectorAll('[data-m]').forEach(o => o.classList.toggle('on', o === b)); });
    $m('#cvAce').onclick = async e => { e.target.disabled = true; e.target.textContent = 'Acertando…';
      const r = await sb.rpc('acertar_conferencia_amostra', { p_id: a.id, p_motivo: V.mot });
      if (r.error) { e.target.disabled = false; e.target.textContent = 'Acertar estoque'; toast(r.error.message); return; }
      fechar(); toast('Estoque acertado pela contagem'); telaAmostra(C); };
  }
  if ($m('#cvMov')) $m('#cvMov').onclick = () => { fechar(); C.ir('mov'); };
  if ($m('#cvCan')) $m('#cvCan').onclick = async e => { const b = e.target; if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Confirmar o cancelamento'; return; }
    b.disabled = true; const r = await sb.rpc('cancelar_conferencia_amostra', { p_id: a.id }); if (r.error) { b.disabled = false; toast(r.error.message); return; } fechar(); toast('Pedido cancelado'); telaAmostra(C); };
}
