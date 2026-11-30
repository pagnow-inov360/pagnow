// Central de Logística do Painel: agenda de compras e entregas, pedidos feitos, rota do carro e endereços.
// É a fonte de datas da Inteligência (lista de compras do CD até a próxima data, abastecimento até a próxima visita).
// Mapa: OpenStreetMap (grátis). Ordem das paradas: tempos de rua do OSRM público; se ele não responder, distância em linha reta.
// O trânsito do momento fica com o Google Maps ou o Waze no celular do motorista.

import { lerAgenda, salvarLogistica, novoId, DIAS_SEM, raizCnpj, janelaLoja, diaTxt, isoDe, dataDe, isoDow, proximo, chegada, conciliarPedidos, situacaoPedido, diasEntre, sugerirAgendaFornecedores, sugerirDiasLojas } from './logistica-agenda.js?v=5';
import { buscarCep, buscarCnpj, enderecoTexto, cnpjOk, fmtCnpj, fmtTel, cepOk } from './consulta-br.js?v=1';

const L = { aba: 'agenda', ag: null, locais: [], forn: [], notas: [], dia: null, edit: null, mapa: null, rota: null };
const DIA = 864e5;
const hoje = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); };
const nf = (v, c = 0) => (+v || 0).toLocaleString('pt-BR', { maximumFractionDigits: c, minimumFractionDigits: 0 });
const IC = {
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  rota: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5"/>',
  pin: '<path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  cx: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  ok: '<path d="M20 6L9 17l-5-5"/>',
  bad: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  zap: '<path d="M3 21l1.6-4.8A8.5 8.5 0 1 1 8 19.6z"/>',
  ia: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  maps: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
};
const svg = (k, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const REGRAS = [['apos', 'X dias após o pedido'], ['ate', 'Até X dias'], ['dia', 'Dia certo da semana'], ['data', 'Data certa no pedido']];

const CSS = `
.lg-tabs{margin-bottom:18px}
.lg-sec{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:26px 0 12px}.lg-sec:first-child{margin-top:0}
.lg-sec h2{font-size:18px}.lg-sec p{color:var(--mu);font-size:13px;margin-top:2px;max-width:70ch}
.lg-fc{display:grid;grid-template-columns:minmax(200px,1.1fr) minmax(0,2.4fr) auto;gap:16px 20px;align-items:start;padding:16px 18px;border:1px solid var(--line);border-radius:16px;background:var(--p1);margin-bottom:10px}
.lg-fc.geral{background:color-mix(in srgb,var(--y) 5%,var(--p1))}
.lg-fn b{display:block;font-size:15px}.lg-fn small{display:block;color:var(--mu);font-size:12.5px;margin-top:2px}
.lg-fn .fnseg{margin-top:10px}
.lg-campos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 18px}
.lg-campo{display:grid;gap:6px;font-size:12.5px;color:var(--mu);font-weight:600;align-content:start}
.lg-campo .row{gap:8px;flex-wrap:nowrap}
.lg-campo select{min-height:36px}.lg-campo input{min-height:36px!important}
.lg-dias{display:flex;gap:4px;flex-wrap:wrap}
.lg-d{min-width:40px;height:32px;padding:0 8px;border-radius:8px;border:1px solid var(--line);background:var(--p2);color:var(--mu);font-weight:700;font-size:12px}
.lg-d:hover{border-color:var(--hl);color:var(--ink)}
.lg-d.on{background:color-mix(in srgb,var(--y) 20%,transparent);border-color:color-mix(in srgb,var(--y) 55%,transparent);color:var(--yt)}
.lg-d.ent.on{background:color-mix(in srgb,var(--blue) 16%,transparent);border-color:color-mix(in srgb,var(--blue) 50%,transparent);color:var(--infot,var(--blue))}
.lg-d.abs.on{background:color-mix(in srgb,var(--ok) 16%,transparent);border-color:color-mix(in srgb,var(--ok) 50%,transparent);color:var(--okt)}
.lg-x{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;color:var(--mu)}.lg-x:hover{background:var(--p2);color:var(--badt)}
.lg-prev{grid-column:1/-1;font-size:12.5px;color:var(--mu);padding-top:10px;border-top:1px dashed var(--line)}.lg-prev b{color:var(--ink)}
.lg-lojas td{vertical-align:middle}.lg-lojas .lg-dias{flex-wrap:nowrap}
.lg-pill{display:inline-flex;align-items:center;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:600;background:var(--p3);color:var(--mu);white-space:nowrap}
.lg-pill.ok{background:color-mix(in srgb,var(--ok) 14%,transparent);color:var(--okt)}.lg-pill.w{background:color-mix(in srgb,var(--warn) 16%,transparent);color:var(--warnt)}.lg-pill.b{background:color-mix(in srgb,var(--bad) 14%,transparent);color:var(--badt)}.lg-pill.i{background:color-mix(in srgb,var(--blue) 14%,transparent);color:var(--infot,var(--blue))}
.lg-salvar{position:sticky;bottom:0;display:flex;align-items:center;gap:12px;justify-content:flex-end;padding:14px 0 4px;margin-top:18px;background:linear-gradient(transparent,var(--bg) 35%)}
.lg-salvar span{color:var(--mu);font-size:13px;margin-right:auto}
.lg-r2{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(320px,1fr);gap:16px;align-items:start}
.lg-map{height:460px;border-radius:16px;border:1px solid var(--line);overflow:hidden;background:var(--p2)}
.lg-map.sm{height:240px}
.lg-st{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:12px;align-items:center;padding:11px 0;border-top:1px solid var(--line)}
.lg-st:first-child{border-top:0}
.lg-bo{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;font:800 13px Manrope,Inter,sans-serif;background:var(--p3);color:var(--ink)}
.lg-bo.cd{background:var(--y);color:#111;font-size:11px}.lg-bo.f{background:color-mix(in srgb,var(--blue) 18%,transparent);color:var(--infot,var(--blue))}
.lg-st b{display:block;font-size:14.5px}.lg-st p{color:var(--mu);font-size:12.5px;margin-top:1px}
.lg-st .n{text-align:right}.lg-st .n b{font-variant-numeric:tabular-nums}.lg-st .n a{font-size:12px;color:var(--yt);font-weight:600;text-decoration:none}
#lgRotaBt a{text-decoration:none}
.lg-falta{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:12px;margin-bottom:14px;background:color-mix(in srgb,var(--warn) 9%,var(--p1));border:1px solid color-mix(in srgb,var(--warn) 35%,var(--line));font-size:13.5px}
.lg-falta svg{color:var(--warnt);flex:none;margin-top:1px}
.lg-end{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,.9fr);gap:16px;padding:16px 18px;border:1px solid var(--line);border-radius:16px;background:var(--p1);margin-bottom:12px}
.lg-end h3{font-size:15px;display:flex;align-items:center;gap:8px}
.lg-sug{display:grid;gap:4px;margin-top:8px}.lg-sug button{text-align:left;padding:8px 10px;border-radius:9px;border:1px solid var(--line);background:var(--p2);font-size:13px}.lg-sug button:hover{border-color:var(--y)}
.lg-num{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:#ffd60a;color:#111;font:800 12px Manrope,Inter,sans-serif;border:2px solid #111;box-shadow:0 2px 6px rgba(0,0,0,.35)}
.lg-num.cd{border-radius:8px;width:30px;font-size:10px}.lg-num.f{background:#38bdf8}
.lg-ia{display:grid;gap:8px;max-height:52vh;overflow:auto;margin:14px 0 4px;padding-right:4px}
.lg-iar{display:grid;grid-template-columns:22px minmax(0,1fr);gap:10px;align-items:start;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--p2);cursor:pointer}
.lg-iar input{margin-top:3px;width:18px;height:18px;accent-color:var(--y)}.lg-iar b{font-size:14px}.lg-iar p{font-size:12.5px;color:var(--mu);margin-top:2px}.lg-iar p em{font-style:normal;color:var(--ink);font-weight:600}
.lg-iah{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--mu);margin-top:8px}
.lg-fnl{display:grid;gap:8px;max-height:52vh;overflow:auto;margin:12px 0}.lg-fnr{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px;align-items:start;padding:10px 12px;border:1px solid var(--line);border-radius:12px;cursor:pointer}.lg-fnr small{display:block;color:var(--mu);font-size:12px;margin-top:2px}.lg-fnr input{margin-top:3px}
.lg-inat td{opacity:.62}.lg-inat td:last-child{opacity:1}
.lg-fora{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-top:14px;padding:12px 14px;border:1px dashed var(--line);border-radius:12px}.lg-fora-i{display:inline-flex;gap:8px;align-items:center;font-weight:600}
.lg-cep{display:grid;grid-template-columns:140px 100px max-content;gap:10px;align-items:end;margin-top:10px}.lg-cep .btn{height:40px}
.lg-fo td{vertical-align:middle}.lg-fo small{display:block;color:var(--mu);font-size:12px}
.lg-cnpj{display:flex;gap:10px;align-items:end;flex-wrap:wrap;padding:16px 18px;border:1px solid var(--line);border-radius:16px;background:var(--p1);margin-bottom:14px}.lg-cnpj label{width:240px}
.lg-prevf{display:grid;gap:4px;padding:12px 14px;border-radius:12px;background:var(--p2);border:1px solid var(--line);font-size:13.5px}.lg-prevf b{font-size:15px}
.leaflet-container{font:inherit}
@media(max-width:1100px){.lg-r2,.lg-end{grid-template-columns:minmax(0,1fr)}.lg-fc{grid-template-columns:minmax(0,1fr)}.lg-fc .lg-x{position:absolute;right:10px;top:10px}.lg-fc{position:relative}}
@media(max-width:640px){.lg-cep{grid-template-columns:1fr 90px}.lg-cep .btn{grid-column:1/-1}.lg-cnpj label{width:100%}.lg-campos{grid-template-columns:minmax(0,1fr)}.lg-map{height:340px}.lg-lojas th:nth-child(n+2),.lg-lojas td:nth-child(n+2){padding-left:4px;padding-right:4px}.lg-d{min-width:34px;padding:0 4px}}
`;
function estilo() { if (document.getElementById('lgcss')) return; const s = document.createElement('style'); s.id = 'lgcss'; s.textContent = CSS; document.head.appendChild(s); }

// ---------------- carga ----------------
async function carregar(C) {
  const { sb, S } = C, e = S.emp.id;
  const [emp, loc, forn] = await Promise.all([
    sb.from('empresas').select('inteligencia').eq('id', e).maybeSingle(),
    sb.from('locais').select('id,nome,tipo,ativo,endereco').eq('empresa_id', e).order('tipo').order('nome'),
    sb.from('fornecedores').select('id,cnpj,razao_social,nome_fantasia,telefone,email').eq('empresa_id', e).order('nome_fantasia'),
  ]);
  if (emp.error) throw emp.error;
  if (loc.error) throw loc.error;
  L.ag = lerAgenda(emp.data?.inteligencia || {});
  L.locais = (loc.data || []).filter(l => l.ativo !== false);
  L.forn = forn.data || [];
  L.notas = [];
  if (L.ag.pedidos.length) {
    const desde = L.ag.pedidos.reduce((m, x) => (x.feito < m ? x.feito : m), '9999');
    const r = await sb.from('notas_entrada').select('fornecedor_cnpj,numero,emissao,lancada_em').eq('empresa_id', e).gte('criado_em', desde).limit(500);
    L.notas = r.data || [];
    conciliarPedidos(L.ag, L.notas, L.forn);
  }
  // rascunho editável da agenda (só vai para o banco no "Salvar")
  L.edit = JSON.parse(JSON.stringify({ compra_geral: L.ag.compra_geral, fornecedores: L.ag.fornecedores, lojas: L.ag.lojas, rota: L.ag.rota }));
  L.sujo = false;
}
const nomeForn = f => f ? (f.nome_fantasia || f.razao_social || 'Fornecedor') : '';
const lojasAt = () => L.locais.filter(l => l.tipo === 'loja' && !L.ag?.sem_rota?.[l.id]);
const lojasFora = () => L.locais.filter(l => l.tipo === 'loja' && L.ag?.sem_rota?.[l.id]);
const cdDe = () => L.locais.find(l => l.tipo === 'cd');

// ---------------- tela ----------------
export async function telaLogistica(C) {
  estilo();
  const { $, esc } = C, M = $('#main');
  try { const a = sessionStorage.getItem('logAba'); if (a) { L.aba = a; sessionStorage.removeItem('logAba'); } } catch (e) { /* sem sessionStorage */ }
  M.innerHTML = `<div class="head"><div><h1>Logística</h1><p>Agenda de compras, entregas e abastecimento, pedidos a caminho e a rota do carro. A Inteligência usa essas datas para calcular o que comprar e o que levar.</p></div>
    <div class="row"><button class="btn sm" id="lgComp">${svg('cx', 16)}Lista de compras do CD</button></div></div>
    <div class="fnseg lg-tabs" id="lgAbas">${[['agenda', 'Agenda'], ['pedidos', 'Pedidos'], ['rota', 'Rota'], ['enderecos', 'Endereços'], ['fornecedores', 'Fornecedores']].map(([k, t]) => `<button data-a="${k}" class="${L.aba === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div id="lgCorpo"><p class="vazio">Carregando…</p></div>`;
  $('#lgComp').onclick = () => C.ir('comp');
  $('#lgAbas').querySelectorAll('button').forEach(b => b.onclick = () => {
    if (L.aba === 'agenda' && L.sujo && b.dataset.a !== 'agenda' && !window.confirm('A agenda tem mudanças não salvas. Sair sem salvar?')) return;
    if (L.aba === 'agenda' && b.dataset.a !== 'agenda') L.sujo = false;
    L.aba = b.dataset.a; $('#lgAbas').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); desenhar(C);
  });
  try { await carregar(C); }
  catch (e) { $('#lgCorpo').innerHTML = `<p class="vazio">Não foi possível abrir a Logística: ${esc(e.message)}</p>`; return; }
  if (C.S.tela !== 'log') return;
  desenhar(C);
}
function desenhar(C) {
  if (L.mapa) { try { L.mapa.remove(); } catch (e) { /* já removido */ } L.mapa = null; }
  ({ agenda: abaAgenda, pedidos: abaPedidos, rota: abaRota, enderecos: abaEnderecos, fornecedores: abaFornecedores })[L.aba]?.(C);
}

// ---------------- agenda ----------------
const chips = (sel, cls, attr) => `<div class="lg-dias">${DIAS_SEM.map((d, i) => `<button type="button" class="lg-d ${cls} ${sel.includes(i + 1) ? 'on' : ''}" ${attr}="${i + 1}" aria-pressed="${sel.includes(i + 1)}" title="${d}">${d}</button>`).join('')}</div>`;
function previa(row, h) {
  if (!row.dias.length) return 'Marque os dias de pedido para a Inteligência calcular até a próxima data.';
  const p1 = proximo(row.dias, h), a1 = chegada(row, p1), p2 = proximo(row.dias, new Date(p1.getTime() + DIA)), a2 = chegada(row, p2);
  const verbo = row.modo === 'retirada' ? 'retira' : 'chega';
  return `Próximo pedido <b>${diaTxt(p1, h)}</b>, ${verbo} <b>${diaTxt(a1, h)}</b>${row.regra === 'ate' ? ' (no máximo)' : row.regra === 'data' ? ' (estimado; a data certa vai no pedido)' : ''}. A compra precisa durar até ${verbo === 'retira' ? 'a retirada' : 'a entrega'} do pedido seguinte: <b>${diaTxt(a2, h)}</b>.`;
}
function cartaoForn(C, f, i) {
  const { esc } = C, h = hoje(), geral = i < 0;
  const regra = geral ? 'apos' : f.regra;
  const nomeTxt = geral ? '<b>Compra geral</b><small>Vale para os produtos de fornecedores sem agenda própria.</small>'
    : `<b>${esc(f.nome || 'Fornecedor')}</b><small>${f.fornecedor_id ? esc(L.forn.find(x => x.id === f.fornecedor_id)?.cnpj?.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') || '') : 'Sem cadastro de fornecedor'}</small>
       <div class="fnseg fnseg-s" role="group" aria-label="Como chega">${[['entrega', 'Com entrega'], ['retirada', 'Retirada']].map(([k, t]) => `<button type="button" data-modo="${i}" data-v="${k}" class="${f.modo === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const prazoTxt = regra === 'dia' ? 'Mínimo de dias' : regra === 'ate' ? 'Até quantos dias' : regra === 'data' ? 'Dias (para planejar)' : 'Dias após o pedido';
  return `<div class="lg-fc ${geral ? 'geral' : ''}" data-fc="${i}">
    <div class="lg-fn">${nomeTxt}</div>
    <div class="lg-campos">
      <div class="lg-campo">Dias de pedido${chips(f.dias, '', `data-ped="${i}"`)}</div>
      <div class="lg-campo">${geral ? 'Chega em' : (f.modo === 'retirada' ? 'Retirada' : 'Entrega') + ': regra'}<div class="row">${geral ? '' : `<select data-regra="${i}" aria-label="Regra">${REGRAS.map(([k, t]) => `<option value="${k}" ${regra === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`}
        <input type="number" min="0" max="30" class="num" style="width:${geral ? '90px' : '74px'};flex:none" data-prazo="${i}" value="${f.prazo}" aria-label="${prazoTxt}" title="${prazoTxt}"><span class="mu sm" style="white-space:nowrap">${geral ? 'dias após o pedido' : regra === 'dia' ? 'dias no mínimo' : 'dias'}</span></div></div>
      ${!geral && regra === 'dia' ? `<div class="lg-campo">Dias de ${f.modo === 'retirada' ? 'retirada' : 'entrega'}${chips(f.dias_entrega, 'ent', `data-ent="${i}"`)}</div>` : ''}
      ${geral ? '' : `<div class="lg-campo">Pedido mínimo e WhatsApp<div class="row"><input class="num" inputmode="decimal" placeholder="R$ 0,00" style="width:110px;flex:none" data-min="${i}" value="${f.minimo ? (f.minimo / 100).toFixed(2).replace('.', ',') : ''}" aria-label="Pedido mínimo"><input inputmode="tel" placeholder="(85) 9 0000-0000" data-zap="${i}" value="${esc(f.zap)}" aria-label="WhatsApp do vendedor"></div></div>`}
    </div>
    ${geral ? '<span></span>' : `<button class="lg-x" data-rm="${i}" title="Tirar da agenda" aria-label="Tirar ${esc(f.nome)} da agenda">${svg('x', 16)}</button>`}
    <div class="lg-prev">${previa({ ...f, regra, modo: geral ? 'entrega' : f.modo, dias_entrega: geral ? [] : f.dias_entrega }, h)}</div></div>`;
}
function abaAgenda(C) {
  const { $, esc } = C, E = L.edit, lojas = lojasAt();
  const livres = L.forn.filter(f => !E.fornecedores.some(x => x.fornecedor_id === f.id));
  $('#lgCorpo').innerHTML = `
    <div class="lg-sec"><div><h2>Compras e entregas</h2><p>Em que dias você faz pedido a cada fornecedor e quando a mercadoria chega (ou o carro busca). A lista de compras do CD calcula até a próxima data de cada um.</p></div>
      <div class="row"><button class="btn sm" id="lgIA" title="Sugere dias de pedido, entrega e abastecimento pelas notas e transferências já feitas">${svg('ia', 16)}Preencher com a Inteligência</button><select id="lgAddF" style="width:260px" aria-label="Adicionar fornecedor"><option value="">Adicionar fornecedor…</option>${livres.map(f => `<option value="${f.id}">${esc(nomeForn(f))}</option>`).join('')}<option value="_novo">Outro (digitar o nome)</option></select></div></div>
    ${cartaoForn(C, { ...E.compra_geral }, -1)}
    ${E.fornecedores.map((f, i) => cartaoForn(C, f, i)).join('') || ''}
    <div class="lg-sec"><div><h2>Abastecimento das lojas</h2><p>Dias em que o carro passa em cada loja. O que se leva precisa durar até a visita seguinte, e a rota do dia junta as lojas marcadas.</p></div></div>
    <div class="tblwrap"><table class="tbl lg-lojas"><thead><tr><th>Loja</th><th>Dias de abastecimento</th><th class="n">Por semana</th></tr></thead><tbody>
      ${lojas.map(l => { const d = E.lojas[l.id]?.dias || []; return `<tr><td><b>${esc(l.nome)}</b></td><td>${chips(d, 'abs', `data-loja="${l.id}" data-dia`)}</td><td class="n num">${d.length ? d.length + '×' : '<span class="mu">—</span>'}</td></tr>`; }).join('') || '<tr><td colspan="3" class="vazio">Nenhuma loja ativa.</td></tr>'}
    </tbody></table></div>
    <div class="lg-sec"><div><h2>Rota</h2><p>Hora de saída do CD e tempo médio em cada parada, para a previsão de horário de cada loja.</p></div></div>
    <div class="row" style="gap:16px"><label class="f" style="width:150px">Saída do CD<input type="time" id="lgSaida" value="${E.rota.saida}"></label><label class="f" style="width:170px">Minutos por parada<input type="number" min="0" max="120" id="lgParada" value="${E.rota.parada}"></label></div>
    <div class="lg-salvar"><span id="lgSujo">${L.sujo ? 'Há mudanças não salvas.' : ''}</span><button class="btn pri" id="lgSalvar">Salvar agenda</button></div>`;
  const marca = () => { L.sujo = true; const s = $('#lgSujo'); if (s) s.textContent = 'Há mudanças não salvas.'; };
  const row = i => (+i < 0 ? E.compra_geral : E.fornecedores[+i]);
  const tog = (arr, v) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v].sort((a, b) => a - b));
  const C2 = $('#lgCorpo');
  C2.querySelectorAll('[data-ped]').forEach(b => b.onclick = () => { const r = row(b.dataset.ped); r.dias = tog(r.dias, DIAS_SEM.indexOf(b.textContent) + 1); marca(); abaAgenda(C); });
  C2.querySelectorAll('[data-ent]').forEach(b => b.onclick = () => { const r = row(b.dataset.ent); r.dias_entrega = tog(r.dias_entrega || [], DIAS_SEM.indexOf(b.textContent) + 1); marca(); abaAgenda(C); });
  C2.querySelectorAll('[data-loja]').forEach(b => b.onclick = () => { const id = b.dataset.loja, d = tog(E.lojas[id]?.dias || [], DIAS_SEM.indexOf(b.textContent) + 1); if (d.length) E.lojas[id] = { dias: d }; else delete E.lojas[id]; marca(); abaAgenda(C); });
  C2.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { row(b.dataset.modo).modo = b.dataset.v; marca(); abaAgenda(C); });
  C2.querySelectorAll('[data-regra]').forEach(s => s.onchange = () => { const r = row(s.dataset.regra); r.regra = s.value; if (r.regra === 'dia' && !r.dias_entrega?.length) r.dias_entrega = []; marca(); abaAgenda(C); });
  C2.querySelectorAll('[data-prazo]').forEach(i => i.onchange = () => { row(i.dataset.prazo).prazo = Math.max(0, Math.min(30, Math.round(+i.value || 0))); marca(); abaAgenda(C); });
  C2.querySelectorAll('[data-min]').forEach(i => i.onchange = () => { row(i.dataset.min).minimo = Math.max(0, Math.round(+String(i.value).replace(/\./g, '').replace(',', '.') * 100 || 0)); marca(); });
  C2.querySelectorAll('[data-zap]').forEach(i => i.onchange = () => { row(i.dataset.zap).zap = i.value.replace(/\D/g, '').slice(0, 15); marca(); });
  C2.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { E.fornecedores.splice(+b.dataset.rm, 1); marca(); abaAgenda(C); });
  $('#lgSaida').onchange = e => { E.rota.saida = /^\d{2}:\d{2}$/.test(e.target.value) ? e.target.value : '09:00'; marca(); };
  $('#lgParada').onchange = e => { E.rota.parada = Math.max(0, Math.min(120, Math.round(+e.target.value || 0))); marca(); };
  $('#lgAddF').onchange = e => {
    const v = e.target.value; if (!v) return;
    let nome = '', fid = null, zap = '';
    if (v === '_novo') { nome = (window.prompt('Nome do fornecedor') || '').trim().slice(0, 80); if (!nome) { e.target.value = ''; return; } }
    else { const f = L.forn.find(x => x.id === v); nome = nomeForn(f); fid = f.id; const t = String(f.telefone || '').replace(/\D/g, ''); if (t.length >= 10 && /^\d{2}9/.test(t)) zap = t; }
    E.fornecedores.push({ id: novoId(), nome, fornecedor_id: fid, modo: 'entrega', regra: 'apos', dias_entrega: [], dias: [], prazo: 1, minimo: 0, zap, end: fid ? (L.ag.forn_end[fid] || '') : '' });
    marca(); abaAgenda(C);
    C.$(`[data-fc="${E.fornecedores.length - 1}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  $('#lgIA').onclick = () => preencherIA(C);
  $('#lgSalvar').onclick = async ev => {
    ev.target.disabled = true; ev.target.textContent = 'Salvando…';
    try {
      L.ag = await salvarLogistica(C, log => ({ ...log, compra_geral: E.compra_geral, fornecedores: E.fornecedores, lojas: E.lojas, rota: E.rota }));
      L.sujo = false; C.toast('Agenda salva. A Inteligência já usa as novas datas.');
      ev.target.disabled = false; ev.target.textContent = 'Salvar agenda'; const s = $('#lgSujo'); if (s) s.textContent = '';
    } catch (er) { ev.target.disabled = false; ev.target.textContent = 'Salvar agenda'; C.toast('Não foi possível salvar: ' + er.message); }
  };
}

// "Preencher com a Inteligência": lê as notas de compra (emissão e lançamento no CD) e as transferências para as lojas,
// sugere dias de pedido, regra de entrega, prazo, mínimo e dias de abastecimento. Nada é salvo sem conferir.
async function preencherIA(C) {
  const { sb, S, esc } = C, e = S.emp.id, E = L.edit, h = hoje();
  const desde = isoDe(new Date(h.getTime() - 180 * DIA)), d60 = isoDe(new Date(h.getTime() - 60 * DIA));
  C.modal(`<h2>Preencher com a Inteligência</h2><p class="mu">Lendo as notas de compra e os abastecimentos já feitos…</p>`);
  let notas = [], forn = L.forn, movs = [];
  try {
    const [n1, n2, fs, mv] = await Promise.all([
      sb.from('notas_entrada').select('fornecedor_cnpj,fornecedor_nome,emissao,lancada_em').eq('empresa_id', e).gte('emissao', desde).limit(2000),
      sb.from('nfe_recebidas').select('emitente_cnpj,emitente_nome,emissao').eq('empresa_id', e).gte('emissao', desde).limit(2000),
      sb.from('fornecedores').select('id,cnpj,razao_social,nome_fantasia,telefone,pedido_minimo').eq('empresa_id', e),
      sb.from('estoque_mov').select('local_id,criado_em').eq('empresa_id', e).eq('tipo', 'transferencia_entrada').gte('criado_em', d60).limit(5000),
    ]);
    const so = v => String(v || '').replace(/\D/g, '');
    const lanc = new Set((n1.data || []).map(x => so(x.fornecedor_cnpj) + '|' + String(x.emissao || '').slice(0, 10)));
    notas = [...(n1.data || []), ...(n2.data || []).filter(x => !lanc.has(so(x.emitente_cnpj) + '|' + String(x.emissao || '').slice(0, 10))).map(x => ({ fornecedor_cnpj: x.emitente_cnpj, fornecedor_nome: x.emitente_nome, emissao: x.emissao }))];
    if (fs.data) forn = fs.data;
    // quem emitiu nota e ainda não está no cadastro de fornecedores entra pelo nome da nota
    const cad = new Set(forn.map(f => so(f.cnpj)));
    const extra = new Map(); for (const x of notas) { const c = so(x.fornecedor_cnpj); if (c && !cad.has(c) && !extra.has(c)) extra.set(c, { id: null, cnpj: c, nome_fantasia: x.fornecedor_nome }); }
    forn = [...forn, ...extra.values()];
    movs = mv.data || [];
  } catch (er) { C.modal(`<h2>Preencher com a Inteligência</h2><p class="mu">Não foi possível ler o histórico: ${esc(er.message)}</p><div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-close>Fechar</button></div>`); return; }
  const sf = sugerirAgendaFornecedores(notas, forn, h), sl = sugerirDiasLojas(movs, h);
  const lojas = lojasAt().filter(l => sl[l.id]);
  const dias = a => a.map(d => DIAS_SEM[d - 1]).join(', ');
  const regraTxt = s => s.regra === 'dia' ? `chega ${dias(s.dias_entrega)} (no mínimo ${s.prazo} ${s.prazo === 1 ? 'dia' : 'dias'} depois)` : s.prazo === 0 ? 'chega no mesmo dia' : `chega ${s.prazo} ${s.prazo === 1 ? 'dia' : 'dias'} após o pedido`;
  const atual = s => E.fornecedores.find(f => (s.fornecedor_id && f.fornecedor_id === s.fornecedor_id) || (!s.fornecedor_id && f.nome.toLowerCase() === s.nome.toLowerCase()));
  if (!sf.length && !lojas.length) {
    C.modal(`<h2>Preencher com a Inteligência</h2><p class="mu">Ainda não há histórico suficiente: nenhuma nota de compra nos últimos 6 meses e nenhum abastecimento registrado nos últimos 60 dias. Preencha a agenda à mão; conforme as notas forem lançadas, a Inteligência passa a sugerir.</p><div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-close>Fechar</button></div>`);
    return;
  }
  C.modal(`<h2>Preencher com a Inteligência</h2><p class="mu">Sugestões tiradas das notas de compra (a emissão é o dia do pedido; o lançamento no CD, a chegada) e dos abastecimentos já feitos. Desmarque o que não estiver certo. Depois confira na agenda e clique em Salvar.</p>
    <div class="lg-ia">
      ${sf.length ? '<div class="lg-iah">Fornecedores</div>' : ''}
      ${sf.map((s, i) => { const a = atual(s); return `<label class="lg-iar"><input type="checkbox" data-iaf="${i}" ${(a && a.dias.length) || s.pouco ? '' : 'checked'}><div><b>${esc(s.nome)}</b>${a ? ' <span class="lg-pill">já está na agenda</span>' : ''}<p>Pedido <em>${dias(s.dias)}</em>, ${esc(regraTxt(s))}${s.minimo ? `, pedido mínimo ${C.brl(s.minimo)}` : ''}.</p><p>${esc(s.base)}.</p></div></label>`; }).join('')}
      ${lojas.length ? '<div class="lg-iah">Abastecimento das lojas</div>' : ''}
      ${lojas.map(l => `<label class="lg-iar"><input type="checkbox" data-ial="${l.id}" ${E.lojas[l.id]?.dias?.length ? '' : 'checked'}><div><b>${esc(l.nome)}</b><p>Carro passa <em>${dias(sl[l.id].dias)}</em>.</p><p>${sl[l.id].visitas} abastecimentos nos últimos 60 dias.</p></div></label>`).join('')}
    </div>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="lgIAok">Usar as marcadas</button></div>`);
  C.$('#lgIAok').onclick = () => {
    let n = 0;
    document.querySelectorAll('[data-iaf]:checked').forEach(c => {
      const s = sf[+c.dataset.iaf], a = atual(s), v = { dias: s.dias, regra: s.regra, dias_entrega: s.dias_entrega, prazo: s.prazo };
      if (a) { Object.assign(a, v); if (!a.minimo && s.minimo) a.minimo = s.minimo; if (!a.zap && s.zap) a.zap = s.zap; }
      else E.fornecedores.push({ id: novoId(), nome: s.nome, fornecedor_id: s.fornecedor_id, modo: 'entrega', minimo: s.minimo, zap: s.zap, end: s.fornecedor_id ? (L.ag.forn_end[s.fornecedor_id] || '') : '', ...v });
      n++;
    });
    document.querySelectorAll('[data-ial]:checked').forEach(c => { E.lojas[c.dataset.ial] = { dias: sl[c.dataset.ial].dias }; n++; });
    C.fechar();
    if (!n) return;
    L.sujo = true; abaAgenda(C);
    C.toast(`${n} ${n === 1 ? 'sugestão aplicada' : 'sugestões aplicadas'}. Confira e clique em Salvar agenda.`);
  };
}

// ---------------- pedidos ----------------
function abaPedidos(C) {
  const { $, esc, brl } = C, h = hoje();
  const P = [...L.ag.pedidos].sort((a, b) => {
    const o = { atrasado: 0, hoje: 1, ok: 2, recebido: 3 };
    return (o[situacaoPedido(a, h)] - o[situacaoPedido(b, h)]) || a.chega.localeCompare(b.chega);
  });
  const abertos = P.filter(p => situacaoPedido(p, h) !== 'recebido');
  const atras = abertos.filter(p => situacaoPedido(p, h) === 'atrasado').length;
  const pill = p => { const s = situacaoPedido(p, h); return s === 'recebido' ? `<span class="lg-pill ok">Recebido${p.recebidoNota ? ` · nota ${esc(p.recebidoNota.numero)}` : ''}</span>` : s === 'atrasado' ? `<span class="lg-pill b">Atrasado ${-diasEntre(h, dataDe(p.chega))} ${-diasEntre(h, dataDe(p.chega)) === 1 ? 'dia' : 'dias'}</span>` : s === 'hoje' ? '<span class="lg-pill w">Chega hoje</span>' : '<span class="lg-pill i">No prazo</span>'; };
  $('#lgCorpo').innerHTML = `<div class="grid4" style="margin-bottom:16px">
      <div class="kpi"><span>A caminho</span><b class="num">${nf(abertos.length)}</b><small>${abertos.length ? brl(abertos.reduce((s, p) => s + p.valor, 0)) : 'nenhum pedido aberto'}</small></div>
      <div class="kpi"><span>Chegam hoje</span><b class="num">${nf(abertos.filter(p => situacaoPedido(p, h) === 'hoje').length)}</b><small>lance a nota quando chegar</small></div>
      <div class="kpi"><span>Atrasados</span><b class="num" style="color:${atras ? 'var(--badt)' : 'inherit'}">${nf(atras)}</b><small>passaram da data prevista</small></div>
      <div class="kpi"><span>Recebidos (120 dias)</span><b class="num">${nf(P.length - abertos.length)}</b><small>pela nota ou marcados</small></div></div>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Fornecedor</th><th>Pedido</th><th>Previsão</th><th>Situação</th><th class="n">Itens</th><th class="n">Valor</th><th></th></tr></thead><tbody>
    ${P.map(p => { const s = situacaoPedido(p, h); return `<tr><td><b>${esc(p.nome)}</b></td><td class="num">${diaTxt(dataDe(p.feito), h)}</td><td class="num">${diaTxt(dataDe(p.chega), h)}</td><td>${pill(p)}</td><td class="n num">${p.itens.length}</td><td class="n num">${p.valor ? brl(p.valor) : '—'}</td>
      <td class="n"><div class="row" style="justify-content:flex-end;flex-wrap:nowrap">${s === 'recebido' ? (p.recebido ? `<button class="btn sm" data-desf="${p.id}">Desfazer</button>` : '') : `<button class="btn sm" data-data="${p.id}">Mudar data</button><button class="btn sm" data-rec="${p.id}">Recebido</button>`}<button class="lg-x" data-del="${p.id}" title="Excluir pedido" aria-label="Excluir pedido">${svg('x', 16)}</button></div></td></tr>`; }).join('') || '<tr><td colspan="7" class="vazio">Nenhum pedido ainda. Em Compras, use "Pedido feito" em cada fornecedor: o pedido aparece aqui com a data prevista.</td></tr>'}
    </tbody></table></div>
    <p class="mu sm" style="margin-top:10px">Quando a nota de entrada do mesmo fornecedor (pelo CNPJ) é lançada no dia do pedido ou depois, o pedido fica recebido sozinho. Atrasado sem nota vira aviso na Central de ações.</p>`;
  const mudar = async (id, fn, msg) => {
    try { L.ag = await salvarLogistica(C, log => { log.pedidos = (log.pedidos || []).map(p => (p.id === id ? fn(p) : p)).filter(Boolean); return log; }); conciliarPedidos(L.ag, L.notas, L.forn); C.toast(msg); abaPedidos(C); }
    catch (e) { C.toast('Não foi possível salvar: ' + e.message); }
  };
  $('#lgCorpo').querySelectorAll('[data-rec]').forEach(b => b.onclick = () => mudar(b.dataset.rec, p => ({ ...p, recebido: isoDe(h) }), 'Pedido marcado como recebido'));
  $('#lgCorpo').querySelectorAll('[data-desf]').forEach(b => b.onclick = () => mudar(b.dataset.desf, p => ({ ...p, recebido: null }), 'Pedido voltou para a caminho'));
  $('#lgCorpo').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (window.confirm('Excluir este pedido da lista? A mercadoria deixa de contar como a caminho.')) mudar(b.dataset.del, () => null, 'Pedido excluído'); });
  $('#lgCorpo').querySelectorAll('[data-data]').forEach(b => b.onclick = () => {
    const p = L.ag.pedidos.find(x => x.id === b.dataset.data);
    C.modal(`<h2>Nova data prevista</h2><p class="mu">Pedido de ${esc(p.nome)}, feito ${diaTxt(dataDe(p.feito), h)}.</p><label class="f" style="margin-top:12px">Previsão<input type="date" id="lgNd" value="${p.chega}" min="${p.feito}"></label>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="lgNdS">Salvar</button></div>`);
    C.$('#lgNdS').onclick = () => { const v = C.$('#lgNd').value; if (!v) return; C.fechar(); mudar(p.id, x => ({ ...x, chega: v }), 'Data atualizada'); };
  });
}

// ---------------- mapa (Leaflet + OpenStreetMap) ----------------
let leafletP = null;
function leaflet() {
  if (window.L?.map) return Promise.resolve(window.L);
  if (leafletP) return leafletP;
  leafletP = new Promise((ok, erro) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
    s.onload = () => ok(window.L); s.onerror = () => { leafletP = null; erro(new Error('mapa indisponível')); }; document.head.appendChild(s);
  });
  return leafletP;
}
function novoMapa(Lf, el, centro) {
  const m = Lf.map(el, { zoomControl: true, attributionControl: true }).setView(centro || [-3.86, -38.46], 12);
  Lf.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
  return m;
}
const icone = (Lf, txt, tipo) => Lf.divIcon({ className: '', html: `<span class="lg-num ${tipo || ''}">${txt}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] });

// ---------------- rota ----------------
const hav = (a, b) => { const R = 6371, r = x => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng); const s = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(s)); };
// matriz de tempo (s) e distância (m): OSRM público; sem resposta, linha reta × 1,35 a 28 km/h
async function matriz(pts) {
  try {
    const coords = pts.map(p => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 7000);
    const r = await fetch(`https://router.project-osrm.org/table/v1/driving/${coords}?annotations=duration,distance`, { signal: ctl.signal });
    clearTimeout(t);
    const j = await r.json();
    if (j.code === 'Ok' && j.durations && j.distances) return { dur: j.durations, dist: j.distances, fonte: 'ruas' };
  } catch (e) { /* cai para a linha reta */ }
  const dist = pts.map(a => pts.map(b => hav(a, b) * 1350));
  return { dur: dist.map(l => l.map(d => d / (28000 / 3600))), dist, fonte: 'reta' };
}
// melhor ordem saindo e voltando ao CD (índice 0): testa todas as ordens até 8 paradas, senão vizinho mais próximo + 2-opt
function melhorOrdem(M, n, volta) {
  const custo = o => { let c = 0, a = 0; for (const b of o) { c += M.dur[a][b] ?? 1e9; a = b; } if (volta) c += M.dur[a][0] ?? 1e9; return c; };
  const idx = Array.from({ length: n - 1 }, (_, i) => i + 1);
  if (idx.length <= 8) {
    let best = idx.slice(), bc = custo(best);
    const perm = (arr, k) => { if (k === arr.length) { const c = custo(arr); if (c < bc) { bc = c; best = arr.slice(); } return; } for (let i = k; i < arr.length; i++) { [arr[k], arr[i]] = [arr[i], arr[k]]; perm(arr, k + 1); [arr[k], arr[i]] = [arr[i], arr[k]]; } };
    perm(idx.slice(), 0); return best;
  }
  const o = [], resto = new Set(idx); let a = 0;
  while (resto.size) { let m = null, mc = Infinity; for (const b of resto) if (M.dur[a][b] < mc) { mc = M.dur[a][b]; m = b; } o.push(m); resto.delete(m); a = m; }
  let melhorou = true;
  while (melhorou) { melhorou = false; for (let i = 0; i < o.length - 1; i++) for (let k = i + 1; k < o.length; k++) { const t = [...o.slice(0, i), ...o.slice(i, k + 1).reverse(), ...o.slice(k + 1)]; if (custo(t) < custo(o) - 1) { o.splice(0, o.length, ...t); melhorou = true; } } }
  return o;
}
// paradas do dia: lojas com abastecimento marcado + fornecedores com retirada prevista (pedidos em aberto)
function paradasDoDia(dia) {
  const ag = L.ag, iso = isoDe(dia), P = [];
  for (const l of lojasAt()) if (janelaLoja(ag, l.id, dia)?.ateV1 === 0) P.push({ tipo: 'loja', id: l.id, nome: l.nome, end: l.endereco || '', pt: ag.pontos[l.id] || null });
  for (const p of ag.pedidos) {
    const f = ag.fornecedores.find(x => x.id === p.agenda);
    if (!f || f.modo !== 'retirada' || p.recebido || p.recebidoNota || p.chega !== iso) continue;
    if (P.some(x => x.id === 'f:' + f.id)) continue;
    P.push({ tipo: 'forn', id: 'f:' + f.id, nome: f.nome, end: f.end || '', pt: ag.pontos['f:' + f.id] || null, ped: p });
  }
  // retirada prevista pela agenda (pedido num dia de pedido que cai para retirar neste dia), mesmo sem "Pedido feito": parada sugerida
  for (const f of ag.fornecedores) {
    if (f.modo !== 'retirada' || !f.dias.length || P.some(x => x.id === 'f:' + f.id)) continue;
    let cai = false;
    for (let k = 0; k <= 14 && !cai; k++) { const d0 = new Date(dia.getTime() - k * DIA); if (f.dias.includes(isoDow(d0)) && isoDe(chegada(f, d0)) === iso) cai = true; }
    if (cai) P.push({ tipo: 'forn', id: 'f:' + f.id, nome: f.nome, end: f.end || '', pt: ag.pontos['f:' + f.id] || null, sugerida: true });
  }
  return P;
}
async function abaRota(C) {
  const { $, esc } = C, h = hoje();
  if (!L.dia) L.dia = h;
  const dias = Array.from({ length: 7 }, (_, k) => new Date(h.getTime() + k * DIA));
  const cd = cdDe(), cdPt = cd ? L.ag.pontos[cd.id] : null;
  const P = paradasDoDia(L.dia), com = P.filter(p => p.pt), sem = P.filter(p => !p.pt);
  $('#lgCorpo').innerHTML = `<div class="row" style="margin-bottom:14px;justify-content:space-between"><div class="fnseg" id="lgDias">${dias.map(d => `<button data-d="${isoDe(d)}" class="${isoDe(d) === isoDe(L.dia) ? 'on' : ''}">${diaTxt(d, h).replace(/^(\w)/, c => c.toUpperCase())}</button>`).join('')}</div>
      <div class="row" id="lgRotaBt"></div></div>
    ${!temDias() ? `<div class="lg-falta">${svg('cal', 18)}<div>Nenhuma loja com dia de abastecimento. Marque os dias na aba <button class="lnk" data-ir="agenda">Agenda</button>.</div></div>` : ''}
    ${!cdPt ? `<div class="lg-falta">${svg('pin', 18)}<div>O ${esc(cd?.nome || 'CD')} ainda não tem ponto no mapa: a rota começa na primeira parada. <button class="lnk" data-ir="enderecos">Cadastrar endereço</button></div></div>` : ''}
    ${sem.length ? `<div class="lg-falta">${svg('pin', 18)}<div>Sem ponto no mapa: ${sem.map(p => esc(p.nome)).join(', ')}. Ficam fora da ordem até você <button class="lnk" data-ir="enderecos">cadastrar o endereço</button>.</div></div>` : ''}
    <div id="lgKpi"></div>
    <div class="lg-r2"><div class="lg-map" id="lgMapa"></div><div class="card" id="lgLista"><p class="mu">${P.length ? 'Calculando a melhor ordem…' : 'Nenhuma parada neste dia.'}</p></div></div>
    <p class="mu sm" style="margin-top:10px">Ordem calculada pelo tempo de rua (OpenStreetMap), saindo e voltando ao CD. No caminho, o Google Maps ou o Waze desvia do trânsito do momento.</p>`;
  $('#lgDias').querySelectorAll('button').forEach(b => b.onclick = () => { L.dia = dataDe(b.dataset.d); desenhar(C); });
  $('#lgCorpo').querySelectorAll('[data-ir]').forEach(b => b.onclick = () => { L.aba = b.dataset.ir; C.$('#lgAbas').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.a === L.aba)); desenhar(C); });
  // pontos: CD (se tiver) + paradas com ponto
  const pts = [...(cdPt ? [{ tipo: 'cd', id: cd.id, nome: cd.nome, pt: cdPt }] : []), ...com];
  let ordem = [], M = null;
  if (com.length) {
    M = await matriz(pts.map(p => p.pt));
    if (L.aba !== 'rota' || C.S.tela !== 'log') return;
    if (cdPt) ordem = [0, ...melhorOrdem(M, pts.length, true)];
    else {
      // sem CD: testa começar em cada parada e fica com a melhor
      let best = null, bc = Infinity;
      for (let s = 0; s < pts.length; s++) { const rot = [s, ...pts.map((_, i) => i).filter(i => i !== s)]; const sub = { dur: rot.map(a => rot.map(b => M.dur[a][b])) }; const o = melhorOrdem(sub, rot.length, false).map(i => rot[i]); const c = [s, ...o].reduce((t, b, i, a) => t + (i ? M.dur[a[i - 1]][b] : 0), 0); if (c < bc) { bc = c; best = [s, ...o]; } }
      ordem = best;
    }
  }
  const seq = ordem.map(i => pts[i]);
  if (cdPt && seq.length) seq.push(pts[0]);
  // horários: saída + tempo de carro + minutos por parada
  const [hh, mm] = L.ag.rota.saida.split(':').map(Number);
  let t = hh * 60 + mm, km = 0, min = 0;
  const hora = x => `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(Math.round(x % 60)).padStart(2, '0')}`;
  const linhas = seq.map((p, k) => {
    if (k) { const a = pts.indexOf(seq[k - 1]), b = pts.indexOf(p), d = M.dur[a][b] / 60; t += d; min += d; km += M.dist[a][b] / 1000; }
    const chega = t; if (k && p.tipo !== 'cd') t += L.ag.rota.parada;
    return { p, chega, km: k ? M.dist[pts.indexOf(seq[k - 1])][pts.indexOf(p)] / 1000 : 0 };
  });
  const itensLoja = await itensAbastecimento(C);
  if (L.aba !== 'rota') return;
  const nStops = com.length;
  $('#lgKpi').innerHTML = nStops ? `<div class="grid4" style="margin-bottom:16px">
      <div class="kpi"><span>Paradas</span><b class="num">${nStops}</b><small>${P.filter(p => p.tipo === 'loja').length} lojas${P.some(p => p.tipo === 'forn') ? ` · ${P.filter(p => p.tipo === 'forn').length} retirada` : ''}</small></div>
      <div class="kpi"><span>Distância</span><b class="num">${nf(km, 1)} km</b><small>${M.fonte === 'ruas' ? 'pelas ruas' : 'estimada (linha reta)'}</small></div>
      <div class="kpi"><span>Tempo de carro</span><b class="num">${nf(Math.round(min))} min</b><small>+ ${L.ag.rota.parada} min por parada</small></div>
      <div class="kpi"><span>Volta prevista</span><b class="num">${hora(t)}</b><small>saindo às ${L.ag.rota.saida}</small></div></div>` : '';
  const link = p => `https://www.google.com/maps/dir/?api=1&destination=${p.pt.lat},${p.pt.lng}&travelmode=driving`;
  const waze = p => `https://waze.com/ul?ll=${p.pt.lat},${p.pt.lng}&navigate=yes`;
  let nLoja = 0;
  $('#lgLista').innerHTML = seq.length ? `<div class="row" style="justify-content:space-between;margin-bottom:4px"><h2 style="font-size:16px">Ordem das paradas</h2></div>${linhas.map(({ p, chega, km: k }, i) => {
    const ehCd = p.tipo === 'cd', num = ehCd ? 'CD' : ++nLoja;
    const det = ehCd ? (i ? 'Volta' : `Saída às ${L.ag.rota.saida}`) : p.tipo === 'forn' ? (p.sugerida ? 'Retirada prevista pela agenda' : `Retirada do pedido de ${diaTxt(dataDe(p.ped.feito), h)}`) : (itensLoja.get(p.id) ? `${itensLoja.get(p.id).n} ${itensLoja.get(p.id).n === 1 ? 'produto' : 'produtos'} para levar` : 'Lista no Abastecimento');
    return `<div class="lg-st"><span class="lg-bo ${ehCd ? 'cd' : p.tipo === 'forn' ? 'f' : ''}">${num}</span><div><b>${esc(p.nome)}</b><p>${esc(det)}</p></div><div class="n"><b>${hora(chega)}</b><div class="mu sm num">${k ? '+' + nf(k, 1) + ' km' : ''}</div>${!ehCd ? `<a href="${waze(p)}" target="_blank" rel="noopener">Waze</a>` : ''}</div></div>`;
  }).join('')}` : `<p class="mu">${P.length ? 'Nenhuma parada com ponto no mapa ainda.' : 'Nenhuma loja com abastecimento e nenhuma retirada neste dia.'}</p>`;
  // botões: Google Maps com todas as paradas na ordem e envio da rota por WhatsApp
  if (seq.length) {
    const ini = seq[0], fim = seq[seq.length - 1], meio = seq.slice(1, -1);
    const gm = `https://www.google.com/maps/dir/?api=1&origin=${ini.pt.lat},${ini.pt.lng}&destination=${fim.pt.lat},${fim.pt.lng}${meio.length ? '&waypoints=' + meio.map(p => `${p.pt.lat},${p.pt.lng}`).join('|') : ''}&travelmode=driving`;
    const texto = `Rota de ${diaTxt(L.dia, h)} (saída ${L.ag.rota.saida})\n` + linhas.filter(x => x.p.tipo !== 'cd').map((x, i) => `${i + 1}. ${x.p.nome} ~${hora(x.chega)}${itensLoja.get(x.p.id) ? ` (${itensLoja.get(x.p.id).n} ${itensLoja.get(x.p.id).n === 1 ? 'produto' : 'produtos'})` : ''}\n${link(x.p)}`).join('\n') + `\n\nRota completa: ${gm}`;
    $('#lgRotaBt').innerHTML = `<button class="btn sm" id="lgZap">${svg('zap', 16)}Enviar pelo WhatsApp</button><a class="btn sm pri" href="${gm}" target="_blank" rel="noopener">${svg('maps', 16)}Abrir no Google Maps</a>`;
    $('#lgZap').onclick = () => window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  }
  // mapa
  if (!pts.length) { $('#lgMapa').innerHTML = `<div class="vazio" style="padding-top:180px">Cadastre os endereços para ver o mapa.</div>`; return; }
  try {
    const Lf = await leaflet(); if (L.aba !== 'rota' || !document.getElementById('lgMapa')) return;
    L.mapa = novoMapa(Lf, 'lgMapa');
    const grupo = [];
    let k = 0;
    for (const p of seq.length ? seq.slice(0, cdPt ? -1 : undefined) : pts) { const ehCd = p.tipo === 'cd'; Lf.marker([p.pt.lat, p.pt.lng], { icon: icone(Lf, ehCd ? 'CD' : ++k, ehCd ? 'cd' : p.tipo === 'forn' ? 'f' : '') }).addTo(L.mapa).bindTooltip(p.nome); grupo.push([p.pt.lat, p.pt.lng]); }
    const linha = Lf.polyline(seq.map(p => [p.pt.lat, p.pt.lng]), { color: '#ffd60a', weight: 4, opacity: .9, dashArray: '8 7' }).addTo(L.mapa);
    if (grupo.length > 1) L.mapa.fitBounds(grupo, { padding: [36, 36] }); else L.mapa.setView(grupo[0], 15);
    // traçado pelas ruas, quando o OSRM responde
    if (seq.length > 1 && M?.fonte === 'ruas') {
      fetch(`https://router.project-osrm.org/route/v1/driving/${seq.map(p => `${p.pt.lng.toFixed(6)},${p.pt.lat.toFixed(6)}`).join(';')}?overview=full&geometries=geojson`).then(r => r.json()).then(j => {
        if (j.code !== 'Ok' || !L.mapa) return; linha.setLatLngs(j.routes[0].geometry.coordinates.map(([a, b]) => [b, a])); linha.setStyle({ dashArray: null });
      }).catch(() => {});
    }
  } catch (e) { const m = $('#lgMapa'); if (m) m.innerHTML = `<div class="vazio" style="padding-top:180px">Mapa indisponível agora. A ordem ao lado continua valendo.</div>`; }
}
const temDias = () => Object.keys(L.ag.lojas).length > 0;
// quantos produtos levar para cada loja (mesma conta do Abastecimento)
async function itensAbastecimento(C) {
  try {
    const m = await import('./inteligencia.js?v=22'), { A } = await m.analiseParaAvisos(C), out = new Map();
    for (const x of A.itensLoja) if (x.levar > 0 && x.status !== 'parado') { const o = out.get(x.loja.id) || { n: 0 }; o.n++; out.set(x.loja.id, o); }
    return out;
  } catch (e) { return new Map(); }
}

// ---------------- endereços ----------------
async function buscarEndereco(q) {
  const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=br&limit=5&accept-language=pt-BR&q=${encodeURIComponent(q)}`;
  const r = await fetch(u, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('busca indisponível');
  return (await r.json()).map(x => ({ lat: +x.lat, lng: +x.lon, nome: x.display_name }));
}
function abaEnderecos(C) {
  const { $, esc } = C, ag = L.ag;
  const itens = [
    ...L.locais.filter(l => l.tipo === 'cd').map(l => ({ k: l.id, tipo: 'cd', nome: l.nome, end: l.endereco || '' })),
    ...lojasAt().map(l => ({ k: l.id, tipo: 'loja', nome: l.nome, end: l.endereco || '' })),
    ...ag.fornecedores.filter(f => f.modo === 'retirada').map(f => ({ k: 'f:' + f.id, tipo: 'forn', nome: f.nome, end: f.end || (f.fornecedor_id && ag.forn_end[f.fornecedor_id]) || '', fid: f.id })),
  ];
  const nCom = itens.filter(i => ag.pontos[i.k]).length;
  $('#lgCorpo').innerHTML = `<div class="lg-sec"><div><h2>Endereços e pontos no mapa</h2><p>${nCom} de ${itens.length} com ponto no mapa. Digite o endereço e escolha o resultado certo, ou clique no mapa para marcar o lugar exato (portaria, doca).${ag.fornecedores.some(f => f.modo === 'retirada') ? '' : ' Fornecedores com retirada aparecem aqui também.'}</p></div></div>
    ${itens.map(i => `<div class="lg-end" data-k="${esc(i.k)}"><div><h3>${svg(i.tipo === 'cd' ? 'cx' : 'pin', 16)}${esc(i.nome)} ${ag.pontos[i.k] ? '<span class="lg-pill ok">no mapa</span>' : '<span class="lg-pill w">sem ponto</span>'}</h3>
      <div class="lg-cep"><label class="f">CEP<input data-cep inputmode="numeric" maxlength="9" placeholder="00000-000"></label><label class="f">Número<input data-num placeholder="Nº"></label><button class="btn" data-bcep>Buscar CEP</button></div>
      <label class="f" style="margin-top:10px">Endereço<div class="row" style="flex-wrap:nowrap"><input data-end value="${esc(i.end)}" placeholder="Rua, número, bairro, cidade"><button class="btn" data-buscar>Buscar</button></div></label>
      <div class="lg-sug" data-sug></div>
      <div class="row" style="margin-top:10px"><span class="mu sm" data-coord>${ag.pontos[i.k] ? `Ponto: ${ag.pontos[i.k].lat.toFixed(5)}, ${ag.pontos[i.k].lng.toFixed(5)}` : 'Sem ponto ainda'}</span><span class="sp"></span>${i.tipo === 'loja' ? `<button class="btn sm" data-semrota="${esc(i.k)}" title="A loja sai da agenda, da rota e dos avisos de endereço">Fora da logística</button>` : ''}<button class="btn sm pri" data-salvar>Salvar</button></div></div>
      <div class="lg-map sm" data-mapa></div></div>`).join('')}
    ${lojasFora().length ? `<div class="lg-fora"><span class="mu sm">Fora da logística (sem endereço e fora da rota):</span>${lojasFora().map(l => `<span class="lg-fora-i">${esc(l.nome)}<button class="lnk" data-volta-rota="${esc(l.id)}">Voltar</button></span>`).join('')}</div>` : ''}`;
  const semRota = async (id, fora) => {
    try {
      L.ag = await salvarLogistica(C, log => { const m = { ...(log.sem_rota || {}) }; if (fora) m[id] = true; else delete m[id]; log.sem_rota = m; return log; });
      C.toast(fora ? 'Loja fora da logística' : 'Loja de volta à logística'); abaEnderecos(C);
    } catch (e) { C.toast('Não foi possível salvar: ' + e.message); }
  };
  document.querySelectorAll('[data-semrota]').forEach(b => b.onclick = () => { b.disabled = true; semRota(b.dataset.semrota, true); });
  document.querySelectorAll('[data-volta-rota]').forEach(b => b.onclick = () => { b.disabled = true; semRota(b.dataset.voltaRota, false); });
  leaflet().then(Lf => {
    if (L.aba !== 'enderecos') return;
    document.querySelectorAll('.lg-end').forEach(box => {
      const k = box.dataset.k, el = box.querySelector('[data-mapa]'), atual = ag.pontos[k];
      const m = novoMapa(Lf, el, atual ? [atual.lat, atual.lng] : null); if (atual) m.setZoom(16);
      let mk = atual ? Lf.marker([atual.lat, atual.lng], { draggable: true }).addTo(m) : null;
      box._pt = atual ? { ...atual } : null;
      const por = (lat, lng) => { box._pt = { lat, lng }; if (mk) mk.setLatLng([lat, lng]); else { mk = Lf.marker([lat, lng], { draggable: true }).addTo(m); mk.on('dragend', () => { const p = mk.getLatLng(); box._pt = { lat: p.lat, lng: p.lng }; mostra(); }); } mostra(); };
      const mostra = () => { box.querySelector('[data-coord]').textContent = `Ponto: ${box._pt.lat.toFixed(5)}, ${box._pt.lng.toFixed(5)} (falta salvar)`; };
      if (mk) mk.on('dragend', () => { const p = mk.getLatLng(); box._pt = { lat: p.lat, lng: p.lng }; mostra(); });
      m.on('click', e => por(e.latlng.lat, e.latlng.lng));
      box._por = (lat, lng) => { por(lat, lng); m.setView([lat, lng], 16); };
      (L.mapasEnd = L.mapasEnd || []).push(m);
    });
  }).catch(() => document.querySelectorAll('.lg-end [data-mapa]').forEach(el => { el.innerHTML = '<div class="vazio" style="padding-top:90px">Mapa indisponível agora.</div>'; }));
  $('#lgCorpo').querySelectorAll('.lg-end').forEach(box => {
    const k = box.dataset.k, it = itens.find(i => i.k === k);
    box.querySelector('[data-buscar]').onclick = async ev => {
      const q = box.querySelector('[data-end]').value.trim(); if (q.length < 6) { C.toast('Digite o endereço com rua e cidade'); return; }
      ev.target.disabled = true; const sug = box.querySelector('[data-sug]'); sug.innerHTML = '<span class="mu sm">Buscando…</span>';
      try {
        const R = await buscarEndereco(q);
        sug.innerHTML = R.length ? R.map((r, i) => `<button data-i="${i}">${esc(r.nome)}</button>`).join('') : '<span class="mu sm">Nada encontrado. Tente sem o complemento, ou clique no mapa.</span>';
        sug.querySelectorAll('button').forEach(b => b.onclick = () => { const r = R[+b.dataset.i]; box._por?.(r.lat, r.lng); sug.innerHTML = ''; });
      } catch (e) { sug.innerHTML = '<span class="mu sm">Busca indisponível agora. Clique no mapa para marcar.</span>'; }
      ev.target.disabled = false;
    };
    // CEP: preenche rua, bairro e cidade; o ponto vem do próprio CEP ou da busca do endereço no mapa
    const bc = box.querySelector('[data-bcep]'), ic = box.querySelector('[data-cep]');
    ic.oninput = () => { const d = ic.value.replace(/\D/g, '').slice(0, 8); ic.value = d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; };
    ic.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); bc.click(); } };
    bc.onclick = async () => {
      if (!cepOk(ic.value)) { C.toast('Digite o CEP com 8 números'); ic.focus(); return; }
      bc.disabled = true; bc.textContent = 'Buscando…';
      try {
        const e = await buscarCep(ic.value), num = box.querySelector('[data-num]').value.trim(); box._cepE = e;
        box.querySelector('[data-end]').value = enderecoTexto(e, num);
        if (e.lat && e.lng) { if (box._por) box._por(e.lat, e.lng); else { box._pt = { lat: e.lat, lng: e.lng }; box.querySelector('[data-coord]').textContent = `Ponto: ${e.lat.toFixed(5)}, ${e.lng.toFixed(5)} (falta salvar)`; } } else box.querySelector('[data-buscar]').click();
        if (!num) { C.toast(`${e.rua || e.cidade}: falta o número`); box.querySelector('[data-num]').focus(); }
      } catch (er) { C.toast(er.message); }
      bc.disabled = false; bc.textContent = 'Buscar CEP';
    };
    box.querySelector('[data-num]').onchange = () => { if (box._cepE) box.querySelector('[data-end]').value = enderecoTexto(box._cepE, box.querySelector('[data-num]').value.trim()); };
    box.querySelector('[data-end]').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); box.querySelector('[data-buscar]').click(); } };
    box.querySelector('[data-salvar]').onclick = async ev => {
      const end = box.querySelector('[data-end]').value.trim().slice(0, 200);
      ev.target.disabled = true;
      try {
        if (it.tipo !== 'forn') {
          const r = await C.sb.from('locais').update({ endereco: end || null }).eq('id', k).eq('empresa_id', C.S.emp.id).select('id');
          if (r.error || !r.data?.length) throw new Error(r.error?.message || 'sem permissão');
          const l = L.locais.find(x => x.id === k); if (l) l.endereco = end;
        }
        L.ag = await salvarLogistica(C, log => {
          log.pontos = { ...(log.pontos || {}) };
          if (box._pt) log.pontos[k] = { lat: +box._pt.lat.toFixed(6), lng: +box._pt.lng.toFixed(6) };
          if (it.tipo === 'forn') log.fornecedores = (log.fornecedores || []).map(f => (f.id === it.fid ? { ...f, end } : f));
          return log;
        });
        L.edit.fornecedores = L.edit.fornecedores.map(f => (f.id === it.fid ? { ...f, end } : f));
        C.toast(`${it.nome}: endereço salvo`);
        box.querySelector('[data-coord]').textContent = box._pt ? `Ponto: ${box._pt.lat.toFixed(5)}, ${box._pt.lng.toFixed(5)}` : 'Sem ponto ainda';
        const pill = box.querySelector('.lg-pill'); if (pill && box._pt) { pill.className = 'lg-pill ok'; pill.textContent = 'no mapa'; }
      } catch (e) { C.toast('Não foi possível salvar: ' + e.message); }
      ev.target.disabled = false;
    };
  });
}

// ---------------- fornecedores ----------------
// Cadastro por CNPJ: a consulta pública da Receita (BrasilAPI) traz razão social, fantasia, telefone e endereço.
// O endereço fica na agenda (forn_end), que a rota usa para quem retira.
function abaFornecedores(C) {
  const { $, esc } = C, ag = L.ag;
  const inat = ag.forn_inativo || {}, inativo = f => !!inat[raizCnpj(f.cnpj)];
  const lista = [...L.forn].sort((a, b) => (inativo(a) - inativo(b)) || nomeForn(a).localeCompare(nomeForn(b)));
  const semEnd = lista.filter(f => f.cnpj && !inativo(f) && !ag.forn_end[f.id]).length;
  // inativos que não estão no cadastro (vieram só das notas)
  const soNotas = Object.entries(inat).filter(([k]) => !L.forn.some(f => raizCnpj(f.cnpj) === k));
  $('#lgCorpo').innerHTML = `<div class="lg-sec"><div><h2>Fornecedores</h2><p>Digite o CNPJ e o PagNow busca os dados públicos na Receita: razão social, nome fantasia, telefone e endereço. Confira e cadastre. Os fornecedores também entram sozinhos quando uma nota de compra é lançada.</p></div>
      <div class="row" style="gap:8px;flex-wrap:wrap;justify-content:flex-end"><button class="btn sm" id="lgFoNotas" title="Procura nas notas de compra quem ainda não está cadastrado e cadastra com os dados da nota e da Receita">${svg('ia', 16)}Cadastrar fornecedores das notas</button>
      ${semEnd ? `<button class="btn sm" id="lgFoTodos" title="Consulta o CNPJ de cada fornecedor sem endereço e completa o que faltar, sem trocar o que você já escreveu">${svg('ia', 16)}Completar ${semEnd} pelo CNPJ</button>` : ''}</div></div>
    <div class="lg-cnpj"><label class="f">CNPJ do fornecedor<input id="lgCnpj" inputmode="numeric" maxlength="18" placeholder="00.000.000/0000-00"></label><button class="btn pri" id="lgCnpjB">Buscar na Receita</button><span class="mu sm" id="lgCnpjM"></span></div>
    <div id="lgCnpjP"></div>
    <div class="tblwrap"><table class="tbl lg-fo"><thead><tr><th>Fornecedor</th><th>CNPJ</th><th>Telefone</th><th>Endereço</th><th></th></tr></thead><tbody>
      ${lista.map(f => `<tr class="${inativo(f) ? 'lg-inat' : ''}"><td><b>${esc(nomeForn(f))}</b>${inativo(f) ? ' <span class="lg-pill w">não compro mais</span>' : ''}${f.nome_fantasia && f.razao_social && f.nome_fantasia !== f.razao_social ? `<small>${esc(f.razao_social)}</small>` : ''}</td><td class="num" style="white-space:nowrap">${esc(fmtCnpj(f.cnpj) || '—')}</td><td class="num" style="white-space:nowrap">${f.telefone ? esc(fmtTel(f.telefone)) : '<span class="mu">—</span>'}</td>
        <td>${ag.forn_end[f.id] ? esc(ag.forn_end[f.id]) : '<span class="mu">sem endereço</span>'}</td><td class="n" style="white-space:nowrap">${f.cnpj ? (inativo(f) ? `<button class="btn sm" data-reat="${esc(raizCnpj(f.cnpj))}">Reativar</button>` : `${cnpjOk(f.cnpj) ? `<button class="btn sm" data-atu="${f.id}">Atualizar</button> ` : ''}<button class="btn sm" data-inat="${f.id}" title="Sai das opções e sugestões de compra; o histórico das notas fica guardado">Não compro mais</button>`) : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="vazio">Nenhum fornecedor ainda.</td></tr>'}
      ${soNotas.map(([k, v]) => `<tr class="lg-inat"><td><b>${esc(v.nome || 'Fornecedor')}</b> <span class="lg-pill w">não compro mais</span><small>Só nas notas, sem cadastro</small></td><td class="num">${esc(k)}…</td><td><span class="mu">—</span></td><td><span class="mu">—</span></td><td class="n"><button class="btn sm" data-reat="${esc(k)}">Reativar</button></td></tr>`).join('')}
    </tbody></table></div>`;
  const marcaInat = async (k, v) => {
    try { L.ag = await salvarLogistica(C, log => { const m = { ...(log.forn_inativo || {}) }; if (v) m[k] = v; else delete m[k]; log.forn_inativo = m; return log; }); C.toast(v ? `${v.nome} não aparece mais nas compras` : 'Fornecedor reativado'); abaFornecedores(C); }
    catch (e) { C.toast('Não foi possível salvar: ' + e.message); }
  };
  document.querySelectorAll('[data-inat]').forEach(b => b.onclick = () => { const f = L.forn.find(z => z.id === b.dataset.inat); if (!f) return; b.disabled = true; marcaInat(raizCnpj(f.cnpj), { nome: nomeForn(f), desde: isoDe(new Date()) }); });
  document.querySelectorAll('[data-reat]').forEach(b => b.onclick = () => { b.disabled = true; marcaInat(b.dataset.reat, null); });
  const ic = $('#lgCnpj');
  ic.oninput = () => { const d = ic.value.replace(/\D/g, '').slice(0, 14); ic.value = fmtCnpj(d) || d; };
  ic.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#lgCnpjB').click(); } };
  // grava: só preenche o que está vazio no cadastro (nome que você deu não é trocado); endereço vai para a agenda
  const gravar = async (d, f) => {
    let id = f?.id;
    if (f) {
      const v = {}; if (!f.razao_social && d.razao_social) v.razao_social = d.razao_social.slice(0, 200); if (!f.nome_fantasia && d.nome_fantasia) v.nome_fantasia = d.nome_fantasia.slice(0, 120); if (!f.telefone && d.telefone) v.telefone = d.telefone; if (!f.email && d.email) v.email = d.email.slice(0, 120);
      if (Object.keys(v).length) { const r = await C.sb.from('fornecedores').update(v).eq('id', f.id).eq('empresa_id', C.S.emp.id).select('id'); if (r.error || !r.data?.length) throw new Error(r.error?.message || 'sem permissão'); Object.assign(f, v); }
    } else {
      const r = await C.sb.from('fornecedores').insert({ empresa_id: C.S.emp.id, cnpj: d.cnpj, razao_social: d.razao_social.slice(0, 200) || 'Fornecedor', nome_fantasia: (d.nome_fantasia || '').slice(0, 120) || null, telefone: d.telefone || null, email: d.email || null }).select('id,cnpj,razao_social,nome_fantasia,telefone').single();
      if (r.error) throw new Error(r.error.message); id = r.data.id; L.forn.push(r.data);
    }
    return id;
  };
  $('#lgCnpjB').onclick = async () => {
    const c = ic.value.replace(/\D/g, ''), M = $('#lgCnpjM'), P = $('#lgCnpjP');
    if (!cnpjOk(c)) { M.textContent = 'CNPJ inválido: confira os 14 números.'; return; }
    const ja = L.forn.find(f => String(f.cnpj || '').replace(/\D/g, '') === c);
    $('#lgCnpjB').disabled = true; M.textContent = 'Consultando a Receita…'; P.innerHTML = '';
    try {
      const d = await buscarCnpj(c);
      M.textContent = ja ? `Já cadastrado como ${nomeForn(ja)}. Dá para completar o que falta.` : '';
      P.innerHTML = `<div class="lg-prevf" style="margin-bottom:14px"><b>${esc(d.nome_fantasia || d.razao_social)}</b>${d.nome_fantasia ? `<span class="mu">${esc(d.razao_social)}</span>` : ''}<span>${esc(fmtCnpj(d.cnpj))}${d.situacao ? ` · situação ${esc(d.situacao)}` : ''}</span><span>${esc(d.endereco || 'Sem endereço na Receita')}</span>${d.telefone ? `<span>Telefone ${esc(fmtTel(d.telefone))}</span>` : ''}
        <div class="row" style="margin-top:8px"><span class="sp"></span><button class="btn" id="lgCnpjX">Cancelar</button><button class="btn pri" id="lgCnpjOk">${ja ? 'Completar cadastro' : 'Cadastrar fornecedor'}</button></div></div>`;
      $('#lgCnpjX').onclick = () => { P.innerHTML = ''; M.textContent = ''; };
      $('#lgCnpjOk').onclick = async ev => {
        ev.target.disabled = true;
        try {
          const id = await gravar(d, ja);
          if (d.endereco) L.ag = await salvarLogistica(C, log => { log.forn_end = { ...(log.forn_end || {}) }; if (!log.forn_end[id]) log.forn_end[id] = d.endereco.slice(0, 200); return log; });
          C.toast(ja ? 'Cadastro completado' : `${d.nome_fantasia || d.razao_social} cadastrado`); abaFornecedores(C);
        } catch (er) { ev.target.disabled = false; C.toast('Não foi possível salvar: ' + er.message); }
      };
    } catch (er) { M.textContent = er.message; }
    $('#lgCnpjB').disabled = false;
  };
  $('#lgCorpo').querySelectorAll('[data-atu]').forEach(b => b.onclick = async () => {
    const f = L.forn.find(x => x.id === b.dataset.atu); b.disabled = true; b.textContent = 'Buscando…';
    try { const d = await buscarCnpj(f.cnpj); await gravar(d, f); if (d.endereco) L.ag = await salvarLogistica(C, log => { log.forn_end = { ...(log.forn_end || {}), [f.id]: d.endereco.slice(0, 200) }; return log; }); C.toast(`${nomeForn(f)} atualizado pela Receita`); abaFornecedores(C); }
    catch (er) { b.disabled = false; b.textContent = 'Atualizar'; C.toast(er.message); }
  });
  $('#lgFoNotas').onclick = () => cadastrarFornecedoresDasNotas(C, async () => { const r = await C.sb.from('fornecedores').select('id,cnpj,razao_social,nome_fantasia,telefone,email').eq('empresa_id', C.S.emp.id).order('nome_fantasia'); if (!r.error) L.forn = r.data || []; L.ag = lerAgenda((await C.sb.from('empresas').select('inteligencia').eq('id', C.S.emp.id).maybeSingle()).data?.inteligencia || {}); abaFornecedores(C); });
  const tb = $('#lgFoTodos');
  if (tb) tb.onclick = async () => {
    tb.disabled = true; const alvo = lista.filter(f => cnpjOk(f.cnpj) && !L.ag.forn_end[f.id]); const ends = {}; let ok = 0, falha = 0;
    for (const [i, f] of alvo.entries()) {
      tb.textContent = `Consultando ${i + 1} de ${alvo.length}…`;
      try { const d = await buscarCnpj(f.cnpj); await gravar(d, f); if (d.endereco) ends[f.id] = d.endereco.slice(0, 200); ok++; } catch (e) { falha++; }
      await new Promise(r => setTimeout(r, 700)); // a consulta grátis limita pedidos seguidos
    }
    try { if (Object.keys(ends).length) L.ag = await salvarLogistica(C, log => { log.forn_end = { ...(log.forn_end || {}) }; for (const [k, v] of Object.entries(ends)) if (!log.forn_end[k]) log.forn_end[k] = v; return log; }); } catch (e) { C.toast('Não foi possível salvar os endereços: ' + e.message); }
    C.toast(`${ok} ${ok === 1 ? 'fornecedor completado' : 'fornecedores completados'}${falha ? `, ${falha} sem resposta (tente de novo)` : ''}`); abaFornecedores(C);
  };
}

// ---------------- fornecedores das notas (Preencher com a Inteligência) ----------------
// Quem emitiu nota de compra para a empresa e ainda não está no cadastro. Cadastra com os dados da Receita
// (pelo CNPJ da nota) e, se a consulta falhar, com o nome da nota. Usado em Logística › Fornecedores e em Compras.
export async function fornecedoresDasNotas(C) {
  const { sb, S } = C, e = S.emp.id, so = v => String(v || '').replace(/\D/g, '');
  const [n1, n2, fs, emp] = await Promise.all([
    sb.from('nfe_recebidas').select('emitente_cnpj,emitente_nome,emissao').eq('empresa_id', e).in('status', ['xml', 'resumo', 'ciencia']).limit(2000),
    sb.from('notas_entrada').select('fornecedor_cnpj,fornecedor_nome,emissao').eq('empresa_id', e).limit(2000),
    sb.from('fornecedores').select('cnpj').eq('empresa_id', e),
    sb.from('empresas').select('cnpj,inteligencia').eq('id', e).maybeSingle(),
  ]);
  const tem = new Set((fs.data || []).map(f => so(f.cnpj))), propria = so(emp.data?.cnpj), inat = emp.data?.inteligencia?.logistica?.forn_inativo || {};
  const m = new Map();
  const add = (c, nome, d) => { c = so(c); if (c.length !== 14 || tem.has(c) || c === propria) return; const a = m.get(c) || { cnpj: c, nome: '', notas: 0, ultima: '' }; a.notas++; if (nome && !a.nome) a.nome = String(nome).trim(); if (d && String(d) > a.ultima) a.ultima = String(d).slice(0, 10); m.set(c, a); };
  for (const x of n1.data || []) add(x.emitente_cnpj, x.emitente_nome, x.emissao);
  for (const x of n2.data || []) add(x.fornecedor_cnpj, x.fornecedor_nome, x.emissao);
  return [...m.values()].map(a => ({ ...a, inativo: !!inat[a.cnpj.slice(0, 8)] })).sort((a, b) => (a.inativo - b.inativo) || b.notas - a.notas);
}
export async function cadastrarFornecedoresDasNotas(C, depois) {
  const { esc } = C;
  C.modal('<h2>Cadastrar fornecedores das notas</h2><p class="mu">Procurando nas notas de compra…</p>');
  let L2;
  try { L2 = await fornecedoresDasNotas(C); } catch (e) { C.modal(`<h2>Cadastrar fornecedores das notas</h2><p class="mu">Não foi possível ler as notas: ${esc(e.message)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Fechar</button></div>`); return; }
  if (!L2.length) { C.modal('<h2>Cadastrar fornecedores das notas</h2><p class="mu">Todos os fornecedores das notas de compra já estão cadastrados.</p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Fechar</button></div>'); return; }
  const dBr = d => (d ? d.split('-').reverse().join('/') : '');
  C.modal(`<h2>Cadastrar fornecedores das notas</h2><p class="mu">Estes CNPJs emitiram notas de compra para você e ainda não estão no cadastro. O PagNow busca razão social, nome fantasia, telefone e endereço na Receita. Desmarque o que não é fornecedor.</p>
    <div class="lg-fnl">${L2.map((f, i) => `<label class="lg-fnr"><input type="checkbox" data-fn="${i}" ${f.inativo ? '' : 'checked'}><span><b>${esc(f.nome || 'Sem nome na nota')}</b>${f.inativo ? ' <span class="lg-pill w">não compro mais</span>' : ''}<small>${esc(fmtCnpj(f.cnpj))} · ${f.notas} ${f.notas === 1 ? 'nota' : 'notas'}${f.ultima ? ', última em ' + dBr(f.ultima) : ''}</small></span></label>`).join('')}</div>
    <p class="mu sm" id="lgFnMsg"></p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="lgFnOk">Cadastrar marcados</button></div>`);
  C.$('#lgFnOk').onclick = async ev => {
    const bt = ev.currentTarget, marc = L2.filter((f, i) => document.querySelector(`[data-fn="${i}"]`)?.checked);
    if (!marc.length) { C.toast('Marque pelo menos um'); return; }
    bt.disabled = true; let ok = 0; const ends = {}, novos = {};
    for (const [i, f] of marc.entries()) {
      bt.textContent = `Cadastrando ${i + 1} de ${marc.length}…`;
      let d = null; try { d = await buscarCnpj(f.cnpj); } catch (e) { /* fica com o nome da nota */ }
      const r = await C.sb.from('fornecedores').insert({ empresa_id: C.S.emp.id, cnpj: f.cnpj, razao_social: ((d && d.razao_social) || f.nome || 'Fornecedor').slice(0, 200), nome_fantasia: ((d && d.nome_fantasia) || '').slice(0, 120) || null, telefone: (d && d.telefone) || null, email: (d && d.email) || null }).select('id').single();
      if (!r.error && r.data) { ok++; novos[f.cnpj] = r.data.id; if (d && d.endereco) ends[r.data.id] = d.endereco.slice(0, 200); }
      if (i < marc.length - 1) await new Promise(res => setTimeout(res, 700)); // a consulta grátis limita pedidos seguidos
    }
    // endereços na agenda e escolhas feitas com o fornecedor "das notas" passam para o cadastro novo
    try {
      await salvarLogistica(C, log => {
        log.forn_end = { ...(log.forn_end || {}), ...ends };
        const troca = id => (String(id).startsWith('cnpj:') && novos[String(id).slice(5)]) || id;
        if (log.escolha) log.escolha = Object.fromEntries(Object.entries(log.escolha).map(([k, v]) => [k, troca(v)]));
        for (const chave of ['prod_forn', 'regra_pf']) if (log[chave]) log[chave] = Object.fromEntries(Object.entries(log[chave]).map(([pid, m]) => [pid, Object.fromEntries(Object.entries(m || {}).map(([fid, v]) => [troca(fid), v]))]));
        return log;
      });
    } catch (e) { /* endereços podem ser completados depois pelo CNPJ */ }
    C.fechar(); C.toast(`${ok} ${ok === 1 ? 'fornecedor cadastrado' : 'fornecedores cadastrados'}${ok < marc.length ? `, ${marc.length - ok} não (tente de novo)` : ''}`);
    if (depois) await depois(ok);
  };
}
