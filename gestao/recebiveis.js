// Financeiro › Recebíveis: cada venda paga na maquininha ou no Pix, com a taxa REAL da adquirente,
// o líquido, quando cai na conta e se já caiu, conferida com as vendas do PagNow.
// Os dados vêm da função "financeiro" (busca na adquirente de 2 em 2 horas e no botão Atualizar).

const FORMAS = { pix: 'Pix', debito: 'Débito', credito: 'Crédito', saldo: 'Saldo Mercado Pago', boleto: 'Boleto', outro: 'Outro' };
const PROV = { mercadopago: 'Mercado Pago', stone: 'Stone' };
const BAND = { master: 'Mastercard', visa: 'Visa', elo: 'Elo', amex: 'Amex', hipercard: 'Hipercard', debmaster: 'Maestro', debvisa: 'Visa Electron', debelo: 'Elo Débito', cabal: 'Cabal' };
const STATUS = {
  a_receber: { t: 'A receber', pill: 'new' },
  liberado: { t: 'Caiu na conta', pill: 'ok' },
  estornado: { t: 'Estornado', pill: '' },
  contestado: { t: 'Contestado pelo cliente', pill: 'bad' },
  em_disputa: { t: 'Em disputa', pill: 'warn' },
  nao_encontrado: { t: 'Não achado', pill: 'bad' },
};
const CONF = {
  ok: { t: 'Confere', pill: 'ok', ajuda: 'Valor e situação iguais no PagNow e na adquirente.' },
  valor_diferente: { t: 'Valor diferente', pill: 'bad', ajuda: 'A adquirente cobrou um valor diferente da venda do PagNow.' },
  pago_sem_venda: { t: 'Pago sem venda', pill: 'bad', ajuda: 'O cliente pagou, mas a venda não ficou valendo no PagNow (cancelada ou não finalizada). Confira o vídeo e o estoque.' },
  estornado_so_na_adquirente: { t: 'Estornado só na maquininha', pill: 'bad', ajuda: 'O dinheiro foi devolvido na adquirente, mas a venda continua valendo no PagNow.' },
  estornado_so_no_pagnow: { t: 'Estornado só no PagNow', pill: 'warn', ajuda: 'A venda foi estornada no PagNow, mas a adquirente ainda mostra como paga.' },
  nao_achado_na_adquirente: { t: 'Não achado na adquirente', pill: 'bad', ajuda: 'A venda está aprovada no PagNow, mas a adquirente não mostrou o pagamento.' },
  fora_do_pagnow: { t: 'Fora do PagNow', pill: 'warn', ajuda: 'Pagamento feito direto na maquininha ou na chave Pix, sem passar pelo caixa do PagNow.' },
};
const PROBLEMA = c => c !== 'ok' && c !== 'fora_do_pagnow';

const pct = (a, b) => b ? (a / b * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%' : '—';
const diaBR = iso => iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—';
const horaBR = iso => iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
const mesDe = iso => { if (!iso) return null; const d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const haQuanto = iso => { if (!iso) return 'nunca'; const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `em ${diaBR(iso)}`; };

async function api(C, corpo) {
  const { data: { session } } = await C.sb.auth.getSession();
  if (!session) throw new Error('Entre no painel de novo');
  const r = await fetch((C.sb.supabaseUrl || 'https://gdnvjpmpfgautrmtkjmx.supabase.co') + '/functions/v1/financeiro', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ empresa: C.S.emp.id, ...corpo }) });
  const j = await r.json().catch(() => ({ erro: 'Resposta inválida' }));
  if (!r.ok) throw new Error(j.erro || 'Erro');
  return j;
}

async function carregar(C) {
  const { sb, S } = C, desde = new Date(Date.now() - 120 * 864e5).toISOString(), out = [];
  for (let de = 0; de < 20000; de += 1000) {
    const r = await sb.from('recebiveis').select('id,local_id,provedor,id_externo,cobranca_id,venda_id,forma,bandeira,parcelas,data_venda,valor_bruto,taxa,liquido,previsto_para,liberado_em,status,conferencia')
      .eq('empresa_id', S.emp.id).gte('data_venda', desde).order('data_venda', { ascending: false }).range(de, de + 999);
    if (r.error) throw r.error;
    out.push(...r.data);
    if (r.data.length < 1000) break;
  }
  const s = await sb.from('recebiveis_sync').select('provedor,ultima_em,tentativa_em,erro').eq('empresa_id', S.emp.id);
  return { itens: out, sync: s.data || [] };
}

export async function telaRecebiveis(C) {
  const { S, $, esc, brl, toast } = C, M = $('#main');
  M.innerHTML = `<div class="head"><div><h1>Recebíveis</h1><p>Cada venda paga na maquininha ou no Pix: a taxa que a adquirente cobrou de verdade, quanto cai na conta e quando, conferido com as vendas do PagNow.</p></div>
    <div class="row" style="gap:10px;align-items:center"><span class="mu sm" id="rcSync"></span><button class="btn pri" id="rcAtu">Atualizar agora</button></div></div>
    <div id="rcCorpo"><p class="vazio">Carregando…</p></div>`;
  let D;
  const pintarSync = () => {
    const el = $('#rcSync'); if (!el) return;
    const mp = D?.sync.find(s => s.provedor === 'mercadopago');
    el.innerHTML = !mp ? 'Ainda não buscado' : mp.erro ? `<span style="color:var(--warnt)">${esc(mp.erro)}</span>` : `Atualizado ${haQuanto(mp.ultima_em)}`;
  };
  const atualizar = async (silencioso) => {
    const b = $('#rcAtu'); if (b) { b.disabled = true; b.textContent = 'Buscando…'; }
    try {
      const r = await api(C, { acao: 'sincronizar' });
      if (!silencioso) toast(r.lidos ? `${r.lidos.toLocaleString('pt-BR')} pagamentos conferidos.` : 'Nada novo na adquirente.');
      if (S.tela === 'rec') await abrir();
    } catch (e) { if (!silencioso) toast(e.message); }
    finally { const b2 = $('#rcAtu'); if (b2) { b2.disabled = false; b2.textContent = 'Atualizar agora'; } }
  };
  $('#rcAtu').onclick = () => atualizar(false);

  async function abrir() {
    try { D = await carregar(C); } catch (e) { const el = $('#rcCorpo'); if (el) el.innerHTML = `<p class="vazio">Não foi possível carregar: ${esc(e.message)}</p>`; return; }
    if (S.tela !== 'rec') return;
    pintarSync();
    desenhar(C, D.itens);
  }
  await abrir();
  // abre com dados de até 30 min; se estiverem mais velhos, busca na adquirente sem travar a tela
  const mp = D?.sync.find(s => s.provedor === 'mercadopago');
  if (D && (!mp?.ultima_em || Date.now() - Date.parse(mp.ultima_em) > 30 * 60000)) atualizar(true);
}

function desenhar(C, itens) {
  const { S, $, esc, brl } = C, el = $('#rcCorpo'); if (!el) return;
  const loja = id => id ? (S.locais.find(l => l.id === id)?.nome || 'Loja removida') : null;
  const agora = Date.now();
  if (!itens.length) {
    el.innerHTML = `<p class="vazio">Nenhum recebível ainda. Toque em "Atualizar agora" para buscar os pagamentos no Mercado Pago. Se a credencial do Mercado Pago não estiver cadastrada, cadastre em Aparelhos.</p>`;
    return;
  }
  el.innerHTML = `<div id="rcKpi"></div><div id="rcFormas"></div><div id="rcLista"></div>`;
  C.lista($('#rcLista'), {
    id: 'rec', itens, ph: 'Buscar loja, bandeira, valor ou código', unidade: 'pagamentos', nome: r => r.id_externo,
    busca: r => [loja(r.local_id), FORMAS[r.forma], BAND[r.bandeira] || r.bandeira, brl(r.valor_bruto), r.id_externo, CONF[r.conferencia]?.t, STATUS[r.status]?.t].join(' '),
    chips: [
      { v: 'todos', t: 'Todos' },
      { v: 'receber', t: 'A receber', f: r => r.status === 'a_receber' },
      { v: 'caiu', t: 'Caiu na conta', f: r => r.status === 'liberado' },
      { v: 'conferir', t: 'Para conferir', f: r => PROBLEMA(r.conferencia) },
      { v: 'fora', t: 'Fora do PagNow', f: r => r.conferencia === 'fora_do_pagnow', ocultarVazio: true }],
    filtros: [
      { id: 'loja', t: 'Loja', todos: 'todas', sem: 'Sem loja (fora do PagNow)', val: r => r.local_id, nome: v => loja(v) },
      { id: 'mes', t: 'Mês da venda', todos: 'todos', val: r => mesDe(r.data_venda), nome: v => v.slice(5, 7) + '/' + v.slice(0, 4) },
      { id: 'forma', t: 'Forma', todos: 'todas', val: r => r.forma, nome: v => FORMAS[v] || v },
      { id: 'band', t: 'Bandeira', todos: 'todas', val: r => r.bandeira, nome: v => BAND[v] || v },
      { id: 'prov', t: 'Adquirente', todos: 'todas', val: r => r.provedor, nome: v => PROV[v] || v },
      { id: 'sit', t: 'Situação', todos: 'todas', val: r => r.status, nome: v => STATUS[v]?.t || v },
      { id: 'conf', t: 'Conferência', todos: 'todas', val: r => r.conferencia, nome: v => CONF[v]?.t || v }],
    ordens: [
      { v: 'data', t: 'Data da venda', f: r => r.data_venda, dir: -1 },
      { v: 'cai', t: 'Quando cai', f: r => r.liberado_em || r.previsto_para, dir: 1 },
      { v: 'bruto', t: 'Valor', f: r => r.valor_bruto, dir: -1 },
      { v: 'taxa', t: 'Taxa (%)', f: r => r.valor_bruto ? r.taxa / r.valor_bruto : null, dir: -1 },
      { v: 'loja', t: 'Loja', f: r => loja(r.local_id) || '', dir: 1 }],
    desenhar: (L, box) => {
      kpis(C, L, agora);
      formas(C, L);
      const pagina = L.slice(0, 400);
      box.innerHTML = L.length ? `<div class="tblwrap"><table class="tbl cpt rct"><thead><tr><th>Venda</th><th>Loja e forma</th><th class="n">Valor</th><th class="n">Taxa</th><th class="n">Líquido</th><th>Cai na conta</th><th>Conferência</th></tr></thead><tbody>
        ${pagina.map(r => {
          const st = STATUS[r.status] || { t: r.status, pill: '' }, cf = CONF[r.conferencia] || { t: r.conferencia, pill: '' };
          const cai = r.status === 'liberado' ? `Caiu ${diaBR(r.liberado_em)}` : r.status === 'a_receber' ? (r.previsto_para ? `Previsto ${diaBR(r.previsto_para)}` : 'Sem data') : st.t;
          const forma = [FORMAS[r.forma] || r.forma, r.bandeira ? (BAND[r.bandeira] || r.bandeira) : null, r.parcelas > 1 ? r.parcelas + 'x' : null].filter(Boolean).join(' · ');
          return `<tr class="${PROBLEMA(r.conferencia) ? 'cpv' : ''}">
            <td class="num" data-l="Venda">${diaBR(r.data_venda)}<br><span class="mu sm">${horaBR(r.data_venda)}</span></td>
            <td><b>${esc(loja(r.local_id) || 'Sem loja')}</b><br><span class="mu sm">${esc(forma)} · ${esc(PROV[r.provedor] || r.provedor)}</span></td>
            <td class="n num" data-l="Valor">${brl(r.valor_bruto)}</td>
            <td class="n num" data-l="Taxa">${r.status === 'nao_encontrado' ? '—' : brl(r.taxa)}<br><span class="mu sm">${r.status === 'nao_encontrado' ? '' : pct(r.taxa, r.valor_bruto)}</span></td>
            <td class="n num" data-l="Líquido"><b>${r.status === 'nao_encontrado' ? '—' : brl(r.liquido)}</b></td>
            <td data-l="Cai na conta"><span class="pill ${st.pill}">${esc(cai)}</span></td>
            <td data-l="Conferência"><span class="pill ${cf.pill}" title="${esc(cf.ajuda || '')}">${esc(cf.t)}</span></td></tr>`;
        }).join('')}</tbody></table></div>${L.length > pagina.length ? `<p class="mu sm" style="margin-top:10px">Mostrando os ${pagina.length} primeiros de ${L.length.toLocaleString('pt-BR')}. Use os filtros para achar os outros.</p>` : ''}`
        : '<p class="vazio">Nenhum pagamento neste filtro.</p>';
    },
  });
}

// números do topo seguem os filtros escolhidos (loja, mês, forma...)
function kpis(C, L, agora) {
  const { $, brl } = C, el = $('#rcKpi'); if (!el) return;
  const valem = L.filter(r => r.status !== 'estornado' && r.status !== 'nao_encontrado');
  const soma = (a, k) => a.reduce((s, r) => s + (r[k] || 0), 0);
  const receber = L.filter(r => r.status === 'a_receber'), caiu = L.filter(r => r.status === 'liberado');
  const proxima = receber.map(r => r.previsto_para).filter(Boolean).sort()[0];
  const prob = L.filter(r => PROBLEMA(r.conferencia)), fora = L.filter(r => r.conferencia === 'fora_do_pagnow');
  el.innerHTML = `<div class="grid4" style="margin-bottom:16px">
    <div class="kpi"><span>Vendido</span><b class="num">${brl(soma(valem, 'valor_bruto'))}</b><small class="mu">${valem.length.toLocaleString('pt-BR')} pagamentos</small></div>
    <div class="kpi"><span>Taxas reais</span><b class="num">${brl(soma(valem, 'taxa'))}</b><small class="mu">${pct(soma(valem, 'taxa'), soma(valem, 'valor_bruto'))} do vendido</small></div>
    <div class="kpi"><span>A receber</span><b class="num">${brl(soma(receber, 'liquido'))}</b><small class="mu">${receber.length ? `próximo em ${diaBR(proxima)}` : `caiu na conta: ${brl(soma(caiu, 'liquido'))}`}</small></div>
    <div class="kpi"><span>Para conferir</span><b class="num" style="color:${prob.length ? 'var(--badt)' : 'var(--okt)'}">${prob.length ? prob.length.toLocaleString('pt-BR') : 'Tudo certo'}</b><small class="mu">${prob.length ? brl(soma(prob, 'valor_bruto')) + ' em vendas' : 'vendas e adquirente batem'}${fora.length ? ` · ${fora.length} fora do PagNow` : ''}</small></div></div>`;
}

// taxa real por forma de pagamento, para comparar com a combinada
function formas(C, L) {
  const { $, brl, esc } = C, el = $('#rcFormas'); if (!el) return;
  const g = new Map();
  for (const r of L) {
    if (r.status === 'estornado' || r.status === 'nao_encontrado') continue;
    const k = r.forma, x = g.get(k) || { n: 0, bruto: 0, taxa: 0 };
    x.n++; x.bruto += r.valor_bruto; x.taxa += r.taxa; g.set(k, x);
  }
  const ord = ['pix', 'debito', 'credito', 'saldo', 'boleto', 'outro'].filter(k => g.has(k));
  if (!ord.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="card" style="margin-bottom:16px"><div class="row" style="align-items:baseline;gap:10px;margin-bottom:10px"><b style="font-size:15px">Taxa real por forma</b><span class="mu sm">o que a adquirente cobrou de fato, nos pagamentos filtrados</span></div>
    <div class="rcf">${ord.map(k => { const x = g.get(k); return `<div><span class="mu sm">${esc(FORMAS[k] || k)}</span><b class="num">${pct(x.taxa, x.bruto)}</b><small class="mu">${brl(x.taxa)} de ${brl(x.bruto)} · ${x.n.toLocaleString('pt-BR')}</small></div>`; }).join('')}</div></div>`;
}
