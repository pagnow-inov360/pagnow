// Conferência de vendas com o vídeo da loja (Painel › Vendas › Conferir com vídeo)
// Junta, por atendimento (mesmo carrinho), tudo o que o caixa e o servidor registraram:
// venda e itens pagos, tentativas na maquininha / Pix (com o ID do Mercado Pago), cancelamentos,
// carrinhos abandonados, itens tirados do carrinho e o vídeo da câmera do caixa.
// Só leitura: nada aqui grava ou altera venda.

const ESTILO = `
.cf-filtros{display:grid;grid-template-columns:150px 112px 112px minmax(160px,1fr) minmax(160px,1fr) 140px 170px;gap:10px;align-items:end;margin-bottom:14px}
.cf-filtros label.f{min-width:0}
.cf-busca{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:14px 16px;margin-bottom:16px;border-radius:14px;border:1px solid var(--line);background:var(--p1)}
.cf-busca .cf-bt{flex:1;min-width:220px}.cf-busca .cf-bt b{display:block;font-size:14.5px}.cf-busca .cf-bt p{color:var(--mu);font-size:13px;margin-top:2px}
.cf-busca input#cfAlvo{width:150px;flex:none}
.cf-res{flex-basis:100%;font-size:13.5px;color:var(--ink);padding-top:10px;border-top:1px dashed var(--line);display:none}.cf-res.on{display:block}
.cf-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:16px}
.cf-kpis .kpi b{font-size:20px}.cf-kpis .kpi small{color:var(--mu)}
.cf-tl{border:1px solid var(--line);border-radius:var(--r);background:var(--p1);padding:14px 16px 10px;margin-bottom:18px}
.cf-tl h3{font-size:14px;margin-bottom:10px;display:flex;align-items:baseline;gap:4px 10px;flex-wrap:wrap}.cf-tl h3 small{font:500 12px Inter,sans-serif;color:var(--mu)}
.cf-trk{display:grid;grid-template-columns:170px minmax(0,1fr);gap:12px;align-items:center;min-height:30px}
.cf-trk>span{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cf-trk>span small{display:block;font-weight:500;color:var(--mu);font-size:11.5px}
.cf-rail{position:relative;height:22px;border-radius:6px;background:var(--p2);border:1px solid var(--line)}
.cf-bar{position:absolute;top:3px;bottom:3px;min-width:6px;border-radius:4px;cursor:pointer;border:0;padding:0}
.cf-bar:hover,.cf-bar:focus-visible{outline:2px solid var(--ink);outline-offset:1px}
.cf-bar.ok{background:var(--ok)}.cf-bar.bad{background:var(--bad)}.cf-bar.warn{background:var(--warn)}.cf-bar.new{background:var(--blue)}
.cf-eixo{position:relative;height:18px;margin-left:182px;font-size:11px;color:var(--mu)}.cf-eixo i{position:absolute;top:0;transform:translateX(-50%);font-style:normal;font-variant-numeric:tabular-nums}
.cf-agora{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--y);z-index:2;pointer-events:none}
.cf-leg{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--mu);margin-top:6px}.cf-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.cf-lista{display:grid;gap:12px}
.cf-at{display:grid;grid-template-columns:128px minmax(0,1fr) 168px;gap:18px;padding:16px 18px;border:1px solid var(--line);border-radius:var(--r);background:var(--p1);box-shadow:inset 4px 0 var(--c,var(--line));scroll-margin-top:16px;transition:border-color .2s,background .2s}
.cf-at.ok{--c:var(--ok)}.cf-at.bad{--c:var(--bad)}.cf-at.warn{--c:var(--warn)}.cf-at.new{--c:var(--blue)}
.cf-at.alvo{border-color:var(--y);background:rgba(255,214,10,.05)}
.cf-hora{display:grid;align-content:start;gap:2px;padding-left:4px}
.cf-hora b{font:800 22px/1.1 Manrope,Inter,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.cf-hora span{font-size:13px;color:var(--mu);font-variant-numeric:tabular-nums}.cf-hora small{font-size:12px;color:var(--mu2,var(--mu))}
.cf-meio{min-width:0;display:grid;gap:10px;align-content:start}
.cf-top{display:flex;gap:8px 10px;align-items:center;flex-wrap:wrap;font-size:13.5px}.cf-top .sep{color:var(--line)}
.cf-it{width:100%;border-collapse:collapse;font-size:13.5px}
.cf-it th{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--mu);font-weight:600;text-align:left;padding:0 8px 6px 0;border-bottom:1px solid var(--line)}
.cf-it td{padding:7px 8px 7px 0;border-bottom:1px solid var(--line);vertical-align:top}.cf-it tr:last-child td{border-bottom:0}
.cf-it .n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;width:1%;padding-left:16px}.cf-it .n:last-child{padding-right:0}
.cf-it tr.np td{color:var(--badt)}.cf-it tr.np td small{display:block;color:var(--mu);font-size:12px}
.cf-it tfoot td{border-top:1px solid var(--line);border-bottom:0;font-weight:700;padding-top:8px}
.cf-sub{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--badt);font-weight:700;margin-top:2px}
.cf-hist{list-style:none;padding:0;display:grid;gap:0;font-size:13px;border-left:2px solid var(--line);margin-left:4px}
.cf-hist li{position:relative;padding:3px 0 3px 16px;color:var(--mu)}.cf-hist li::before{content:"";position:absolute;left:-5px;top:10px;width:8px;height:8px;border-radius:50%;background:var(--mu);border:0}
.cf-hist li.ok::before{background:var(--ok)}.cf-hist li.bad::before{background:var(--bad)}.cf-hist li.warn::before{background:var(--warn)}.cf-hist li.new::before{background:var(--blue)}
.cf-hist li b{color:var(--ink);font-weight:600;font-variant-numeric:tabular-nums;margin-right:8px}
.cf-id{display:inline-flex;align-items:center;gap:6px;font:600 12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--ink);background:var(--p2);border:1px solid var(--line);border-radius:7px;padding:1px 7px;cursor:pointer;vertical-align:1px}
.cf-id:hover{border-color:var(--hl)}
.cf-dir{display:grid;align-content:start;justify-items:end;gap:6px;text-align:right}
.cf-dir b{font:800 22px/1.1 Manrope,Inter,sans-serif;font-variant-numeric:tabular-nums}.cf-dir small{font-size:12.5px;color:var(--mu)}
.cf-dir .btn{margin-top:6px;width:100%}
.cf-obs{font-size:13px;padding:8px 12px;border-radius:10px;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.25);color:var(--avisot)}
@media(max-width:1100px){.cf-filtros{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:900px){.cf-top .sep{display:none}.cf-kpis{grid-template-columns:1fr 1fr}.cf-at{grid-template-columns:1fr;gap:10px}.cf-hora{grid-template-columns:auto auto 1fr;align-items:baseline;gap:8px}.cf-dir{justify-items:start;text-align:left;grid-template-columns:auto 1fr;align-items:baseline}.cf-dir .btn{grid-column:1/-1}.cf-trk{grid-template-columns:96px minmax(0,1fr)}.cf-eixo{margin-left:108px}.cf-filtros{grid-template-columns:1fr 1fr}}
@media print{.cf-filtros,.cf-busca,.cf-dir .btn{display:none!important}.cf-at{break-inside:avoid;background:#fff}}
`;

const SIT = {
  paga: ['Paga', 'ok'],
  estornada: ['Estornada', 'new'],
  pago_sem_venda: ['Paga, venda não gravada', 'warn'],
  sem_confirmacao: ['Maquininha não confirmou', 'warn'],
  recusada: ['Pagamento recusado', 'bad'],
  cancelada: ['Cancelada no caixa', 'bad'],
  abandonada: ['Abandonada', 'bad'],
  nao_finalizada: ['Não finalizada', 'bad'],
  esvaziado: ['Carrinho esvaziado', 'warn'],
  sem_desfecho: ['Sem desfecho registrado', 'warn'],
  em_andamento: ['Em andamento', 'new'],
  ajuda: ['Pedido de ajuda', 'warn'],
};
const NAO_PAGAS = new Set(['recusada', 'cancelada', 'abandonada', 'nao_finalizada', 'esvaziado', 'sem_desfecho']);
const FORMA = { pix: 'Pix', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro' };
const COB = { aprovado: ['aprovado', 'ok'], recusado: ['recusado', 'bad'], cancelado: ['cancelado', 'bad'], expirado: ['tempo esgotado', 'bad'], estornado: ['estornado', 'new'], falhou: ['não chegou à maquininha', 'bad'], criando: ['enviando', 'new'], aguardando: ['aguardando o cliente', 'new'], na_maquininha: ['na maquininha', 'new'], verificar: ['conferir na maquininha', 'warn'] };
const BAND = { master: 'Mastercard', visa: 'Visa', elo: 'Elo', amex: 'Amex', hipercard: 'Hipercard', debmaster: 'Mastercard', debvisa: 'Visa', debelo: 'Elo' };

let F = null; // filtros guardados enquanto o Painel está aberto

const hms = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const hmm = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const ms = d => new Date(d).getTime();
function dur(a, b) { const s = Math.max(0, Math.round((ms(b) - ms(a)) / 1000)); if (s < 60) return s + ' s'; const m = Math.floor(s / 60); return m < 60 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; }
const minDe = t => { if (!t) return null; const [h, m, s] = String(t).split(':').map(Number); return isNaN(h) ? null : h * 60 + (m || 0) + (s || 0) / 60; };

export async function telaConferencia(ctx, C, opt = {}) {
  const { sb, S, esc, brl, toast, modal, lojas } = ctx;
  if (!document.getElementById('cf-css')) { const st = document.createElement('style'); st.id = 'cf-css'; st.textContent = ESTILO; document.head.appendChild(st); }
  F = F || { dia: opt.dia, de: '', ate: '', loja: '', caixa: '', forma: '', sit: '', alvo: '' };
  F.dia = opt.dia || F.dia;
  const teste = opt.teste !== false;

  const nomeLoja = id => S.locais.find(l => l.id === id)?.nome || '—';
  const prod = id => S.produtos.find(p => p.id === id);
  const nomeProd = (id, alt) => { const p = prod(id); return p ? ctx.bonito(p.nome) : (alt ? ctx.bonito(alt) : 'Produto não cadastrado'); };
  const precoDia = new Map(); // preço cobrado no dia, quando o produto não tem preço cadastrado
  const precoAtual = id => { const ps = S.precos.filter(p => p.produto_id === id); return ps.length ? Math.max(...ps.map(p => p.preco)) : precoDia.get(id) ?? null; };

  C.innerHTML = `<p class="vazio">Carregando o dia…</p>`;
  const ini = new Date(F.dia + 'T00:00:00'), fim = new Date(ini.getTime() + 864e5);
  const I = ini.toISOString(), E = fim.toISOString();
  const emp = S.emp.id;
  const [rv, rc, re, rvid, rd] = await Promise.all([
    sb.from('vendas').select('id,local_id,dispositivo_id,iniciada_em,finalizada_em,status,total,origem,teste,contingencia,observacao,pagamentos(forma,valor,status,nsu,bandeira,criado_em),venda_itens(seq,produto_id,quantidade,preco_unit)').eq('empresa_id', emp).or(`and(iniciada_em.gte.${I},iniciada_em.lt.${E}),and(finalizada_em.gte.${I},finalizada_em.lt.${E})`).limit(3000),
    sb.from('cobrancas_cartao').select('id,venda_id,local_id,dispositivo_id,forma,valor,itens,iniciada_em,criado_em,atualizado_em,terminal_id,mp_order_id,mp_payment_id,status,status_detail,bandeira,nsu,erro,venda_gravada,estornado_em,cliente_app_id,contingencia').eq('empresa_id', emp).gte('criado_em', I).lt('criado_em', E).limit(3000),
    sb.from('eventos_seguranca').select('id,local_id,dispositivo_id,tipo,venda_id,ocorrido_em,itens').eq('empresa_id', emp).gte('ocorrido_em', I).lt('ocorrido_em', E).limit(3000),
    sb.from('videos_seguranca').select('id,local_id,dispositivo_id,venda_id,path,destino,drive_id,motivo,inicio,fim').eq('empresa_id', emp).eq('enviado', true).gte('inicio', new Date(ini.getTime() - 36e5).toISOString()).lt('inicio', E).limit(1000),
    sb.from('dispositivos').select('id,nome,local_id,tipo,ativo').eq('empresa_id', emp),
  ]);
  if (!C.isConnected) return;
  if (rv.error) { C.innerHTML = `<p class="vazio">${esc(rv.error.message)}</p>`; return; }
  const semCob = !!rc.error;
  const disp = rd.data || [];
  const nomeCaixa = (id, origem) => id ? (disp.find(d => d.id === id)?.nome || 'Caixa') : origem === 'app_cliente' ? 'App do cliente' : origem === 'importada_sac' ? 'Importada do SAC' : origem === 'atendente' ? 'Atendente (WhatsApp)' : 'Sem caixa';

  // ---------- junta tudo por atendimento ----------
  const at = new Map();
  const pega = (k, base) => { if (!at.has(k)) at.set(k, { k, local_id: base.local_id, disp_id: base.dispositivo_id || null, venda: null, cobs: [], evs: [], vids: [], t: [] }); const a = at.get(k); a.disp_id = a.disp_id || base.dispositivo_id || null; return a; };
  for (const v of rv.data || []) { const a = pega(v.id, v); a.venda = v; a.origem = v.origem; }
  for (const c of rc.data || []) pega(c.venda_id || 'c' + c.id, c).cobs.push(c);
  for (const e of re.data || []) pega(e.venda_id || 'e' + e.id, e).evs.push(e);
  for (const x of rvid.data || []) if (x.venda_id && at.has(x.venda_id)) at.get(x.venda_id).vids.push(x);
  // vídeo sem venda ligada: junta ao atendimento do mesmo caixa que se sobrepõe no tempo
  for (const x of rvid.data || []) if (!x.venda_id || !at.has(x.venda_id)) { const alvo = [...at.values()].find(a => a.disp_id === x.dispositivo_id && a.evs.concat(a.cobs).some(o => { const t = ms(o.ocorrido_em || o.criado_em); return t >= ms(x.inicio) - 5e3 && t <= ms(x.fim) + 5e3; })); if (alvo) alvo.vids.push(x); }

  for (const v of rv.data || []) (v.venda_itens || []).forEach(i => precoDia.set(i.produto_id, i.preco_unit));
  for (const c of rc.data || []) (c.itens || []).forEach(i => { if (!precoDia.has(i.produto_id)) precoDia.set(i.produto_id, i.preco_unit); });
  const lista = [];
  for (const a of at.values()) {
    const v = a.venda;
    if (v && v.teste && !teste) continue;
    const tempos = [];
    if (v?.iniciada_em) tempos.push(v.iniciada_em);
    if (v?.finalizada_em) tempos.push(v.finalizada_em);
    a.cobs.forEach(c => { tempos.push(c.iniciada_em || c.criado_em, c.criado_em, c.atualizado_em || c.criado_em); });
    a.evs.forEach(e => tempos.push(e.ocorrido_em));
    a.vids.forEach(x => tempos.push(x.inicio, x.fim));
    const ts = tempos.filter(Boolean).map(ms);
    a.ini = new Date(Math.min(...ts)); a.fim = new Date(Math.max(...ts));
    if (v?.iniciada_em) a.ini = new Date(Math.min(ms(v.iniciada_em), ...a.cobs.map(c => ms(c.iniciada_em || c.criado_em))));
    // situação
    const pags = v?.pagamentos || [];
    const estornou = pags.some(p => p.status === 'estornado') || a.cobs.some(c => c.estornado_em || c.status === 'estornado');
    const cancelou = a.evs.some(e => e.tipo === 'venda_cancelada');
    const negou = a.evs.some(e => e.tipo === 'pagamento_negado') || a.cobs.some(c => c.status === 'recusado');
    const abandonou = a.vids.some(x => x.motivo === 'abandonada');
    const aberta = a.cobs.some(c => ['criando', 'aguardando', 'na_maquininha', 'verificar'].includes(c.status));
    const soAjuda = !v && !a.cobs.length && a.evs.length && a.evs.every(e => !e.venda_id && (e.itens || []).some(i => i.alerta));
    if (soAjuda) a.sit = 'ajuda';
    else if (v && v.status === 'paga') a.sit = estornou ? 'estornada' : 'paga';
    else if (v && estornou) a.sit = 'estornada';
    else if (a.cobs.some(c => c.status === 'aprovado')) a.sit = 'pago_sem_venda';
    else if (a.cobs.some(c => c.status_detail === 'sem_confirmacao')) a.sit = 'sem_confirmacao';
    else if (cancelou) a.sit = abandonou ? 'abandonada' : negou ? 'recusada' : 'cancelada';
    else if (negou) a.sit = 'recusada';
    else if (a.cobs.length && !aberta) a.sit = 'nao_finalizada';
    else if (!v && !a.cobs.length && a.evs.length && a.evs.every(e => e.tipo === 'item_removido')) a.sit = 'esvaziado';
    else a.sit = Date.now() - ms(a.fim) < 15 * 6e4 ? 'em_andamento' : 'sem_desfecho';
    a.pago = a.sit === 'paga';
    // itens pagos
    a.itPagos = (v?.venda_itens || []).slice().sort((x, y) => x.seq - y.seq).map(i => ({ id: i.produto_id, nome: nomeProd(i.produto_id), q: +i.quantidade, p: i.preco_unit }));
    // tudo o que passou pelo carrinho (tentativas de pagamento e eventos), maior quantidade vista de cada produto
    const visto = new Map(), quando = new Map();
    const ver = (id, nome, q, p, tirado) => { if (!id) return; const x = visto.get(id) || { id, nome: nomeProd(id, nome), q: 0, p: null }; x.q = Math.max(x.q, q || 1); if (p != null) x.p = p; visto.set(id, x); if (tirado) quando.set(id, tirado); };
    a.cobs.forEach(c => (c.itens || []).forEach(i => ver(i.produto_id, null, +i.quantidade, i.preco_unit)));
    a.evs.forEach(e => (e.itens || []).forEach(i => ver(i.id || i.produto_id, i.nome, +(i.q || i.quantidade || 1), null, e.tipo === 'item_removido' ? e.ocorrido_em : null)));
    const pagoQ = new Map(); a.itPagos.forEach(i => pagoQ.set(i.id, (pagoQ.get(i.id) || 0) + i.q));
    a.itNao = [];
    if (a.sit !== 'ajuda') for (const x of visto.values()) { const q = x.q - (a.pago || a.sit === 'estornada' ? (pagoQ.get(x.id) || 0) : 0); if (q > 0) a.itNao.push({ ...x, q, p: x.p ?? precoAtual(x.id), tirado: quando.get(x.id) }); }
    a.totalNao = a.itNao.reduce((s, i) => s + (i.p || 0) * i.q, 0);
    a.total = v ? v.total : a.totalNao;
    a.formas = new Set([...pags.map(p => p.forma), ...a.cobs.map(c => c.forma)].filter(Boolean));
    a.caixa = nomeCaixa(a.disp_id, a.origem || (a.cobs.some(c => c.cliente_app_id) ? 'app_cliente' : ''));
    a.cx = a.disp_id || (a.caixa === 'App do cliente' ? 'app' : 'sem');
    a.alerta = !!(v?.observacao && /diferente do total/i.test(v.observacao)) || a.sit === 'pago_sem_venda' || a.sit === 'sem_confirmacao';
    lista.push(a);
  }
  lista.sort((x, y) => ms(x.ini) - ms(y.ini));

  // ---------- filtros ----------
  const lojasOpc = lojas();
  const caixasOpc = [...new Map(lista.filter(a => !F.loja || a.local_id === F.loja).map(a => [a.cx, a.caixa])).entries()];
  disp.filter(d => d.ativo && (!F.loja || d.local_id === F.loja) && !caixasOpc.some(([k]) => k === d.id)).forEach(d => caixasOpc.push([d.id, d.nome]));
  if (F.caixa && !caixasOpc.some(([k]) => k === F.caixa)) F.caixa = '';
  const de = minDe(F.de), ate = minDe(F.ate);
  const minDoDia = d => { const x = new Date(d); return x.getHours() * 60 + x.getMinutes() + x.getSeconds() / 60; };
  const vis = lista.filter(a => (!F.loja || a.local_id === F.loja) && (!F.caixa || a.cx === F.caixa) && (!F.forma || a.formas.has(F.forma))
    && (!F.sit || (F.sit === 'pagas' ? a.sit === 'paga' : F.sit === 'nao' ? NAO_PAGAS.has(a.sit) : F.sit === 'estornadas' ? a.sit === 'estornada' : F.sit === 'alertas' ? a.alerta || a.sit === 'ajuda' || a.sit === 'sem_desfecho' : true))
    && (de == null || minDoDia(a.fim) >= de) && (ate == null || minDoDia(a.ini) <= ate + 59 / 60));

  const pagas = vis.filter(a => a.sit === 'paga'), nao = vis.filter(a => NAO_PAGAS.has(a.sit)), est = vis.filter(a => a.sit === 'estornada');
  const prodNao = new Set(nao.flatMap(a => a.itNao.map(i => i.id)));
  const plural = (n, um, varios) => n === 1 ? um : varios.replace('#', n.toLocaleString('pt-BR'));

  C.innerHTML = `
  <div class="cf-filtros">
   <label class="f">Dia<input type="date" id="cfDia" value="${esc(F.dia)}"></label>
   <label class="f">Das<input type="time" id="cfDe" value="${esc(F.de)}"></label>
   <label class="f">Até<input type="time" id="cfAte" value="${esc(F.ate)}"></label>
   <label class="f">Loja<select id="cfLoja"><option value="">Todas as lojas</option>${lojasOpc.map(l => `<option value="${l.id}" ${F.loja === l.id ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select></label>
   <label class="f">Caixa (PDV)<select id="cfCx"><option value="">Todos os caixas</option>${caixasOpc.map(([k, n]) => `<option value="${esc(k)}" ${F.caixa === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
   <label class="f">Pagamento<select id="cfForma"><option value="">Todas</option>${['pix', 'credito', 'debito'].map(f => `<option value="${f}" ${F.forma === f ? 'selected' : ''}>${FORMA[f]}</option>`).join('')}</select></label>
   <label class="f">Situação<select id="cfSit"><option value="">Todas</option><option value="pagas" ${F.sit === 'pagas' ? 'selected' : ''}>Pagas</option><option value="nao" ${F.sit === 'nao' ? 'selected' : ''}>Não pagas</option><option value="estornadas" ${F.sit === 'estornadas' ? 'selected' : ''}>Estornadas</option><option value="alertas" ${F.sit === 'alertas' ? 'selected' : ''}>Pedem atenção</option></select></label>
  </div>
  <div class="cf-busca">
   <div class="cf-bt"><b>Horário que aparece no vídeo</b><p>Digite a hora da câmera e mostramos o atendimento daquele momento no caixa.</p></div>
   <input type="time" id="cfAlvo" step="1" value="${esc(F.alvo)}" aria-label="Horário do vídeo">
   <button class="btn pri" id="cfAchar">Achar atendimento</button>
   <button class="btn" id="cfCsv" ${vis.length ? '' : 'disabled'}>Baixar planilha</button>
   <div class="cf-res" id="cfRes"></div>
  </div>
  ${semCob ? `<div class="aviso info" style="margin-bottom:16px">As tentativas na maquininha e no Pix (com o ID do Mercado Pago) ainda não estão liberadas para o Painel. Vendas pagas, NSU, cancelamentos, recusas, itens tirados do carrinho e vídeos aparecem normalmente.</div>` : ''}
  <div class="cf-kpis">
   <div class="kpi"><span>Atendimentos</span><b class="num">${vis.length.toLocaleString('pt-BR')}</b><small>${plural(vis.filter(a => a.vids.length).length, '1 com vídeo do caixa', '# com vídeo do caixa')}</small></div>
   <div class="kpi"><span>Pagos</span><b class="num">${brl(pagas.reduce((s, a) => s + a.total, 0))}</b><small>${plural(pagas.length, '1 venda', '# vendas')}</small></div>
   <div class="kpi"><span>Não pagos</span><b class="num" style="color:${nao.length ? 'var(--badt)' : 'inherit'}">${brl(nao.reduce((s, a) => s + a.totalNao, 0))}</b><small>${plural(nao.length, '1 atendimento', '# atendimentos')} · ${plural(prodNao.size, '1 produto', '# produtos')}</small></div>
   <div class="kpi"><span>Estornados</span><b class="num">${brl(est.reduce((s, a) => s + a.total, 0))}</b><small>${plural(est.length, '1 venda', '# vendas')}</small></div>
  </div>
  <div id="cfTl"></div>
  <div class="cf-lista" id="cfLista">${vis.map(cartao).join('') || '<div class="tblwrap"><p class="vazio">Nenhum atendimento com esses filtros.</p></div>'}</div>`;

  // ---------- linha do tempo por caixa ----------
  function linhaTempo(alvoMin) {
    const el = C.querySelector('#cfTl'); if (!el) return;
    if (!vis.length) { el.innerHTML = ''; return; }
    let a0 = de ?? Math.floor(Math.min(...vis.map(a => minDoDia(a.ini))) / 60) * 60;
    let a1 = ate != null ? ate + 1 : Math.ceil((Math.max(...vis.map(a => minDoDia(a.fim))) + 1) / 60) * 60;
    if (alvoMin != null) { a0 = Math.min(a0, Math.floor(alvoMin / 60) * 60); a1 = Math.max(a1, Math.ceil((alvoMin + 1) / 60) * 60); }
    if (a1 - a0 < 60) a1 = a0 + 60;
    const pos = m => ((m - a0) / (a1 - a0) * 100).toFixed(3) + '%';
    const passo = (a1 - a0) <= 120 ? 15 : (a1 - a0) <= 360 ? 60 : (a1 - a0) <= 720 ? 120 : 180;
    const ticks = []; for (let m = Math.ceil(a0 / passo) * passo; m <= a1; m += passo) ticks.push(m);
    const grupos = new Map(); vis.forEach(a => { if (!grupos.has(a.cx)) grupos.set(a.cx, { nome: a.caixa, loja: nomeLoja(a.local_id), at: [] }); grupos.get(a.cx).at.push(a); });
    el.innerHTML = `<div class="cf-tl"><h3>Linha do tempo dos caixas <small>Toque numa faixa para ver o atendimento</small></h3>
     ${[...grupos.values()].map(g => `<div class="cf-trk"><span title="${esc(g.nome)} · ${esc(g.loja)}">${esc(g.nome)}<small>${esc(g.loja)}</small></span><div class="cf-rail">${g.at.map(a => { const [rot, cl] = SIT[a.sit]; const l = minDoDia(a.ini), r = minDoDia(a.fim); return `<button class="cf-bar ${cl}" data-ir="${esc(a.k)}" style="left:${pos(l)};width:calc(${pos(r)} - ${pos(l)})" title="${hms(a.ini)} a ${hms(a.fim)} · ${esc(rot)} · ${brl(a.total)}" aria-label="${hms(a.ini)} ${esc(rot)}"></button>`; }).join('')}${alvoMin != null ? `<i class="cf-agora" style="left:${pos(alvoMin)}"></i>` : ''}</div></div>`).join('')}
     <div class="cf-eixo">${ticks.map(m => `<i style="left:${pos(m)}">${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}</i>`).join('')}</div>
     <div class="cf-leg"><span><i style="background:var(--ok)"></i>Paga</span><span><i style="background:var(--bad)"></i>Não paga (recusada, cancelada, abandonada)</span><span><i style="background:var(--warn)"></i>Pede atenção</span><span><i style="background:var(--blue)"></i>Estornada ou em andamento</span></div></div>`;
  }
  linhaTempo(F.alvo ? minDe(F.alvo) : null);

  // ---------- cartão de cada atendimento ----------
  function cartao(a) {
    const [rot, cl] = SIT[a.sit];
    const v = a.venda, pags = v?.pagamentos || [];
    const aprov = a.cobs.find(c => c.status === 'aprovado' || c.status === 'estornado');
    const formaTxt = [...a.formas].map(f => FORMA[f] || f).join(' + ') || (a.sit === 'ajuda' ? '' : 'Sem pagamento');
    const band = [aprov?.bandeira, ...pags.map(p => p.bandeira)].find(b => b && b !== 'pix');
    const linhas = [];
    const L = (t, cls, txt) => linhas.push({ t: ms(t), cls, html: `<b>${hms(t)}</b>${txt}` });
    const iniReal = v?.iniciada_em || a.cobs.map(c => c.iniciada_em).filter(Boolean).sort()[0];
    if (iniReal) L(iniReal, '', 'Primeiro produto no carrinho');
    a.evs.forEach(e => {
      const nomes = (e.itens || []).map(i => i.alerta ? esc(i.alerta) : `${esc(nomeProd(i.id || i.produto_id, i.nome))}${i.q > 1 ? ' × ' + i.q : ''}`).join(', ');
      if (e.tipo === 'item_removido') L(e.ocorrido_em, (e.itens || []).some(i => i.alerta) ? 'warn' : 'warn', (e.itens || []).some(i => i.alerta) ? nomes : `Tirou do carrinho: ${nomes}`);
      else if (e.tipo === 'venda_cancelada') L(e.ocorrido_em, 'bad', `${a.sit === 'abandonada' ? 'Compra abandonada (tempo esgotado)' : 'Compra cancelada no caixa'}, com ${nomes || 'itens'} no carrinho`);
      else if (e.tipo === 'pagamento_negado') L(e.ocorrido_em, 'bad', 'O caixa mostrou pagamento recusado');
      else if (e.tipo === 'rosto_escondido') L(e.ocorrido_em, 'bad', `Compra bloqueada: a pessoa ficou fora da câmera mesmo depois do aviso${nomes ? ', com ' + nomes + ' no carrinho' : ''}`);
      else L(e.ocorrido_em, '', esc(e.tipo));
    });
    a.cobs.forEach(c => {
      const [st, sc] = c.status_detail === 'sem_confirmacao' ? ['sem confirmação da maquininha', 'warn'] : COB[c.status] || [c.status, ''];
      const id = c.mp_payment_id || c.mp_order_id;
      L(c.criado_em, 'new', `Cobrança de ${brl(c.valor)} no ${FORMA[c.forma] || c.forma} enviada${c.forma === 'pix' ? ' (QR na tela)' : ' à maquininha'}`);
      if (c.status !== 'criando') L(c.atualizado_em || c.criado_em, sc, `${FORMA[c.forma] || c.forma} ${brl(c.valor)}: <span class="pill ${sc}">${esc(st)}</span>${c.bandeira ? ' ' + esc(BAND[c.bandeira] || c.bandeira) : ''}${id ? ` · Mercado Pago <span class="cf-id" data-copia="${esc(id)}" title="Copiar">${esc(id)}</span>` : ''}${c.nsu && c.nsu !== id ? ` · NSU ${esc(c.nsu)}` : ''}${c.erro ? ` · ${esc(c.erro)}` : ''}`);
      if (c.estornado_em) L(c.estornado_em, 'new', `Estorno de ${brl(c.valor)} feito pelo Painel`);
    });
    if (v?.finalizada_em && v.status === 'paga') L(v.finalizada_em, 'ok', `Venda registrada e paga${pags.length ? ': ' + pags.map(p => `${FORMA[p.forma] || p.forma} ${brl(p.valor)}${p.nsu && p.nsu !== 'SIMULADO' && !a.cobs.length ? ` · ${p.forma === 'pix' ? 'código Pix' : 'NSU'} <span class="cf-id" data-copia="${esc(p.nsu)}" title="Copiar">${esc(p.nsu)}</span>` : ''}${p.nsu === 'SIMULADO' ? ' (simulado)' : ''}`).join(', ') : ''}`);
    if (v?.status === 'cancelada' && !a.cobs.some(c => c.estornado_em)) L(v.finalizada_em || a.fim, 'new', 'Venda cancelada depois de paga (estorno)');
    a.vids.forEach(x => L(x.inicio, '', `Câmera do caixa começou a gravar (${esc(x.motivo === 'paga' ? 'compra paga' : x.motivo)})`));
    linhas.sort((x, y) => x.t - y.t);
    const totItens = a.itPagos.reduce((s, i) => s + i.q * i.p, 0);
    const tabPagos = a.itPagos.length ? `<table class="cf-it"><thead><tr><th>Produto pago</th><th class="n">Qtd.</th><th class="n">Preço</th><th class="n">Subtotal</th></tr></thead><tbody>${a.itPagos.map(i => `<tr><td>${esc(i.nome)}</td><td class="n">${(+i.q).toLocaleString('pt-BR')}</td><td class="n">${brl(i.p)}</td><td class="n">${brl(Math.round(i.q * i.p))}</td></tr>`).join('')}</tbody><tfoot><tr><td>${plural(a.itPagos.length, '1 produto', '# produtos')}</td><td class="n">${a.itPagos.reduce((s, i) => s + i.q, 0).toLocaleString('pt-BR')}</td><td></td><td class="n">${brl(v?.total ?? Math.round(totItens))}</td></tr></tfoot></table>` : '';
    const tabNao = a.itNao.length ? `${a.itPagos.length ? '<div class="cf-sub">Passou pelo carrinho e não foi pago</div>' : ''}<table class="cf-it"><thead><tr><th>${a.itPagos.length ? 'Produto' : 'Produto no carrinho, não pago'}</th><th class="n">Qtd.</th><th class="n">Preço</th><th class="n">Subtotal</th></tr></thead><tbody>${a.itNao.map(i => `<tr class="np"><td>${esc(i.nome)}${i.tirado ? `<small>Tirado do carrinho às ${hms(i.tirado)}</small>` : ''}</td><td class="n">${i.q.toLocaleString('pt-BR')}</td><td class="n">${i.p != null ? brl(i.p) : '—'}</td><td class="n">${i.p != null ? brl(Math.round(i.q * i.p)) : '—'}</td></tr>`).join('')}</tbody></table>` : '';
    const qtdP = a.pago || a.sit === 'estornada' ? a.itPagos.length : a.itNao.length;
    return `<article class="cf-at ${cl}" id="at-${esc(a.k)}" data-k="${esc(a.k)}">
     <div class="cf-hora"><b>${hms(a.ini)}</b><span>até ${hms(a.fim)}</span><small>${dur(a.ini, a.fim)}</small></div>
     <div class="cf-meio">
      <div class="cf-top"><span class="pill ${cl}">${esc(rot)}</span><b>${esc(a.caixa)}</b><span class="sep">|</span><span class="mu">${esc(nomeLoja(a.local_id))}</span>${formaTxt ? `<span class="sep">|</span><span>${esc(formaTxt)}${band ? ' · ' + esc(BAND[band] || band) : ''}</span>` : ''}${v?.teste ? '<span class="pill">teste</span>' : ''}${v?.contingencia || a.cobs.some(c => c.contingencia) ? '<span class="pill warn">sem internet (app do cliente)</span>' : ''}</div>
      ${v?.observacao ? `<div class="cf-obs">${esc(v.observacao)}</div>` : ''}
      ${a.sit === 'pago_sem_venda' ? '<div class="cf-obs">O Mercado Pago aprovou, mas a venda não ficou registrada. Confira no Mercado Pago pelo ID abaixo.</div>' : ''}
      ${a.sit === 'sem_confirmacao' ? '<div class="cf-obs">A maquininha não respondeu. O cartão pode ter sido aprovado: procure este valor e horário no extrato da maquininha.</div>' : ''}
      ${tabPagos}${tabNao}
      ${linhas.length ? `<ol class="cf-hist">${linhas.map(l => `<li class="${l.cls}">${l.html}</li>`).join('')}</ol>` : ''}
     </div>
     <div class="cf-dir">${a.sit === 'ajuda' ? '' : `<b>${brl(a.pago || a.sit === 'estornada' ? a.total : a.totalNao)}</b>`}<small>${a.sit === 'ajuda' ? '' : (a.pago ? 'pago' : a.sit === 'estornada' ? 'devolvido ao cliente' : 'não pago') + ' · ' + plural(qtdP, '1 produto', '# produtos')}</small>${a.vids.map((x, i) => `<button class="btn sm${NAO_PAGAS.has(a.sit) ? ' pri' : ''}" data-vid="${esc(x.id)}">${a.vids.length > 1 ? 'Vídeo ' + (i + 1) : 'Ver vídeo do caixa'}</button>`).join('')}</div>
    </article>`;
  }

  // ---------- ações ----------
  const rerender = () => telaConferencia(ctx, C, { dia: F.dia, teste });
  const on = (id, fn) => { const el = C.querySelector(id); if (el) el.onchange = fn; };
  on('#cfDia', e => { F.dia = e.target.value || F.dia; ctx.setDiaVendas?.(F.dia); rerender(); });
  on('#cfDe', e => { F.de = e.target.value; rerender(); });
  on('#cfAte', e => { F.ate = e.target.value; rerender(); });
  on('#cfLoja', e => { F.loja = e.target.value; F.caixa = ''; rerender(); });
  on('#cfCx', e => { F.caixa = e.target.value; rerender(); });
  on('#cfForma', e => { F.forma = e.target.value; rerender(); });
  on('#cfSit', e => { F.sit = e.target.value; rerender(); });

  function achar(rolar = true) {
    const t = C.querySelector('#cfAlvo').value; F.alvo = t; const res = C.querySelector('#cfRes');
    C.querySelectorAll('.cf-at.alvo').forEach(x => x.classList.remove('alvo'));
    if (!t) { res.classList.remove('on'); linhaTempo(null); return; }
    const m = minDe(t); linhaTempo(m);
    if (!vis.length) { res.innerHTML = 'Nenhum atendimento neste dia com esses filtros.'; res.classList.add('on'); return; }
    const dist = a => { const l = minDoDia(a.ini), r = minDoDia(a.fim); return m < l ? l - m : m > r ? m - r : 0; };
    const ord = vis.slice().sort((x, y) => dist(x) - dist(y));
    const dentro = ord.filter(a => dist(a) === 0), perto = dentro.length ? dentro : [ord[0]];
    perto.forEach(a => C.querySelector(`#at-${CSS.escape(a.k)}`)?.classList.add('alvo'));
    const a = perto[0], d = dist(a), diff = d < 1 ? `${Math.round(d * 60)} s` : `${Math.round(d)} min`;
    const minDoDiaA = minDoDia(a.ini);
    res.innerHTML = dentro.length
      ? `Às <b>${esc(t)}</b> ${plural(dentro.length, 'havia 1 atendimento', 'havia # atendimentos')} em andamento: ${dentro.map(x => `<b>${esc(x.caixa)}</b>, ${hms(x.ini)} a ${hms(x.fim)}, <span class="pill ${SIT[x.sit][1]}">${esc(SIT[x.sit][0])}</span>`).join('; ')}.`
      : `Nenhum atendimento exatamente às <b>${esc(t)}</b>. O mais perto é <b>${esc(a.caixa)}</b>, ${hms(a.ini)} a ${hms(a.fim)} (${diff} ${m < minDoDiaA ? 'depois' : 'antes'}), <span class="pill ${SIT[a.sit][1]}">${esc(SIT[a.sit][0])}</span>. O relógio da câmera pode estar alguns minutos diferente do caixa.`;
    res.classList.add('on');
    if (rolar) C.querySelector(`#at-${CSS.escape(a.k)}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  C.querySelector('#cfAchar').onclick = () => achar(true);
  C.querySelector('#cfAlvo').onkeydown = e => { if (e.key === 'Enter') achar(true); };
  if (F.alvo) achar(false);

  C.querySelector('#cfCsv').onclick = () => {
    const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`, n = c => (c / 100).toFixed(2).replace('.', ',');
    const rows = [['Dia', 'Início', 'Fim', 'Loja', 'Caixa', 'Situação', 'Pagamento', 'ID Mercado Pago', 'Produto', 'Pago?', 'Quantidade', 'Preço', 'Subtotal', 'Total do atendimento']];
    vis.forEach(a => {
      const ids = a.cobs.filter(c => c.status === 'aprovado' || c.status === 'estornado').map(c => c.mp_payment_id).filter(Boolean).join(' ') || a.cobs.map(c => c.mp_payment_id).filter(Boolean).join(' ');
      const base = [F.dia.split('-').reverse().join('/'), hms(a.ini), hms(a.fim), nomeLoja(a.local_id), a.caixa, SIT[a.sit][0], [...a.formas].map(f => FORMA[f] || f).join(' + '), ids];
      const tot = n(a.pago || a.sit === 'estornada' ? a.total : a.totalNao);
      a.itPagos.forEach(i => rows.push([...base, i.nome, 'sim', String(i.q).replace('.', ','), n(i.p), n(Math.round(i.q * i.p)), tot]));
      a.itNao.forEach(i => rows.push([...base, i.nome, 'não', String(i.q).replace('.', ','), i.p != null ? n(i.p) : '', i.p != null ? n(Math.round(i.q * i.p)) : '', tot]));
      if (!a.itPagos.length && !a.itNao.length) rows.push([...base, '', '', '', '', '', tot]);
    });
    const blob = new Blob(['﻿' + rows.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = `conferencia-vendas-${F.dia}.csv`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
  };

  C.onclick = async e => {
    const ir = e.target.closest('[data-ir]');
    if (ir) { const el = C.querySelector(`#at-${CSS.escape(ir.dataset.ir)}`); C.querySelectorAll('.cf-at.alvo').forEach(x => x.classList.remove('alvo')); el?.classList.add('alvo'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const cp = e.target.closest('[data-copia]');
    if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copia); toast('ID copiado'); } catch { toast(cp.dataset.copia); } return; }
    const bv = e.target.closest('[data-vid]');
    if (bv) {
      const x = (rvid.data || []).find(y => y.id === bv.dataset.vid); if (!x) return;
      const a = lista.find(y => y.vids.includes(x));
      let url; try { url = await (await import('./imagens.js?v=1')).abrir({ sb, S }, x) } catch (e2) { return toast(e2.message) }
      if (!url) return;
      document.getElementById('modal').classList.add('wide');
      modal(`<h2>${esc(a?.caixa || 'Caixa')} · ${esc(nomeLoja(x.local_id))} · ${hms(x.inicio)}</h2><video src="${esc(url)}" controls autoplay playsinline style="width:100%;max-height:70vh;border-radius:12px;background:#000"></video><div class="row"><span class="pill ${a ? SIT[a.sit][1] : ''}">${esc(a ? SIT[a.sit][0] : x.motivo)}</span><span class="mu sm">${hms(x.inicio)} a ${hms(x.fim)}</span><span class="sp"></span><a class="btn" href="${esc(url)}" download="${esc(x.path.split('/').pop())}">Baixar</a><button class="btn pri" data-close>Fechar</button></div>`);
    }
  };
}
