// Financeiro › Extrato: contas bancárias da empresa, importação do extrato (OFX/CSV) e conciliação.
// Cada lançamento vira: conta paga (casa com Contas a pagar), recebível (venda da maquininha/Pix),
// transferência entre contas da própria empresa, ou uma categoria do plano de contas (base da DRE).
import { lerArquivo, comChaves, decodificar } from './extrato-arquivo.js?v=1';
import { GRUPO, grupoDaCategoria, lerPlano, selectCategorias } from './plano-contas.js?v=1';

const BANCOS = { mercadopago: 'Mercado Pago', pagbank: 'PagBank', stone: 'Stone', outro: 'Outro banco' };
const ENTRADAS = ['Vendas (maquininha e Pix)', 'Aporte dos sócios', 'Empréstimo recebido', 'Rendimentos', 'Reembolsos', 'Outras receitas'];
const CONC = {
  pendente: { t: 'Para conciliar', pill: 'warn' },
  conta_paga: { t: 'Conta paga', pill: 'ok' },
  recebivel: { t: 'Venda recebida', pill: 'ok' },
  transferencia: { t: 'Entre contas', pill: 'new' },
  classificado: { t: 'Classificado', pill: 'ok' },
  ignorado: { t: 'Ignorado', pill: '' },
};
const sem = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const dias = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
const dataBR = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4) : '—';
const mesDe = iso => (iso || '').slice(0, 7);

// ---------- conciliação automática (pura, testada em supabase/tests/conciliar.test.mjs) ----------
// devolve { auto: [{id, ...mudança}], sugestoes: Map(id -> conta a pagar em aberto) }
const cent = v => Math.round(Number(v));
export function conciliar(lancs, { contas = [], recebiveis = new Set(), regras = [] } = {}) {
  const auto = [], sugestoes = new Map(), usadas = new Set(), pares = new Set();
  const pend = lancs.filter(l => l.conciliacao === 'pendente' && !l.sem_auto); // sem_auto: a pessoa desfez, não religar sozinho
  for (const l of pend) {
    // 1) venda da maquininha/Pix que caiu na conta (Mercado Pago traz o id do pagamento)
    if (l.id_externo && recebiveis.has(String(l.id_externo))) { auto.push({ id: l.id, conciliacao: 'recebivel', categoria: 'Vendas (maquininha e Pix)' }); continue; }
  }
  const feitos = new Set(auto.map(a => a.id));
  // 2) transferência entre contas da empresa: saída numa conta e entrada igual em outra, até 1 dia depois
  for (const s of pend) {
    if (feitos.has(s.id) || s.valor >= 0 || pares.has(s.id)) continue;
    const e = pend.find(x => !feitos.has(x.id) && !pares.has(x.id) && x.conta_id !== s.conta_id && cent(x.valor) === -cent(s.valor) && Math.abs(dias(x.data, s.data)) <= 1);
    if (e) { pares.add(s.id); pares.add(e.id); auto.push({ id: s.id, conciliacao: 'transferencia', par_id: e.id }, { id: e.id, conciliacao: 'transferencia', par_id: s.id }); }
  }
  for (const a of auto) feitos.add(a.id);
  // 3) contas a pagar: já paga com o mesmo valor perto da data liga sozinha; em aberto vira sugestão (confirmar marca paga)
  for (const l of pend) {
    if (feitos.has(l.id) || l.valor >= 0) continue;
    const v = -cent(l.valor);
    const paga = contas.find(c => !usadas.has(c.id) && c.pago_em && cent(c.valor_pago || c.valor) === v && Math.abs(dias(c.pago_em, l.data)) <= 3);
    if (paga) { usadas.add(paga.id); feitos.add(l.id); auto.push({ id: l.id, conciliacao: 'conta_paga', conta_pagar_id: paga.id, categoria: paga.categoria || null }); continue; }
    const aberta = contas.filter(c => !usadas.has(c.id) && !c.pago_em && cent(c.valor) === v && Math.abs(dias(c.vencimento, l.data)) <= 7)
      .sort((a, b) => Math.abs(dias(a.vencimento, l.data)) - Math.abs(dias(b.vencimento, l.data)))[0];
    if (aberta) { usadas.add(aberta.id); sugestoes.set(l.id, aberta); }
  }
  // 4) regras "lembrar"
  for (const l of pend) {
    if (feitos.has(l.id) || sugestoes.has(l.id)) continue;
    const d = sem(l.descricao);
    const r = regras.find(r => r.contem && d.includes(sem(r.contem)) && (!r.sinal || Math.sign(l.valor) === r.sinal));
    if (r) { feitos.add(l.id); auto.push({ id: l.id, conciliacao: r.categoria === '__ignorar' ? 'ignorado' : r.categoria === '__transferencia' ? 'transferencia' : 'classificado', categoria: r.categoria.startsWith('__') ? null : r.categoria }); }
  }
  return { auto, sugestoes };
}

// texto curto para a regra "lembrar" (tira datas, números e nomes de pessoa do fim)
export function textoDaRegra(desc) {
  const p = String(desc || '').replace(/\d{2}\/\d{2}(\/\d{2,4})?/g, ' ').replace(/[0-9*#.\-/]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ');
  return p.slice(0, Math.min(3, p.length)).join(' ');
}

// ---------- tela ----------
async function pag(C, tab, sel, filtro) {
  const out = [];
  for (let de = 0; de < 30000; de += 1000) {
    let q = C.sb.from(tab).select(sel).eq('empresa_id', C.S.emp.id);
    q = filtro ? filtro(q) : q;
    const r = await q.range(de, de + 999);
    if (r.error) throw r.error;
    out.push(...r.data);
    if (r.data.length < 1000) break;
  }
  return out;
}

async function carregar(C) {
  const desde = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  const [contasB, lancs, regras, contas, rec, pl] = await Promise.all([
    pag(C, 'contas_bancarias', 'id,nome,banco,saldo_inicial,saldo_inicial_em,ativa,api', q => q.order('criado_em')),
    pag(C, 'extrato', 'id,conta_id,data,descricao,valor,origem,id_externo,categoria,conciliacao,conta_pagar_id,par_id,sem_auto', q => q.gte('data', desde).order('data', { ascending: false }).order('id')),
    pag(C, 'extrato_regras', 'id,contem,categoria,sinal'),
    pag(C, 'contas_pagar', 'id,descricao,categoria,vencimento,valor,pago_em,valor_pago,fornecedor_id', q => q.gte('vencimento', desde).order('id')),
    pag(C, 'recebiveis', 'id_externo', q => q.gte('data_venda', desde + 'T00:00:00Z').order('id')),
    lerPlano(C)]);
  return { contasB, lancs, regras, contas, recebiveis: new Set(rec.map(r => r.id_externo)), plano: pl.plano };
}

export async function telaExtrato(C) {
  const { S, $, esc, toast } = C, M = $('#main');
  M.innerHTML = `<div class="head"><div><h1>Extrato</h1><p>Entradas e saídas das contas da empresa, conferidas com as contas a pagar e as vendas da maquininha. O que sobrar você classifica uma vez e o sistema lembra.</p></div>
    <div class="row" style="gap:10px"><button class="btn" id="exContas">Contas bancárias</button><button class="btn pri" id="exImp">Importar extrato</button></div></div><div id="exCorpo"><p class="vazio">Carregando…</p></div>`;
  let D;
  const abrir = async () => {
    try { D = await carregar(C); } catch (e) { const el = $('#exCorpo'); if (el) el.innerHTML = `<p class="vazio">Não foi possível carregar: ${esc(e.message)}</p>`; return; }
    if (S.tela !== 'ext') return;
    // aplica sozinho o que é certo (venda, transferência, conta já paga, regra) antes de mostrar
    const { auto, sugestoes } = conciliar(D.lancs, { contas: D.contas, recebiveis: D.recebiveis, regras: D.regras });
    if (auto.length) {
      const agora = new Date().toISOString();
      for (const a of auto) { const { id, ...m } = a; await C.sb.from('extrato').update({ ...m, conciliado_em: agora }).eq('id', id); Object.assign(D.lancs.find(l => l.id === id), m); }
    }
    D.sugestoes = sugestoes;
    desenhar(C, D, abrir);
  };
  $('#exContas').onclick = () => contasBancarias(C, D?.contasB || [], abrir);
  $('#exImp').onclick = () => D?.contasB?.length ? importar(C, D.contasB, abrir) : contasBancarias(C, [], abrir, true);
  await abrir();
}

function saldoDe(cb, lancs) {
  const ls = lancs.filter(l => l.conta_id === cb.id && (!cb.saldo_inicial_em || l.data >= cb.saldo_inicial_em));
  return (Number(cb.saldo_inicial) || 0) + ls.reduce((s, l) => s + Number(l.valor), 0);
}

function desenhar(C, D, recarregar) {
  const { $, esc, brl } = C, el = $('#exCorpo'); if (!el) return;
  if (!D.contasB.length) {
    el.innerHTML = `<div class="card" style="text-align:center;padding:32px"><b style="font-size:17px">Cadastre as contas da empresa</b><p class="mu" style="margin:8px 0 18px">Um toque em cada banco onde a empresa tem conta. Depois é só importar o extrato.</p>
      <div class="row" style="justify-content:center;gap:10px">${Object.entries(BANCOS).filter(([k]) => k !== 'outro').map(([k, t]) => `<button class="btn" data-novo="${k}">${t}</button>`).join('')}<button class="btn" data-novo="outro">Outro banco</button></div></div>`;
    el.querySelectorAll('[data-novo]').forEach(b => b.onclick = async () => {
      const r = await C.sb.from('contas_bancarias').insert({ empresa_id: C.S.emp.id, nome: BANCOS[b.dataset.novo], banco: b.dataset.novo });
      if (r.error) C.toast(r.error.message); else recarregar();
    });
    return;
  }
  const nomeConta = id => D.contasB.find(c => c.id === id)?.nome || 'Conta removida';
  const pend = D.lancs.filter(l => l.conciliacao === 'pendente');
  el.innerHTML = `<div class="rcf" style="margin-bottom:16px">${D.contasB.filter(c => c.ativa).map(cb => {
      const n = D.lancs.filter(l => l.conta_id === cb.id), p = n.filter(l => l.conciliacao === 'pendente').length, ult = n[0]?.data;
      return `<div><span class="mu sm">${esc(cb.nome)}</span><b class="num">${brl(saldoDe(cb, D.lancs))}</b><small class="mu">${n.length ? `até ${dataBR(ult)}` : 'sem extrato ainda'}${p ? ` · <span style="color:var(--warnt)">${p} para conciliar</span>` : n.length ? ' · tudo conciliado' : ''}</small></div>`;
    }).join('')}</div>
    ${pend.length ? '' : D.lancs.length ? '' : `<p class="mu sm" style="margin:-4px 0 14px">Saldo = saldo inicial informado em "Contas bancárias" + lançamentos importados.</p>`}
    <div id="exLista"></div>`;
  const nomeCP = id => D.contas.find(c => c.id === id)?.descricao;
  C.lista($('#exLista'), {
    id: 'ext', itens: D.lancs, ph: 'Buscar descrição, valor ou categoria', unidade: 'lançamentos', nome: l => l.descricao,
    busca: l => [l.descricao, l.categoria, brl(l.valor), nomeConta(l.conta_id), nomeCP(l.conta_pagar_id)].join(' '),
    chips: [{ v: 'pend', t: 'Para conciliar', f: l => l.conciliacao === 'pendente' }, { v: 'ok', t: 'Conciliados', f: l => l.conciliacao !== 'pendente' }, { v: 'todos', t: 'Todos' }],
    filtros: [
      { id: 'conta', t: 'Conta', todos: 'todas', val: l => l.conta_id, nome: v => nomeConta(v) },
      { id: 'mes', t: 'Mês', todos: 'todos', val: l => mesDe(l.data), nome: v => v.slice(5, 7) + '/' + v.slice(0, 4) },
      { id: 'tipo', t: 'Tipo', todos: 'entradas e saídas', val: l => l.valor > 0 ? 'e' : 's', nome: v => v === 'e' ? 'Entradas' : 'Saídas' },
      { id: 'grupo', t: 'Grupo da DRE', todos: 'todos', sem: 'Sem grupo', val: l => l.valor < 0 && l.categoria ? grupoDaCategoria(l.categoria, D.plano) : null, nome: v => GRUPO[v]?.t || v },
      { id: 'cat', t: 'Categoria', todos: 'todas', sem: 'Sem categoria', val: l => l.categoria, nome: v => v },
      { id: 'conc', t: 'Situação', todos: 'todas', val: l => l.conciliacao, nome: v => CONC[v]?.t || v }],
    ordens: [{ v: 'data', t: 'Data', f: l => l.data, dir: -1 }, { v: 'valor', t: 'Valor', f: l => Math.abs(l.valor), dir: -1 }, { v: 'desc', t: 'Descrição', f: l => l.descricao, dir: 1 }],
    desenhar: (L, box) => {
      const pagina = L.slice(0, 300);
      box.innerHTML = L.length ? `<div class="tblwrap"><table class="tbl cpt"><thead><tr><th>Data</th><th>Lançamento</th><th class="n">Valor</th><th>Situação</th><th></th></tr></thead><tbody>
        ${pagina.map(l => {
          const cf = CONC[l.conciliacao] || { t: l.conciliacao, pill: '' }, sug = D.sugestoes?.get(l.id);
          const det = l.conciliacao === 'conta_paga' ? nomeCP(l.conta_pagar_id) : l.conciliacao === 'transferencia' ? 'entre contas da empresa' : l.categoria;
          return `<tr><td class="num" data-l="Data">${dataBR(l.data)}</td>
            <td><b>${esc(l.descricao || '—')}</b><br><span class="mu sm">${esc(nomeConta(l.conta_id))}${det ? ' · ' + esc(det) : ''}</span>${sug ? `<br><span class="sm" style="color:var(--newt)">Parece a conta "${esc(sug.descricao)}" (vence ${dataBR(sug.vencimento)})</span>` : ''}</td>
            <td class="n num" data-l="Valor" style="color:${l.valor > 0 ? 'var(--okt)' : 'inherit'}">${l.valor > 0 ? '+' : ''}${brl(l.valor)}</td>
            <td data-l="Situação"><span class="pill ${cf.pill}">${esc(cf.t)}</span></td>
            <td class="n"><div class="row" style="justify-content:flex-end;gap:6px;flex-wrap:nowrap;white-space:nowrap">${l.conciliacao === 'pendente'
              ? `${sug ? `<button class="btn sm pri" data-conf="${l.id}">Confirmar pagamento</button>` : ''}<button class="btn sm${sug ? '' : ' pri'}" data-cls="${l.id}">Classificar</button>`
              : `<button class="btn sm" data-desf="${l.id}">Desfazer</button>`}</div></td></tr>`;
        }).join('')}</tbody></table></div>${L.length > pagina.length ? `<p class="mu sm" style="margin-top:10px">Mostrando ${pagina.length} de ${L.length.toLocaleString('pt-BR')}. Use os filtros para achar os outros.</p>` : ''}`
        : `<p class="vazio">${D.lancs.length ? 'Nenhum lançamento neste filtro.' : 'Nenhum lançamento ainda. Toque em "Importar extrato" e escolha o arquivo OFX ou CSV que o banco gera.'}</p>`;
      const achar = id => D.lancs.find(l => l.id === id);
      box.querySelectorAll('[data-conf]').forEach(b => b.onclick = () => confirmarPagamento(C, achar(b.dataset.conf), D.sugestoes.get(b.dataset.conf), recarregar));
      box.querySelectorAll('[data-cls]').forEach(b => b.onclick = () => classificar(C, D, achar(b.dataset.cls), recarregar));
      box.querySelectorAll('[data-desf]').forEach(b => b.onclick = () => desfazer(C, D, achar(b.dataset.desf), recarregar));
    },
  });
}

async function confirmarPagamento(C, l, cp, recarregar) {
  const { sb, toast } = C, dia = l.data, v = -l.valor;
  const r = await sb.from('contas_pagar').update({ pago_em: dia, valor_pago: v }).eq('id', cp.id).is('pago_em', null);
  if (r.error) { toast(r.error.message); return; }
  const x = await sb.from('extrato').update({ conciliacao: 'conta_paga', conta_pagar_id: cp.id, categoria: cp.categoria || null, conciliado_em: new Date().toISOString() }).eq('id', l.id);
  if (x.error) { toast(x.error.message); return; }
  toast(`"${cp.descricao}" marcada como paga em ${dataBR(dia)}.`);
  recarregar();
}

async function desfazer(C, D, l, recarregar) {
  const { sb, toast } = C;
  const ids = [l.id, ...(l.conciliacao === 'transferencia' && l.par_id ? [l.par_id] : [])];
  const r = await sb.from('extrato').update({ conciliacao: 'pendente', categoria: null, conta_pagar_id: null, par_id: null, conciliado_em: null, sem_auto: true }).in('id', ids);
  if (r.error) { toast(r.error.message); return; }
  // a conta a pagar continua paga: desfazer o pagamento é em Contas a pagar
  toast(l.conciliacao === 'conta_paga' ? 'Lançamento voltou para conciliar. A conta continua paga; para desfazer o pagamento, use Contas a pagar.' : 'Lançamento voltou para conciliar.');
  recarregar();
}

function classificar(C, D, l, recarregar) {
  const { sb, esc, brl, toast, modal, fechar, $ } = C;
  const entrada = l.valor > 0;
  const opcoes = entrada
    ? ENTRADAS.map(n => `<option value="${esc(n)}" ${l.categoria === n ? 'selected' : ''}>${esc(n)}</option>`).join('')
    : selectCategorias(esc, D.plano, l.categoria || '');
  modal(`<h2>Classificar lançamento</h2><p class="mu">${dataBR(l.data)} · ${esc(l.descricao)} · <b class="num" style="color:${entrada ? 'var(--okt)' : 'var(--ink)'}">${brl(l.valor)}</b></p>
    <label class="f">${entrada ? 'Tipo de entrada' : 'Categoria'}<select id="clC"><option value="" ${l.categoria ? '' : 'selected'} disabled>Escolha</option>${opcoes}
      <optgroup label="Sem efeito no resultado"><option value="__transferencia">Transferência entre contas da empresa</option><option value="__ignorar">Ignorar este lançamento</option></optgroup></select></label>
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="clL" checked> Lembrar: próximos lançamentos com o texto abaixo vão para esta categoria</label>
    <label class="f" style="margin-top:6px">Texto que identifica<input id="clT" maxlength="60" value="${esc(textoDaRegra(l.descricao))}"></label>
    <p class="mu sm">${entrada ? 'Só entradas' : 'Só saídas'} com esse texto na descrição. Os parecidos que já estão para conciliar também entram.</p>
    <div class="row"><span class="sp"></span><button class="btn" data-close>Cancelar</button><button class="btn pri" id="clOk">Salvar</button></div>`);
  $('#clOk').onclick = async () => {
    const cat = $('#clC').value;
    if (!cat) { toast('Escolha a categoria'); return; }
    $('#clOk').disabled = true;
    const muda = { conciliacao: cat === '__ignorar' ? 'ignorado' : cat === '__transferencia' ? 'transferencia' : 'classificado', categoria: cat.startsWith('__') ? null : cat, conciliado_em: new Date().toISOString() };
    let ids = [l.id];
    if ($('#clL').checked) {
      const contem = $('#clT').value.trim();
      if (contem.length >= 3) {
        const sinal = entrada ? 1 : -1;
        const rr = await sb.from('extrato_regras').insert({ empresa_id: C.S.emp.id, contem, categoria: cat, sinal });
        if (rr.error) toast('Classificado, mas não consegui lembrar: ' + rr.error.message);
        const t = sem(contem);
        ids = [...new Set([l.id, ...D.lancs.filter(x => x.conciliacao === 'pendente' && Math.sign(x.valor) === sinal && sem(x.descricao).includes(t) && !D.sugestoes?.has(x.id)).map(x => x.id)])];
      }
    }
    const r = await sb.from('extrato').update(muda).in('id', ids);
    if (r.error) { toast(r.error.message); $('#clOk').disabled = false; return; }
    fechar(); toast(ids.length > 1 ? `${ids.length} lançamentos classificados.` : 'Lançamento classificado.'); recarregar();
  };
}

function importar(C, contasB, recarregar) {
  const { sb, esc, brl, toast, modal, fechar, $ } = C;
  const ativas = contasB.filter(c => c.ativa);
  modal(`<h2>Importar extrato</h2><p class="mu sm" style="margin-top:-4px">Use o arquivo OFX ou CSV que o banco gera. Importar o mesmo período de novo não duplica nada.</p>
    <label class="f">Conta<select id="imC">${ativas.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select></label>
    <label class="f">Arquivo<input type="file" id="imF" accept=".ofx,.csv,.txt,text/csv,application/x-ofx"></label>
    <div class="card" style="padding:12px 14px;margin:6px 0 12px"><b class="sm">Onde baixar</b>
      <p class="mu sm" style="margin:4px 0 0"><b>PagBank:</b> no site, Extratos e Relatórios › Extrato conta › formato CSV (ou no app: Extrato › ⋮ › Exportar extrato).<br><b>Stone:</b> no app ou no portal, Extrato › Exportar › OFX ou CSV.<br><b>Mercado Pago:</b> no app ou no site, Seu dinheiro › Extrato › Baixar relatório.</p></div>
    <div id="imPrev" class="mu sm"></div>
    <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" data-close>Cancelar</button><button class="btn pri" id="imOk" disabled>Importar</button></div>`);
  let lidos = null;
  $('#imF').onchange = async e => {
    const f = e.target.files?.[0]; lidos = null; $('#imOk').disabled = true;
    if (!f) return;
    if (f.size > 8e6) { $('#imPrev').textContent = 'Arquivo grande demais (máximo 8 MB).'; return; }
    const r = lerArquivo(decodificar(await f.arrayBuffer()), f.name);
    if (r.erro || !r.lancamentos.length) { $('#imPrev').innerHTML = `<span style="color:var(--badt)">${esc(r.erro || 'Nenhum lançamento encontrado neste arquivo.')}</span>`; return; }
    lidos = await comChaves(r.lancamentos);
    const ds = lidos.map(l => l.data).sort(), ent = lidos.filter(l => l.valor > 0), sai = lidos.filter(l => l.valor < 0);
    $('#imPrev').innerHTML = `<b style="color:var(--ink)">${lidos.length.toLocaleString('pt-BR')} lançamentos</b> de ${dataBR(ds[0])} a ${dataBR(ds[ds.length - 1])} · entradas ${brl(ent.reduce((s, l) => s + l.valor, 0))} · saídas ${brl(sai.reduce((s, l) => s + l.valor, 0))}`;
    $('#imOk').disabled = false;
  };
  $('#imOk').onclick = async () => {
    if (!lidos) return;
    const conta = $('#imC').value; $('#imOk').disabled = true; $('#imOk').textContent = 'Importando…';
    let novos = 0;
    for (let i = 0; i < lidos.length; i += 500) {
      const linhas = lidos.slice(i, i + 500).map(l => ({ empresa_id: C.S.emp.id, conta_id: conta, data: l.data, descricao: (l.descricao || '').slice(0, 300), valor: l.valor, chave: l.chave, origem: 'arquivo', id_externo: null }));
      const r = await sb.from('extrato').upsert(linhas, { onConflict: 'conta_id,chave', ignoreDuplicates: true }).select('id');
      if (r.error) { toast(r.error.message); $('#imOk').disabled = false; $('#imOk').textContent = 'Importar'; return; }
      novos += r.data?.length || 0;
    }
    fechar(); toast(novos ? `${novos.toLocaleString('pt-BR')} lançamentos novos importados.` : 'Esse período já estava importado.'); recarregar();
  };
}

function contasBancarias(C, contasB, recarregar, depoisImportar) {
  const { sb, esc, brl, toast, modal, fechar, $ } = C;
  const reais = c => c ? (c / 100).toFixed(2).replace('.', ',') : '';
  const cent = v => { const n = Math.round(parseFloat(String(v || '0').replace(/\./g, '').replace(',', '.')) * 100); return Number.isFinite(n) ? n : 0; };
  modal(`<h2>Contas bancárias</h2><p class="mu sm" style="margin-top:-4px">Informe o saldo de um dia para o PagNow calcular o saldo atual a partir do extrato.</p>
    <div style="display:grid;gap:10px;margin:12px 0">${contasB.map(c => `<div class="card" style="padding:12px 14px"><div class="grid2">
      <label class="f">Nome<input data-n="${c.id}" maxlength="60" value="${esc(c.nome)}"></label>
      <label class="f">Banco<select data-b="${c.id}">${Object.entries(BANCOS).map(([k, t]) => `<option value="${k}" ${c.banco === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <div class="grid2"><label class="f">Saldo no início do dia<input data-s="${c.id}" class="num" inputmode="decimal" value="${reais(c.saldo_inicial)}" placeholder="0,00"></label>
      <label class="f">Dia do saldo<input type="date" data-d="${c.id}" value="${esc(c.saldo_inicial_em || '')}"></label></div>
      <label class="chk sm"><input type="checkbox" data-a="${c.id}" ${c.ativa ? 'checked' : ''}> Conta em uso</label></div>`).join('')}
    <div class="card" style="padding:12px 14px"><b class="sm">Nova conta</b><div class="grid2" style="margin-top:6px"><label class="f">Banco<select id="cbB">${Object.entries(BANCOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
      <label class="f">Nome<input id="cbN" maxlength="60" placeholder="Ex.: PagBank Beep"></label></div></div></div>
    <div class="row"><span class="sp"></span><button class="btn" data-close>Cancelar</button><button class="btn pri" id="cbOk">Salvar</button></div>`);
  $('#cbB').onchange = () => { const n = $('#cbN'); if (!n.value || Object.values(BANCOS).includes(n.value)) n.value = BANCOS[$('#cbB').value]; };
  $('#cbOk').onclick = async () => {
    $('#cbOk').disabled = true;
    for (const c of contasB) {
      const d = $(`[data-d="${c.id}"]`).value || null;
      const r = await sb.from('contas_bancarias').update({ nome: $(`[data-n="${c.id}"]`).value.trim() || c.nome, banco: $(`[data-b="${c.id}"]`).value, saldo_inicial: cent($(`[data-s="${c.id}"]`).value), saldo_inicial_em: d, ativa: $(`[data-a="${c.id}"]`).checked }).eq('id', c.id);
      if (r.error) { toast(r.error.message); $('#cbOk').disabled = false; return; }
    }
    const nome = $('#cbN').value.trim();
    if (nome) {
      const r = await sb.from('contas_bancarias').insert({ empresa_id: C.S.emp.id, nome, banco: $('#cbB').value });
      if (r.error) { toast(r.error.message); $('#cbOk').disabled = false; return; }
    }
    fechar(); toast('Contas salvas'); await recarregar();
    if (depoisImportar) { const { data } = await sb.from('contas_bancarias').select('id,nome,ativa').eq('empresa_id', C.S.emp.id); if (data?.length) importar(C, data, recarregar); }
  };
}
