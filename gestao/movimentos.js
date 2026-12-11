// Movimentações de produto (vindas do app do abastecedor), consumo a descontar dos colaboradores,
// cadastro de colaboradores com desconto e convite de abastecedor.
// Tudo é registrado pela função registrar_movimentacao do servidor; aqui o Painel só lê, desfaz
// (grava as linhas contrárias, nada é apagado) e marca consumo como descontado.

export const TIPOS = {
  abastecimento: { n: 'Abastecimento', p: '', txt: 'CD para a loja' },
  retorno: { n: 'Retorno ao CD', p: 'new', txt: 'loja para o CD' },
  transferencia: { n: 'Troca de loja', p: 'ok', txt: 'loja para loja' },
  vencido: { n: 'Vencido', p: 'bad', txt: 'perda pelo custo' },
  avariado: { n: 'Avariado', p: 'warn', txt: 'perda pelo custo' },
  consumo: { n: 'Consumo', p: 'vi', txt: 'colaborador, para descontar' },
  contagem: { n: 'Contagem', p: 'new', txt: 'saldo passou a ser o contado' },
  zerar: { n: 'Estoque zerado', p: 'bad', txt: 'saldo do local levado a zero' },
  quebra: { n: 'Quebra', p: 'bad', txt: 'sumiu sem passar no caixa' },
};
const PERDA = new Set(['vencido', 'avariado', 'quebra']);
// motivos da quebra de estoque (mesma lista no banco e no app do abastecedor)
export const MOTIVOS = { furto: 'Furto ou sumiço', consumo: 'Consumo sem registro', avaria: 'Avaria', erro_contagem: 'Erro de contagem', outro: 'Outro' };
const G = { vst: 'abertos', vloc: '', vq: '', vord: 'venc', aba: 'mov', qper: '30', qloc: '', qmot: '', qq: '', qord: 'rec', qvis: 'reg', per: '30', tipo: '', loc: '', quem: '', q: '', ord: 'rec', cq: '', cord: 'nome', cst: 'ativos', dados: null, colab: null };
const LINK_APP = () => new URL('../abastecedor/', location.href).href;
const nf = n => (+n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const dataH = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const pct = v => nf(v) + '%';
const semAc = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// resumo usado pelo Financeiro, pela Inteligência e pela Central de ações
export async function resumoMovimentos(C, dias = 30) {
  const { sb, S } = C, desde = new Date(Date.now() - dias * 864e5).toISOString();
  const r = await sb.from('movimentacoes').select('id,tipo,origem_id,itens,valor_custo,valor_venda,valor_cobrar,colaborador_id,colaborador_nome,descontado_em,criado_em').eq('empresa_id', S.emp.id).is('desfeita_em', null).gte('criado_em', desde).limit(5000);
  if (r.error) return null;
  const perdas = r.data.filter(m => PERDA.has(m.tipo)), cons = r.data.filter(m => m.tipo === 'consumo');
  const porProd = new Map(), porLoja = new Map();
  for (const m of perdas) {
    porLoja.set(m.origem_id, (porLoja.get(m.origem_id) || 0) + m.valor_custo);
    for (const x of m.itens || []) { const a = porProd.get(x.produto_id) || { id: x.produto_id, nome: x.nome, q: 0, valor: 0, venc: 0, avar: 0, queb: 0 }; const v = Math.round(x.qtd * (x.custo_unit || 0)); a.q += +x.qtd; a.valor += v; a[m.tipo === 'vencido' ? 'venc' : m.tipo === 'quebra' ? 'queb' : 'avar'] += v; porProd.set(x.produto_id, a); }
  }
  const pend = cons.filter(m => !m.descontado_em), pessoas = new Set(pend.map(m => m.colaborador_id));
  return {
    dias, perdaValor: perdas.reduce((s, m) => s + m.valor_custo, 0), vencidoValor: perdas.filter(m => m.tipo === 'vencido').reduce((s, m) => s + m.valor_custo, 0),
    avariadoValor: perdas.filter(m => m.tipo === 'avariado').reduce((s, m) => s + m.valor_custo, 0), perdasN: perdas.length,
    quebraValor: perdas.filter(m => m.tipo === 'quebra').reduce((s, m) => s + m.valor_custo, 0), quebraN: perdas.filter(m => m.tipo === 'quebra').length,
    consumoCusto: cons.reduce((s, m) => s + m.valor_custo, 0), consumoCobrar: cons.reduce((s, m) => s + m.valor_cobrar, 0),
    pendenteCobrar: pend.reduce((s, m) => s + m.valor_cobrar, 0), pendentePessoas: pessoas.size,
    produtos: [...porProd.values()].sort((a, b) => b.valor - a.valor), porLoja,
  };
}

export async function telaMovimentos(C) {
  const { $, S } = C, M = $('#main'), t0 = S.tela, V = C.vista || {};
  // o menu mostra parte das abas em cada lugar: Estoque (movimentações e consumo) e Equipe (colaboradores, abastecedores)
  const abas = [['mov', 'Movimentações'], ['qb', 'Quebras'], ['venc', 'Vencimentos'], ['cons', 'Consumo a descontar'], ['col', 'Colaboradores'], ['abs', 'Abastecedores']].filter(([k]) => !V.abas || V.abas.includes(k));
  if (!abas.some(([k]) => k === G.aba)) G.aba = abas[0][0];
  const temAbs = abas.some(([k]) => k === 'abs');
  M.innerHTML = `<div class="head"><div><h1>${C.esc(V.h1 || 'Movimentações')}</h1><p>${C.esc(V.p || 'Tudo o que o app do abastecedor registra: retorno ao CD, vencido, avariado, consumo de colaborador, troca de loja e abastecimento avulso.')}</p></div>
    ${G.aba === 'abs' || G.aba === 'venc' ? '' : `<div class="row">${G.aba === 'qb' && ['dono', 'gerente'].includes(S.papel) ? '<button class="btn pri" id="qbNovo">Registrar quebra</button>' : ''}<button class="btn" id="mvApp">App do abastecedor</button></div>`}</div>
    ${abas.length > 1 ? `<div class="fnseg" role="tablist" style="margin-bottom:18px">${abas.map(([k, n]) => `<button class="${G.aba === k ? 'on' : ''}" data-aba="${k}">${n}</button>`).join('')}</div>` : ''}
    <div id="mvCorpo"><p class="vazio">Carregando…</p></div>`;
  M.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => { G.aba = b.dataset.aba; telaMovimentos(C); });
  const bq = $('#qbNovo'); if (bq) bq.onclick = () => novaQuebra(C);
  const ba = $('#mvApp'); if (ba) ba.onclick = () => { if (temAbs) { G.aba = 'abs'; telaMovimentos(C); } else C.ir('eqab'); };
  if (G.aba === 'venc') { await abaVenc(C); return; }
  try { await carregar(C); } catch (e) { const el = $('#mvCorpo'); if (el) el.innerHTML = `<p class="vazio">Não foi possível carregar: ${C.esc(e.message)}</p>`; return; }
  if (S.tela !== t0) return;
  ({ mov: abaMov, qb: abaQuebra, cons: abaCons, col: abaCol, abs: abaAbs })[G.aba](C);
}
async function carregar(C) {
  const { sb, S } = C;
  const [m, c] = await Promise.all([
    sb.from('movimentacoes').select('*').eq('empresa_id', S.emp.id).gte('criado_em', new Date(Date.now() - 400 * 864e5).toISOString()).order('criado_em', { ascending: false }).limit(5000),
    sb.from('colaboradores').select('*').eq('empresa_id', S.emp.id).order('nome')]);
  if (m.error) throw m.error; if (c.error) throw c.error;
  G.dados = m.data; G.colab = c.data;
}
const nomeLocal = (S, id) => S.locais.find(l => l.id === id)?.nome || '—';
const quemFez = m => (m.usuario_email || '').split('@')[0] || '—';

// ---------- aba: movimentações (filtros e ordenação) ----------
function abaMov(C) {
  const { $, esc, brl, S, bonito } = C, el = $('#mvCorpo');
  const dias = +G.per, desde = dias ? Date.now() - dias * 864e5 : 0;
  const noPer = G.dados.filter(m => new Date(m.criado_em).getTime() >= desde);
  const ativos = noPer.filter(m => !m.desfeita_em);
  const soma = (L, k) => L.reduce((s, m) => s + (m[k] || 0), 0);
  const perdas = ativos.filter(m => PERDA.has(m.tipo)), cons = ativos.filter(m => m.tipo === 'consumo'), moveu = ativos.filter(m => ['retorno', 'transferencia', 'abastecimento'].includes(m.tipo));
  const pessoas = [...new Set(noPer.map(quemFez))].sort();
  const q = semAc(G.q.trim());
  let L = noPer.filter(m => (!G.tipo || m.tipo === G.tipo) && (!G.loc || m.origem_id === G.loc || m.destino_id === G.loc) && (!G.quem || quemFez(m) === G.quem || m.colaborador_nome === G.quem)
    && (!q || semAc((m.itens || []).map(x => x.nome).join(' ') + ' ' + (m.colaborador_nome || '') + ' ' + (m.obs || '')).includes(q)));
  const val = m => m.tipo === 'consumo' ? m.valor_cobrar : m.valor_custo;
  L.sort({ rec: (a, b) => b.criado_em.localeCompare(a.criado_em), ant: (a, b) => a.criado_em.localeCompare(b.criado_em), val: (a, b) => val(b) - val(a), prod: (a, b) => b.qtd_produtos - a.qtd_produtos }[G.ord]);
  const contaTipo = k => noPer.filter(m => m.tipo === k).length;
  el.innerHTML = `<style>.vc-al{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:16px}
    .vc-al button{display:flex;gap:12px;align-items:flex-start;text-align:left;padding:14px 16px;border-radius:14px;background:var(--p1);border:1px solid var(--line);border-left:4px solid var(--line)}
    .vc-al button.on.bad{border-left-color:var(--bad)}.vc-al button.on.warn{border-left-color:var(--warn)}.vc-al button:hover{border-color:var(--hl)}
    .vc-al .ic{flex:none;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--p2);color:var(--mu)}
    .vc-al .on.bad .ic{color:var(--badt);background:color-mix(in srgb,var(--bad) 14%,transparent)}.vc-al .on.warn .ic{color:var(--warnt);background:color-mix(in srgb,var(--warn) 16%,transparent)}
    .vc-al .on.bad .ic svg{animation:vcTre 1.6s ease-in-out infinite;transform-origin:50% 10%}
    .vc-al small{display:block;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--mu)}
    .vc-al b{display:block;font:700 22px Manrope,Inter,sans-serif;margin-top:2px}.vc-al p{font-size:12.5px;color:var(--mu);margin-top:2px}
    .vc-sino{display:inline-block;width:7px;height:7px;border-radius:50%;background:currentColor;margin-right:6px;vertical-align:1px}
    @keyframes vcTre{0%,60%,100%{transform:rotate(0)}10%,30%,50%{transform:rotate(-12deg)}20%,40%{transform:rotate(12deg)}}
    @media(prefers-reduced-motion:reduce){.vc-al .on.bad .ic svg{animation:none}}
    @media(max-width:760px){.vc-al{grid-template-columns:1fr}}</style>
   <div class="vc-al" role="group" aria-label="Alarmes de vencimento">${alarmes.map(([k, l, cor, dica]) => `<button class="${cor}${l.length ? ' on' : ''}" data-val="${k}"><span class="ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg></span><span><small>Alarme · ${ALARME_NOME[k]}</small><b class="num">${nf(l.length)} ${l.length === 1 ? 'lote' : 'lotes'}</b><p>${l.length ? `${dica} ${custoDe(l)} no custo.` : 'Nenhum alarme ligado.'}</p></span></button>`).join('')}</div>
   <p class="mu sm" style="margin:-6px 0 16px">O alarme toca no sino do Painel e no celular (todo dia às 8h) até o lote ser marcado como <b>Vendido</b> ou <b>Retirado da loja</b>. ${nf(d30.length)} ${d30.length === 1 ? 'lote vence' : 'lotes vencem'} de 8 a 30 dias · ${nf(L0.filter(daLoja).length)} conferidos (${nf(L0.filter(x => daLoja(x) && x.fonte === 'foto').length)} pela foto).</p>
   <div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap">
    <button class="prchip${!G.tipo ? ' on' : ''}" data-tp="">Todos<span class="num">${noPer.length}</span></button>
    ${Object.entries(TIPOS).map(([k, t]) => `<button class="prchip${G.tipo === k ? ' on' : ''}" data-tp="${k}">${t.n}<span class="num">${contaTipo(k)}</span></button>`).join('')}
    <span class="sp"></span>
    <select id="mvLoc" style="width:190px"><option value="">Todos os locais</option>${S.locais.filter(l => l.ativo).map(l => `<option value="${l.id}" ${G.loc === l.id ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select>
    <select id="mvQuem" style="width:170px"><option value="">Todas as pessoas</option>${[...new Set([...pessoas, ...noPer.map(m => m.colaborador_nome).filter(Boolean)])].sort().map(p => `<option ${G.quem === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
    <select id="mvOrd" style="width:160px">${[['rec', 'Mais recentes'], ['ant', 'Mais antigas'], ['val', 'Maior valor'], ['prod', 'Mais produtos']].map(([k, n]) => `<option value="${k}" ${G.ord === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
   <div class="tblwrap"><table class="tbl"><thead><tr><th>Quando</th><th>Tipo</th><th>Onde</th><th>Produtos</th><th class="n">Valor</th><th>Quem</th><th></th></tr></thead><tbody>
   ${L.slice(0, 500).map(m => { const t = TIPOS[m.tipo], it = m.itens || [];
     return `<tr style="${m.desfeita_em ? 'opacity:.5' : ''}"><td class="num" style="white-space:nowrap">${dataH(m.criado_em)}</td>
      <td><span class="pill ${t.p}"${t.p === 'vi' ? ' style="background:rgba(167,139,250,.14);color:#a78bfa"' : ''}>${t.n}</span>${m.desfeita_em ? '<div class="mu sm">desfeita' + (m.desfeita_motivo ? ': ' + esc(m.desfeita_motivo) : '') + '</div>' : ''}</td>
      <td>${esc(nomeLocal(S, m.origem_id))}${m.destino_id ? ' → ' + esc(nomeLocal(S, m.destino_id)) : ''}${m.colaborador_nome ? `<div class="mu sm">${esc(m.colaborador_nome)}${m.desconto_pct ? ' · ' + pct(m.desconto_pct) + ' de desconto' : ''}</div>` : ''}</td>
      <td><b>${m.qtd_produtos} ${m.qtd_produtos === 1 ? 'produto' : 'produtos'}</b><div class="mu sm">${it.slice(0, 3).map(x => `${esc(bonito(x.nome))} ${nf(x.qtd)}`).join(' · ')}${it.length > 3 ? ` e mais ${it.length - 3}` : ''}</div>${m.obs ? `<div class="mu sm">"${esc(m.obs)}"</div>` : ''}</td>
      <td class="n num">${m.tipo === 'consumo' ? `${brl(m.valor_cobrar)}<div class="mu sm">a descontar</div>` : PERDA.has(m.tipo) ? `<b>${brl(m.valor_custo)}</b><div class="mu sm">perda</div>` : `${brl(m.valor_custo)}<div class="mu sm">no custo</div>`}</td>
      <td>${esc(quemFez(m))}</td>
      <td class="n" style="white-space:nowrap"><button class="btn sm" data-ver="${m.id}">Ver</button>${!m.desfeita_em ? ` <button class="btn sm dang" data-desf="${m.id}">Desfazer</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="7" class="vazio">Nada registrado com esses filtros. As movimentações aparecem aqui assim que o abastecedor registra no app.</td></tr>'}
   </tbody></table></div>${L.length > 500 ? '<p class="mu sm" style="margin-top:8px">Mostrando as 500 primeiras. Use os filtros para ver as outras.</p>' : ''}`;
  el.querySelectorAll('[data-per]').forEach(b => b.onclick = () => { G.per = b.dataset.per; abaMov(C); });
  el.querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { G.tipo = b.dataset.tp; abaMov(C); });
  $('#mvLoc').onchange = e => { G.loc = e.target.value; abaMov(C); };
  $('#mvQuem').onchange = e => { G.quem = e.target.value; abaMov(C); };
  $('#mvOrd').onchange = e => { G.ord = e.target.value; abaMov(C); };
  const qi = $('#mvQ'); qi.oninput = () => { G.q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { abaMov(C); const n = $('#mvQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  el.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => verMov(C, G.dados.find(m => m.id === b.dataset.ver)));
  el.querySelectorAll('[data-desf]').forEach(b => b.onclick = () => desfazer(C, G.dados.find(m => m.id === b.dataset.desf)));
}
function verMov(C, m) {
  const { esc, brl, modal, S, bonito } = C, t = TIPOS[m.tipo];
  document.getElementById('modal').classList.add('wide');
  modal(`<h2>${t.n}</h2><p class="mu">${dataH(m.criado_em)} · ${esc(m.usuario_email || '')}</p>
    <p style="margin:10px 0">${esc(nomeLocal(S, m.origem_id))}${m.destino_id ? ' → ' + esc(nomeLocal(S, m.destino_id)) : ''}${m.colaborador_nome ? ' · ' + esc(m.colaborador_nome) + (m.desconto_pct ? ` (${pct(m.desconto_pct)} de desconto)` : '') : ''}</p>
    ${m.motivo ? `<p><span class="pill bad">${esc(MOTIVOS[m.motivo] || m.motivo)}</span></p>` : ''}${m.obs ? `<p class="mu">"${esc(m.obs)}"</p>` : ''}
    <div class="tblwrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>Produto</th><th class="n">Qtd.</th><th class="n">Custo un.</th><th class="n">Preço un.</th><th class="n">Total custo</th></tr></thead><tbody>
    ${(m.itens || []).map(x => `<tr><td>${esc(bonito(x.nome))}${x.sistema != null ? `<div class="mu sm">sistema ${nf(x.sistema)} · contado ${nf(x.contado)}</div>` : ''}</td><td class="n num">${nf(x.qtd)}</td><td class="n num">${x.custo_unit ? brl(x.custo_unit) : '<span class="mu">sem custo</span>'}</td><td class="n num">${x.preco_unit ? brl(x.preco_unit) : '—'}</td><td class="n num">${brl(Math.round(x.qtd * (x.custo_unit || 0)))}</td></tr>`).join('')}
    </tbody><tfoot><tr><td colspan="4">${m.tipo === 'consumo' ? `Preço de venda ${brl(m.valor_venda)} · a descontar ${brl(m.valor_cobrar)}${m.descontado_em ? ' · descontado em ' + dataH(m.descontado_em) : ''}` : 'Total'}</td><td class="n num">${brl(m.valor_custo)}</td></tr></tfoot></table></div>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-close>Fechar</button></div>`);
}
function desfazer(C, m) {
  const { esc, modal, fechar, toast, sb, S } = C, t = TIPOS[m.tipo];
  if (!['dono', 'gerente'].includes(S.papel)) { toast('Só dono ou gerente desfaz'); return; }
  modal(`<h2>Desfazer: ${t.n}?</h2><p class="mu">O estoque volta como estava antes (${m.qtd_produtos} ${m.qtd_produtos === 1 ? 'produto' : 'produtos'}${m.destino_id ? `, ${esc(nomeLocal(S, m.destino_id))} devolve para ${esc(nomeLocal(S, m.origem_id))}` : ` voltam para ${esc(nomeLocal(S, m.origem_id))}`}). Nada é apagado: o registro fica marcado como desfeito.</p>
    <label class="f" style="margin-top:12px">Motivo (opcional)<input id="dfMot" maxlength="200" placeholder="Ex.: quantidade errada"></label>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="dfOk">Desfazer</button></div>`);
  document.getElementById('dfOk').onclick = async e => {
    e.target.disabled = true;
    const r = await sb.rpc('desfazer_movimentacao', { p_id: m.id, p_motivo: document.getElementById('dfMot').value || null });
    if (r.error) { e.target.disabled = false; toast(r.error.message); return; }
    fechar(); toast('Movimentação desfeita'); telaMovimentos(C);
  };
}

// ---------- aba: quebras de estoque (sumiu sem passar no caixa) ----------
// Registradas pelo dono/gerente aqui ou na Conferência de estoque do app do abastecedor.
// Cada quebra baixa o saldo como perda pelo custo e pode ser desfeita (nada é apagado).
function abaQuebra(C) {
  const { $, esc, brl, S, bonito } = C, el = $('#mvCorpo');
  const dias = +G.qper, desde = dias ? Date.now() - dias * 864e5 : 0;
  const noPer = G.dados.filter(m => m.tipo === 'quebra' && new Date(m.criado_em).getTime() >= desde);
  const ativos = noPer.filter(m => !m.desfeita_em);
  const q = semAc(G.qq.trim());
  const passa = m => (!G.qloc || m.origem_id === G.qloc) && (!G.qmot || m.motivo === G.qmot)
    && (!q || semAc((m.itens || []).map(x => x.nome).join(' ') + ' ' + (m.obs || '') + ' ' + quemFez(m)).includes(q));
  const L = noPer.filter(passa), A = L.filter(m => !m.desfeita_em);
  const un = M => M.reduce((s, m) => s + (m.itens || []).reduce((a, x) => a + (+x.qtd || 0), 0), 0);
  const custo = M => M.reduce((s, m) => s + (m.valor_custo || 0), 0), venda = M => M.reduce((s, m) => s + (m.valor_venda || 0), 0);
  // por loja e por produto (só o que não foi desfeito)
  const porLoja = new Map(), porProd = new Map();
  for (const m of A) {
    const l = porLoja.get(m.origem_id) || { id: m.origem_id, nome: nomeLocal(S, m.origem_id), q: 0, c: 0, v: 0, n: 0, prods: new Set(), mot: {}, ult: '' };
    l.n++; l.c += m.valor_custo || 0; l.v += m.valor_venda || 0; l.mot[m.motivo] = (l.mot[m.motivo] || 0) + (m.valor_custo || 0); if (m.criado_em > l.ult) l.ult = m.criado_em;
    for (const x of m.itens || []) {
      l.q += +x.qtd; l.prods.add(x.produto_id);
      const p = porProd.get(x.produto_id) || { id: x.produto_id, nome: x.nome, q: 0, c: 0, v: 0, n: 0, lojas: new Set(), ult: '' };
      p.q += +x.qtd; p.c += Math.round(x.qtd * (x.custo_unit || 0)); p.v += Math.round(x.qtd * (x.preco_unit || 0)); p.n++; p.lojas.add(m.origem_id); if (m.criado_em > p.ult) p.ult = m.criado_em;
      porProd.set(x.produto_id, p);
    }
    porLoja.set(m.origem_id, l);
  }
  const lojaTop = [...porLoja.values()].sort((a, b) => b.c - a.c)[0];
  const ordF = { val: (a, b) => b.c - a.c, qtd: (a, b) => b.q - a.q, rec: (a, b) => b.ult.localeCompare(a.ult), nome: (a, b) => a.nome.localeCompare(b.nome, 'pt-BR') }[G.qord];
  const conta = k => noPer.filter(m => !m.desfeita_em && (!G.qloc || m.origem_id === G.qloc) && m.motivo === k).length;
  const lojasQ = S.locais.filter(l => l.ativo).sort((a, b) => (a.tipo === 'cd') - (b.tipo === 'cd') || a.nome.localeCompare(b.nome, 'pt-BR'));
  const motTop = mot => { const e = Object.entries(mot).sort((a, b) => b[1] - a[1])[0]; return e ? MOTIVOS[e[0]] || e[0] : '—'; };
  let corpo = '';
  if (G.qvis === 'reg') {
    const R = [...L].map(m => ({ ...m, c: m.valor_custo || 0, q: un([m]), ult: m.criado_em, nome: (m.itens || [])[0]?.nome || '' })).sort(ordF);
    corpo = `<div class="tblwrap"><table class="tbl"><thead><tr><th>Quando</th><th>Loja</th><th style="min-width:220px">Produto</th><th>Motivo</th><th class="n">Sumiu</th><th class="n">Perda</th><th>Quem</th><th></th></tr></thead><tbody>
     ${R.slice(0, 500).map(m => { const it = m.itens || [];
      return `<tr style="${m.desfeita_em ? 'opacity:.5' : ''}"><td class="num" style="white-space:nowrap">${dataH(m.criado_em)}${m.desfeita_em ? '<div class="mu sm">desfeita' + (m.desfeita_motivo ? ': ' + esc(m.desfeita_motivo) : '') + '</div>' : ''}</td>
       <td>${esc(nomeLocal(S, m.origem_id))}</td>
       <td>${it.slice(0, 3).map(x => `<b>${esc(bonito(x.nome))}</b>${x.sistema != null ? `<div class="mu sm" style="white-space:nowrap">sistema ${nf(x.sistema)} · prateleira ${nf(x.contado)}</div>` : ''}`).join('')}${it.length > 3 ? `<div class="mu sm">e mais ${it.length - 3}</div>` : ''}${m.obs ? `<div class="mu sm">"${esc(m.obs)}"</div>` : ''}</td>
       <td><span class="pill bad" style="white-space:nowrap">${esc(MOTIVOS[m.motivo] || 'Quebra')}</span></td>
       <td class="n num">${nf(m.q)}</td>
       <td class="n num"><b>${brl(m.c)}</b><div class="mu sm">venda ${brl(m.valor_venda || 0)}</div></td>
       <td>${esc(quemFez(m))}</td>
       <td class="n" style="white-space:nowrap"><button class="btn sm" data-ver="${m.id}">Ver</button>${!m.desfeita_em ? ` <button class="btn sm dang" data-desf="${m.id}">Desfazer</button>` : ''}</td></tr>`; }).join('') || `<tr><td colspan="8" class="vazio">${G.dados.some(m => m.tipo === 'quebra') ? 'Nenhuma quebra com esses filtros.' : 'Nenhuma quebra registrada. Use "Registrar quebra" aqui ou, na loja, o app do abastecedor › Conferência de estoque: bipe, informe quantos tem na prateleira e registre a diferença.'}</td></tr>`}
     </tbody></table></div>`;
  } else if (G.qvis === 'prod') {
    const R = [...porProd.values()].sort(ordF);
    corpo = `<div class="tblwrap"><table class="tbl"><thead><tr><th>Produto</th><th>Lojas</th><th class="n">Vezes</th><th class="n">Unidades</th><th class="n">Perda</th><th class="n">Venda perdida</th><th>Última</th></tr></thead><tbody>
     ${R.map(p => `<tr><td><b>${esc(bonito(p.nome))}</b></td><td>${[...p.lojas].map(id => esc(nomeLocal(S, id))).join(', ')}</td><td class="n num">${p.n}</td><td class="n num">${nf(p.q)}</td><td class="n num"><b style="color:var(--badt)">${brl(p.c)}</b></td><td class="n num">${brl(p.v)}</td><td class="num" style="white-space:nowrap">${dataH(p.ult)}</td></tr>`).join('') || '<tr><td colspan="7" class="vazio">Nenhuma quebra com esses filtros.</td></tr>'}
     </tbody>${R.length ? `<tfoot><tr><td colspan="3">Total</td><td class="n num">${nf(un(A))}</td><td class="n num">${brl(custo(A))}</td><td class="n num">${brl(venda(A))}</td><td></td></tr></tfoot>` : ''}</table></div>`;
  } else {
    const R = [...porLoja.values()].sort(ordF);
    corpo = `<div class="tblwrap"><table class="tbl"><thead><tr><th>Loja</th><th class="n">Registros</th><th class="n">Produtos</th><th class="n">Unidades</th><th class="n">Perda</th><th class="n">Venda perdida</th><th>Motivo principal</th><th>Última</th></tr></thead><tbody>
     ${R.map(l => `<tr><td><b>${esc(l.nome)}</b></td><td class="n num">${l.n}</td><td class="n num">${l.prods.size}</td><td class="n num">${nf(l.q)}</td><td class="n num"><b style="color:var(--badt)">${brl(l.c)}</b></td><td class="n num">${brl(l.v)}</td><td>${esc(motTop(l.mot))}</td><td class="num" style="white-space:nowrap">${dataH(l.ult)}</td></tr>`).join('') || '<tr><td colspan="8" class="vazio">Nenhuma quebra com esses filtros.</td></tr>'}
     </tbody>${R.length ? `<tfoot><tr><td>Total</td><td class="n num">${A.length}</td><td></td><td class="n num">${nf(un(A))}</td><td class="n num">${brl(custo(A))}</td><td class="n num">${brl(venda(A))}</td><td colspan="2"></td></tr></tfoot>` : ''}</table></div>`;
  }
  el.innerHTML = `<div class="grid4" style="margin-bottom:16px">
    <div class="kpi"><span>Quebra no período</span><b class="num" style="color:${A.length ? 'var(--badt)' : 'inherit'}">${brl(custo(A))}</b><small>pelo custo · ${nf(un(A))} ${un(A) === 1 ? 'unidade' : 'unidades'}</small></div>
    <div class="kpi"><span>Venda perdida</span><b class="num">${brl(venda(A))}</b><small>pelo preço de cada loja</small></div>
    <div class="kpi"><span>Loja com mais quebra</span><b style="font-size:18px">${lojaTop ? esc(lojaTop.nome) : '—'}</b><small>${lojaTop ? brl(lojaTop.c) + ' · ' + nf(lojaTop.q) + ' un.' : 'nenhuma quebra no período'}</small></div>
    <div class="kpi"><span>Registros</span><b class="num">${A.length}</b><small>${L.length - A.length} desfeitos · ${porProd.size} ${porProd.size === 1 ? 'produto' : 'produtos'}</small></div></div>
   <div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">
    <div class="fnseg">${[['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias'], ['0', 'Tudo']].map(([k, n]) => `<button class="${G.qper === k ? 'on' : ''}" data-qper="${k}">${n}</button>`).join('')}</div>
    <div class="fnseg">${[['reg', 'Registros'], ['prod', 'Por produto'], ['loja', 'Por loja']].map(([k, n]) => `<button class="${G.qvis === k ? 'on' : ''}" data-qvis="${k}">${n}</button>`).join('')}</div>
    <span class="sp"></span><input type="search" id="qbQ" placeholder="Buscar produto, pessoa ou observação" value="${esc(G.qq)}" style="max-width:300px"></div>
   <div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap">
    <button class="prchip${!G.qmot ? ' on' : ''}" data-qmot="">Todos os motivos<span class="num">${noPer.filter(m => !m.desfeita_em && (!G.qloc || m.origem_id === G.qloc)).length}</span></button>
    ${Object.entries(MOTIVOS).map(([k, n]) => `<button class="prchip${G.qmot === k ? ' on' : ''}" data-qmot="${k}">${n}<span class="num">${conta(k)}</span></button>`).join('')}
    <span class="sp"></span>
    <select id="qbLoc" style="width:190px"><option value="">Todas as lojas</option>${lojasQ.map(l => `<option value="${l.id}" ${G.qloc === l.id ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select>
    <select id="qbOrd" style="width:160px">${[['rec', 'Mais recentes'], ['val', 'Maior perda'], ['qtd', 'Mais unidades'], ['nome', 'Nome A a Z']].map(([k, n]) => `<option value="${k}" ${G.qord === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
   ${corpo}`;
  el.querySelectorAll('[data-qper]').forEach(b => b.onclick = () => { G.qper = b.dataset.qper; abaQuebra(C); });
  el.querySelectorAll('[data-qvis]').forEach(b => b.onclick = () => { G.qvis = b.dataset.qvis; abaQuebra(C); });
  el.querySelectorAll('[data-qmot]').forEach(b => b.onclick = () => { G.qmot = b.dataset.qmot; abaQuebra(C); });
  $('#qbLoc').onchange = e => { G.qloc = e.target.value; abaQuebra(C); };
  $('#qbOrd').onchange = e => { G.qord = e.target.value; abaQuebra(C); };
  const qi = $('#qbQ'); qi.oninput = () => { G.qq = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { abaQuebra(C); const n = $('#qbQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  el.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => verMov(C, G.dados.find(m => m.id === b.dataset.ver)));
  el.querySelectorAll('[data-desf]').forEach(b => b.onclick = () => desfazer(C, G.dados.find(m => m.id === b.dataset.desf)));
}

// ---------- aba: vencimentos (conferência de vencimento no abastecimento) ----------
// O gestor liga a conferência por loja. Com ela ligada, o app do abastecedor pede o vencimento de cada produto que
// entra na loja (foto da embalagem ou digitado). Cada entrada vira um lote em produto_validades. Aqui aparecem os
// lotes por data, com o saldo atual da loja, e o gestor marca o que foi vendido ou retirado (nada é apagado).
const RESOL = { vendido: 'Vendido', retirado: 'Retirado da loja', conferido: 'Conferido' };
// Os 3 alarmes de cada lote, pela data de vencimento. O alarme só para quando o lote é marcado Vendido ou Retirado da loja.
const ALARME = n => n <= 0 ? 'vencido' : n <= 2 ? '48h' : n <= 7 ? 'semana' : null;
const ALARME_NOME = { vencido: 'Vencido', '48h': 'Vence em 48 horas', semana: 'Vence em 1 semana' };
const hojeLocal = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' });
const diasAte = v => Math.round((new Date(v + 'T12:00:00') - new Date(hojeLocal() + 'T12:00:00')) / 864e5);
const dataC = v => { const [a, m, d] = String(v).split('-'); return `${d}/${m}/${a.slice(2)}`; };
const quando = n => n < 0 ? `venceu há ${nf(-n)} ${n === -1 ? 'dia' : 'dias'}` : n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : `em ${nf(n)} dias`;
const faixa = n => n <= 0 ? 'vencidos' : n <= 7 ? 'd7' : n <= 30 ? 'd30' : 'depois';
// alarmes abertos para o sino do Painel (avisos.js): lotes sem resolução que vencem em até 7 dias
export async function alarmesValidade(C) {
  const { sb, S, bonito } = C;
  const r = await sb.from('produto_validades').select('id,produto_id,local_id,validade,movimentacoes(desfeita_em)').eq('empresa_id', S.emp.id)
    .is('resolvido_em', null).lte('validade', new Date(Date.parse(hojeLocal() + 'T12:00:00') + 7 * 864e5).toLocaleDateString('sv-SE')).order('validade').limit(2000);
  if (r.error) return [];
  const pDe = new Map((S.produtos || []).map(p => [p.id, p])), lDe = new Map((S.locais || []).map(l => [l.id, l.nome]));
  const lotes = r.data.filter(x => !x.movimentacoes?.desfeita_em).map(x => ({ ...x, n: diasAte(x.validade) }));
  const out = [];
  for (const k of ['vencido', '48h', 'semana']) {
    const l = lotes.filter(x => ALARME(x.n) === k); if (!l.length) continue;
    const itens = l.map(x => `${bonito(pDe.get(x.produto_id)?.nome || 'Produto')} (${lDe.get(x.local_id) || 'loja'})`);
    const lista = itens.slice(0, 3).join(', ') + (itens.length > 3 ? ` e mais ${itens.length - 3}` : '') + '.';
    const qt = `${l.length} ${l.length === 1 ? 'produto' : 'produtos'}`;
    out.push({ k, lotes: l, titulo: k === 'vencido' ? `Vencido: ${qt} na loja` : `${ALARME_NOME[k]}: ${qt}`,
      texto: lista + (k === 'vencido' ? ' Retire da loja e marque como Retirado.' : k === '48h' ? ' Venda ou retire antes de vencer.' : ' Vale promoção para girar.') });
  }
  return out;
}
async function abaVenc(C) {
  const { $, esc, sb, S } = C, el = $('#mvCorpo'), t0 = S.tela;
  let lojas, lotes;
  try {
    const [l, v] = await Promise.all([
      sb.from('locais').select('id,nome,conferir_validade').eq('empresa_id', S.emp.id).eq('tipo', 'loja').eq('ativo', true).order('nome'),
      sb.from('produto_validades').select('*,movimentacoes(desfeita_em)').eq('empresa_id', S.emp.id).order('validade').limit(5000)]);
    if (l.error) throw l.error; if (v.error) throw v.error;
    lojas = l.data; lotes = v.data.filter(x => !x.movimentacoes?.desfeita_em);
  } catch (e) {
    if (el) el.innerHTML = `<p class="vazio">${/conferir_validade|produto_validades|schema cache/i.test(e.message || '') ? 'A conferência de vencimento está sendo ligada no servidor. Volte em alguns minutos.' : 'Não foi possível carregar: ' + esc(e.message)}</p>`;
    return;
  }
  // saldo atual de cada produto nas lojas que têm lote aberto (para saber se ainda está na prateleira)
  const abertosLoja = [...new Set(lotes.filter(x => !x.resolvido_em).map(x => x.local_id))], saldo = new Map();
  await Promise.all(abertosLoja.map(async lid => {
    for (let de = 0; ; de += 1000) {
      const r = await sb.from('saldos_estoque').select('produto_id,saldo').eq('empresa_id', S.emp.id).eq('local_id', lid).range(de, de + 999);
      if (r.error) return; r.data.forEach(s => saldo.set(lid + '|' + s.produto_id, +s.saldo)); if (r.data.length < 1000) return;
    }
  }));
  if (S.tela !== t0) return;
  G.vLojas = lojas; G.vLotes = lotes; G.vSaldo = saldo;
  desenharVenc(C);
}
function desenharVenc(C) {
  const { $, esc, brl, S, bonito } = C, el = $('#mvCorpo'); if (!el) return;
  const lojas = G.vLojas, ger = ['dono', 'gerente'].includes(S.papel), pDe = new Map(S.produtos.map(p => [p.id, p]));
  const nomeP = id => bonito(pDe.get(id)?.nome || 'Produto');
  const L0 = G.vLotes.map(x => ({ ...x, n: diasAte(x.validade), nome: nomeP(x.produto_id), loja: nomeLocal(S, x.local_id), s: G.vSaldo.get(x.local_id + '|' + x.produto_id) }));
  const abertos = L0.filter(x => !x.resolvido_em), daLoja = x => !G.vloc || x.local_id === G.vloc;
  const conta = k => k === 'abertos' ? abertos.filter(daLoja).length : k === 'resolvidos' ? L0.filter(x => x.resolvido_em && daLoja(x)).length : abertos.filter(x => daLoja(x) && faixa(x.n) === k).length;
  const q = semAc(G.vq.trim());
  let L = (G.vst === 'resolvidos' ? L0.filter(x => x.resolvido_em) : G.vst === 'abertos' ? abertos : abertos.filter(x => faixa(x.n) === G.vst))
    .filter(x => daLoja(x) && (!q || semAc(x.nome + ' ' + (pDe.get(x.produto_id)?.ean || '') + ' ' + x.loja + ' ' + (x.criado_por_email || '')).includes(q)));
  L.sort({ venc: (a, b) => a.validade.localeCompare(b.validade) || a.nome.localeCompare(b.nome, 'pt-BR'), rec: (a, b) => b.criado_em.localeCompare(a.criado_em), nome: (a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.validade.localeCompare(b.validade), loja: (a, b) => a.loja.localeCompare(b.loja, 'pt-BR') || a.validade.localeCompare(b.validade) }[G.vord]);
  const custo = x => Math.round(Math.min(+x.qtd || 0, Math.max(0, x.s ?? +x.qtd)) * (+pDe.get(x.produto_id)?.custo || 0));
  const venc = abertos.filter(x => ALARME(x.n) === 'vencido' && daLoja(x)), d2 = abertos.filter(x => ALARME(x.n) === '48h' && daLoja(x)), d7 = abertos.filter(x => ALARME(x.n) === 'semana' && daLoja(x)), d30 = abertos.filter(x => x.n > 7 && x.n <= 30 && daLoja(x));
  const ligadas = lojas.filter(l => l.conferir_validade).length;
  const pill = x => x.resolvido_em ? `<span class="pill">${esc(RESOL[x.resolucao] || 'Resolvido')}</span>` : `<span class="pill ${x.n <= 2 ? 'bad' : x.n <= 7 ? 'warn' : x.n <= 30 ? 'new' : 'ok'}" style="white-space:nowrap">${ALARME(x.n) ? '<span class="vc-sino" aria-hidden="true"></span>' : ''}${quando(x.n)}</span>`;
  const alarmes = [['vencido', venc, 'bad', 'Vence hoje ou já venceu. Retire da loja.'], ['48h', d2, 'bad', 'Faltam 1 ou 2 dias. Venda ou retire.'], ['semana', d7, 'warn', 'Faltam de 3 a 7 dias. Vale promoção.']];
  const custoDe = l => brl(l.reduce((s, x) => s + custo(x), 0));
  const naLoja = x => x.s == null ? '<span class="mu">—</span>' : x.s <= 0 ? `<span class="mu">0</span><div class="mu sm">provavelmente vendido</div>` : `<b class="num">${nf(x.s)}</b>`;
  el.innerHTML = `<section class="card" style="margin-bottom:16px"><div class="row" style="align-items:flex-start;gap:12px;flex-wrap:wrap"><div style="flex:1;min-width:240px"><h2 style="font-size:17px;margin:0 0 4px">Conferência de vencimento no abastecimento</h2>
     <p class="mu sm" style="margin:0">Nas lojas ligadas, o app do abastecedor pede o vencimento de cada produto que entra: foto da embalagem (o app lê a data) ou digitado. ${ger ? '' : 'Só o dono ou o gerente muda esta opção.'}</p></div>
     <span class="pill ${ligadas ? 'ok' : ''}" style="white-space:nowrap">${ligadas} de ${lojas.length} ${lojas.length === 1 ? 'loja' : 'lojas'}</span></div>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:12px">${lojas.map(l => `<label class="chk" style="padding:8px 12px"><input type="checkbox" data-vlj="${l.id}" ${l.conferir_validade ? 'checked' : ''} ${ger ? '' : 'disabled'}>${esc(l.nome)}</label>`).join('') || '<span class="mu sm">Nenhuma loja ativa.</span>'}</div></section>
   <div class="grid4" style="margin-bottom:16px">
    <div class="kpi"><span>Vencidos</span><b class="num" style="color:${venc.length ? 'var(--badt)' : 'inherit'}">${nf(venc.length)}</b><small>${venc.length ? `${brl(venc.reduce((s, x) => s + custo(x), 0))} no custo, se ainda estão na loja` : 'nenhum lote vencido em aberto'}</small></div>
    <div class="kpi"><span>Vencem em 7 dias</span><b class="num" style="color:${d7.length ? 'var(--warnt)' : 'inherit'}">${nf(d7.length)}</b><small>${d7.length ? 'vale promoção ou retirar' : 'nada para a semana'}</small></div>
    <div class="kpi"><span>Vencem em 30 dias</span><b class="num">${nf(d30.length)}</b><small>de 8 a 30 dias</small></div>
    <div class="kpi"><span>Lotes conferidos</span><b class="num">${nf(L0.filter(daLoja).length)}</b><small>${nf(L0.filter(x => daLoja(x) && x.fonte === 'foto').length)} pela foto · ${(r => `${nf(r)} ${r === 1 ? 'resolvido' : 'resolvidos'}`)(L0.filter(x => daLoja(x) && x.resolvido_em).length)}</small></div></div>
   <div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap">
    ${[['abertos', 'Em aberto'], ['vencidos', 'Vencidos'], ['d7', 'Alarme de 48 h ou 1 semana'], ['d30', '8 a 30 dias'], ['depois', 'Mais de 30 dias'], ['resolvidos', 'Resolvidos']].map(([k, n]) => `<button class="prchip${G.vst === k ? ' on' : ''}" data-vst="${k}">${n}<span class="num">${conta(k)}</span></button>`).join('')}
    <span class="sp"></span>
    <input type="search" id="vcQ" placeholder="Buscar produto, código ou pessoa" value="${esc(G.vq)}" style="width:280px;max-width:100%">
    <select id="vcLoc" style="width:180px"><option value="">Todas as lojas</option>${lojas.map(l => `<option value="${l.id}" ${G.vloc === l.id ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select>
    <select id="vcOrd" style="width:170px">${[['venc', 'Vence primeiro'], ['rec', 'Entrada mais recente'], ['nome', 'Produto A a Z'], ['loja', 'Loja']].map(([k, n]) => `<option value="${k}" ${G.vord === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
   <div class="tblwrap"><table class="tbl"><thead><tr><th style="min-width:220px">Produto</th><th>Loja</th><th>Vence</th><th class="n">Entrou</th><th class="n">Na loja agora</th><th>Quem conferiu</th><th></th></tr></thead><tbody>
   ${L.slice(0, 500).map(x => `<tr style="${x.resolvido_em ? 'opacity:.6' : ''}"><td><b>${esc(x.nome)}</b>${pDe.get(x.produto_id)?.ean ? `<div class="mu sm num">${esc(pDe.get(x.produto_id).ean)}</div>` : ''}</td>
     <td style="white-space:nowrap">${esc(x.loja)}</td>
     <td style="white-space:nowrap"><b class="num">${dataC(x.validade)}</b><div style="margin-top:3px">${pill(x)}</div></td>
     <td class="n num">${nf(x.qtd)}<div class="mu sm" style="white-space:nowrap">${dataH(x.criado_em)}</div></td>
     <td class="n">${naLoja(x)}</td>
     <td>${esc((x.criado_por_email || '').split('@')[0] || '—')}<div class="mu sm">${x.fonte === 'foto' ? 'pela foto' : 'digitado'}</div>${x.resolvido_em ? `<div class="mu sm">${esc(RESOL[x.resolucao] || 'resolvido')} por ${esc((x.resolvido_por_email || '').split('@')[0] || '—')} em ${dataH(x.resolvido_em)}</div>` : ''}</td>
     <td class="n" style="white-space:nowrap">${ger ? (x.resolvido_em ? `<button class="btn sm" data-vre="${x.id}">Reabrir</button>` : `<button class="btn sm" data-vok="${x.id}" data-r="vendido">Vendido</button> <button class="btn sm" data-vok="${x.id}" data-r="retirado">Retirado da loja</button>`) : ''}</td></tr>`).join('')
     || `<tr><td colspan="7" class="vazio">${G.vLotes.length ? 'Nenhum lote com esses filtros.' : ligadas ? 'Nenhum vencimento registrado ainda. Eles aparecem aqui quando o abastecedor levar produtos para as lojas ligadas.' : 'Ligue a conferência nas lojas acima. Depois, cada abastecimento dessas lojas traz o vencimento de cada produto.'}</td></tr>`}
   </tbody></table></div>${L.length > 500 ? '<p class="mu sm" style="margin-top:8px">Mostrando os 500 primeiros. Use os filtros para ver os outros.</p>' : ''}
   ${abertos.some(x => x.n <= 0 && daLoja(x)) ? '<p class="mu sm" style="margin-top:10px">Produto vencido que saiu da prateleira: registre no app do abastecedor em Movimentação › Produto vencido (baixa o estoque como perda) e marque aqui como Retirado.</p>' : ''}`;
  el.querySelectorAll('[data-vlj]').forEach(c => c.onchange = async () => {
    const r = await C.sb.rpc('definir_conferir_validade', { p_local: c.dataset.vlj, p_ligado: c.checked });
    if (r.error) { c.checked = !c.checked; C.toast('Não foi possível salvar: ' + r.error.message); return; }
    const l = G.vLojas.find(y => y.id === c.dataset.vlj); if (l) l.conferir_validade = c.checked;
    C.toast(`${l?.nome || 'Loja'}: conferência de vencimento ${c.checked ? 'ligada' : 'desligada'}`); desenharVenc(C);
  });
  el.querySelectorAll('[data-vst]').forEach(b => b.onclick = () => { G.vst = b.dataset.vst; desenharVenc(C); });
  el.querySelectorAll('[data-val]').forEach(b => b.onclick = () => { G.vst = b.dataset.val === 'vencido' ? 'vencidos' : 'd7'; G.vord = 'venc'; desenharVenc(C); });
  $('#vcLoc').onchange = e => { G.vloc = e.target.value; desenharVenc(C); };
  $('#vcOrd').onchange = e => { G.vord = e.target.value; desenharVenc(C); };
  const qi = $('#vcQ'); qi.oninput = () => { G.vq = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { desenharVenc(C); const n = $('#vcQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  const resolver = async (id, res) => {
    const r = await C.sb.rpc('resolver_validade', { p_id: +id, p_resolucao: res });
    if (r.error) { C.toast('Não foi possível salvar: ' + r.error.message); return; }
    const x = G.vLotes.find(y => y.id === +id);
    if (x) { x.resolucao = res; x.resolvido_em = res ? new Date().toISOString() : null; x.resolvido_por_email = res ? (S.user?.email || '') : null; }
    C.toast(res ? `Marcado como ${RESOL[res].toLowerCase()}` : 'Reaberto'); desenharVenc(C);
  };
  el.querySelectorAll('[data-vok]').forEach(b => b.onclick = () => resolver(b.dataset.vok, b.dataset.r));
  el.querySelectorAll('[data-vre]').forEach(b => b.onclick = () => resolver(b.dataset.vre, null));
}

// registrar quebra à mão (Painel): escolhe a loja, bipa ou busca os produtos, informa quantos tem na prateleira
function novaQuebra(C) {
  const { esc, brl, modal, fechar, toast, sb, S, bonito } = C;
  if (!['dono', 'gerente'].includes(S.papel)) { toast('Só dono ou gerente registra quebra'); return; }
  const lojasQ = S.locais.filter(l => l.ativo).sort((a, b) => (a.tipo === 'cd') - (b.tipo === 'cd') || a.nome.localeCompare(b.nome, 'pt-BR'));
  if (!lojasQ.length) { toast('Cadastre uma loja primeiro'); return; }
  const N = { id: crypto.randomUUID(), loc: (lojasQ.find(l => l.id === G.qloc) || lojasQ[0]).id, itens: [], mot: 'furto', obs: '' };
  // produto que não controla estoque (ex.: pão entregue direto na loja) não entra em quebra
  const prods = S.produtos.filter(p => !p.nao_controla_estoque);
  const porCod = new Map(); for (const p of prods) if (p.ean) porCod.set(p.ean, p);
  for (const c of S.codigos || []) { const p = prods.find(x => x.id === c.produto_id); if (p) porCod.set(c.ean, p); }
  const custoDe = p => +(p.custo_medio || p.custo || 0);
  const $m = s => document.querySelector('#mbox ' + s);
  document.getElementById('modal').classList.add('wide');
  modal(`<h2>Registrar quebra de estoque</h2><p class="mu sm">Produto que sumiu sem passar no caixa. O saldo da loja baixa e a diferença entra como perda pelo custo. Dá para desfazer depois.</p>
   <div class="row" style="gap:10px;margin-top:12px;flex-wrap:wrap;align-items:flex-end">
    <label class="f" style="flex:1;min-width:200px">Loja ou CD<select id="nqLoc">${lojasQ.map(l => `<option value="${l.id}" ${l.id === N.loc ? 'selected' : ''}>${esc(l.nome)}${l.tipo === 'cd' ? ' (CD)' : ''}</option>`).join('')}</select></label>
    <label class="f" style="flex:2;min-width:240px;position:relative">Produto<input id="nqBusca" placeholder="Bipe o código ou digite o nome" autocomplete="off"><div id="nqSug" class="nqsug"></div></label></div>
   <div id="nqItens" style="margin-top:12px"></div>
   <div class="f" style="margin-top:12px">Motivo<div class="row" id="nqMot" style="gap:8px;flex-wrap:wrap;margin-top:6px">${Object.entries(MOTIVOS).map(([k, n]) => `<button type="button" class="prchip${N.mot === k ? ' on' : ''}" data-m="${k}">${n}</button>`).join('')}</div></div>
   <label class="f" style="margin-top:12px">Observação (opcional)<input id="nqObs" maxlength="300" placeholder="Ex.: conferido na prateleira à noite"></label>
   <div class="row" style="justify-content:space-between;align-items:center;margin-top:16px;gap:10px;flex-wrap:wrap"><span id="nqTot" class="mu"></span><span class="row" style="gap:8px"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="nqOk" disabled>Registrar quebra</button></span></div>
   <style>.nqsug{position:absolute;left:0;right:0;top:100%;z-index:5;background:var(--p2);border:1px solid var(--line);border-radius:12px;margin-top:4px;max-height:240px;overflow:auto}.nqsug:empty{display:none}.nqsug button{display:flex;justify-content:space-between;gap:10px;width:100%;padding:10px 12px;background:none;border:0;border-bottom:1px solid var(--line);color:var(--ink);text-align:left;font:inherit}.nqsug button:last-child{border-bottom:0}.nqsug small{color:var(--mu)}
   .nqit{display:grid;grid-template-columns:1fr 96px 96px 96px 32px;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}.nqit input{text-align:center;-moz-appearance:textfield}.nqit input::-webkit-outer-spin-button,.nqit input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}.nqit .n{text-align:center}.nqcab{color:var(--mu);font-size:12px;padding-bottom:4px}
   @media(max-width:640px){.nqit{grid-template-columns:1fr 72px 72px 32px}.nqit .hm{display:none}}</style>`);
  const saldo = async (pid) => { const r = await sb.from('saldos_estoque').select('saldo').eq('local_id', N.loc).eq('produto_id', pid).maybeSingle(); return r.error ? null : +(r.data?.saldo || 0); };
  const tot = () => N.itens.reduce((s, x) => s + (x.q > 0 ? Math.round(x.q * custoDe(x.p)) : 0), 0);
  const desenhar = () => {
    const el = $m('#nqItens');
    el.innerHTML = N.itens.length ? `<div class="nqit nqcab"><span>Produto</span><span class="n hm">Sistema</span><span class="n">Prateleira</span><span class="n">Sumiu</span><span></span></div>` + N.itens.map((x, i) => `<div class="nqit"><span><b>${esc(bonito(x.p.nome))}</b><div class="mu sm">${custoDe(x.p) ? 'custo ' + brl(custoDe(x.p)) : 'sem custo cadastrado'}</div></span>
      <span class="n num hm">${x.sis === undefined ? '…' : x.sis === null ? '—' : nf(x.sis)}</span>
      <input type="number" inputmode="decimal" min="0" step="1" data-cont="${i}" value="${x.cont ?? ''}" placeholder="—" aria-label="Quantos tem na prateleira">
      <input type="number" inputmode="decimal" min="0" step="1" data-q="${i}" value="${x.q || ''}" placeholder="0" aria-label="Quantos sumiram">
      <button type="button" class="btn sm" data-rm="${i}" aria-label="Tirar">✕</button></div>`).join('') : '<p class="vazio" style="padding:14px">Bipe ou busque os produtos que sumiram. Para cada um, informe quantos tem na prateleira: a diferença para o sistema vira a quebra.</p>';
    el.querySelectorAll('[data-cont]').forEach(inp => inp.oninput = () => { const x = N.itens[+inp.dataset.cont]; x.cont = inp.value === '' ? null : +inp.value; if (x.cont != null && x.sis != null) { x.q = Math.max(0, +(x.sis - x.cont).toFixed(3)); const qi = el.querySelector(`[data-q="${inp.dataset.cont}"]`); qi.value = x.q || ''; } rodape(); });
    el.querySelectorAll('[data-q]').forEach(inp => inp.oninput = () => { N.itens[+inp.dataset.q].q = +inp.value || 0; rodape(); });
    el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { N.itens.splice(+b.dataset.rm, 1); desenhar(); });
    rodape();
  };
  const rodape = () => {
    const ok = N.itens.filter(x => x.q > 0), sobra = N.itens.filter(x => x.cont != null && x.sis != null && x.cont > x.sis);
    $m('#nqTot').innerHTML = ok.length ? `${ok.length} ${ok.length === 1 ? 'produto' : 'produtos'} · ${nf(ok.reduce((s, x) => s + x.q, 0))} un. · perda de <b style="color:var(--badt)">${brl(tot())}</b>` : sobra.length ? 'Prateleira com mais que o sistema: isso é sobra, acerte pela Contagem de estoque.' : '';
    $m('#nqOk').disabled = !ok.length;
  };
  const add = async p => {
    if (!p) return; $m('#nqSug').innerHTML = ''; $m('#nqBusca').value = '';
    let x = N.itens.find(i => i.p.id === p.id); if (!x) { x = { p, sis: undefined, cont: null, q: 0 }; N.itens.unshift(x); }
    desenhar(); x.sis = await saldo(p.id); desenhar();
    const inp = document.querySelector(`#mbox [data-cont="${N.itens.indexOf(x)}"]`); if (inp) inp.focus();
  };
  const bi = $m('#nqBusca');
  bi.oninput = () => { const v = bi.value.trim(), el = $m('#nqSug'); if (v.length < 2 || porCod.has(v)) { el.innerHTML = ''; return; }
    const t = semAc(v), R = prods.filter(p => p.ativo !== false && (semAc(p.nome).includes(t) || (p.ean || '').includes(v))).slice(0, 12);
    el.innerHTML = R.map(p => `<button type="button" data-p="${p.id}"><span>${esc(bonito(p.nome))}</span><small>${esc(p.ean || '')}</small></button>`).join('') || '<button type="button" disabled><span class="mu">Nenhum produto</span></button>';
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => add(S.produtos.find(p => p.id === b.dataset.p))); };
  bi.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const p = porCod.get(bi.value.trim()); if (p) add(p); else { const f = $m('#nqSug [data-p]'); if (f) f.click(); else if (bi.value.trim()) toast('Código não cadastrado'); } } };
  $m('#nqLoc').onchange = async e => { N.loc = e.target.value; for (const x of N.itens) x.sis = undefined; desenhar(); await Promise.all(N.itens.map(async x => { x.sis = await saldo(x.p.id); if (x.cont != null && x.sis != null) x.q = Math.max(0, +(x.sis - x.cont).toFixed(3)); })); desenhar(); };
  $m('#nqMot').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { N.mot = b.dataset.m; $m('#nqMot').querySelectorAll('[data-m]').forEach(o => o.classList.toggle('on', o === b)); });
  $m('#nqOk').onclick = async e => {
    const ok = N.itens.filter(x => x.q > 0); if (!ok.length) return;
    e.target.disabled = true; e.target.textContent = 'Registrando…';
    const r = await sb.rpc('registrar_movimentacao', { p: { id: N.id, tipo: 'quebra', motivo: N.mot, origem_id: N.loc, obs: $m('#nqObs').value || null, feito_em: new Date().toISOString(),
      itens: ok.map(x => ({ produto_id: x.p.id, qtd: x.q, sistema: x.sis ?? null, contado: x.cont ?? null })) } });
    if (r.error) { e.target.disabled = false; e.target.textContent = 'Registrar quebra'; toast(r.error.message); return; }
    fechar(); toast(`Quebra registrada: ${brl(r.data?.valor_custo ?? tot())} de perda`); G.aba = 'qb'; telaMovimentos(C);
  };
  desenhar(); bi.focus();
}

// ---------- aba: consumo a descontar ----------
function abaCons(C) {
  const { $, esc, brl, toast, sb, bonito } = C, el = $('#mvCorpo');
  const cons = G.dados.filter(m => m.tipo === 'consumo' && !m.desfeita_em);
  const porCol = new Map();
  for (const m of cons) { const k = m.colaborador_id; const a = porCol.get(k) || { id: k, nome: m.colaborador_nome, pend: [], feitos: [], } ; (m.descontado_em ? a.feitos : a.pend).push(m); porCol.set(k, a); }
  const col = new Map(G.colab.map(c => [c.id, c]));
  const L = [...porCol.values()].map(a => ({ ...a, c: col.get(a.id), valor: a.pend.reduce((s, m) => s + m.valor_cobrar, 0), custo: a.pend.reduce((s, m) => s + m.valor_custo, 0) })).sort((a, b) => b.valor - a.valor);
  const total = L.reduce((s, a) => s + a.valor, 0);
  el.innerHTML = `<div class="grid4" style="margin-bottom:16px"><div class="kpi"><span>A descontar</span><b class="num">${brl(total)}</b><small>${L.filter(a => a.pend.length).length} ${L.filter(a => a.pend.length).length === 1 ? 'colaborador' : 'colaboradores'}</small></div>
    <div class="kpi"><span>Custo do que foi consumido</span><b class="num">${brl(L.reduce((s, a) => s + a.custo, 0))}</b><small>ainda não descontado</small></div>
    <div class="kpi"><span>Já descontado</span><b class="num">${brl(cons.filter(m => m.descontado_em).reduce((s, m) => s + m.valor_cobrar, 0))}</b><small>últimos 400 dias</small></div>
    <div class="kpi"><span>Desconto médio</span><b class="num">${G.colab.length ? pct(Math.round(G.colab.filter(c => c.ativo).reduce((s, c) => s + +c.desconto_pct, 0) / Math.max(1, G.colab.filter(c => c.ativo).length))) : '—'}</b><small>dos colaboradores ativos</small></div></div>
   <p class="mu sm" style="margin-bottom:12px">Cada consumo já sai do estoque com o preço da loja e o desconto do colaborador. Quando descontar na folha ou receber, marque como descontado.</p>
   ${L.map(a => `<div class="card" style="margin-bottom:12px"><div class="row" style="justify-content:space-between;gap:12px;flex-wrap:wrap"><div><h3 style="font-size:17px">${esc(a.nome || 'Colaborador')}</h3><p class="mu sm">${a.c ? `${a.c.funcao ? esc(a.c.funcao) + ' · ' : ''}${pct(a.c.desconto_pct)} de desconto` : ''}</p></div>
     <div class="row" style="gap:10px"><b class="num" style="font-size:20px">${brl(a.valor)}</b>${a.pend.length ? `<button class="btn sm pri" data-desc="${a.id}">Marcar como descontado</button>` : '<span class="pill ok">Em dia</span>'}</div></div>
     ${a.pend.length ? `<div class="tblwrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>Quando</th><th>Loja</th><th>Produtos</th><th class="n">Venda</th><th class="n">A descontar</th></tr></thead><tbody>${a.pend.map(m => `<tr><td class="num">${dataH(m.criado_em)}</td><td>${esc(nomeLocal(C.S, m.origem_id))}</td><td>${(m.itens || []).map(x => `${esc(bonito(x.nome))} ${nf(x.qtd)}`).join(' · ')}</td><td class="n num">${brl(m.valor_venda)}</td><td class="n num"><b>${brl(m.valor_cobrar)}</b></td></tr>`).join('')}</tbody></table></div>` : ''}
     ${a.feitos.length ? `<p class="mu sm" style="margin-top:10px">${a.feitos.length} ${a.feitos.length === 1 ? 'consumo já descontado' : 'consumos já descontados'} (${brl(a.feitos.reduce((s, m) => s + m.valor_cobrar, 0))}). <button class="lnk sm" data-desf="${a.id}">Desmarcar o último</button></p>` : ''}</div>`).join('') || '<p class="vazio">Nenhum consumo registrado. No app do abastecedor: Movimentação de produto › Consumo de colaborador.</p>'}`;
  el.querySelectorAll('[data-desc]').forEach(b => b.onclick = async () => {
    const a = porCol.get(b.dataset.desc); if (!confirm(`Marcar ${brl(a.pend.reduce((s, m) => s + m.valor_cobrar, 0))} de ${a.nome} como descontado?`)) return;
    b.disabled = true; const r = await sb.rpc('marcar_consumo_descontado', { p_ids: a.pend.map(m => m.id), p_descontado: true });
    if (r.error) { b.disabled = false; toast(r.error.message); return; } toast('Marcado como descontado'); telaMovimentos(C);
  });
  el.querySelectorAll('[data-desf]').forEach(b => b.onclick = async () => {
    const a = porCol.get(b.dataset.desf), u = a.feitos.sort((x, y) => y.descontado_em.localeCompare(x.descontado_em))[0];
    const r = await sb.rpc('marcar_consumo_descontado', { p_ids: [u.id], p_descontado: false }); if (r.error) { toast(r.error.message); return; } toast('Desmarcado'); telaMovimentos(C);
  });
}

// ---------- aba: colaboradores (desconto de 0 a 100%) ----------
function abaCol(C) {
  const { $, esc, brl, S } = C, el = $('#mvCorpo');
  const pend = new Map(); for (const m of G.dados) if (m.tipo === 'consumo' && !m.desfeita_em && !m.descontado_em) pend.set(m.colaborador_id, (pend.get(m.colaborador_id) || 0) + m.valor_cobrar);
  const funcoes = [...new Set(G.colab.map(c => c.funcao).filter(Boolean))].sort();
  const q = semAc(G.cq.trim());
  let L = G.colab.filter(c => (G.cst === 'todos' || (G.cst === 'ativos' ? c.ativo : !c.ativo)) && (!G.cfun || c.funcao === G.cfun) && (!G.cloj || c.local_id === G.cloj) && (!q || semAc(c.nome + ' ' + (c.funcao || '')).includes(q)));
  L.sort({ nome: (a, b) => a.nome.localeCompare(b.nome), desc: (a, b) => b.desconto_pct - a.desconto_pct || a.nome.localeCompare(b.nome), pend: (a, b) => (pend.get(b.id) || 0) - (pend.get(a.id) || 0), novo: (a, b) => b.criado_em.localeCompare(a.criado_em) }[G.cord]);
  el.innerHTML = `<div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">
    ${[['ativos', 'Ativos'], ['inativos', 'Inativos'], ['todos', 'Todos']].map(([k, n]) => `<button class="prchip${G.cst === k ? ' on' : ''}" data-st="${k}">${n}<span class="num">${G.colab.filter(c => k === 'todos' || (k === 'ativos' ? c.ativo : !c.ativo)).length}</span></button>`).join('')}
    <span class="sp"></span><button class="btn sm" id="coInt">Preencher com a Inteligência</button><button class="btn sm pri" id="coNovo">Novo colaborador</button></div>
   <div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap">
    <input type="search" id="coQ" placeholder="Buscar nome ou função" value="${esc(G.cq)}" style="max-width:220px">
    ${funcoes.length ? `<select id="coFun" style="width:160px"><option value="">Todas as funções</option>${funcoes.map(f => `<option ${G.cfun === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>` : ''}
    <select id="coLoj" style="width:170px"><option value="">Todas as lojas</option>${S.locais.filter(l => l.ativo).map(l => `<option value="${l.id}" ${G.cloj === l.id ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select>
    <select id="coOrd" style="width:170px">${[['nome', 'Nome (A a Z)'], ['desc', 'Maior desconto'], ['pend', 'Mais a descontar'], ['novo', 'Mais recentes']].map(([k, n]) => `<option value="${k}" ${G.cord === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
   </div>
   <div class="tblwrap"><table class="tbl"><thead><tr><th>Nome</th><th>Função</th><th>Loja</th><th class="n">Desconto</th><th class="n">A descontar</th><th>Situação</th><th></th></tr></thead><tbody>
   ${L.map(c => `<tr><td><b>${esc(c.nome)}</b>${c.telefone ? `<div class="mu sm">${esc(c.telefone)}</div>` : ''}</td><td>${esc(c.funcao || '—')}</td><td>${c.local_id ? esc(nomeLocal(S, c.local_id)) : '<span class="mu">Todas</span>'}</td>
     <td class="n num"><b>${pct(c.desconto_pct)}</b></td><td class="n num">${pend.get(c.id) ? brl(pend.get(c.id)) : '<span class="mu">—</span>'}</td><td>${c.ativo ? '<span class="pill ok">Ativo</span>' : '<span class="pill">Inativo</span>'}</td>
     <td class="n"><button class="btn sm" data-ed="${c.id}">Editar</button></td></tr>`).join('') || `<tr><td colspan="7" class="vazio">${G.colab.length ? 'Nenhum colaborador com esses filtros.' : 'Cadastre quem trabalha com você. O desconto de cada um (0 a 100%) vale no consumo registrado no app do abastecedor.'}</td></tr>`}
   </tbody></table></div>`;
  el.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { G.cst = b.dataset.st; abaCol(C); });
  const qi = $('#coQ'); qi.oninput = () => { G.cq = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { abaCol(C); const n = $('#coQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  if ($('#coFun')) $('#coFun').onchange = e => { G.cfun = e.target.value; abaCol(C); };
  $('#coLoj').onchange = e => { G.cloj = e.target.value; abaCol(C); };
  $('#coOrd').onchange = e => { G.cord = e.target.value; abaCol(C); };
  $('#coNovo').onclick = () => editarColab(C, null);
  $('#coInt').onclick = () => sugerirColabs(C);
  el.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editarColab(C, G.colab.find(c => c.id === b.dataset.ed)));
}
// sugestão da Inteligência: o desconto mais usado na equipe e, para cada função, o desconto que ela costuma ter
function sugestaoDesconto(funcao) {
  const ativos = G.colab.filter(c => c.ativo), mesma = ativos.filter(c => funcao && c.funcao === funcao), base = mesma.length ? mesma : ativos;
  if (!base.length) return { v: 0, txt: 'Ainda não há colaboradores para comparar: comece com 0% e ajuste.' };
  const cont = new Map(); base.forEach(c => cont.set(+c.desconto_pct, (cont.get(+c.desconto_pct) || 0) + 1));
  const [v, n] = [...cont].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
  return { v, txt: mesma.length ? `${n} de ${mesma.length} ${mesma.length === 1 ? 'pessoa' : 'pessoas'} na função ${funcao} têm ${pct(v)}.` : `${n} de ${base.length} ${base.length === 1 ? 'colaborador tem' : 'colaboradores têm'} ${pct(v)}.` };
}
function editarColab(C, c) {
  const { esc, modal, fechar, toast, sb, S } = C, novo = !c;
  c = c || { nome: '', funcao: '', telefone: '', documento: '', local_id: '', desconto_pct: 0, ativo: true };
  const funcoes = [...new Set(['Abastecedor', 'Operador de loja', 'Gerente', 'Vendedor', 'Limpeza', 'Entregador', ...G.colab.map(x => x.funcao).filter(Boolean)])];
  document.getElementById('modal').classList.remove('wide');
  modal(`<h2>${novo ? 'Novo colaborador' : 'Editar colaborador'}</h2><p class="mu sm">O desconto vale no consumo dele registrado no app do abastecedor (e, quando ligado, nas compras).</p>
    <div style="display:grid;gap:12px;margin-top:14px">
     <label class="f">Nome<input id="ceNome" maxlength="120" value="${esc(c.nome)}" placeholder="Nome completo"></label>
     <div class="row" style="gap:10px"><label class="f" style="flex:1">Função<input id="ceFun" list="ceFunL" maxlength="60" value="${esc(c.funcao || '')}" placeholder="Ex.: Abastecedor"><datalist id="ceFunL">${funcoes.map(f => `<option value="${esc(f)}">`).join('')}</datalist></label>
      <label class="f" style="flex:1">Loja onde trabalha<select id="ceLoj"><option value="">Todas</option>${S.locais.filter(l => l.ativo).map(l => `<option value="${l.id}" ${c.local_id === l.id ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select></label></div>
     <div class="row" style="gap:10px"><label class="f" style="flex:1">Telefone (opcional)<input id="ceTel" maxlength="30" inputmode="tel" value="${esc(c.telefone || '')}"></label><label class="f" style="flex:1">CPF ou documento (opcional)<input id="ceDoc" maxlength="30" value="${esc(c.documento || '')}"></label></div>
     <label class="f">Desconto no consumo e nas compras: <b id="cePctT" style="color:var(--ink)">${pct(c.desconto_pct)}</b>
      <div class="row" style="gap:10px;align-items:center"><input type="range" id="cePctR" min="0" max="100" step="1" value="${+c.desconto_pct}" style="flex:1;accent-color:var(--y)"><input id="cePct" inputmode="decimal" value="${nf(c.desconto_pct)}" style="width:84px;text-align:right"></div></label>
     <div class="row" style="gap:10px;align-items:center"><button class="btn sm" id="ceInt" type="button">Preencher com a Inteligência</button><span class="mu sm" id="ceIntT"></span></div>
     ${novo ? '' : `<label class="lembrar"><input type="checkbox" id="ceAtv" ${c.ativo ? 'checked' : ''}> Ativo (inativo some da lista do app, o histórico fica)</label>`}
     <p class="erro" id="ceErr" style="color:var(--badt);font-size:13px;min-height:18px"></p></div>
    <div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="ceOk">Salvar</button></div>`);
  const $m = s => document.getElementById(s);
  const setPct = v => { v = Math.max(0, Math.min(100, Math.round((+String(v).replace(',', '.') || 0) * 100) / 100)); $m('cePctR').value = v; $m('cePct').value = nf(v); $m('cePctT').textContent = pct(v); return v; };
  $m('cePctR').oninput = e => setPct(e.target.value); $m('cePct').onchange = e => setPct(e.target.value);
  $m('ceInt').onclick = () => {
    const fun = $m('ceFun').value.trim(), s = sugestaoDesconto(fun); setPct(s.v);
    if (!fun) { $m('ceFun').value = 'Abastecedor'; }
    $m('ceIntT').textContent = 'Sugestão: ' + s.txt + ' Confira antes de salvar.';
  };
  $m('ceOk').onclick = async e => {
    const nome = $m('ceNome').value.trim(); if (nome.length < 2) { $m('ceErr').textContent = 'Digite o nome'; return; }
    const d = setPct($m('cePct').value);
    const row = { nome, funcao: $m('ceFun').value.trim() || null, local_id: $m('ceLoj').value || null, telefone: $m('ceTel').value.trim() || null, documento: $m('ceDoc').value.trim() || null, desconto_pct: d, atualizado_em: new Date().toISOString() };
    if (!novo) row.ativo = $m('ceAtv').checked;
    e.target.disabled = true;
    const r = novo ? await sb.from('colaboradores').insert({ ...row, empresa_id: S.emp.id }) : await sb.from('colaboradores').update(row).eq('id', c.id);
    if (r.error) { e.target.disabled = false; $m('ceErr').textContent = r.error.message; return; }
    fechar(); toast(novo ? 'Colaborador cadastrado' : 'Colaborador salvo'); G.aba = 'col'; telaMovimentos(C);
  };
}
// Inteligência na lista: quem já registra movimentações no app e ainda não está cadastrado vira sugestão
function sugerirColabs(C) {
  const { esc, modal, fechar, toast, sb, S } = C;
  const tem = new Set(G.colab.map(c => semAc(c.nome)));
  const usuarios = new Map();
  for (const m of G.dados) { const u = (m.usuario_email || '').split('@')[0]; if (!u) continue; const a = usuarios.get(u) || { u, n: 0, lojas: new Map() }; a.n++; a.lojas.set(m.origem_id, (a.lojas.get(m.origem_id) || 0) + 1); usuarios.set(u, a); }
  const sug = [...usuarios.values()].filter(a => !tem.has(semAc(a.u))).map(a => { const loja = [...a.lojas].sort((x, y) => y[1] - x[1])[0]?.[0]; const s = sugestaoDesconto('Abastecedor'); return { nome: a.u.replace(/[._-]+/g, ' ').replace(/\b\w/g, x => x.toUpperCase()), funcao: 'Abastecedor', local_id: S.locais.find(l => l.id === loja && l.tipo === 'loja') ? loja : null, desconto_pct: s.v, por: `${a.n} ${a.n === 1 ? 'registro' : 'registros'} no app` }; });
  if (!sug.length) { toast(G.dados.length ? 'Todos que usam o app já estão cadastrados' : 'Sem registros no app ainda: cadastre manualmente'); return; }
  document.getElementById('modal').classList.add('wide');
  modal(`<h2>Sugestões da Inteligência</h2><p class="mu">Pessoas que já registram no app do abastecedor e não estão na lista. Confira o nome e o desconto antes de cadastrar.</p>
    <div class="tblwrap" style="margin-top:12px"><table class="tbl"><thead><tr><th></th><th>Nome</th><th>Função</th><th class="n">Desconto</th><th>Por quê</th></tr></thead><tbody>
    ${sug.map((s, i) => `<tr><td><input type="checkbox" data-i="${i}" checked></td><td><input data-n="${i}" value="${esc(s.nome)}" style="min-height:36px"></td><td>${esc(s.funcao)}</td><td class="n"><input data-d="${i}" value="${nf(s.desconto_pct)}" style="width:70px;min-height:36px;text-align:right"></td><td class="mu sm">${esc(s.por)}</td></tr>`).join('')}
    </tbody></table></div><div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="sgOk">Cadastrar marcados</button></div>`);
  document.getElementById('sgOk').onclick = async e => {
    const q = s => document.querySelector(s);
    const rows = sug.map((s, i) => ({ s, i })).filter(({ i }) => q(`[data-i="${i}"]`).checked).map(({ s, i }) => ({ empresa_id: S.emp.id, nome: q(`[data-n="${i}"]`).value.trim(), funcao: s.funcao, local_id: s.local_id, desconto_pct: Math.max(0, Math.min(100, +String(q(`[data-d="${i}"]`).value).replace(',', '.') || 0)) })).filter(r => r.nome.length >= 2);
    if (!rows.length) { fechar(); return; }
    e.target.disabled = true; const r = await sb.from('colaboradores').insert(rows);
    if (r.error) { e.target.disabled = false; toast(r.error.message); return; }
    fechar(); toast(`${rows.length} ${rows.length === 1 ? 'colaborador cadastrado' : 'colaboradores cadastrados'}`); telaMovimentos(C);
  };
}

// ---------- aba: abastecedores (link do app e convite) ----------
async function qr(txt) { try { const { default: Q } = await import('https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/+esm'); const q = Q(0, 'M'); q.addData(txt); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { return ''; } }
async function abaAbs(C) {
  const { $, esc, toast, sb, S } = C, el = $('#mvCorpo'), link = LINK_APP();
  const pode = ['dono', 'gerente'].includes(S.papel);
  el.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px">
   <div class="card"><h3 style="font-size:18px">App do abastecedor</h3><p class="mu sm" style="margin:4px 0 14px">Abra no celular de quem abastece as lojas e adicione à tela inicial. Funciona com o leitor de código de barras ou com a câmera, e guarda as movimentações quando a internet cai.</p>
    <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><div id="abQr" style="width:160px;height:160px;background:#fff;border-radius:12px;padding:6px"></div>
    <div style="display:grid;gap:8px;flex:1;min-width:160px"><code style="font-size:12.5px;word-break:break-all;color:var(--mu)">${esc(link)}</code><button class="btn sm" id="abCop">Copiar link</button><a class="btn sm" href="${esc(link)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">Abrir</a></div></div></div>
   <div class="card"><h3 style="font-size:18px">Convidar abastecedor</h3><p class="mu sm" style="margin:4px 0 14px">Gera um código de uso único, válido por 7 dias. No app, a pessoa toca em "Tenho um convite", digita o código, o e-mail e cria a senha. Ela só vê estoque e movimentação, sem financeiro nem cadastros.</p>
    ${pode ? '<button class="btn pri" id="abConv">Gerar convite</button>' : '<p class="mu sm">Só dono ou gerente gera convite.</p>'}<div id="abCod" style="margin-top:14px"></div></div></div>
   <div class="card" style="margin-top:16px"><h3 style="font-size:18px">Quem abastece</h3><p class="mu sm" style="margin:4px 0 14px">A lista do dia sai pelo Painel, em Abastecimento › Enviar para o abastecedor. Ligue "Gera a lista no celular" para a pessoa montar a lista sozinha no app, no CD, com um toque, pela mesma Inteligência (ela vê só quantidades, sem faturamento nem custo).</p>
    <div id="abLista"><p class="mu sm">Carregando…</p></div></div>`;
  qr(link).then(s => { const q = $('#abQr'); if (q) q.innerHTML = s; });
  $('#abCop').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copiado'); } catch (e) { toast('Não foi possível copiar'); } };
  listaAbastecedores(C, pode);
  if ($('#abConv')) $('#abConv').onclick = async e => {
    e.target.disabled = true; const r = await sb.rpc('criar_convite_abastecedor'); e.target.disabled = false;
    if (r.error) { toast(r.error.message); return; }
    const ate = new Date(r.data.expira_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    $('#abCod').innerHTML = `<div class="faixa" style="margin:0"><div><b style="font-size:24px;letter-spacing:.12em" class="num">${esc(r.data.codigo)}</b><p>Vale até ${ate}. Envie junto com o link do app.</p></div><span class="sp"></span><button class="btn sm" id="abCopC">Copiar mensagem</button></div>`;
    $('#abCopC').onclick = async () => { try { await navigator.clipboard.writeText(`App do abastecedor: ${link}\nToque em "Tenho um convite" e use o código ${r.data.codigo} (vale até ${ate}).`); toast('Mensagem copiada'); } catch (er) { toast('Não foi possível copiar'); } };
  };
}

// abastecedores (membros repositor) com a permissão de gerar a lista no celular
async function listaAbastecedores(C, pode) {
  const { $, esc, toast, sb } = C, el = $('#abLista'); if (!el) return;
  const r = await sb.rpc('listar_abastecedores');
  if (!$('#abLista')) return;
  if (r.error) { el.innerHTML = `<p class="mu sm">${/listar_abastecedores|function/i.test(r.error.message) ? 'Esta opção está sendo ligada no servidor. Volte em alguns minutos.' : 'Não foi possível carregar: ' + esc(r.error.message)}</p>`; return; }
  const L = r.data || [];
  el.innerHTML = L.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Abastecedor</th><th>Situação</th><th>Desde</th><th class="n">Gera a lista no celular</th></tr></thead><tbody>
    ${L.map(a => `<tr><td><b>${esc(a.email.split('@')[0])}</b><div class="mu sm">${esc(a.email)}</div></td><td>${a.ativo ? '<span class="pill ok">Ativo</span>' : '<span class="pill">Inativo</span>'}</td><td class="num">${new Date(a.criado_em).toLocaleDateString('pt-BR')}</td>
      <td class="n"><label class="chk"><input type="checkbox" data-gl="${a.user_id}" ${a.gera_lista ? 'checked' : ''} ${pode && a.ativo ? '' : 'disabled'}> ${a.gera_lista ? 'Liberado' : 'Não'}</label></td></tr>`).join('')}</tbody></table></div>`
    : '<p class="vazio">Nenhum abastecedor ainda. Gere um convite acima e envie com o link do app.</p>';
  el.querySelectorAll('[data-gl]').forEach(c => c.onchange = async () => {
    c.disabled = true; const x = await sb.rpc('definir_gera_lista', { p_user: c.dataset.gl, p_on: c.checked }); c.disabled = false;
    if (x.error || !x.data) { c.checked = !c.checked; toast('Não foi possível salvar' + (x.error ? ': ' + x.error.message : '')); return; }
    c.parentElement.lastChild.textContent = c.checked ? ' Liberado' : ' Não';
    toast(c.checked ? 'Liberado: no app, Abastecer loja › Lista do dia › Gerar minha lista' : 'Desligado. A pessoa só vê as listas enviadas pelo Painel.');
  });
}
