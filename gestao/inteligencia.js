import { fuso, hojeNoFuso, inicioDoDia } from './fuso.js?v=1';
// Tela "Inteligência" do Painel: o cérebro do negócio.
// Os números vêm do banco (rpc inteligencia_base) e as contas ficam no motor (inteligencia-motor.js), sem IA externa.

import { analisar, insights, quandoTxt, ritmoTxt, CFG_PADRAO } from './inteligencia-motor.js?v=14';
import { montarDiario, metas, vigilancia, plano, conversar, pedidoItens, diaDe, AREAS, SUGESTOES, fraseCompra, qtdCompra } from './inteligencia-comando.js?v=14';
import { lerAgenda, temAgendaCompra, janelaLoja, diaTxt, conciliarPedidos, situacaoPedido, dataDe, salvarLogistica, novoId, isoDe, chegada, EMB, embNome, embPadrao, sugerirEmbalagens, qtdNoFornecedor, fatorDaNota, raizCnpj } from './logistica-agenda.js?v=5';
import { iaDisponivel, perguntarIA } from './inteligencia-ia.js?v=2';
import { pacoteDados } from './inteligencia-ia.js?v=2';
import { montarLista, lojasDeHoje } from './lista-abs.js?v=5';
import { carregarAjuda, responderAjuda, PEDE_AJUDA } from './ajuda-local.js?v=1';

// listas para executar moram em telas próprias do menu Mercadoria (abrem pela mesma análise)
// a IA externa (ChatGPT ou Claude), quando conectada: análises prontas dentro de cada tela
const iaX = () => import('./ia-externa.js?v=7');
const IA_CHIPS = ['resumo', 'comparar', 'demanda', 'preco', 'vencer', 'mes', 'planograma', 'alerta'];
const TELA_DE = { abs: 'abs', compra: 'comp', minmax: 'mm', seg: 'seg' };
const AREAS2 = { ...AREAS, sis: 'Sistema e fiscal' };
const G = { area: '', resp: null, aba: 'loja', loja: '', filtro: 'atencao', q: '', A: null, base: null, cfg: null, timer: null, feedI: 0 };
const hojeD = () => new Date((G.base?.hoje || new Date().toISOString().slice(0, 10)) + 'T12:00:00');
const nf = (v, c = 0) => (+v || 0).toLocaleString('pt-BR', { maximumFractionDigits: c, minimumFractionDigits: 0 });
const mil = c => { const r = c / 100; return r >= 1e6 ? nf(r / 1e6, 1) + ' mi' : r >= 1e4 ? nf(r / 1e3, 0) + ' mil' : nf(r, 0); };

const IC = {
  loja: '<path d="M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6"/>',
  cd: '<path d="M3 21V8l9-5 9 5v13M7 21v-8h10v8M7 17h10"/>',
  sefaz: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  forn: '<path d="M1 7h13v10H1zM14 10h4l3 3v4h-7"/><circle cx="5" cy="18.5" r="1.8"/><circle cx="17" cy="18.5" r="1.8"/>',
  fin: '<path d="M4 20V10M10 20V4M16 20v-7M2 20h20"/>',
  ia: '<path d="M12 3l1.9 4.6L18.5 9l-4.6 1.9L12 15.5l-1.9-4.6L5.5 9l4.6-1.4z"/><path d="M19 15l.9 2.1 2.1.9-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
  cx: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
  cfg: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  bad: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  warn: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  info: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  ok: '<path d="M20 6L9 17l-5-5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  ia: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
  som: '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  mudo: '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/>',
  pausa: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  ant: '<path d="M15 18l-6-6 6-6"/>',
  prox: '<path d="M9 18l6-6-6-6"/>',
  ask: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
};
const svg = (k, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;

// ---------------- estilo (só desta tela) ----------------
const CSS = `
.ig-hero{display:grid;grid-template-columns:minmax(0,1fr);border:1px solid var(--line);border-radius:var(--r);background:var(--p1);overflow:hidden;margin-bottom:18px}
.ig-net{position:relative;height:380px;border-bottom:1px solid var(--line);background:radial-gradient(ellipse 34% 62% at 50% 50%,rgba(255,214,10,.08),transparent 72%)}
.ig-net.cp{height:auto;aspect-ratio:560/300}
.ig-net svg{position:absolute;inset:0;width:100%;height:100%}
.ig-lane{fill:none;stroke:rgba(255,214,10,.32);stroke-width:1.1}
.ig-lane.in{stroke:rgba(56,189,248,.3)}
.ig-pad{fill:var(--p1);stroke:rgba(255,214,10,.6);stroke-width:1.2}.ig-pad.in{stroke:rgba(56,189,248,.6)}
.ig-dec{fill:none;stroke:rgba(255,214,10,.14);stroke-width:1}
.ig-dec-p{fill:none;stroke:rgba(255,214,10,.3);stroke-width:1}
.ig-dec-d{fill:rgba(255,214,10,.55)}
.ig-beam{fill:none;stroke:#ffe866;stroke-width:2.6;stroke-linecap:round;stroke-dasharray:22 300;stroke-dashoffset:22;opacity:0;animation:igBeam 4.4s cubic-bezier(.35,0,.55,1) infinite}
.ig-beam.fio{stroke:#fffbe0;stroke-width:1.2;stroke-dasharray:6 300}
.ig-beam.in{stroke:#38bdf8}.ig-beam.in.fio{stroke:#e0f6ff}
.ig-dq{display:block;padding:10px 14px;border-radius:12px;border:1px solid var(--line);background:var(--p1);font-size:13.5px;margin:0 0 18px;color:var(--mu)}
.ig-dq summary svg{vertical-align:-3px;margin-right:8px;color:var(--warnt)}
.ig-dq summary{cursor:pointer;list-style:none;color:var(--ink)}.ig-dq summary::-webkit-details-marker{display:none}
.ig-dq summary span{color:var(--yt);font-weight:600;margin-left:6px;white-space:nowrap}
.ig-dq p{margin:8px 0 0 24px}
.ig-dh{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin:6px 0 10px}.ig-dh h2{font-size:19px;margin:0}
.ig-dc{border:1px solid var(--line);border-radius:14px;background:var(--p1);margin-bottom:12px;overflow:hidden}
.ig-dc-h{display:grid;grid-template-columns:5px minmax(0,1fr) auto;gap:14px;align-items:center;padding:14px 16px 14px 0}
.ig-dc-h>i{align-self:stretch;border-radius:0 4px 4px 0;background:var(--blue)}
.ig-dc-h>i.bad{background:var(--bad)}.ig-dc-h>i.warn{background:var(--warn)}.ig-dc-h>i.ok{background:var(--ok)}
.ig-dc-h h3{margin:0;font-size:16.5px;line-height:1.3}
.ig-dc-h p{margin:3px 0 0;color:var(--mu);font-size:13.5px}
.ig-dc-n{font-size:24px;font-weight:800;letter-spacing:-.02em;text-align:right;white-space:nowrap;line-height:1.1}
.ig-dc-n small{display:block;font-size:12px;font-weight:500;color:var(--mu);letter-spacing:0}
.ig-dc-r{border-top:1px solid var(--line)}
.ig-dr{display:flex;gap:12px;align-items:center;padding:9px 16px;border-bottom:1px solid var(--line);font-size:14px}
.ig-dr:last-child{border-bottom:0}
.ig-dr>span:first-child{flex:1;min-width:0}
.ig-dr small{display:block;color:var(--mu);font-size:12.5px;margin-top:1px}
.ig-dr .q{color:var(--mu);white-space:nowrap;font-size:13px}.ig-dr .q b{color:var(--ink)}
.ig-dr .ig-st{margin-right:4px;vertical-align:-2px}
.ig-dc-a{display:flex;gap:8px;flex-wrap:wrap;padding:11px 16px;border-top:1px solid var(--line);background:var(--p2)}
.ig-acomp{display:flex;gap:6px 16px;align-items:center;flex-wrap:wrap;margin:4px 0 20px;font-size:13.5px}
.ig-acomp .lnk{font-size:13.5px}
.ig-ok{display:inline-flex;gap:6px;align-items:center;color:var(--okt)}
.ig-det{scroll-margin-top:16px;border-top:1px solid var(--line);padding-top:16px}
.ig-det-h{display:flex;align-items:center;gap:10px;margin-bottom:4px}.ig-det-h h2{font-size:18px;margin:0}
.ig-now-b{margin-top:10px}
.ig-chips-ia{margin-top:-8px}.ig-chips-ia>span{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:700;color:var(--yt);margin-right:2px}
.ig-chips-ia button{border-color:rgba(255,214,10,.35)!important;color:var(--yt)!important}
#igIAx:not(:empty){margin:0 0 18px}
@media(max-width:600px){.ig-dc-h{grid-template-columns:5px minmax(0,1fr)}.ig-dc-n{grid-column:2;text-align:left}.ig-dr{flex-wrap:wrap}}
.ig-cmdlink{margin:-2px 0 18px}.ig-cmdlink .lnk{font-size:inherit}
.ig-op{margin-top:-4px}
html[data-tema=claro] .ig-beam{stroke:#b88600}html[data-tema=claro] .ig-beam.fio{stroke:#8a6500}html[data-tema=claro] .ig-beam.in{stroke:#0369a1}html[data-tema=claro] .ig-beam.in.fio{stroke:#075985}
html[data-tema=claro] .ig-lane{stroke:rgba(138,101,0,.35)}html[data-tema=claro] .ig-lane.in{stroke:rgba(3,105,161,.3)}html[data-tema=claro] .ig-dec{stroke:rgba(138,101,0,.18)}
@keyframes igBeam{0%{stroke-dashoffset:22;opacity:0}3%{opacity:1}28%{opacity:1}31%{stroke-dashoffset:-100;opacity:0}100%{stroke-dashoffset:-100;opacity:0}}
.ig-node rect{fill:var(--p2);stroke:var(--line);animation:igHit 4.4s ease-out infinite}
@keyframes igHit{0%,26%{stroke:var(--line)}31%{stroke:rgba(255,214,10,.9);filter:drop-shadow(0 0 6px rgba(255,214,10,.45))}50%,100%{stroke:var(--line);filter:none}}
.ig-node text{fill:var(--ink);font:600 13px Inter,sans-serif}
.ig-node .ig-sub{fill:var(--mu);font:500 11.5px Inter,sans-serif}
.ig-node .ig-ic{color:var(--yt)}
.ig-node .ig-led{fill:var(--ok);animation:igLed 1.8s ease-in-out infinite}
.ig-node.ia{cursor:pointer}.ig-node.ia:hover rect,.ig-node.ia:focus-visible rect{stroke:var(--yt)}.ig-node.ia:focus{outline:none}.ig-node.pend .ig-led{fill:var(--yt)}
.ig-esf{fill:url(#igEsfG);stroke:rgba(255,214,10,.4);stroke-width:1.2}
.ig-halo{fill:none;stroke:rgba(255,214,10,.3);stroke-width:1}
.ig-ring{fill:none;stroke:rgba(255,214,10,.4);stroke-width:1}
.ig-ring.r1{stroke-width:5;stroke-dasharray:1.2 3.8;stroke:rgba(255,214,10,.3);animation:igRot 50s linear infinite}
.ig-ring.r2{stroke-width:2;stroke-dasharray:70 18 12 18;animation:igRot 26s linear infinite reverse}
.ig-ring.r3{stroke:rgba(56,189,248,.35);stroke-dasharray:1 5;animation:igRot 40s linear infinite}
.ig-ring.r4{stroke-width:7;stroke:rgba(255,214,10,.13);stroke-dasharray:34 120;animation:igRot 18s linear infinite}
.ig-syn-l{stroke:rgba(255,214,10,.24);stroke-width:.8}
.ig-neu{fill:var(--yt);animation:igSyn 1.8s ease-in-out infinite}
.ig-fire{fill:#fff7c2}
.ig-core{animation:igCore 2.2s ease-in-out infinite}
.ig-clu{animation:igRot 70s linear infinite}
html[data-tema=claro] .ig-halo,html[data-tema=claro] .ig-ring,html[data-tema=claro] .ig-esf{stroke:rgba(138,101,0,.35)}html[data-tema=claro] .ig-syn-l{stroke:rgba(138,101,0,.28)}html[data-tema=claro] .ig-fire{fill:#8a6500}
@keyframes igSyn{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes igLed{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes igRot{to{transform:rotate(360deg)}}
@keyframes igCore{0%,100%{transform:scale(.86);opacity:.6}50%{transform:scale(1.12);opacity:1}}
.ig-feed{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);column-gap:28px;align-content:start;padding:18px 22px;min-width:0}
.ig-feed>.ig-feed-h,.ig-feed>.ig-stat,.ig-feed>.ig-pens{grid-column:1/-1}
.ig-feed>.ig-hist{margin-top:0}
.ig-feed-h{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.ig-feed-h b{font:700 13px Inter,sans-serif;text-transform:uppercase;letter-spacing:.06em;color:var(--mu)}
.ig-live{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--okt);font-weight:600}.ig-live i{width:7px;height:7px;border-radius:50%;background:var(--ok);animation:igLed 1.4s infinite}
.ig-feed-h .sp{flex:1}
.ig-now{min-height:96px;padding:14px 16px;border-radius:14px;background:var(--p2);border:1px solid var(--line);cursor:pointer;transition:border-color .15s}
.ig-now:hover{border-color:var(--hl)}
.ig-now .ig-k{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em}
.ig-now .ig-k.bad{color:var(--badt)}.ig-now .ig-k.warn{color:var(--warnt)}.ig-now .ig-k.info{color:var(--newt)}
.ig-now h3{font:700 16.5px/1.35 Manrope,Inter,sans-serif;margin-top:6px}
.ig-now p{color:var(--mu);font-size:13.5px;margin-top:4px}
.ig-car{display:inline-block;width:2px;height:1em;background:var(--yt);vertical-align:-2px;margin-left:2px;animation:igLed .9s steps(1) infinite}
.ig-pens{color:var(--mu);font-size:13.5px;display:flex;align-items:center;gap:8px;min-height:24px}
.ig-pens i{width:5px;height:5px;border-radius:50%;background:var(--mu);display:inline-block;animation:igSyn 1s infinite}.ig-pens i:nth-child(2){animation-delay:.2s}.ig-pens i:nth-child(3){animation-delay:.4s}
.ig-hist{margin-top:12px;display:grid;gap:2px}
.ig-hist button{display:flex;gap:10px;align-items:center;text-align:left;padding:8px 2px;border-top:1px solid var(--line);font-size:13px;color:var(--mu);min-width:0}
.ig-hist button:first-child{border-top:0}
.ig-hist button:hover{color:var(--ink)}
.ig-hist button span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.ig-hist .ig-b{flex:none;width:8px;height:8px;border-radius:3px}
.ig-b.bad{background:var(--bad)}.ig-b.warn{background:var(--warn)}.ig-b.info{background:var(--blue)}
.ig-stat{margin-top:12px;padding-top:12px;font-size:12px;color:var(--mu2);border-top:1px dashed var(--line)}
.ig-kpi{margin-bottom:18px}
.ig-kpi .kpi{min-height:104px;display:flex;flex-direction:column}
.ig-kpi .kpi small{margin-top:auto;padding-top:6px}
.ig-cols{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.ig-tab{margin:22px 0 14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.ig-tab .sp{flex:1}
.ig-tbl td{vertical-align:middle}
.ig-tbl .n{text-align:right;white-space:nowrap}
.ig-tbl tr.ig-x td:first-child{box-shadow:inset 3px 0 var(--bad)}
.ig-tbl tr.ig-w td:first-child{box-shadow:inset 3px 0 var(--warn)}
.ig-pn{display:flex;align-items:center;gap:8px;min-width:0}.ig-pn b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ig-st{color:var(--yt);flex:none;display:inline-flex}
.ig-st.off{color:var(--mu3)}
.ig-st button{display:inline-flex;color:inherit}
.ig-why{font-size:12px;color:var(--mu)}
.ig-novo{color:var(--okt,#16a34a);font-weight:700}
.ig-sv{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:var(--mu);white-space:nowrap}.ig-sv input{width:58px;text-align:right}.ig-orc{color:var(--warnt);font-weight:600}
.ig-envl{display:grid;gap:6px;max-height:300px;overflow:auto}
.ig-envi{display:grid;grid-template-columns:20px 1fr auto;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;cursor:pointer}
.ig-envi.off{opacity:.5;cursor:default}.ig-envi small{color:var(--mu);font-size:12.5px;white-space:nowrap}.ig-envi input{margin:0}
.ig-envj{display:grid;gap:6px;margin-top:14px;padding:12px;border-radius:10px;background:var(--p2,rgba(127,127,127,.08));font-size:13.5px}
.ig-envj>div{display:grid;grid-template-columns:1fr auto auto;gap:10px;align-items:center}.ig-envj small{color:var(--mu)}
.ig-frase{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:14px;margin-bottom:14px;background:color-mix(in srgb,var(--y) 8%,var(--p1));border:1px solid color-mix(in srgb,var(--y) 35%,var(--line))}
.ig-frase p{font-size:15px;line-height:1.5;max-width:90ch}.ig-fi{color:var(--yt,var(--y));flex:none;margin-top:1px}
.ig-grp{display:flex;align-items:center;gap:10px 16px;flex-wrap:wrap;margin:6px 0 10px}.ig-grp h3{font-size:16px}.ig-grpi{flex:1 1 300px;min-width:0}.ig-grpb{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end}.ig-grpb b{margin:0 4px}
.ig-pill.ok{background:color-mix(in srgb,var(--ok,#22c55e) 14%,transparent);color:var(--okt)}
.ig-pill{display:inline-flex;align-items:center;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:600;background:var(--p3);color:var(--mu);white-space:nowrap}
.ig-pill.w{background:color-mix(in srgb,var(--warn,#f59e0b) 16%,transparent);color:var(--warnt)}.ig-pill.b{background:color-mix(in srgb,var(--bad,#ef4444) 14%,transparent);color:var(--badt)}
.ig-lista{border:1px solid var(--line);border-radius:14px;background:var(--p1);padding:12px 16px;margin-bottom:12px}.ig-lista .ig-grp{margin:0 0 8px}
.ig-pre{white-space:pre-wrap;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--p2);border:1px solid var(--line);border-radius:10px;padding:12px;margin:0;max-height:260px;overflow:auto}
.ig-act{width:44px;padding-left:4px!important;padding-right:10px!important}.ig-tira{width:30px;height:30px;border-radius:8px;display:inline-grid;place-items:center;color:var(--mu)}.ig-tira:hover{background:var(--p2);color:var(--badt)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.ig-tirados{display:flex;gap:8px;align-items:center;padding:9px 14px;border-radius:10px;background:var(--p2);border:1px dashed var(--line);font-size:13px;color:var(--mu);margin-bottom:12px}
.ig-opts{display:grid;gap:10px}.ig-opt{display:grid;gap:3px;text-align:left;padding:14px 16px;border-radius:12px;border:1px solid var(--line);background:var(--p2)}.ig-opt:hover{border-color:var(--y)}.ig-opt b{font-size:15px}.ig-opt span{font-size:13px;color:var(--mu)}
.ig-emb{display:flex;align-items:center;gap:6px;flex-wrap:nowrap}.ig-emb select{min-height:32px;height:32px;padding:0 26px 0 8px;font-size:13px;width:104px}.ig-emb input.inp-s{width:64px;min-width:0;text-align:right;height:32px;flex:none}
.ig-sug{display:inline-flex;margin-top:5px;padding:2px 9px;border-radius:99px;border:1px dashed color-mix(in srgb,var(--y) 60%,transparent);background:color-mix(in srgb,var(--y) 8%,transparent);color:var(--yt);font-size:11.5px;font-weight:600;white-space:nowrap}.ig-sug:hover{background:color-mix(in srgb,var(--y) 16%,transparent)}
.ig-ial{display:grid;gap:8px;max-height:52vh;overflow:auto;padding-right:4px}
.ig-iar{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--p2)}
.ig-iar input{width:18px;height:18px;accent-color:var(--y)}.ig-iar b{font-size:14px}.ig-iar p{font-size:12.5px;color:var(--mu);margin-top:2px}.ig-iar p em{font-style:normal;color:var(--ink);font-weight:600}.ig-iar select{min-height:34px;width:150px}
input.inp-s.ig-min{width:64px;min-width:0;text-align:right;height:32px}
@media(max-width:640px){.ig-iar{grid-template-columns:22px minmax(0,1fr)}.ig-iar select{grid-column:2;width:100%}}
.ig-totl{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border:1px solid var(--line);border-radius:12px;background:var(--p1);font-weight:600}.ig-totl b{font-size:17px}
.ig-tag{display:inline-block;font-size:11px;font-weight:700;padding:1px 7px;border-radius:6px;background:var(--p3);color:var(--mu);margin-left:6px;vertical-align:1px}
.ig-tag.a{background:rgba(255,214,10,.14);color:var(--yt)}
.ig-aviso{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:14px;border:1px solid rgba(245,158,11,.3);background:rgba(245,158,11,.07);font-size:13.5px;margin-bottom:16px}
.ig-aviso svg{color:var(--warnt);flex:none;margin-top:1px}
.ig-cfg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.ig-tot td{font-weight:700;background:var(--p2)}
.ig-ask{display:flex;gap:10px;align-items:center;padding:10px 10px 10px 16px;border:1px solid var(--line);border-radius:14px;background:var(--p1);margin-bottom:10px;transition:border-color .15s}
.ig-ask:focus-within{border-color:var(--y)}
.ig-ask svg{color:var(--yt);flex:none}
.ig-ask input{flex:1;min-width:0;border:0!important;background:transparent!important;font-size:15px;padding:8px 0!important;box-shadow:none!important;outline:0}
.ig-chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}
.ig-chips button{font-size:12.5px;padding:6px 11px;border-radius:999px;border:1px solid var(--line);background:var(--p2);color:var(--mu)}
.ig-chips button:hover{color:var(--ink);border-color:var(--hl)}
.ig-resp{border:1px solid var(--line);border-left:3px solid var(--y);border-radius:14px;background:var(--p1);padding:14px 18px;margin:-6px 0 18px}
.ig-resp header{display:flex;gap:10px;align-items:center;margin-bottom:6px}.ig-resp header b{font:700 16px Manrope,Inter,sans-serif}.ig-resp header .sp{flex:1}
.ig-resp dl{display:grid;grid-template-columns:minmax(0,1fr) auto;margin:0}
.ig-resp dt,.ig-resp dd{padding:7px 0;border-top:1px solid var(--line);font-size:13.5px;margin:0}
.ig-resp dt:first-of-type,.ig-resp dt:first-of-type+dd{border-top:0}
.ig-resp dd{text-align:right;font-variant-numeric:tabular-nums;font-weight:600;padding-left:16px}
.ig-resp dd.bad{color:var(--badt)}.ig-resp dd.warn{color:var(--warnt)}.ig-resp dt.tot,.ig-resp dd.tot{font-weight:800}
.ig-resp p{color:var(--mu);font-size:12.5px;margin-top:8px}
.ig-vds{display:grid;gap:10px;margin-top:4px}
.ig-vd{border:1px solid var(--line);border-radius:12px;background:var(--p2);padding:10px 14px}
.ig-vd-h{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:baseline;padding-bottom:7px;margin-bottom:4px;border-bottom:1px solid var(--line);font-size:13.5px}
.ig-vd-h span{color:var(--mu)}.ig-vd-h em{font-style:normal;color:var(--warnt)}.ig-vd-h b{font-variant-numeric:tabular-nums}
.ig-vd-i{display:grid;grid-template-columns:30px minmax(0,1fr) auto 76px;gap:10px;align-items:baseline;font-size:13.5px;padding:3px 0}
.ig-vd-i>span:first-child{font-weight:700;color:var(--mu);text-align:right}.ig-vd-i>span:nth-child(3){font-size:12px;white-space:nowrap}.ig-vd-i>span:last-child{text-align:right;font-weight:600;white-space:nowrap}
.ig-cmd-h{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.ig-cmd-h h2{font-size:17px}
.ig-prog{display:flex;align-items:center;gap:10px;font-size:12.5px;color:var(--mu);font-weight:600}
.ig-prog i{display:block;width:120px;height:6px;border-radius:99px;background:var(--p3);overflow:hidden}.ig-prog i b{display:block;height:100%;background:var(--ok);border-radius:99px;transition:width .3s}
.ig-areas{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 4px}
.ig-areas button{font-size:12.5px;padding:5px 10px;border-radius:8px;border:1px solid var(--line);color:var(--mu)}
.ig-areas button.on{background:var(--p3);color:var(--ink);border-color:var(--hl)}
.ig-areas button span{margin-left:5px;opacity:.7}
.ig-t{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:12px;align-items:start;padding:13px 0;border-top:1px solid var(--line)}
.ig-t:first-child{border-top:0}
.ig-ck{width:24px;height:24px;border-radius:50%;border:2px solid var(--line);display:grid;place-items:center;color:transparent;margin-top:1px;transition:all .15s}
.ig-ck:hover{border-color:var(--ok)}
.ig-t.bad .ig-ck{border-color:rgba(239,68,68,.55)}.ig-t.warn .ig-ck{border-color:rgba(245,158,11,.55)}
.ig-t.feito .ig-ck{background:var(--ok);border-color:var(--ok);color:#06200f}
.ig-t.feito .ig-tt b{text-decoration:line-through;color:var(--mu)}.ig-t.feito .ig-tt p{opacity:.6}
.ig-tt b{display:block;font-weight:600;font-size:14.5px}
.ig-tt p{color:var(--mu);font-size:13px;margin-top:2px}
.ig-tt .ig-meta{display:flex;gap:8px;align-items:center;margin-top:6px;font-size:11.5px;color:var(--mu2);flex-wrap:wrap}
.ig-tt .ig-meta em{font-style:normal;font-weight:700;letter-spacing:.03em;text-transform:uppercase;padding:2px 7px;border-radius:6px;background:var(--p2);color:var(--mu)}
.ig-t.bad .ig-meta em.n{background:rgba(239,68,68,.13);color:var(--badt)}.ig-t.warn .ig-meta em.n{background:rgba(245,158,11,.13);color:var(--warnt)}.ig-t.info .ig-meta em.n{background:rgba(56,189,248,.12);color:var(--newt)}
.ig-feitos{margin-top:4px;border-top:1px dashed var(--line);padding-top:6px}
.ig-feitos summary{cursor:pointer;font-size:12.5px;color:var(--mu);padding:8px 0;list-style:none}.ig-feitos summary::-webkit-details-marker{display:none}
.ig-meta-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}
.ig-mc{border:1px solid var(--line);border-radius:14px;background:var(--p1);padding:14px 16px}
.ig-mc header{display:flex;align-items:center;gap:8px}.ig-mc header b{font-weight:700;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ig-mc .v{font:800 24px Manrope,Inter,sans-serif;margin-top:8px;font-variant-numeric:tabular-nums}
.ig-mc .v small{display:block;font:600 12.5px Inter,sans-serif;color:var(--mu);margin-top:2px}
.ig-bar{position:relative;height:8px;border-radius:99px;background:var(--p3);margin:10px 0 8px;overflow:visible}
.ig-bar b{display:block;height:100%;border-radius:99px;background:var(--ok)}.ig-bar.warn b{background:var(--warn)}.ig-bar.bad b{background:var(--bad)}.ig-bar.sem b{background:var(--mu3)}
.ig-bar i{position:absolute;top:-4px;width:2px;height:16px;background:var(--ink);border-radius:2px;opacity:.7}
.ig-mc p{font-size:12.5px;color:var(--mu)}
.ig-mc .lin{display:flex;justify-content:space-between;font-size:12.5px;color:var(--mu);margin-top:4px}.ig-mc .lin b{color:var(--ink);font-weight:600;font-variant-numeric:tabular-nums}
.ig-cx{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600}.ig-cx i{width:8px;height:8px;border-radius:50%;background:var(--ok)}
.ig-cx.oscila i,.ig-cx.velho i{background:var(--warn)}.ig-cx.off i{background:var(--bad)}
@media(max-width:900px){.ig-cmd-h .sp{display:none}.ig-cmd-h .ig-prog{width:100%}.ig-t{grid-template-columns:28px minmax(0,1fr)}.ig-t>.btn{grid-column:2;justify-self:start}.ig-prog i{width:80px}}
.ig-ib{flex:none;width:36px;height:36px;border-radius:10px;display:grid;place-items:center;color:var(--mu);border:1px solid transparent}
.ig-ib:hover{color:var(--ink);background:var(--p2);border-color:var(--line)}
.ig-ib:disabled{opacity:.35;cursor:not-allowed}
.ig-ib.sm{width:30px;height:30px;border-radius:8px}
.ig-ask .ig-ib svg{color:inherit}
.ig-ib[aria-pressed=true]{color:var(--yt)}
#igMic.vivo{color:#111;background:var(--y);border-color:var(--y)}
#igMic.on{animation:igMicP 1.2s ease-in-out infinite}
@keyframes igMicP{0%,100%{box-shadow:0 0 0 0 rgba(255,214,10,.55)}50%{box-shadow:0 0 0 8px rgba(255,214,10,0)}}
.ig-conv{display:grid;gap:14px;margin:-6px 0 18px}
.ig-par{display:grid;gap:8px}
.ig-par.velho{opacity:.72}.ig-par.velho:hover{opacity:1}
.ig-par.nova .ig-resp{animation:igIn .3s ease-out}
@keyframes igIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.ig-eu{justify-self:end;max-width:80%;display:flex;gap:10px;align-items:baseline;background:var(--p3);border-radius:14px 14px 4px 14px;padding:9px 14px;font-size:14px}
.ig-eu small{color:var(--mu2);font-size:11px;flex:none}
.ig-par .ig-resp{margin:0}
.ig-resp ul.ig-an{list-style:none;margin:2px 0 10px;padding:0;display:grid;gap:6px}
.ig-resp ul.ig-an li{position:relative;padding-left:16px;font-size:13.5px;line-height:1.45}
.ig-resp ul.ig-an li::before{content:'';position:absolute;left:2px;top:.62em;width:6px;height:6px;border-radius:50%;background:var(--y)}
.ig-resp .ig-ctx{font-size:11px;font-weight:600;color:var(--mu2);text-transform:uppercase;letter-spacing:.04em;margin-bottom:2px}
.ig-iae{position:relative}.ig-iae-d{position:absolute;top:5px;right:5px;width:7px;height:7px;border-radius:50%;background:var(--ok)}
.ig-ia-b{height:36px;min-width:40px;padding:0 10px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--mu);font:800 12px Manrope,Inter,sans-serif;letter-spacing:.06em;cursor:pointer}
.ig-ia-b.on{border-color:var(--y);color:var(--yt);background:rgba(255,214,10,.08)}
.ig-ia-r{margin:2px 0 10px;font-size:14px;line-height:1.55}.ig-ia-r p{color:var(--ink);font-size:14px;margin:0 0 6px}
.ig-ia-r ul{margin:4px 0 0;padding:0;list-style:none;display:grid;gap:5px}.ig-ia-r li{position:relative;padding-left:16px}
.ig-ia-r li::before{content:'';position:absolute;left:2px;top:.62em;width:6px;height:6px;border-radius:50%;background:var(--blue)}
.ig-ia-pend{display:flex;gap:5px;align-items:center;color:var(--mu);font-size:13px;margin:4px 0 10px}.ig-ia-pend span{margin-left:6px}
.ig-ia-pend i{width:6px;height:6px;border-radius:50%;background:var(--y);animation:igPont 1s ease-in-out infinite}.ig-ia-pend i:nth-child(2){animation-delay:.15s}.ig-ia-pend i:nth-child(3){animation-delay:.3s}
@keyframes igPont{0%,100%{opacity:.25;transform:translateY(0)}50%{opacity:1;transform:translateY(-3px)}}
.ig-ia-err{color:var(--warnt)!important;font-size:12.5px!important;margin:0 0 8px!important}
.ig-mot{margin-top:6px}.ig-mot summary{cursor:pointer;color:var(--mu);font-size:12.5px;font-weight:600;padding:4px 0}
.ig-seg{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.ig-seg button{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:999px;padding:5px 12px;font:500 12.5px Inter,sans-serif;cursor:pointer}
.ig-seg button:hover{border-color:var(--y);color:var(--yt)}
.ig-conv-f{display:flex;justify-content:flex-end}
.ig-fctl{display:flex;gap:2px;margin-left:6px}
.ig-feed.pausado .ig-live{color:var(--mu)}.ig-feed.pausado .ig-live i{background:var(--mu3);animation:none}
/* O topo animado é a identidade da tela: continua animado mesmo com "efeitos de animação" desligados no Windows. */
@media(max-width:900px){.ig-feed{grid-template-columns:minmax(0,1fr)}.ig-feed>.ig-hist{margin-top:12px}}
@media(max-width:900px){.ig-kpi{grid-template-columns:repeat(2,minmax(0,1fr))}.ig-cfg{grid-template-columns:1fr}.ig-hm{display:none}}
`;
function estilo() { if (document.getElementById('igcss')) return; const s = document.createElement('style'); s.id = 'igcss'; s.textContent = CSS; document.head.appendChild(s); }

// ---------------- o cérebro (SVG) ----------------
// Esfera de neurônios no centro, ligada a 5 cartões com números reais. Cada ligação tem duas vias:
// a amarela leva (o núcleo manda), a azul traz (o cartão devolve dados). Tela estreita usa o modo compacto.
function rede(st, cp) {
  const f = v => v.toFixed(1);
  const W = cp ? 560 : 1000, H = cp ? 300 : 380, cx = W / 2, cy = H / 2, R = cp ? 46 : 104, RR = R + (cp ? 30 : 40);
  const cw = cp ? 162 : 196, ch = cp ? 46 : 52;
  const nos = cp ? [
    { k: 'loja', t: 'Lojas', x: 90, y: 64 }, { k: 'cd', t: 'CD', x: 90, y: 236 }, { k: 'fin', t: 'Financeiro', x: 280, y: 28 },
    { k: 'sefaz', t: 'SEFAZ', x: 470, y: 64 }, { k: 'forn', t: 'Fornecedores', x: 470, y: 236 },
  ] : [
    { k: 'loja', t: 'Lojas', x: 122, y: 72 }, { k: 'cd', t: 'CD', x: 122, y: 308 }, { k: 'fin', t: 'Financeiro', x: 122, y: 190 },
    { k: 'sefaz', t: 'SEFAZ', x: 878, y: 112 }, { k: 'forn', t: 'Fornecedores', x: 878, y: 268 },
  ];
  // IA externa conectada: entra um 6º cartão, "Agente de IA" (embaixo no modo compacto; no meio da direita no largo)
  if (st.ia) {
    if (cp) nos.push({ k: 'ia', t: 'Agente de IA', x: 280, y: 272 });
    else { nos.find(n => n.k === 'sefaz').y = 72; nos.find(n => n.k === 'forn').y = 308; nos.push({ k: 'ia', t: 'Agente de IA', x: 878, y: 190 }); }
  }
  nos.forEach(n => { n.s = st[{ loja: 'lojas', cd: 'cd', fin: 'fin', sefaz: 'sefaz', forn: 'forn', ia: 'ia' }[n.k]]; });
  const naBorda = (y, lado) => cx + lado * Math.sqrt(Math.max(RR * RR - (y - cy) ** 2, 0));
  // trilha de circuito: sai da borda, anda reto, dobra a 45° e segue reto até o cartão
  const trilha = (yAlvo, xFim, lado, off) => {
    const y0 = cy + (yAlvo - cy) * 0.5 + off, x0 = naBorda(y0, lado), xa = x0 + lado * 26, dy = yAlvo + off - y0;
    return [[x0, y0], [xa, y0], [xa + lado * Math.abs(dy), yAlvo + off], [xFim, yAlvo + off]];
  };
  const curva = (n, off) => {
    const ang = Math.atan2(n.y - cy, n.x - cx), bx = cx + Math.cos(ang) * RR + off, by = cy + Math.sin(ang) * RR;
    const ex = n.x + off, ey = n.y + (n.y < cy ? ch / 2 : -ch / 2) * (n.x === cx ? 1 : 0);
    return { c: true, p: [[bx, by], [n.x === cx ? bx : (bx + ex) / 2, n.x === cx ? (by + ey) / 2 : by], [n.x === cx ? ex : (bx + ex) / 2, n.x === cx ? (by + ey) / 2 : ey], [ex, ey]] };
  };
  const dPts = (o, rev) => { const p = rev ? [...o.p].reverse() : o.p; return o.c ? `M${f(p[0][0])} ${f(p[0][1])}C${p.slice(1).map(q => f(q[0]) + ' ' + f(q[1])).join(' ')}` : 'M' + p.map(q => f(q[0]) + ' ' + f(q[1])).join('L'); };
  const vias = n => {
    const lado = n.x < cx ? -1 : n.x > cx ? 1 : 0, borda = n.x - lado * cw / 2;
    if (cp) return [curva(n, -3), curva(n, 3)];
    return [{ p: trilha(n.y, borda, lado, -4) }, { p: trilha(n.y, borda, lado, 4) }];
  };
  // envios no ritmo do núcleo (batidas alternadas); o retorno vem entre uma batida e outra
  const atraso = i => (1.1 + (i % 2) * 2.2).toFixed(2) + 's', volta = i => (2.4 + (i % 2) * 2.2).toFixed(2) + 's';
  const feixe = (d, cls, dl) => `<path class="ig-beam${cls}" d="${d}" pathLength="100" filter="url(#igGlow)" style="animation-delay:${dl}"/><path class="ig-beam fio${cls}" d="${d}" pathLength="100" style="animation-delay:${dl}"/>`;
  const linhas = nos.map((n, i) => {
    const [vo, vi] = vias(n), dO = dPts(vo), dI = dPts(vi, true), fo = vo.p[3], fi = vi.p[3];
    return `<path class="ig-lane" d="${dO}"/><path class="ig-lane in" d="${dI}"/>
      <circle class="ig-pad" cx="${f(vo.p[0][0])}" cy="${f(vo.p[0][1])}" r="2.2"/><circle class="ig-pad in" cx="${f(vi.p[0][0])}" cy="${f(vi.p[0][1])}" r="2.2"/>
      <circle class="ig-pad" cx="${f(fo[0])}" cy="${f(fo[1])}" r="2.2"/><circle class="ig-pad in" cx="${f(fi[0])}" cy="${f(fi[1])}" r="2.2"/>
      ${feixe(dO, '', atraso(i))}${feixe(dI, ' in', volta(i))}`;
  }).join('');
  // trilhas decorativas entre os cartões, como numa placa de circuito
  const dec = cp ? '' : (st.ia ? [[-1, 131], [-1, 249], [1, 131], [1, 249]] : [[-1, 131], [-1, 249], [1, 34], [1, 190], [1, 346]]).map(([lado, y], k) => {
    const pts = trilha(y, lado < 0 ? 26 : W - 26, lado, 0), d = 'M' + pts.map(q => f(q[0]) + ' ' + f(q[1])).join('L'), e = pts[3];
    const tr = [0, 1, 2, 3].map(j => `<rect x="${f(e[0] - lado * (18 + j * 7) - 1.5)}" y="${f(e[1] - 1)}" width="3" height="2" class="ig-dec-d" opacity="${(0.25 + j * 0.15).toFixed(2)}"/>`).join('');
    return `<path class="ig-dec" d="${d}"/><circle class="ig-dec-p" cx="${f(e[0])}" cy="${f(e[1])}" r="3"/>${tr}
      <circle r="1.6" class="ig-dec-d"><animateMotion dur="${(3 + k * 0.6).toFixed(1)}s" repeatCount="indefinite" begin="-${(k * 0.9).toFixed(1)}s" path="${d}"/></circle>`;
  }).join('');
  const caixas = nos.map((n, i) => {
    const x = n.x - cw / 2, y = n.y - ch / 2, ty = (ch - 30) / 2;
    return `<g class="ig-node${n.k === 'ia' ? ' ia' + (st.iaOk ? '' : ' pend') : ''}" data-k="${n.k}"${n.k === 'ia' ? ' role="link" tabindex="0"' : ''}><rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="12" style="animation-delay:${atraso(i)}"/>
      <g class="ig-ic" transform="translate(${x + 12} ${y + ch / 2 - 9}) scale(.75)"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${IC[n.k]}</svg></g>
      <text x="${x + 40}" y="${y + ty + 12}">${n.t}</text><text class="ig-sub" x="${x + 40}" y="${y + ty + 27}">${n.s}</text>
      <circle class="ig-led" cx="${x + cw - 12}" cy="${y + 12}" r="3"/></g>`;
  }).join('');
  // esfera: neurônios espalhados (girassol), ligados aos vizinhos, cada um passeando num laço próprio
  const N = cp ? 24 : 48, P = [];
  for (let i = 0; i < N; i++) { const r = (R - (cp ? 6 : 10)) * Math.sqrt((i + 0.5) / N), a = i * 2.39996 + 0.4; P.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  const E = [], vis = new Set();
  P.forEach((p, i) => {
    P.map((q, j) => [j, Math.hypot(p[0] - q[0], p[1] - q[1])]).filter(x => x[0] !== i).sort((x, y) => x[1] - y[1]).slice(0, 3)
      .forEach(([j]) => { const k = i < j ? i + '-' + j : j + '-' + i; if (!vis.has(k)) { vis.add(k); E.push([i, j]); } });
  });
  const amp = cp ? 0.6 : 1;
  const mov = P.map((p, i) => {
    const r = (3 + (i % 4) * 1.4) * amp, fase = i * 1.7, dur = (3.4 + (i % 5) * 0.9).toFixed(1), xs = [], ys = [];
    for (let k = 0; k <= 8; k++) { const t = fase + k * Math.PI / 4; xs.push(f(p[0] + Math.cos(t) * r)); ys.push(f(p[1] + Math.sin(t * 2) * r * 0.7)); }
    return { x: xs.join(';'), y: ys.join(';'), dur };
  });
  const an = (at, v, d) => `<animate attributeName="${at}" values="${v}" dur="${d}s" repeatCount="indefinite"/>`;
  const sin = E.map(([i, j]) => `<line class="ig-syn-l" x1="${f(P[i][0])}" y1="${f(P[i][1])}" x2="${f(P[j][0])}" y2="${f(P[j][1])}">${an('x1', mov[i].x, mov[i].dur)}${an('y1', mov[i].y, mov[i].dur)}${an('x2', mov[j].x, mov[j].dur)}${an('y2', mov[j].y, mov[j].dur)}</line>`).join('');
  const fogo = E.filter((_, k) => k % 3 === 0).map(([i, j], k) => `<circle r="1.7" class="ig-fire"><animateMotion dur="${(0.9 + (k % 4) * 0.25).toFixed(2)}s" repeatCount="indefinite" begin="-${(k * 0.29).toFixed(2)}s" path="M${f(P[i][0])} ${f(P[i][1])}L${f(P[j][0])} ${f(P[j][1])}"/></circle>`).join('');
  const neu = P.map((p, i) => `<circle class="ig-neu" cx="${f(p[0])}" cy="${f(p[1])}" r="${(1.4 + (i % 3) * 0.55).toFixed(1)}" style="animation-delay:${((i * 0.41) % 1.8).toFixed(2)}s">${an('cx', mov[i].x, mov[i].dur)}${an('cy', mov[i].y, mov[i].dur)}</circle>`).join('');
  const org = `transform-origin:${cx}px ${cy}px`;
  const halo = [0, 1, 2].map(k => `<circle class="ig-halo" cx="${cx}" cy="${cy}" r="${R}"><animate attributeName="r" values="${R};${RR + 50}" dur="3s" begin="-${k}s" repeatCount="indefinite"/><animate attributeName="opacity" values=".9;0" dur="3s" begin="-${k}s" repeatCount="indefinite"/></circle>`).join('');
  const k = cp ? 0.55 : 1;
  const B = `<defs><radialGradient id="igCoreG"><stop offset="0" stop-color="#ffe866" stop-opacity=".7"/><stop offset=".4" stop-color="#ffd60a" stop-opacity=".25"/><stop offset="1" stop-color="#ffd60a" stop-opacity="0"/></radialGradient>
    <radialGradient id="igEsfG"><stop offset="0" stop-color="#ffd60a" stop-opacity=".12"/><stop offset=".8" stop-color="#ffd60a" stop-opacity=".04"/><stop offset="1" stop-color="#ffd60a" stop-opacity=".1"/></radialGradient>
    <filter id="igGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    <circle class="ig-ring r4" cx="${cx}" cy="${cy}" r="${f(R + 34 * k)}" style="${org}"/><circle class="ig-ring r3" cx="${cx}" cy="${cy}" r="${f(R + 26 * k)}" style="${org}"/>
    <circle class="ig-ring r2" cx="${cx}" cy="${cy}" r="${f(R + 17 * k)}" style="${org}"/><circle class="ig-ring r1" cx="${cx}" cy="${cy}" r="${f(R + 8 * k)}" style="${org}"/>
    <circle class="ig-esf" cx="${cx}" cy="${cy}" r="${R}"/>
    <circle class="ig-core" cx="${cx}" cy="${cy}" r="${f(R * 0.55)}" fill="url(#igCoreG)" style="${org}"/>
    <g filter="url(#igGlow)"><g class="ig-clu" style="${org}">${sin}${neu}${fogo}</g></g>`;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Núcleo da inteligência trocando dados com lojas, CD, financeiro, SEFAZ e fornecedores${st.ia ? ' e com o agente de IA' : ''}">
    ${halo}${dec}${linhas}${B}${caixas}</svg>`;
}
// cartão "Agente de IA" no núcleo: só aparece com ChatGPT ou Claude conectado em Inteligência › IA externa
function agenteIA() {
  const ia = G.intel?.ia;
  if (!ia?.ativo || !['anthropic', 'openai'].includes(ia.provedor)) return {};
  const nome = ia.provedor === 'openai' ? 'ChatGPT' : 'Claude';
  return { ia: ia.ok ? `${nome} conectado` : `${nome}: falta testar`, iaOk: !!ia.ok };
}
// desenha a rede no tamanho certo e redesenha só se a tela mudar de largo para estreito (ou o contrário)
function pintarRede(C, st) {
  const el = C.$('#igNet'); if (!el) return;
  G.st = st; const cp = el.clientWidth < 760; el.classList.toggle('cp', cp); G.cp = cp; el.innerHTML = rede(st, cp);
  const ia = el.querySelector('[data-k="ia"]');
  if (ia) { ia.onclick = () => C.ir('iae'); ia.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); C.ir('iae'); } }; }
  if (!G.rz) { G.rz = true; addEventListener('resize', () => { const e = document.getElementById('igNet'); if (!e || !G.st) return; if ((e.clientWidth < 760) !== G.cp) pintarRede(C, G.st); }); }
}

// ---------------- carga ----------------
async function carregar(C) {
  const { sb, S } = C;
  const [b, e, p] = await Promise.all([
    sb.rpc('inteligencia_base', { p_empresa: S.emp.id, p_teste: false, p_tz: fuso() }),
    sb.from('empresas').select('inteligencia,financeiro').eq('id', S.emp.id).maybeSingle(),
    (async () => { const out = []; for (let de = 0; ; de += 1000) { const r = await sb.from('produtos').select('id,fator_embalagem,unidade_compra').eq('empresa_id', S.emp.id).range(de, de + 999); if (r.error) return r; out.push(...r.data); if (r.data.length < 1000) return { data: out }; } })(),
  ]);
  if (b.error) throw b.error;
  const intel = e.data?.inteligencia || {};
  const fat = new Map((p.data || []).map(x => [x.id, x.fator_embalagem])), ucp = new Map((p.data || []).map(x => [x.id, x.unidade_compra]));
  // taxa média de cartão e Pix: as do Financeiro (ou o padrão), pesadas por um mix típico (Pix 40%, débito 30%, crédito 30%)
  const tx = { debito: 1.99, credito: 4.98, pix: 0.99, ...(e.data?.financeiro?.taxas || {}) };
  const taxaMedia = 0.4 * +tx.pix + 0.3 * +tx.debito + 0.3 * +tx.credito;
  G.taxasSalvas = !!e.data?.financeiro?.taxas;
  G.ag = lerAgenda(intel);
  // pedidos feitos na Logística: a nota de entrada do fornecedor dá baixa sozinha
  if (G.ag.pedidos.some(x => !x.recebido)) {
    const desde = G.ag.pedidos.reduce((m, x) => (x.feito < m ? x.feito : m), '9999');
    const [ns, fs] = await Promise.all([
      sb.from('notas_entrada').select('fornecedor_cnpj,numero,emissao,lancada_em').eq('empresa_id', S.emp.id).gte('criado_em', desde).limit(500),
      sb.from('fornecedores').select('id,cnpj').eq('empresa_id', S.emp.id),
    ]).catch(() => [{}, {}]);
    conciliarPedidos(G.ag, ns?.data || [], fs?.data || []);
  }
  G.base = b.data; G.intel = intel; G.cfg = { ...CFG_PADRAO, ...(intel.cfg || {}), essenciais: intel.essenciais || [], taxa_media: Math.round(taxaMedia * 100) / 100, agenda: G.ag };
  const cad = { locais: S.locais, produtos: S.produtos.map(x => ({ ...x, fator_embalagem: fat.get(x.id), unidade_compra: ucp.get(x.id) })), precos: S.precos, sacEstoque: intel.sac_estoque || null };
  G.A = analisar(G.base, cad, G.cfg);
  // contadores reais das conexões (Financeiro, SEFAZ, Fornecedores)
  const [nf, cp] = await Promise.all([
    sb.from('nfe_recebidas').select('id', { count: 'exact', head: true }).eq('empresa_id', S.emp.id),
    sb.from('contas_pagar').select('id', { count: 'exact', head: true }).eq('empresa_id', S.emp.id),
  ]).catch(() => [{}, {}]);
  G.cont = { notas: nf?.count ?? null, contas: cp?.count ?? null };
  G.X = await carregarOperacao(C, G.base.hoje);
  G.carregadoEm = Date.now();
}

// vendas por dia, caixas, ocorrências, contas e notas: o que o comando do dia precisa (cada parte falha sozinha sem travar a tela)
async function carregarOperacao(C, hoje) {
  const { sb, S } = C, e = S.emp.id;
  const desde = new Date(new Date(hoje + 'T12:00:00Z').getTime() - 41 * 864e5).toISOString().slice(0, 10);
  const pag = async (q) => { const out = []; for (let de = 0; de < 30000; de += 1000) { const r = await q().range(de, de + 999); if (r.error) return out; out.push(...r.data); if (r.data.length < 1000) break; } return out; };
  const seguro = p => Promise.resolve(p).catch(() => null);
  const [hist, pdv, disp, ev, cont, contas, notas, mov] = await Promise.all([
    seguro(pag(() => sb.from('vendas_historico').select('local_id,dia,valor').eq('empresa_id', e).gte('dia', desde).order('dia').order('local_id').order('produto_id'))),
    seguro(pag(() => sb.from('vendas').select('local_id,total,finalizada_em').eq('empresa_id', e).eq('status', 'paga').eq('teste', false).gte('finalizada_em', desde + 'T03:00:00Z').order('finalizada_em'))),
    seguro(sb.from('dispositivos').select('id,nome,local_id,ultimo_sinal').eq('empresa_id', e).eq('ativo', true).then(r => r.data || [])),
    seguro(pag(() => sb.from('eventos_seguranca').select('local_id,dispositivo_id,tipo,ocorrido_em').eq('empresa_id', e).gte('ocorrido_em', new Date(Date.now() - 31 * 864e5).toISOString()).order('ocorrido_em'))),
    seguro(sb.from('contingencias').select('id,local_id,inicio,fim').eq('empresa_id', e).is('fim', null).then(r => r.data || [])),
    seguro(import('./contas.js?v=2').then(m => m.avisosContas(C))),
    seguro(sb.from('nfe_recebidas').select('id', { count: 'exact', head: true }).eq('empresa_id', e).eq('status', 'xml').then(r => r.count || 0)),
    seguro(import('./movimentos.js?v=12').then(m => Promise.all([m.resumoMovimentos(C, 30), m.resumoMovimentos(C, 90)]))),
  ]);
  return { hoje, hist: hist || [], pdv: pdv || [], diario: montarDiario(hist, pdv), disp: disp || [], ev: ev || [], cont: cont || [], contas, notas: notas || 0, mov: mov?.[0] || null, mov90: mov?.[1] || null, taxasSalvas: G.taxasSalvas, base: G.base };
}

// ordens já feitas hoje (ficam em empresas.inteligencia.feitos, só os últimos 14 dias)
const feitosHoje = () => (G.intel?.feitos || {})[G.base?.hoje] || {};
async function marcarFeito(C, id, feito) {
  const dia = G.base.hoje, todos = { ...(G.intel.feitos || {}) }, h = { ...(todos[dia] || {}) };
  const quem = C.S.user?.user_metadata?.nome || (C.S.user?.email || '').split('@')[0] || '';
  if (feito) h[id] = { em: new Date().toISOString(), por: quem }; else delete h[id];
  todos[dia] = h;
  for (const d of Object.keys(todos)) if (d < diaDe(Date.now() - 14 * 864e5)) delete todos[d];
  G.intel.feitos = todos; pintarPlano(C);
  try { await salvarIntel(C, { feitos: todos }); }
  catch (er) { C.toast('Não foi possível salvar: ' + er.message); }
}

// ---------------- tela ----------------
export async function telaInteligencia(C) {
  estilo();
  carregarAjuda();
  const { $, esc } = C, M = $('#main');
  clearInterval(G.timer);
  try { const a = sessionStorage.getItem('igAba'); if (a) { G.aba = a; G.det = true; sessionStorage.removeItem('igAba'); } } catch (e) { /* sem sessionStorage */ }
  if (TELA_DE[G.aba]) { const t = TELA_DE[G.aba]; G.aba = 'loja'; G.det = false; C.ir(t); return; }
  G.modo = null;
  M.innerHTML = `<div class="head"><div><h1>Inteligência</h1><p>O cérebro do negócio: cruza vendas, estoque, compras e margem de todas as lojas e diz o que fazer.</p></div>
    <div class="row"><button class="btn sm ig-iae" id="igIAE" title="Configurar inteligência artificial externa (ChatGPT ou Claude)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 4.6L18.5 9l-4.6 1.9L12 15.5l-1.9-4.6L5.5 9l4.6-1.4z"/><path d="M19 15l.9 2.1 2.1.9-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/></svg>IA externa<i class="ig-iae-d" id="igIAEd" hidden></i></button><button class="btn sm" id="igCfg">${svg('cfg', 16)}Ajustes</button></div></div>
    <section class="ig-hero"><div class="ig-net" id="igNet"></div><div class="ig-feed"><div class="ig-feed-h"><b>Pensando agora</b><span class="ig-live"><i></i>ao vivo</span></div><div class="ig-pens"><i></i><i></i><i></i>Lendo vendas, estoque e notas…</div></div></section>
    <div id="igCorpo"></div>`;
  pintarRede(C, { lojas: '…', cd: '…', fin: '…', sefaz: '…', forn: '…' });
  $('#igCfg').onclick = () => ajustes(C);
  $('#igIAE').onclick = () => C.ir('iae');
  try { await carregarJa(C); }
  catch (e) { $('#igCorpo').innerHTML = `<p class="vazio">Não foi possível montar a inteligência: ${esc(e.message)}</p>`; return; }
  if (C.S.tela !== 'int') return;
  { const d = $('#igIAEd'); if (d && G.intel?.ia?.ativo) { d.hidden = false; d.title = 'Conectada'; } }
  desenhar(C);
  if (G.rolar) { G.rolar = false; C.$('#igDet')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
}

// números já calculados pela inteligência, no formato que a IA externa lê (Inteligência › IA externa)
export async function pacoteIA(C, opt = {}) {
  await garantir(C, 10 * 60e3);
  if (!G.M || !G.V) calcularPlano(C);
  const p = pacoteDados(G);
  // para a análise de furto e erro: cada ocorrência dos últimos 7 dias (loja, tipo, dia e hora), sem dado de cliente
  if (opt.eventos) {
    const desde = Date.now() - 7 * 864e5, nome = id => G.A.lojas.find(l => l.id === id)?.nome || 'Loja';
    const fmt = iso => new Date(iso).toLocaleString('pt-BR', { timeZone: fuso(), day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    p.ocorrencias_7d = (G.X.ev || []).filter(e => new Date(e.ocorrido_em).getTime() >= desde).slice(-400).map(e => [nome(e.local_id), e.tipo, fmt(e.ocorrido_em)]);
    p.legenda_ocorrencias = '[loja, tipo (venda_cancelada = compra não finalizada; item_removido = item tirado do carrinho; pagamento_negado), dia e hora]';
  }
  return p;
}

// carrega a análise uma vez só, mesmo com Início, avisos e telas pedindo ao mesmo tempo
function carregarJa(C) {
  if (!G.carregando) G.carregando = carregar(C).finally(() => { G.carregando = null; });
  return G.carregando;
}
async function garantir(C, maxIdade) {
  if (G.carregando) return G.carregando;
  if (G.A && G.X && G.carregadoEm && Date.now() - G.carregadoEm < maxIdade) return;
  return carregarJa(C);
}
function calcularPlano(C) {
  const A = G.A;
  G.ins = insights(A, C.brl, C.bonito);
  G.M = metas(A, G.X); G.V = vigilancia(A, G.X); G.T = plano(A, G.X, G.M, G.V, C.brl, C.bonito);
  const log = ordensLogistica(C, A);
  if (log.compra) G.T = G.T.filter(t => t.id !== 'compra');
  // com dias de abastecimento na agenda: a ordem de levar só aparece no dia da loja (ou se for urgente)
  if (G.ag && Object.keys(G.ag.lojas).length) { const h = hojeD(); G.T = G.T.filter(t => { if (!t.id.startsWith('abs:')) return true; const j = janelaLoja(G.ag, t.id.slice(4), h); return !j || j.ateV1 === 0 || t.nivel !== 'info'; }); }
  G.T.push(...log.T);
}

// ---------------- telas próprias: Abastecimento, Compras e sugestões de mínimo e máximo ----------------
// Mesmas contas da Inteligência, cada uma no seu lugar do menu. "el" desenha dentro de outra tela.
const OP = {
  abs: ['Abastecimento', 'Uma lista por loja, pelo que ela vende e pelo que tem. Confira, imprima, separe no CD e registre a saída.'],
  compra: ['Compras', 'Lista de compras do CD: quanto pedir para durar até a próxima compra, pelo ritmo de venda das lojas e o que o CD já tem.'],
};
export async function telaOperacao(C, qual, opt = {}) {
  estilo();
  const { $, esc } = C, tela = C.S.tela;
  clearInterval(G.timer);
  G.modo = qual; G.el = opt.el || null;
  if (opt.loja) G.loja = opt.loja;
  const corpo = `<div class="ig-tab ig-op"><span class="sp"></span><div id="igCtl" class="row"></div></div><div id="igAba"><p class="vazio">Calculando…</p></div>`;
  if (opt.el) opt.el.innerHTML = corpo;
  else {
    const [t, d] = OP[qual];
    $('#main').innerHTML = `<div class="head"><div><h1>${t}</h1><p>${d}</p></div><div class="row"><button class="btn sm" id="opIA" hidden>${svg('ia', 16)}${qual === 'compra' ? 'Mensagem ao fornecedor com IA' : 'Roteiro do abastecedor com IA'}</button>${qual === 'compra' ? `<button class="btn" id="opNf">Chegou a mercadoria? Lançar nota</button>` : ''}<button class="btn sm" id="opLog">${svg('cal', 16)}Agenda</button><button class="btn sm" id="opCfg">${svg('cfg', 16)}Prazos</button></div></div>${corpo}`;
    $('#opCfg').onclick = () => ajustes(C);
    $('#opLog').onclick = () => { try { sessionStorage.setItem('logAba', 'agenda'); } catch (e) { /* sem sessionStorage */ } C.ir('log'); };
    if ($('#opNf')) $('#opNf').onclick = () => C.ir('nf');
    iaX().then(async m => { const b = $('#opIA'); if (!b || !(await m.iaLigada(C))) return; b.hidden = false; b.onclick = () => { let el = $('#opIAx'); if (!el) { $('#main').insertAdjacentHTML('beforeend', '<section class="card" id="opIAx" style="margin-top:18px"></section>'); el = $('#opIAx'); } m.analiseEm(C, el, qual === 'compra' ? 'pedido' : 'abastecedor'); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; }).catch(() => {});
  }
  try { await carregarJa(C); }
  catch (e) { const a = $('#igAba'); if (a) a.innerHTML = `<p class="vazio">Não foi possível calcular: ${esc(e.message)}</p>`; return; }
  if (C.S.tela !== tela || G.modo !== qual || !$('#igAba')) return;
  if (!G.A.lojas.length && qual === 'abs') { $('#igAba').innerHTML = '<p class="vazio">Nenhuma loja ativa.</p>'; return; }
  aba(C);
}
// redesenha a tela certa depois de gravar (Inteligência ou tela própria)
function redesenhar(C) {
  if (G.modo) telaOperacao(C, G.modo, { el: G.el && document.body.contains(G.el) ? G.el : null });
  else telaInteligencia(C);
}

// ordens que nascem da agenda da Logística: dia de pedir a cada fornecedor, o que acaba antes da entrega e a rota do dia
function ordensLogistica(C, A) {
  const T = [], ag = G.ag, hoje = hojeD();
  if (!ag) return { T, compra: false };
  const compra = temAgendaCompra(ag);
  if (compra) {
    const g = new Map();
    for (const x of A.compra) {
      if (!x.agenda) continue;
      const k = x.agenda.id, o = g.get(k) || { ...x.agenda, n: 0, v: 0, urg: 0 };
      o.n++; o.v += x.valor; if (x.urgente) o.urg++; g.set(k, o);
    }
    for (const o of g.values()) {
      if (o.ateP1 === 0) T.push({ id: 'log:ped:' + o.id, area: 'compra', nivel: o.urg ? 'warn' : 'info', quem: 'Compras', titulo: `Hoje é dia de pedir ${o.id === 'geral' ? 'as compras' : 'à ' + o.nome}: ${C.brl(Math.round(o.v))}`, texto: `${o.n} ${o.n === 1 ? 'produto' : 'produtos'}${o.urg ? `, ${o.urg} urgentes` : ''}. Chega ${diaTxt(o.a1, hoje)} e precisa durar até a entrega de ${diaTxt(o.a2, hoje)}.`, botao: 'Ver pedido', ir: { tela: 'comp' } });
      else if (o.urg) T.push({ id: 'log:urg:' + o.id, area: 'compra', nivel: 'bad', quem: 'Compras', titulo: `${o.urg} ${o.urg === 1 ? 'produto acaba' : 'produtos acabam'} no CD antes da entrega de ${o.id === 'geral' ? 'compras' : o.nome}`, texto: `O próximo pedido é só ${diaTxt(o.p1, hoje)}, com entrega ${diaTxt(o.a1, hoje)}. Peça fora do dia ou compre no atacado.`, botao: 'Ver pedido', ir: { tela: 'comp' } });
    }
  }
  // pedidos feitos: chega hoje ou passou da data sem a nota de entrada
  for (const p of ag.pedidos) {
    const st = situacaoPedido(p, hoje);
    if (st === 'atrasado') T.push({ id: 'log:atr:' + p.id, area: 'compra', nivel: 'bad', quem: 'Compras', titulo: `Pedido de ${p.nome} não chegou`, texto: `Feito ${diaTxt(dataDe(p.feito), hoje)}, previsto para ${diaTxt(dataDe(p.chega), hoje)}. Cobre o fornecedor ou, se chegou, lance a nota de entrada.`, botao: 'Ver pedidos', ir: { tela: 'log', logAba: 'pedidos' } });
    else if (st === 'hoje') T.push({ id: 'log:chg:' + p.id, area: 'compra', nivel: 'warn', quem: 'CD', titulo: `Chega hoje: pedido de ${p.nome}`, texto: `${p.itens.length} ${p.itens.length === 1 ? 'produto' : 'produtos'}${p.valor ? `, ${C.brl(p.valor)}` : ''}. Confira e lance a nota de entrada quando chegar.`, botao: 'Lançar nota', ir: { tela: 'nf' } });
  }
  const hojeLojas = A.lojas.filter(l => !ag.sem_rota?.[l.id] && janelaLoja(ag, l.id, hoje)?.ateV1 === 0);
  if (hojeLojas.length) {
    const sem = hojeLojas.filter(l => !ag.pontos[l.id]).length;
    T.push({ id: 'log:rota', area: 'abs', nivel: 'info', quem: 'Logística', titulo: `Rota de hoje: ${hojeLojas.length} ${hojeLojas.length === 1 ? 'loja' : 'lojas'}`, texto: `${hojeLojas.map(l => l.nome).join(', ')}.${sem ? ` Falta o endereço de ${sem} no mapa.` : ' Ordem pronta para abrir no Google Maps.'}`, botao: 'Abrir rota', ir: { tela: 'log', logAba: 'rota' } });
  }
  return { T, compra };
}

// ---------------- Central de ações (Início) ----------------
// Junta as ordens da inteligência com os avisos do sistema que o Início manda em "extras".
export async function centralAcoes(C, el, extras) {
  estilo();
  await garantir(C, 5 * 60 * 1000);
  if (!document.body.contains(el)) return false;
  calcularPlano(C);
  G.extras = extras || []; G.elCmd = el;
  pintarPlano(C);
  return true;
}

function desenhar(C) {
  const { $, esc, brl, bonito, S } = C, A = G.A, R = A.resumo;
  const nLojas = A.lojas.length, comDados = A.lojas.filter(l => A.infoLoja.has(l.id)).length;
  const cdSaldo = A.cd ? A.itensLoja.length && (R.fonteSac || true) : 0;
  const itensCD = (G.intel.sac_estoque?.itens || []).filter(x => x[0] === A.cd?.id && x[2] > 0).length + (G.base.saldos || []).filter(s => s.local_id === A.cd?.id && s.saldo > 0).length;
  pintarRede(C, {
    lojas: `${comDados} de ${nLojas} vendendo`,
    cd: itensCD ? `${nf(itensCD)} itens com saldo` : 'sem saldo ainda',
    fin: `${brl(R.bruto90).replace(/,\d\d$/, '')} em 90 dias`,
    sefaz: G.cont.notas != null ? `${nf(G.cont.notas)} notas lidas` : 'notas de compra',
    forn: A.compra.length ? `${A.compra.length} itens a pedir` : 'nada a pedir',
    ...agenteIA(),
  });
  void cdSaldo;

  calcularPlano(C);
  feed(C);

  const aviso = [];
  if (!R.lojasComDados) aviso.push('Ainda não há vendas para aprender. Assim que as lojas venderem pelo PagNow (ou o histórico for importado), as previsões aparecem aqui.');
  if (R.incerto.length) aviso.push(`Estoque sem controle em ${R.incerto.map(x => x.nome).join(', ')}: menos da metade dos produtos que vendem ali tem saldo positivo${R.fonteSac ? ' (foto do SAC Varejo, que só baixava as vendas)' : ''}. Nesses locais a previsão usa o ritmo de venda e avisa quando um produto para de vender de repente.`);
  else if (R.fonteSac) aviso.push(`Parte do estoque vem da foto do SAC Varejo de ${R.fonteSac.split('-').reverse().join('/')}. Saldo negativo no SAC conta como zero.`);
  if (R.desatualizadas.length) aviso.push(`Vendas de ${R.desatualizadas.map(x => `${x.nome} até ${x.ate.split('-').reverse().slice(0, 2).join('/')}`).join(', ')} (ainda não vendem pelo PagNow). O ritmo é medido até o último dia com dados.`);
  if (R.semSaldo.length) aviso.push(`Sem saldo de estoque para: ${R.semSaldo.join(', ')}. Para essas lojas a previsão mostra só o ritmo de venda.`);
  // os avisos sobre os dados viram uma linha só (o detalhe abre se quiser)
  const resumoAviso = !R.lojasComDados ? aviso[0] : R.incerto.length ? `Previsão aproximada em ${R.incerto.length} ${R.incerto.length === 1 ? 'loja' : 'lojas'}: estoque ainda não conferido pelo PagNow.` : aviso.length ? 'Alguns dados ainda vêm do sistema antigo.' : '';

  $('#igCorpo').innerHTML = `<form class="ig-ask" id="igAsk" autocomplete="off">${svg('ask', 20)}<input id="igQ" placeholder="Pergunte ou peça: o que falta no Benvinda? inativar coca lata…" aria-label="Pergunte à inteligência" enterkeyhint="send"><button type="button" class="ig-ib" id="igFala" title="Responder falando" aria-pressed="${G.falar ? 'true' : 'false'}">${svg(G.falar ? 'som' : 'mudo', 18)}</button>${iaDisponivel(G.intel) ? `<button type="button" class="ig-ia-b${usarIA() ? ' on' : ''}" id="igIA" title="Responder com IA (cruza todos os dados)" aria-pressed="${usarIA()}">IA</button>` : ''}<button type="button" class="ig-ib" id="igMic" title="Conversar por voz">${svg('mic', 18)}</button><button class="btn sm pri" type="submit">Perguntar</button></form>
    <div class="ig-chips" id="igChips">${SUGESTOES.map(t => `<button type="button">${esc(t)}</button>`).join('')}</div>
    ${iaDisponivel(G.intel) ? `<div class="ig-chips ig-chips-ia" id="igChipsIA"><span>${svg('ia', 14)}Com IA</span>${IA_CHIPS.map(k => `<button type="button" data-iax="${k}">…</button>`).join('')}</div><div id="igIAx"></div>` : ''}<div id="igResp"></div>
    ${resumoAviso ? `<details class="ig-dq"><summary>${svg('bad', 16)}${esc(resumoAviso)} <span>Ver por quê</span></summary>${aviso.map(t => `<p>${esc(t)}</p>`).join('')}</details>` : ''}
    <div class="ig-dh"><h2>Decisões de hoje</h2><span class="mu sm">Da que mais custa para a que menos. O botão de cada uma já faz no sistema; nada é gravado sem você conferir.</span></div>
    <div id="igDec">${decisoes(C)}</div>
    <section class="ig-det" id="igDet" ${G.det ? '' : 'hidden'}><div class="ig-det-h"><h2 id="igDetT">${esc(DET[G.aba] || '')}</h2><span class="sp"></span><button class="btn sm" id="igDetX">Fechar lista</button></div>
    <div class="ig-tab"><span class="sp"></span><div id="igCtl" class="row"></div></div><div id="igAba"></div></section>`;
  $('#igAsk').onsubmit = ev => { ev.preventDefault(); perguntar(C, $('#igQ').value); };
  if ($('#igIA')) $('#igIA').onclick = () => { const v = !usarIA(); try { localStorage.setItem('igIA', v ? '1' : '0'); } catch (e) { /* sem storage */ } const b = $('#igIA'); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); C.toast(v ? 'Respostas com IA: cruza todos os dados' : 'Respostas só pelo motor interno'); };
  $('#igMic').onclick = () => (G.voz ? pararVoz(C) : iniciarVoz(C));
  $('#igFala').onclick = () => { G.falar = !G.falar; try { localStorage.setItem('igFalar', G.falar ? '1' : '0'); } catch (e) { /* sem storage */ } if (!G.falar) speechSynthesis?.cancel?.(); const b = $('#igFala'); b.innerHTML = svg(G.falar ? 'som' : 'mudo', 18); b.setAttribute('aria-pressed', G.falar); C.toast(G.falar ? 'Vou responder falando' : 'Respostas só por escrito'); };
  if (!RecVoz) { $('#igMic').disabled = true; $('#igMic').title = 'Este navegador não ouve voz. Use o Chrome ou o Edge.'; }
  $('#igChips').querySelectorAll('button').forEach(b => b.onclick = () => { $('#igQ').value = b.textContent; perguntar(C, b.textContent); });
  if ($('#igChipsIA')) iaX().then(m => { const nomes = new Map(m.analisesIA().map(a => [a.k, a])); $('#igChipsIA')?.querySelectorAll('[data-iax]').forEach(b => { const a = nomes.get(b.dataset.iax); if (!a) { b.remove(); return; } b.textContent = a.t; b.title = a.d; b.onclick = () => { const el = $('#igIAx'); m.analiseEm(C, el, a.k); el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }; }); }).catch(() => $('#igChipsIA')?.remove());
  if (G.chat?.length) pintarResp(C);
  $('#igDetX').onclick = () => { G.det = false; $('#igDet').hidden = true; $('#igDec')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  ligarDecisoes(C);
  if (G.det) aba(C);
}

// ---------------- decisões ----------------
// Cada análise vira uma decisão com o botão que executa no sistema. A lista completa abre logo abaixo.
const DET = { loja: 'Produtos por loja', margem: 'Margem e preços', parado: 'Parados e inativar', essencial: 'Não pode faltar', meta: 'Metas do dia' };
function abrirDet(C, k, extra = {}) {
  G.aba = k; G.det = true;
  if (extra.loja) G.loja = extra.loja;
  if (k === 'loja') G.filtro = extra.filtro || 'atencao';
  const d = C.$('#igDet'); if (!d) return;
  d.hidden = false; C.$('#igDetT').textContent = DET[k] || '';
  aba(C);
  d.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function decisoes(C) {
  const { esc, brl } = C, A = G.A, R = A.resumo;
  const cards = [];
  const qtd = (q, un) => `${nf(q)} ${un || 'un'}`;
  // repor nas lojas: falta, parou de vender e acaba antes do abastecimento, por loja
  const porLoja = A.lojas.map(l => {
    const L = A.itensLoja.filter(x => x.loja.id === l.id && ['falta', 'sumiu', 'acaba'].includes(x.status));
    const perda = L.reduce((s, x) => s + (x.status === 'sumiu' ? x.rPrev : x.status === 'falta' ? x.r : 0) * x.preco, 0);
    return { l, L, perda, sumiu: L.filter(x => x.status === 'sumiu').length, ess: L.filter(x => x.essencial).length };
  }).filter(o => o.L.length).sort((a, b) => b.perda - a.perda || b.L.length - a.L.length);
  if (porLoja.length) {
    const top = porLoja[0], nP = new Set(porLoja.flatMap(o => o.L.map(x => x.p.id))).size, perda = porLoja.reduce((s, o) => s + o.perda, 0);
    const prim = top.L.slice().sort((a, b) => (b.essencial - a.essencial) || ((b.status === 'sumiu' ? b.rPrev : b.r) - (a.status === 'sumiu' ? a.rPrev : a.r))).slice(0, 3);
    cards.push({ peso: perda * 30 + 2, nivel: 'bad', html: `<div class="ig-dc-h"><i class="bad"></i><div><h3>Repor nas lojas: ${nf(nP)} ${nP === 1 ? 'produto' : 'produtos'} em falta ou acabando</h3><p>${porLoja.length === 1 ? esc(top.l.nome) : `${porLoja.length} lojas`}${top.sumiu ? `. ${top.sumiu} pararam de vender de repente (provável prateleira vazia)` : ''}${perda >= 1 ? `. Deixa de vender cerca de ${brl(Math.round(perda))} por dia` : ''}.</p></div><div class="ig-dc-n num">${nf(nP)}<small>${nP === 1 ? 'produto' : 'produtos'}</small></div></div>
      <div class="ig-dc-r">${prim.map(x => `<div class="ig-dr"><span>${x.essencial ? `<span class="ig-st" title="Não pode faltar">${svg('star', 13)}</span>` : ''}${esc(C.bonito(x.p.nome))}<small>${esc(x.loja.nome)} · ${x.status === 'sumiu' ? 'parou de vender' : x.status === 'falta' ? 'em falta' : 'acaba ' + quandoTxt(x.dias, A.hoje)}</small></span><span class="q">levar <b>${qtd(x.levar)}</b></span></div>`).join('')}
      ${porLoja.length > 1 ? porLoja.map(o => `<div class="ig-dr"><span><b>${esc(o.l.nome)}</b><small>${o.L.length} ${o.L.length === 1 ? 'produto' : 'produtos'}${o.ess ? `, ${o.ess} não pode faltar` : ''}</small></span><span class="row" style="gap:6px"><button class="btn sm" data-dv="${o.l.id}">Ver</button><button class="btn sm" data-da="${o.l.id}">Abastecer</button></span></div>`).join('') : ''}</div>
      <div class="ig-dc-a"><button class="btn sm pri" data-da="${top.l.id}">Montar abastecimento ${porLoja.length > 1 ? 'da ' + esc(top.l.nome) : ''} (${top.L.length} ${top.L.length === 1 ? 'produto' : 'produtos'})</button>${porLoja.length === 1 ? `<button class="btn sm" data-dv="${top.l.id}">Ver os ${top.L.length}</button>` : ''}<button class="btn sm" data-dess>Não pode faltar</button></div>` });
  }
  // comprar para o CD
  if (R.compraItens) cards.push({ peso: (R.compraUrgente ? 20 : 3) + R.compraUrgente, nivel: R.compraUrgente ? 'warn' : 'info', html: `<div class="ig-dc-h"><i class="${R.compraUrgente ? 'warn' : 'info'}"></i><div><h3>Comprar para o CD: ${nf(R.compraItens)} ${R.compraItens === 1 ? 'produto' : 'produtos'}${R.compraUrgente ? `, ${nf(R.compraUrgente)} urgentes` : ''}</h3><p>Quantidade para durar até a próxima entrega, na embalagem do fornecedor.</p></div><div class="ig-dc-n num">${brl(Math.round(R.compraValor)).replace(/,\d\d$/, '')}<small>pedido sugerido</small></div></div>
    <div class="ig-dc-a"><button class="btn sm pri" data-dc="forn">Gerar pedidos por fornecedor</button><button class="btn sm" data-dc="agenda">Ver lista de compras</button><button class="btn sm" data-dnf>Chegou mercadoria? Lançar nota</button></div>` });
  // preço e margem: abaixo do custo (um por produto) e custo que subiu na nota
  const ab = A.abaixoProd || [];
  if (ab.length || A.custoSubiu.length) {
    const linhas = ab.slice(0, 5).map(x => { const d = x.diag || {}, pode = d.sugerido && (d.tipo === 'subiu' || d.tipo === 'preco');
      return `<div class="ig-dr"><span>${esc(C.bonito(x.p.nome))}<small>${esc(d.texto || '')}</small></span><span class="q num">${brl(x.preco)} · custo ${brl(x.custo)}</span>${pode ? `<button class="btn sm" data-dp="${x.p.id}">Aplicar ${brl(d.sugerido)}</button>` : `<button class="btn sm" data-dpc="${x.p.id}">Corrigir cadastro</button>`}</div>`; }).join('');
    cards.push({ peso: ab.length ? 25 + ab.reduce((s, x) => s + Math.max(0, x.perdaMes), 0) / 100 : 2, nivel: ab.length ? 'bad' : 'warn', html: `<div class="ig-dc-h"><i class="${ab.length ? 'bad' : 'warn'}"></i><div><h3>${ab.length ? `Preço: ${nf(ab.length)} ${ab.length === 1 ? 'produto vende' : 'produtos vendem'} abaixo do custo` : `Custo subiu em ${nf(A.custoSubiu.length)} ${A.custoSubiu.length === 1 ? 'produto' : 'produtos'}`}</h3><p>${ab.length ? 'Quando o custo parece certo, o botão aplica o preço da sua margem nas lojas. Quando parece custo de fardo ou trocado, corrija o cadastro.' : 'A última nota veio mais cara e o preço pode estar com o custo antigo.'}${ab.length && A.custoSubiu.length ? ` Também: custo subiu em ${A.custoSubiu.length}.` : ''}</p></div><div class="ig-dc-n num">${nf(ab.length || A.custoSubiu.length)}<small>${(ab.length || A.custoSubiu.length) === 1 ? 'produto' : 'produtos'}</small></div></div>
      ${linhas ? `<div class="ig-dc-r">${linhas}</div>` : ''}
      <div class="ig-dc-a"><button class="btn sm${ab.length ? '' : ' pri'}" data-dm>Ver margem e preços</button>${G.desfazPreco ? `<button class="btn sm" data-dpu>Desfazer último preço</button>` : ''}</div>` });
  }
  // parados: sugestão de inativar (você aprova cada um) e dinheiro parado na prateleira
  const SI = sugerirInativar(C);
  if (SI.L.length || R.paradoItens) cards.push({ peso: 1 + R.parado / 1e4, nivel: 'info', html: `<div class="ig-dc-h"><i class="info"></i><div><h3>Parados: ${SI.L.length ? `${nf(SI.L.length)} para inativar` : ''}${SI.L.length && R.paradoItens ? ' e ' : ''}${R.paradoItens ? `${nf(R.paradoItens)} sem venda na prateleira` : ''}</h3><p>${R.paradoItens ? `${brl(Math.round(R.parado))} parados há ${A.cfg.parado_dias}+ dias. ` : ''}${SI.L.length ? `Sem venda há ${SI.dias}+ dias e sem estoque: saem da venda, das compras e das análises. Você marca um a um.` : 'Vale promoção ou levar para a loja onde vende.'}</p></div><div class="ig-dc-n num">${nf(SI.L.length + R.paradoItens)}<small>produtos</small></div></div>
    <div class="ig-dc-a"><button class="btn sm pri" data-dpa>${SI.L.length ? 'Revisar e inativar' : 'Ver parados'}</button></div>` });
  // mínimo e máximo
  if (A.ajustes.length) { const n = new Set(A.ajustes.map(x => x.p.id)).size; cards.push({ peso: 1.5, nivel: 'info', html: `<div class="ig-dc-h"><i class="ok"></i><div><h3>Mínimo e máximo: ${nf(n)} ${n === 1 ? 'produto' : 'produtos'} para ajustar</h3><p>Com o máximo atual, acabam antes do próximo abastecimento ou sobram por mais de um mês.</p></div><div class="ig-dc-n num">${nf(n)}<small>${n === 1 ? 'produto' : 'produtos'}</small></div></div>
    <div class="ig-dc-a"><button class="btn sm pri" data-dmm>Revisar e aplicar</button></div>` }); }
  cards.sort((a, b) => b.peso - a.peso);
  const emDia = [!porLoja.length && 'lojas abastecidas', !R.compraItens && 'CD coberto', !ab.length && !A.custoSubiu.length && 'preços acima do custo', !A.ajustes.length && 'mínimo e máximo certos'].filter(Boolean);
  return `${cards.map(c => `<article class="ig-dc ${c.nivel}">${c.html}</article>`).join('') || `<div class="tudo"><span class="dot">${svg('star', 18)}</span><div><b>Nada para decidir agora</b><p class="mu sm">Sigo de olho nas vendas, no estoque e nos preços de cada loja.</p></div></div>`}
    <div class="ig-acomp">${emDia.length ? `<span class="ig-ok">${svg('ok', 14)}Em dia: ${emDia.join(', ')}</span>` : ''}<span class="sp"></span><button class="lnk" data-dmeta>Metas do dia</button><button class="lnk" data-dess>Não pode faltar</button><button class="lnk" data-dm>Margem por loja</button><button class="lnk" data-dlj>Produtos por loja</button></div>`;
}
function ligarDecisoes(C) {
  const el = C.$('#igDec'); if (!el) return;
  const on = (sel, f) => el.querySelectorAll(sel).forEach(b => b.onclick = () => f(b));
  on('[data-da]', b => { C.setLojaAbs?.(b.dataset.da); G.loja = b.dataset.da; C.ir('abs'); });
  on('[data-dv]', b => abrirDet(C, 'loja', { loja: b.dataset.dv }));
  on('[data-dlj]', () => abrirDet(C, 'loja'));
  on('[data-dess]', () => abrirDet(C, 'essencial'));
  on('[data-dmeta]', () => abrirDet(C, 'meta'));
  on('[data-dm]', () => abrirDet(C, 'margem'));
  on('[data-dpa]', () => abrirDet(C, 'parado'));
  on('[data-dc]', b => { G.compraModo = b.dataset.dc; C.ir('comp'); });
  on('[data-dnf]', () => C.ir('nf'));
  on('[data-dmm]', () => { C.verSugestoesMM?.(); C.ir('mm'); });
  on('[data-dpc]', b => C.editarProduto?.(b.dataset.dpc));
  on('[data-dp]', b => aplicarPreco(C, b.dataset.dp));
  on('[data-dpu]', () => desfazerPreco(C));
}
function pintarDecisoes(C) { const el = C.$('#igDec'); if (!el) return; el.innerHTML = decisoes(C); ligarDecisoes(C); }

// aplica o preço sugerido nas lojas em que o produto vende abaixo do custo; guarda o antes para desfazer
function aplicarPreco(C, pid) {
  const { esc, brl, modal, fechar, toast, sb, S } = C, A = G.A;
  const x = (A.abaixoProd || []).find(y => y.p.id === pid); if (!x?.diag?.sugerido) return;
  const novo = x.diag.sugerido, linhas = A.abaixoCusto.filter(y => y.p.id === pid);
  modal(`<h2>Aplicar ${brl(novo)}?</h2><p class="mu">${esc(C.bonito(x.p.nome))}: custo ${brl(x.custo)}. ${esc(x.diag.texto)}</p>
    <div class="ig-envl" style="margin-top:12px">${linhas.map(y => `<div class="ig-envi"><span>${esc(y.loja.nome)}</span><small>${brl(y.preco)} → <b>${brl(novo)}</b></small></div>`).join('')}</div>
    <p class="mu sm" style="margin-top:10px">Os caixas pegam o preço novo em até 10 minutos. Dá para desfazer pela própria decisão.</p>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" id="igPrN">Cancelar</button><button class="btn pri" id="igPrS">Aplicar nas ${linhas.length} ${linhas.length === 1 ? 'loja' : 'lojas'}</button></div>`);
  document.getElementById('igPrN').onclick = fechar;
  document.getElementById('igPrS').onclick = async e => {
    e.target.disabled = true; e.target.textContent = 'Aplicando…';
    const agora = new Date().toISOString();
    const r = await sb.from('precos_local').upsert(linhas.map(y => ({ empresa_id: S.emp.id, produto_id: pid, local_id: y.loja.id, preco: novo, atualizado_em: agora })), { onConflict: 'produto_id,local_id' }).select('local_id');
    if (r.error || !r.data?.length) { e.target.disabled = false; e.target.textContent = 'Aplicar'; toast('Não foi possível salvar: ' + (r.error?.message || 'sem permissão')); return; }
    G.desfazPreco = { pid, nome: C.bonito(x.p.nome), antes: linhas.map(y => ({ local_id: y.loja.id, preco: y.preco })) };
    fechar(); toast(`${C.bonito(x.p.nome)}: ${brl(novo)} em ${r.data.length} ${r.data.length === 1 ? 'loja' : 'lojas'}`);
    await recarregarPrecos(C);
  };
}
async function desfazerPreco(C) {
  const u = G.desfazPreco; if (!u) return;
  const r = await C.sb.from('precos_local').upsert(u.antes.map(a => ({ empresa_id: C.S.emp.id, produto_id: u.pid, local_id: a.local_id, preco: a.preco, atualizado_em: new Date().toISOString() })), { onConflict: 'produto_id,local_id' }).select('local_id');
  if (r.error) { C.toast('Não foi possível desfazer: ' + r.error.message); return; }
  G.desfazPreco = null; C.toast(`Preço de ${u.nome} voltou ao anterior`);
  await recarregarPrecos(C);
}
async function recarregarPrecos(C) {
  try { await C.carregar?.(); } catch (e) { /* segue com a análise */ }
  try { await carregarJa(C); } catch (e) { /* recarrega na próxima abertura */ }
  if (C.S.tela === 'int' && C.$('#igDec')) { G.ins = insights(G.A, C.brl, C.bonito); pintarDecisoes(C); feed(C); if (G.det) aba(C); }
}

function irPara(C, x) {
  if (!x) return;
  if (x.loja) G.loja = x.loja;
  if (x.ir === 'compra') { C.ir('comp'); return; }
  if (x.ir === 'minmax') { C.verSugestoesMM?.(); C.ir('mm'); return; }
  const mapa = { loja: 'loja', falta: 'loja', parado: 'parado', margem: 'margem' };
  abrirDet(C, mapa[x.ir] || 'loja', { loja: x.loja });
}
// botão que executa a ideia do "Pensando agora"
function acaoDe(x) {
  if (!x) return null;
  if ((x.tipo === 'falta' || x.tipo === 'acaba') && x.loja) return 'Abastecer a loja';
  return { compra: 'Ver pedido', minmax: 'Revisar mínimo e máximo', margem: 'Corrigir preço', parado: 'Revisar parados', portfolio: 'Revisar parados', falta: 'Ver faltas' }[x.tipo] || null;
}
function executar(C, x) {
  if ((x.tipo === 'falta' || x.tipo === 'acaba') && x.loja) { C.setLojaAbs?.(x.loja); G.loja = x.loja; C.ir('abs'); return; }
  irPara(C, x);
}

// ordem do plano: abre a tela ou a aba certa
function irOrdem(C, ir) {
  if (!ir) return;
  if (ir.loja) G.loja = ir.loja;
  if (ir.logAba) try { sessionStorage.setItem('logAba', ir.logAba); } catch (e) { /* sem sessionStorage */ }
  if (typeof ir.fn === 'function') { ir.fn(); return; }
  if (ir.tela) { C.ir(ir.tela); return; }
  const t = TELA_DE[ir.aba];
  if (t) { if (t === 'mm') C.verSugestoesMM?.(); C.ir(t); return; }
  G.aba = ir.aba || 'loja'; G.det = true;
  if (G.aba === 'loja') G.filtro = 'atencao';
  if (C.S.tela !== 'int') { G.rolar = true; C.ir('int'); return; }
  abrirDet(C, G.aba, { loja: ir.loja });
}

// ---------------- comando do dia ----------------
function pintarPlano(C) {
  const { esc } = C, el = G.elCmd && document.body.contains(G.elCmd) ? G.elCmd : null; if (!el) return;
  const ordN = { bad: 0, warn: 1, info: 2 };
  const T = [...(G.T || []), ...(G.extras || [])].sort((a, b) => ordN[a.nivel] - ordN[b.nivel]), F = feitosHoje();
  const cont = new Map(); T.forEach(t => cont.set(t.area, (cont.get(t.area) || 0) + 1));
  if (G.area && !cont.has(G.area)) G.area = '';
  const vis = T.filter(t => !G.area || t.area === G.area), abertas = vis.filter(t => !F[t.id]), feitas = vis.filter(t => F[t.id]);
  const nFeitas = T.filter(t => F[t.id]).length, pct = T.length ? Math.round(nFeitas / T.length * 100) : 100;
  const hora = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const nivelTx = { bad: 'Urgente', warn: 'Hoje', info: 'Quando puder' };
  const linha = t => { const f = F[t.id]; return `<div class="ig-t ${t.nivel}${f ? ' feito' : ''}"><button class="ig-ck" data-ck="${esc(t.id)}" aria-label="${f ? 'Desmarcar' : 'Marcar como feito'}" title="${f ? 'Desmarcar' : 'Marcar como feito'}">${svg('ok', 14)}</button>
    <div class="ig-tt"><b>${esc(t.titulo)}</b><p>${esc(t.texto)}</p><div class="ig-meta"><em class="n">${nivelTx[t.nivel]}</em><em>${esc(AREAS2[t.area] || '')}</em><span>${esc(t.quem)}</span>${f ? `<span>· feito${f.por ? ' por ' + esc(f.por) : ''} às ${hora(f.em)}</span>` : ''}</div></div>
    <button class="btn sm${t.nivel === 'bad' && !f ? ' pri' : ''}" data-go="${esc(t.id)}">${esc(t.botao || botaoDe(t.ir))}</button></div>`; };
  el.innerHTML = `<div class="ig-cmd-h"><h2>Central de ações</h2><span class="sp" style="flex:1"></span>
    ${T.length ? `<span class="ig-prog">${nFeitas} de ${T.length} feitas<i><b style="width:${pct}%"></b></i></span>` : ''}</div>
    <p class="mu sm" style="margin-top:2px">Avisos do sistema e ordens da Inteligência num lugar só, da mais urgente para a menos. O botão de cada uma já resolve.</p>
    ${T.length > 3 ? `<div class="ig-areas" id="igAreas"><button data-ar="" class="${!G.area ? 'on' : ''}">Todas<span>${T.length}</span></button>${Object.keys(AREAS2).filter(k => cont.has(k)).map(k => `<button data-ar="${k}" class="${G.area === k ? 'on' : ''}">${AREAS2[k]}<span>${cont.get(k)}</span></button>`).join('')}</div>` : ''}
    <div style="margin-top:6px">${T.length ? (abertas.map(linha).join('') || `<div class="tudo"><span class="dot">${svg('ok', 18)}</span><div><b>Tudo feito${G.area ? ' nesta área' : ''}</b><p class="mu sm">Bom trabalho. Novas ordens aparecem quando algo mudar.</p></div></div>`) : `<div class="tudo"><span class="dot">${svg('star', 18)}</span><div><b>Operação em ordem</b><p class="mu sm">Caixas, pagamentos, notas fiscais e estoque sem pendências agora.</p></div></div>`}</div>
    ${feitas.length ? `<details class="ig-feitos"${abertas.length ? '' : ' open'}><summary>${feitas.length} ${feitas.length === 1 ? 'feita' : 'feitas'} hoje</summary>${feitas.map(linha).join('')}</details>` : ''}`;
  el.querySelectorAll('[data-ck]').forEach(b => b.onclick = () => marcarFeito(C, b.dataset.ck, !F[b.dataset.ck]));
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => irOrdem(C, T.find(t => t.id === b.dataset.go)?.ir));
  C.contarAcoes?.(T.filter(t => !F[t.id]).length);
  el.querySelectorAll('[data-ar]').forEach(b => b.onclick = () => { G.area = b.dataset.ar; pintarPlano(C); });
}

// ---------------- perguntas ----------------
// conversa: cada pergunta vira um par pergunta/resposta, a mais nova em cima
function perguntar(C, texto, porVoz) {
  const q = String(texto || '').trim();
  if (!q) { C.$('#igQ')?.focus(); return null; }
  // pedido de inativar/reativar produto: abre a conferência (nada muda sem o dono confirmar)
  const mi = q.match(/^(?:pode\s+)?(inativar?|desativar?|reativar?|ativar?)\b\s*(?:o\s+|a\s+|os\s+|as\s+)?(?:produtos?\s+)?(.*)$/i);
  if (mi) { const i = C.$('#igQ'); if (i) i.value = ''; abrirInativar(C, mi[2].trim(), /^(reativ|ativ)/i.test(mi[1]) ? 'ativar' : 'inativar'); return null; }
  // pergunta pelos produtos de uma venda ("quais itens foram vendidos no Benvinda às 21h17?"): busca as vendas com os itens
  let pi = null;
  try { pi = pedidoItens(q, G.A?.lojas || C.lojas(), diaDe(Date.now())); } catch (e) { pi = null; }
  if (pi) {
    const ent = { tipo: 'itens', titulo: 'Buscando as vendas…', linhas: [], analise: [], q, em: new Date(), pend: true, ir: { fn: () => { C.setDiaVendas?.(ent.dia || pi.dia); C.ir('vend'); } } };
    G.ctx = null; G.chat = [ent, ...(G.chat || [])].slice(0, 8);
    const i = C.$('#igQ'); if (i) i.value = '';
    pintarResp(C, true);
    buscarItensVenda(C, pi, ent).catch(e => { ent.titulo = 'Não consegui buscar as vendas'; ent.nota = e.message; })
      .finally(() => { ent.pend = false; if ((G.chat || []).includes(ent)) pintarResp(C); if (!porVoz && G.falar) falar(textoFalado(ent)); });
    return ent;
  }
  let r;
  try { r = conversar(q, G.ctx, G.A, G.X, G.M, G.V, C.brl, C.bonito); }
  catch (e) { r = { titulo: 'Não consegui responder', linhas: [], nota: 'Erro ao montar a resposta: ' + e.message }; }
  // "como faço…", "onde fica…", "não funciona…": o manual do sistema responde (sem IA)
  try {
    const qa = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), pede = PEDE_AJUDA.test(qa);
    if (pede || !r || r.tipo === 'nada') {
      const a = responderAjuda(q, /^ajuda\s*:/.test(qa) ? 0 : pede ? 2.2 : 3);
      if (a) r = a;
    }
  } catch (e) { /* sem manual: segue a resposta do motor */ }
  if (!r) return null;
  G.ctx = r.ctx || null;
  const ent = { ...r, q, em: new Date() };
  if (iaDisponivel(G.intel) && usarIA()) {
    // histórico: as trocas anteriores, da mais velha para a mais nova
    const hist = (G.chat || []).slice(0, 4).reverse().map(x => ({ q: x.q, r: x.ia || textoFalado(x) }));
    ent.iaPend = true;
    ent.iaPromise = perguntarIA(C, G, q, hist)
      .then(j => { ent.ia = j.texto; ent.iaModelo = j.modelo; })
      .catch(e => { ent.iaErro = e.message; })
      .finally(() => { ent.iaPend = false; if ((G.chat || []).includes(ent)) pintarResp(C); });
  }
  G.chat = [ent, ...(G.chat || [])].slice(0, 8);
  const i = C.$('#igQ'); if (i) i.value = '';
  pintarResp(C, true);
  if (!porVoz && G.falar) (ent.iaPromise || Promise.resolve()).then(() => falar(textoFalado(ent)));
  return ent;
}
async function buscarItensVenda(C, pi, ent) {
  const { sb, S } = C, FORMA = { pix: 'Pix', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro' };
  const doDia = async dia => {
    const ini = inicioDoDia(dia), fim = new Date(ini.getTime() + 864e5);
    let q = sb.from('vendas').select('id,local_id,total,status,teste,finalizada_em,pagamentos(forma,status),venda_itens(seq,produto_id,quantidade,preco_unit,desconto)').eq('empresa_id', S.emp.id).eq('teste', false).gte('finalizada_em', ini.toISOString()).lt('finalizada_em', fim.toISOString()).order('finalizada_em', { ascending: false }).limit(1000);
    if (pi.loja) q = q.eq('local_id', pi.loja.id);
    const { data, error } = await q; if (error) throw new Error(error.message);
    return data || [];
  };
  const hl = v => { const d = new Date(new Date(v.finalizada_em).getTime() - 3 * 36e5); return { h: d.getUTCHours(), m: d.getUTCMinutes() }; };
  const filtra = L => { if (!pi.hora) return L.slice(0, 12); const { h, m } = pi.hora;
    if (m == null) return L.filter(v => hl(v).h === h);
    const alvo = h * 60 + m, dist = v => { const x = hl(v); return Math.abs(x.h * 60 + x.m - alvo); };
    const exatas = L.filter(v => dist(v) === 0); if (exatas.length) return exatas;
    return L.filter(v => dist(v) <= 10).sort((a, b) => dist(a) - dist(b)).slice(0, 5); };
  let dia = pi.dia, L = filtra(await doDia(dia));
  // perguntou "às 21h17" depois da meia-noite: vale o dia anterior
  if (!L.length && pi.hora && !/hoje|ontem/.test(ent.q.toLowerCase())) { const ant = new Date(new Date(dia + 'T12:00:00Z').getTime() - 864e5).toISOString().slice(0, 10); const L2 = filtra(await doDia(ant)); if (L2.length) { dia = ant; L = L2; } }
  ent.dia = dia;
  const nomeL = id => S.locais.find(l => l.id === id)?.nome || '—', nomeP = id => C.bonito(S.produtos.find(p => p.id === id)?.nome || 'Produto fora do cadastro');
  const pad = n => String(n).padStart(2, '0'), quando = pi.hora ? `às ${pi.hora.h}h${pi.hora.m != null ? pad(pi.hora.m) : ''}` : '', diaTx = dia === diaDe(Date.now()) ? 'hoje' : dia.slice(8, 10) + '/' + dia.slice(5, 7);
  const onde = pi.loja ? `na ${pi.loja.nome}` : 'na rede';
  ent.vendas = L.map(v => { const x = hl(v); return { hora: `${pad(x.h)}:${pad(x.m)}`, loja: nomeL(v.local_id), total: v.total, status: v.status === 'paga' ? '' : v.status, pag: [...new Set((v.pagamentos || []).filter(p => p.status === 'aprovado').map(p => FORMA[p.forma] || p.forma))].join(', '),
    itens: (v.venda_itens || []).slice().sort((a, b) => a.seq - b.seq).map(i => ({ q: (+i.quantidade).toLocaleString('pt-BR', { maximumFractionDigits: 3 }), nome: nomeP(i.produto_id), un: +i.quantidade !== 1 ? i.preco_unit : 0, sub: Math.round(+i.quantidade * i.preco_unit) - (i.desconto || 0) })) }; });
  const nV = L.length, nI = L.reduce((s, v) => s + (v.venda_itens || []).reduce((a, i) => a + +i.quantidade, 0), 0);
  ent.titulo = nV ? `${nV === 1 ? 'Venda' : nV + ' vendas'} ${onde} ${quando} ${diaTx}`.replace(/\s+/g, ' ') : `Nenhuma venda ${onde} ${quando} ${diaTx}`.replace(/\s+/g, ' ');
  if (nV && pi.hora && pi.hora.m != null && !L.some(v => { const x = hl(v); return x.h === pi.hora.h && x.m === pi.hora.m; })) ent.analise.push(`Não houve venda exatamente ${quando}. Estas são as mais próximas.`);
  if (nV) ent.analise.push(nV === 1 ? `${nI.toLocaleString('pt-BR')} ${nI === 1 ? 'item' : 'itens'}: ${ent.vendas[0].itens.map(i => `${i.q} ${i.nome}`).join(', ')}.` : `${nI.toLocaleString('pt-BR')} itens no total.${!pi.hora && nV >= 12 ? ' Mostrando as 12 mais recentes.' : ''}`);
  ent.nota = 'Vendas de teste ficam de fora. Toque em Abrir para ver o dia inteiro em Vendas, com busca por produto.';
}
function pintarResp(C, nova) {
  const { $, esc } = C, el = $('#igResp'); if (!el) return;
  const L = G.chat || [];
  if (!L.length) { el.innerHTML = ''; return; }
  const hora = d => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  el.innerHTML = `<div class="ig-conv">${L.map((r, k) => `<div class="ig-par${k ? ' velho' : ''}"><div class="ig-eu"><span>${esc(r.q)}</span><small>${hora(r.em)}</small></div>
    <div class="ig-resp" ${k ? '' : 'role="status" aria-live="polite"'}><header><b>${esc(r.tipo === 'nada' && (r.ia || r.iaPend) ? (r.ia ? 'Análise do cérebro' : 'Analisando…') : r.titulo)}</b><span class="sp"></span>${r.ir ? `<button class="btn sm" data-rir="${k}">Abrir${svg('seta', 14)}</button>` : ''}<button class="ig-ib sm" data-rfa="${k}" title="Ouvir a resposta">${svg('som', 16)}</button></header>
    ${r.iaPend ? `<div class="ig-ia-pend"><i></i><i></i><i></i><span>Cruzando os dados com a IA…</span></div>` : ''}${r.ia ? `<div class="ig-ia-r"><div class="ig-ctx">Resposta com IA</div>${iaHtml(esc, r.ia)}</div>` : ''}${r.iaErro ? `<p class="ig-ia-err">IA indisponível: ${esc(r.iaErro)} Abaixo, a resposta do motor interno.</p>` : ''}
    ${r.ia ? `<details class="ig-mot"${r.tipo === 'nada' ? ' hidden' : ''}><summary>Números do motor interno</summary>` : ''}${r.contexto ? `<div class="ig-ctx">Seguindo a conversa</div>` : ''}${r.analise?.length ? `<ul class="ig-an">${r.analise.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${r.pend ? `<div class="ig-ia-pend"><i></i><i></i><i></i><span>Procurando as vendas e os produtos…</span></div>` : ''}${r.vendas?.length ? `<div class="ig-vds">${r.vendas.map(v => `<div class="ig-vd"><div class="ig-vd-h"><b class="num">${esc(v.hora)}</b><span>${esc(v.loja)}${v.pag ? ' · ' + esc(v.pag) : ''}${v.status ? ` · <em>${esc(v.status)}</em>` : ''}</span><b class="num">${esc(C.brl(v.total))}</b></div>${v.itens.map(i => `<div class="ig-vd-i"><span class="num">${esc(i.q)}×</span><span>${esc(i.nome)}</span><span class="num mu">${i.un ? esc(C.brl(i.un)) + ' un.' : ''}</span><span class="num">${esc(C.brl(i.sub))}</span></div>`).join('') || '<div class="ig-vd-i"><span></span><span class="mu">Sem itens gravados</span></div>'}</div>`).join('')}</div>` : ''}
    ${r.linhas.length ? `<dl>${r.linhas.map(([a, b, c]) => `<dt class="${c === 'tot' ? 'tot' : ''}">${esc(a)}</dt><dd class="${c || ''}">${esc(b)}</dd>`).join('')}</dl>` : ''}${r.nota ? `<p>${esc(r.nota)}</p>` : ''}${r.ia ? '</details>' : ''}${!k && r.seguir?.length ? `<div class="ig-seg">${r.seguir.map(t => `<button type="button" data-seg="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}</div></div>`).join('')}
    <div class="ig-conv-f"><button class="lnk" id="igLimpa">Limpar conversa</button></div></div>`;
  el.querySelectorAll('[data-rir]').forEach(b => b.onclick = () => irOrdem(C, L[+b.dataset.rir].ir));
  el.querySelectorAll('[data-rfa]').forEach(b => b.onclick = () => falar(textoFalado(L[+b.dataset.rfa])));
  el.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => perguntar(C, b.dataset.seg));
  $('#igLimpa').onclick = () => { G.chat = []; G.ctx = null; speechSynthesis?.cancel?.(); pintarResp(C); };
  if (nova) { const p = el.querySelector('.ig-par'); const t = p.getBoundingClientRect(); if (t.top < 0 || t.top > innerHeight - 160) p.scrollIntoView({ behavior: 'smooth', block: 'center' }); p.classList.add('nova'); }
}

// ---------------- voz: ouvir (reconhecimento do navegador) e falar (síntese do navegador), sem serviço externo ----------------
const usarIA = () => { try { return localStorage.getItem('igIA') !== '0'; } catch (e) { return true; } };
// texto da IA: linhas com "- " viram tópicos, o resto vira parágrafo; negrito simples com **
function iaHtml(esc, t) {
  const neg = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  let h = '', lista = [];
  const fecha = () => { if (lista.length) { h += `<ul>${lista.map(li => `<li>${neg(li)}</li>`).join('')}</ul>`; lista = []; } };
  for (const l of String(t).split(/\n+/)) { const m = l.match(/^\s*[-•*]\s+(.*)/); if (m) lista.push(m[1]); else if (l.trim()) { fecha(); h += `<p>${neg(l.trim())}</p>`; } }
  fecha(); return h;
}
const RecVoz = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
try { G.falar = localStorage.getItem('igFalar') === '1'; } catch (e) { G.falar = false; }
function textoFalado(r) {
  if (r.ia) return r.ia.replace(/^\s*[-•]\s*/gm, '').replace(/\*\*/g, '').replace(/\s+/g, ' ');
  const an = (r.analise || []).join(' ');
  const nL = an ? 3 : 6, lim = r.linhas.filter(l => l[1] !== '—').slice(0, nL).map(([a, b]) => `${a}: ${b}`).join('. ');
  const resto = r.linhas.length > nL ? ` E mais ${r.linhas.length - nL} na tela.` : '';
  return `${r.titulo}. ${an} ${lim}${lim ? '.' : ''}${resto} ${an ? '' : r.nota || ''}`.replace(/·/g, ',').replace(/\s+/g, ' ');
}
function falar(t, fim) {
  const sy = window.speechSynthesis; if (!sy) { fim?.(); return; }
  sy.cancel();
  const u = new SpeechSynthesisUtterance(t);
  u.lang = 'pt-BR'; u.rate = 1.05;
  const v = sy.getVoices().find(x => /pt(-|_)BR/i.test(x.lang) && /google|natural|online/i.test(x.name)) || sy.getVoices().find(x => /pt(-|_)BR/i.test(x.lang));
  if (v) u.voice = v;
  u.onend = () => fim?.(); u.onerror = () => fim?.();
  sy.speak(u);
}
function estadoMic(C, st) {
  const b = C.$('#igMic'), i = C.$('#igQ'); if (!b) return;
  b.classList.toggle('on', st === 'ouvindo'); b.classList.toggle('vivo', !!G.voz);
  b.title = G.voz ? 'Parar a conversa por voz' : 'Conversar por voz';
  if (i) i.placeholder = st === 'ouvindo' ? 'Ouvindo… fale à vontade, eu espero você terminar' : st === 'falando' ? 'Respondendo…' : 'Pergunte sobre vendas, faltas, metas ou como usar o sistema…';
}
function iniciarVoz(C) {
  if (!RecVoz) { C.toast('Este navegador não ouve voz. Use o Chrome ou o Edge.'); return; }
  G.voz = true; G.vozVazio = 0; ouvir(C);
}
function pararVoz(C) {
  G.voz = false; try { G.rec?.abort(); } catch (e) { /* já parado */ }
  window.speechSynthesis?.cancel(); estadoMic(C, '');
}
// ouve em modo contínuo e só responde depois de ~2 s de silêncio: pausas curtas no meio da frase não cortam a pergunta
const SILENCIO = 2200;
function ouvir(C) {
  if (!G.voz || !document.getElementById('igMic')) { G.voz = false; return; }
  const rec = new RecVoz(); G.rec = rec;
  rec.lang = 'pt-BR'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
  let texto = '', timer = null, falou = false;
  const i = () => C.$('#igQ');
  rec.onresult = e => {
    let fin = '', tmp = '';
    for (const r of e.results) (r.isFinal ? (fin += r[0].transcript + ' ') : (tmp += r[0].transcript));
    texto = (fin + tmp).replace(/\s+/g, ' ').trim();
    if (texto) falou = true;
    const el = i(); if (el) el.value = texto;
    clearTimeout(timer);
    timer = setTimeout(() => { try { rec.stop(); } catch (x) { /* já parou */ } }, SILENCIO);
  };
  rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { C.toast('Libere o microfone para o Painel no navegador (ícone do cadeado ao lado do endereço).'); pararVoz(C); } };
  rec.onend = () => {
    clearTimeout(timer);
    if (G.rec !== rec) return;
    if (!G.voz) { estadoMic(C, ''); return; }
    const t = texto.trim();
    if (!t) { if (falou || ++G.vozVazio < 3) ouvir(C); else { pararVoz(C); C.toast('Conversa por voz encerrada'); } return; }
    G.vozVazio = 0;
    if (/^(parar|pare|chega|tchau|obrigad[oa]|encerrar|sair)\b/i.test(t)) { pararVoz(C); falar('Até mais.'); return; }
    const r = perguntar(C, t, true);
    estadoMic(C, 'falando');
    (r?.iaPromise || Promise.resolve()).then(() => falar(r ? textoFalado(r) : 'Não entendi.', () => { if (G.voz) setTimeout(() => ouvir(C), 300); else estadoMic(C, ''); }));
  };
  try { rec.start(); estadoMic(C, 'ouvindo'); } catch (e) { pararVoz(C); }
}

// ---------------- "Pensando agora": escreve um insight por vez ----------------
function feed(C) {
  const { $, esc } = C, el = $('.ig-feed');
  if (!el) return;
  clearInterval(G.timer);
  const ins = G.ins, R = G.A.resumo;
  const stat = `Analisou ${nf(R.vendas90)} itens vendidos em ${R.lojasComDados} ${R.lojasComDados === 1 ? 'loja' : 'lojas'} (${Math.min(90, R.diasRede)} dias) · atualizado ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  if (!ins.length) {
    el.innerHTML = `<div class="ig-feed-h"><b>Pensando agora</b><span class="ig-live"><i></i>ao vivo</span></div><div class="ig-now"><div class="ig-k info">${svg('star', 14)}Tudo certo</div><h3>Nada urgente por aqui.</h3><p>Sigo de olho nas vendas e no estoque de cada loja.</p></div><div class="ig-stat">${esc(stat)}</div>`;
    return;
  }
  const rot = { bad: 'Atenção', warn: 'Faça logo', info: 'Oportunidade' };
  el.innerHTML = `<div class="ig-feed-h"><b>Pensando agora</b><span class="ig-live"><i></i>ao vivo</span><span class="sp"></span><span class="mu sm" id="igPos"></span>
    <div class="ig-fctl"><button class="ig-ib sm" id="igFAnt" title="Anterior" aria-label="Anterior">${svg('ant', 16)}</button><button class="ig-ib sm" id="igFPau" aria-label="Pausar">${svg(G.feedPausa ? 'play' : 'pausa', 16)}</button><button class="ig-ib sm" id="igFProx" title="Próximo" aria-label="Próximo">${svg('prox', 16)}</button></div></div>
    <div class="ig-now" id="igNow"></div><div class="ig-hist" id="igHist"></div><div class="ig-stat">${esc(stat)}</div>`;
  const now = $('#igNow'), hist = $('#igHist'), pos = $('#igPos');
  let i = G.feedI % ins.length, tTyping = null;
  const mostra = () => {
    const x = ins[i];
    now.onclick = () => irPara(C, x);
    const ac = acaoDe(x);
    now.innerHTML = `<div class="ig-k ${x.nivel}">${svg(x.nivel, 14)}${rot[x.nivel]}</div><h3><span id="igTit"></span><span class="ig-car"></span></h3><p id="igTx" style="opacity:0;transition:opacity .4s">${esc(x.texto)}</p>${ac ? `<button class="btn sm pri ig-now-b" id="igNowB">${esc(ac)}</button>` : ''}`;
    const nb = now.querySelector('#igNowB'); if (nb) nb.onclick = ev => { ev.stopPropagation(); executar(C, x); };
    const tit = now.querySelector('#igTit'), alvo = x.titulo, reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let k = reduz ? alvo.length : 0;
    clearInterval(tTyping);
    const passo = () => { tit.textContent = alvo.slice(0, k); if (k >= alvo.length) { clearInterval(tTyping); const tx = now.querySelector('#igTx'); if (tx) tx.style.opacity = 1; } k += 2; };
    passo(); if (!reduz) tTyping = setInterval(passo, 22);
    pos.textContent = `${i + 1} de ${ins.length}`;
    const prox = [1, 2, 3].map(d => ins[(i + d) % ins.length]).filter((v, j, a) => ins.length > j + 1 && a.indexOf(v) === j);
    hist.innerHTML = prox.map(y => `<button data-h="${ins.indexOf(y)}"><i class="ig-b ${y.nivel}"></i><span>${esc(y.titulo)}</span></button>`).join('');
    hist.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { i = +b.dataset.h; G.feedI = i; mostra(); reinicia(); });
  };
  // passa sozinho a cada 9 s; para quando o mouse está em cima ou quando o dono pausa
  let sobre = false;
  const reinicia = () => { clearInterval(G.timer); G.timer = setInterval(() => { if (!document.body.contains(now)) { clearInterval(G.timer); clearInterval(tTyping); return; } if (G.feedPausa || sobre) return; i = (i + 1) % ins.length; G.feedI = i; mostra(); }, 9000); };
  const vai = d => { i = (i + d + ins.length) % ins.length; G.feedI = i; mostra(); reinicia(); };
  const pau = $('#igFPau');
  const pintaPau = () => { pau.innerHTML = svg(G.feedPausa ? 'play' : 'pausa', 16); pau.title = G.feedPausa ? 'Continuar passando' : 'Pausar'; pau.setAttribute('aria-label', pau.title); el.classList.toggle('pausado', !!G.feedPausa); const lv = el.querySelector('.ig-live'); if (lv) lv.lastChild.textContent = G.feedPausa ? 'pausado' : 'ao vivo'; };
  pau.onclick = () => { G.feedPausa = !G.feedPausa; pintaPau(); };
  $('#igFAnt').onclick = () => vai(-1); $('#igFProx').onclick = () => vai(1);
  el.onmouseenter = () => { sobre = true; }; el.onmouseleave = () => { sobre = false; };
  pintaPau(); mostra(); reinicia();
}

// ---------------- abas ----------------
// o botão de cada ordem diz o que ele faz
function botaoDe(ir) {
  if (!ir) return 'Abrir';
  if (ir.rotulo) return ir.rotulo;
  const a = { abs: 'Montar lista', compra: 'Ver pedido', minmax: 'Revisar sugestões', loja: 'Ver produtos', margem: 'Corrigir preços', parado: 'Ver parados', meta: 'Ver metas' }, t = { nf: 'Lançar notas', cp: 'Ver contas', cx: 'Ver caixas', vid: 'Assistir', mov: 'Ver movimentações', fin: 'Abrir Financeiro', vend: 'Ver vendas', cfg: 'Configurar', pf: 'Ver portfólios', est: 'Ver estoque', app: 'Ver pedidos', abs: 'Montar lista' };
  return ir.tela ? (t[ir.tela] || 'Abrir') : (a[ir.aba] || 'Abrir');
}
function aba(C) {
  const f = { meta: abaMeta, seg: abaSeg, abs: abaAbs, loja: abaLoja, compra: abaCompra, minmax: abaMinmax, essencial: abaEssencial, parado: abaParado, margem: abaMargem }[G.modo || G.aba] || abaLoja;
  C.$('#igCtl').innerHTML = '';
  f(C);
}
const nomeP = (C, p, ess) => `<span class="ig-pn">${ess ? `<span class="ig-st" title="Não pode faltar">${svg('star', 14)}</span>` : ''}<b>${C.esc(C.bonito(p.nome))}</b></span>`;
const vazio = (t) => `<tr><td colspan="9" class="vazio">${t}</td></tr>`;

// ---------------- abastecimento pela inteligência ----------------
// Monta a lista de cada loja pelo que ela vende e pelo que tem, confere com o CD e já diz o que comprar.
// "Registrar" tira do CD e põe na loja (duas linhas em estoque_mov com a mesma referência).
function listaAbs(A, lojaId) {
  const ord = { sumiu: 0, falta: 0, acaba: 1, ok: 2, sem_saldo: 2, novo: 2, parado: 3 };
  const L = A.itensLoja.filter(x => x.loja.id === lojaId && x.levar > 0 && x.status !== 'parado')
    .map(x => ({ ...x, q: G.absQ.get(lojaId + '|' + x.p.id) ?? x.levar }));
  L.sort((a, b) => (ord[a.status] - ord[b.status]) || (!!b.essencial - !!a.essencial) || (b.r - a.r));
  return L;
}
// saldo do CD no abastecimento: o que o PagNow registra (entra pelas notas). Negativo aparece como está.
function cdDe(A, pid) {
  if (!A.cd) return { q: null };
  const s = A.saldoCD ? A.saldoCD(pid) : A.saldoDe(A.cd.id, pid);
  return { q: s.q, incerto: s.fonte === 'incerto' };
}
const MODOS_ABS = [['ideal', 'Inteligência', 'Completa até o máximo ou até cobrir a venda até a próxima visita, o que for maior.'], ['max', 'Até o máximo', 'Leva o que falta para chegar ao máximo de cada produto.'], ['min', 'Só o mínimo', 'Leva só o que está abaixo do mínimo, até chegar nele.'], ['vendido', 'Pelo que vende', 'Repõe o que a loja vende até a próxima visita.']];
async function salvarOpcaoAbs(C, mud) {
  const cfg = { ...(G.intel?.cfg || {}), ...mud };
  try { await salvarIntel(C, { cfg }); G.intel = { ...(G.intel || {}), cfg }; G.absQ = new Map(); await carregarJa(C); redesenhar(C); }
  catch (e) { C.toast('Não foi possível salvar a opção: ' + e.message); }
}
function abaAbs(C) {
  const { $, esc, brl } = C, A = G.A;
  G.absQ = G.absQ || new Map();
  if (!A.lojas.some(l => l.id === G.loja)) G.loja = (A.lojas.find(l => A.infoLoja.has(l.id)) || A.lojas[0])?.id || '';
  const conta = new Map(A.lojas.map(l => [l.id, A.itensLoja.filter(x => x.loja.id === l.id && x.levar > 0 && x.status !== 'parado').length]));
  $('#igCtl').innerHTML = `<select id="igLojaA" style="width:240px">${A.lojas.map(l => `<option value="${l.id}" ${l.id === G.loja ? 'selected' : ''}>${esc(l.nome)} (${conta.get(l.id)})</option>`).join('')}</select>
    <button class="btn sm" id="igAbsCop">Copiar lista</button><button class="btn sm" id="igAbsImp">Imprimir</button><button class="btn sm" id="igAbsReg">Registrar abastecimento</button><button class="btn sm pri" id="igAbsEnv">Enviar para o abastecedor</button>`;
  $('#igLojaA').onchange = e => { G.loja = e.target.value; aba(C); };
  const loja = A.lojas.find(l => l.id === G.loja), L = listaAbs(A, G.loja), conf = A.confianca.get(G.loja);
  const modo = A.cfg.abs_modo || 'ideal', novos = A.cfg.abs_novos !== false, limita = A.cfg.abs_limitar_cd !== false;
  // o que o CD não cobre (o que a loja precisa e o CD não tem) e o pedido sugerido para esses produtos
  const comp = new Map(A.compra.map(x => [x.p.id, x]));
  const faltaCD = A.itensLoja.filter(x => x.loja.id === G.loja && x.status !== 'parado' && (x.pedido ?? x.levar) > 0)
    .map(x => ({ x: { ...x, q: x.pedido ?? x.levar }, cd: cdDe(A, x.p.id) })).filter(o => o.cd.q != null && Math.max(0, o.cd.q) < o.x.q);
  const semCD = L.filter(x => cdDe(A, x.p.id).q == null).length, nNovos = L.filter(x => x.status === 'novo').length;
  const incerta = conf?.ok === false;
  const opcoes = `<section class="card ig-absop" style="margin-bottom:14px"><div class="row" style="align-items:center;gap:12px;flex-wrap:wrap">
      <span class="mu sm" style="font-weight:600">Como montar a lista</span>
      <div class="fnseg fnseg-s" id="igAbsModo">${MODOS_ABS.map(([k, t, d]) => `<button data-m="${k}" class="${modo === k ? 'on' : ''}" title="${esc(d)}">${t}</button>`).join('')}</div>
      <span class="sp"></span>
      <label class="sm" style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="igAbsNovos" ${novos ? 'checked' : ''}>Incluir novos do CD</label>
      <label class="sm" style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="igAbsLim" ${limita ? 'checked' : ''}>Só o que o CD tem</label>
    </div><p class="mu sm" style="margin:8px 0 0">${esc((MODOS_ABS.find(m => m[0] === modo) || MODOS_ABS[0])[2])}${incerta && modo !== 'vendido' ? ' Nesta loja o estoque ainda não está controlado, então vale "Pelo que vende".' : ''} Vale para todas as lojas e para a lista gerada no celular do abastecedor.</p></section>`;
  $('#igAba').innerHTML = `${opcoes}${incerta ? `<div class="ig-aviso">${svg('bad', 18)}<div>O estoque da ${esc(loja.nome)} ainda não está organizado no PagNow, então esta lista repõe o que a loja vende até o próximo abastecimento. Quando o estoque da loja estiver certo, ela passa a completar cada produto até o ideal.</div></div>` : ''}
    <div class="grid4 ig-kpi">
      <div class="kpi"><span>Produtos para levar</span><b class="num">${nf(L.length)}</b><small>${nNovos ? `${nf(nNovos)} ${nNovos === 1 ? 'novo' : 'novos'} na loja` : 'a quantidade de cada um está na lista'}</small></div>
      <div class="kpi"><span>Urgentes</span><b class="num" style="color:${L.some(x => x.status === 'falta' || x.status === 'sumiu') ? 'var(--badt)' : 'inherit'}">${nf(L.filter(x => x.status === 'falta' || x.status === 'sumiu').length)}</b><small>em falta ou pararam de vender</small></div>
      <div class="kpi"><span>O CD não cobre</span><b class="num" style="color:${faltaCD.length ? 'var(--warnt)' : 'inherit'}">${nf(faltaCD.length)}</b><small>${faltaCD.length ? 'veja a compra abaixo' : semCD ? `${nf(semCD)} sem saldo confiável no CD` : 'o CD tem tudo'}</small></div>
      ${(() => { const j = janelaLoja(G.ag, loja.id, hojeD()); return j ? `<div class="kpi"><span>Carro passa na loja</span><b class="num" style="font-size:20px">${diaTxt(j.v1, hojeD())}</b><small>lista dura até ${diaTxt(j.v2, hojeD())} (agenda da Logística)</small></div>` : `<div class="kpi"><span>Próximo abastecimento</span><b class="num" style="font-size:20px">em ${A.cfg.ciclo_abastecimento} dias</b><small>cadastre os dias na Logística</small></div>`; })()}
    </div>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">Vende</th><th class="n">Na loja</th><th class="n">No CD</th><th class="n">Levar</th><th class="ig-hm">Por quê</th></tr></thead><tbody>
    ${L.map(x => { const cd = cdDe(A, x.p.id), curto = cd.q != null && cd.q < x.q;
      const why = x.status === 'novo' ? 'Novo na loja: chegou no CD' : x.status === 'sumiu' ? 'Parou de vender: provável falta' : x.status === 'falta' ? 'Em falta' : x.status === 'acaba' ? `Acaba ${quandoTxt(x.dias, A.hoje)}` : x.saldo == null || modo === 'vendido' ? `Venda até a próxima visita (${x.ciclo} dias)` : modo === 'max' ? `Completa até o máximo (${nf(x.max)})` : modo === 'min' ? `Abaixo do mínimo (${nf(x.min)})` : 'Completa até o ideal';
      const corta = x.pedido != null && x.levar < x.pedido ? ` · o CD só tem ${nf(Math.max(0, cd.q ?? 0))}` : '';
      return `<tr class="${x.status === 'falta' || x.status === 'sumiu' ? 'ig-x' : x.status === 'acaba' ? 'ig-w' : ''}"><td>${nomeP(C, x.p, x.essencial)}</td><td class="n num">${ritmoTxt(x.status === 'sumiu' ? x.rPrev : x.r)}</td>
      <td class="n num">${x.saldo == null ? '<span class="mu">—</span>' : nf(x.saldo)}</td><td class="n num">${cd.q == null ? '<span class="mu">—</span>' : `<span style="color:${curto ? 'var(--warnt)' : 'inherit'}">${nf(cd.q)}</span>`}</td>
      <td class="n"><input class="inp-s num" style="width:64px;text-align:right" inputmode="numeric" data-absq="${x.p.id}" value="${x.q}" aria-label="Levar"></td><td class="ig-hm ig-why">${x.status === 'novo' ? `<span class="ig-novo">${why}</span>` : why}${corta}</td></tr>`; }).join('') || vazio('Nada para levar a esta loja agora.')}
    </tbody></table></div>
    ${faltaCD.length ? `<h2 style="font-size:17px;margin:22px 0 10px">Comprar para o CD</h2><p class="mu sm" style="margin:-4px 0 10px">O CD não tem o suficiente para esta loja${limita ? ' (a lista acima leva só o que o CD tem)' : ''}. A quantidade já inclui o que a rede toda vai precisar até a próxima compra.</p>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">Precisa levar</th><th class="n">CD tem</th><th class="n">Comprar</th><th class="n ig-hm">Valor</th></tr></thead><tbody>
    ${faltaCD.map(({ x, cd }) => { const c = comp.get(x.p.id), q = c ? c.qtd : Math.ceil(x.q - Math.max(cd.q, 0));
      return `<tr><td>${nomeP(C, x.p, x.essencial)}${c?.fornecedor ? `<div class="ig-why">${esc(c.fornecedor)}</div>` : ''}</td><td class="n num">${nf(x.q)}</td><td class="n num">${nf(cd.q)}</td><td class="n num"><b>${nf(q)}</b>${c && c.fator > 1 ? ` <span class="mu">(${nf(c.caixas)} cx)</span>` : ''}</td><td class="n num ig-hm">${c ? brl(Math.round(c.valor)) : x.custo ? brl(Math.round(q * x.custo)) : '<span class="mu">sem custo</span>'}</td></tr>`; }).join('')}
    </tbody></table></div>` : ''}`;
  $('#igAba').querySelectorAll('[data-absq]').forEach(i => i.onchange = () => { const v = Math.max(0, Math.round(+String(i.value).replace(',', '.') || 0)); i.value = v; G.absQ.set(G.loja + '|' + i.dataset.absq, v); });
  $('#igAbsModo').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { if (b.dataset.m !== modo) salvarOpcaoAbs(C, { abs_modo: b.dataset.m }); });
  $('#igAbsNovos').onchange = e => salvarOpcaoAbs(C, { abs_novos: e.target.checked });
  $('#igAbsLim').onchange = e => salvarOpcaoAbs(C, { abs_limitar_cd: e.target.checked });
  const texto = () => { const l = listaAbs(A, G.loja).filter(x => x.q > 0); return `Abastecimento ${loja.nome} (${new Date().toLocaleDateString('pt-BR')})\n` + l.map(x => `${C.bonito(x.p.nome)}: ${x.q}`).join('\n') + `\nTotal: ${l.length} ${l.length === 1 ? 'produto' : 'produtos'}`; };
  $('#igAbsCop').onclick = async () => { try { await navigator.clipboard.writeText(texto()); C.toast('Lista copiada'); } catch (e) { C.toast('Não foi possível copiar'); } };
  $('#igAbsImp').onclick = () => window.print();
  $('#igAbsReg').onclick = () => registrarAbs(C, loja);
  $('#igAbsEnv').onclick = () => enviarAbastecedor(C);
}

// ---------------- lista do abastecedor ----------------
// Monta a lista do dia (lojas marcadas, na ordem da rota, com as quantidades desta tela) e grava em
// listas_abastecimento. O app do abastecedor mostra em "Abastecer loja › Lista do dia".
async function enviarAbastecedor(C) {
  const { esc, modal, fechar, toast, sb, S } = C, A = G.A, ag = G.ag, hoje = hojeD();
  if (!A.cd) { toast('Cadastre um CD para enviar a lista'); return; }
  const qtd = (lid, x) => G.absQ.get(lid + '|' + x.p.id) ?? x.levar;
  const contar = lid => A.itensLoja.filter(x => x.loja.id === lid && x.levar > 0 && x.status !== 'parado' && qtd(lid, x) > 0).length;
  const lojas = A.lojas.filter(l => !ag?.sem_rota?.[l.id]), deHoje = new Set(lojasDeHoje(A, ag, hoje).map(l => l.id));
  const marc = new Set(lojas.filter(l => deHoje.has(l.id) && contar(l.id)).map(l => l.id));
  modal(`<h2>Enviar para o abastecedor</h2><p class="mu">A lista vai para o app do abastecedor, em Abastecer loja › Lista do dia, separada por loja e na ordem da rota saindo do ${esc(A.cd.nome)}. As quantidades são as desta tela.</p>
    <div id="igEnvAb"></div>
    <label class="f" style="margin-top:12px">Para quem<select id="igEnvPara"><option value="">Todos os abastecedores</option></select></label>
    <p class="mu sm" style="margin:14px 0 6px">Lojas${deHoje.size ? ' (marcadas: dia de abastecimento hoje pela agenda da Logística)' : ' (nenhuma loja tem abastecimento hoje na agenda)'}</p>
    <div class="ig-envl">${lojas.map(l => { const n = contar(l.id); return `<label class="ig-envi ${n ? '' : 'off'}"><input type="checkbox" value="${l.id}" ${marc.has(l.id) ? 'checked' : ''} ${n ? '' : 'disabled'}><span>${esc(l.nome)}</span><small>${n ? `${n} ${n === 1 ? 'produto' : 'produtos'}` : 'nada para levar'}${deHoje.has(l.id) ? ' · hoje' : ''}</small></label>`; }).join('')}</div>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" id="igEnvN">Cancelar</button><button class="btn pri" id="igEnvS">Enviar lista</button></div>`);
  document.getElementById('igEnvN').onclick = fechar;
  // abastecedores e listas já enviadas hoje
  (async () => {
    const [ab, ls] = await Promise.all([sb.rpc('listar_abastecedores'), sb.from('listas_abastecimento').select('id,origem,para_user,criado_por_email,lojas,feito,status,criado_em').eq('empresa_id', S.emp.id).eq('dia', G.base.hoje).neq('status', 'cancelada').order('criado_em', { ascending: false })]);
    const sel = document.getElementById('igEnvPara'); if (!sel) return;
    const quem = new Map((ab.data || []).map(a => [a.user_id, a.email.split('@')[0]]));
    sel.insertAdjacentHTML('beforeend', (ab.data || []).filter(a => a.ativo).map(a => `<option value="${a.user_id}">${esc(a.email.split('@')[0])}</option>`).join(''));
    const el = document.getElementById('igEnvAb'); if (!el || !ls.data?.length) return;
    el.innerHTML = `<div class="ig-envj"><b>Já ${ls.data.length === 1 ? 'existe 1 lista' : `existem ${ls.data.length} listas`} para hoje</b>${ls.data.map(x => { const n = x.lojas.length, f = Object.keys(x.feito || {}).length; return `<div><span>${x.origem === 'app' ? 'Gerada no celular' : 'Enviada pelo Painel'}${x.para_user ? ' para ' + esc(quem.get(x.para_user) || 'abastecedor') : ' para todos'} às ${new Date(x.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span><small>${f} de ${n} ${n === 1 ? 'loja feita' : 'lojas feitas'}${x.status === 'concluida' ? ' · concluída' : ''}</small>${x.status === 'aberta' ? `<button class="lnk sm" data-envc="${x.id}">Cancelar</button>` : ''}</div>`; }).join('')}</div>`;
    el.querySelectorAll('[data-envc]').forEach(b => b.onclick = async () => { const r = await sb.from('listas_abastecimento').update({ status: 'cancelada' }).eq('id', b.dataset.envc).select('id'); if (r.error || !r.data?.length) { toast('Não foi possível cancelar'); return; } b.closest('div').querySelector('small').textContent = 'cancelada'; b.remove(); });
  })().catch(() => {});
  document.getElementById('igEnvS').onclick = async e => {
    const ids = [...document.querySelectorAll('.ig-envl input:checked')].map(i => i.value);
    if (!ids.length) { toast('Marque pelo menos uma loja'); return; }
    e.target.disabled = true; e.target.textContent = 'Montando a rota…';
    const lista = await montarLista(A, ag, lojas.filter(l => ids.includes(l.id)), qtd);
    const para = document.getElementById('igEnvPara').value || null;
    const r = await sb.from('listas_abastecimento').insert({ empresa_id: S.emp.id, dia: G.base.hoje, origem: 'painel', para_user: para, criado_por: S.user.id, criado_por_email: S.user.email || null, lojas: lista }).select('id').single();
    if (r.error) { e.target.disabled = false; e.target.textContent = 'Enviar lista'; toast(/listas_abastecimento|relation|schema cache/i.test(r.error.message) ? 'O envio de listas está sendo ligado no servidor. Tente de novo em alguns minutos.' : 'Não foi possível enviar: ' + r.error.message); return; }
    const n = lista.reduce((s, l) => s + l.itens.length, 0);
    fechar(); toast(`Lista enviada: ${lista.length} ${lista.length === 1 ? 'loja' : 'lojas'}, ${n} ${n === 1 ? 'produto' : 'produtos'}`);
  };
}
function registrarAbs(C, loja) {
  const { esc, modal, fechar, toast, sb, S } = C, A = G.A;
  if (!A.cd) { toast('Cadastre um CD para registrar o abastecimento'); return; }
  const l = listaAbs(A, loja.id).filter(x => x.q > 0);
  if (!l.length) { toast('Nada para levar nesta lista'); return; }
  const curtos = l.filter(x => { const c = cdDe(A, x.p.id); return c.q != null && c.q < x.q; }).length;
  modal(`<h2>Registrar abastecimento</h2><p class="mu">Tira ${l.length} ${l.length === 1 ? 'produto' : 'produtos'} do ${esc(A.cd.nome)} e coloca na ${esc(loja.nome)}, na quantidade de cada um da lista.</p>
    ${curtos ? `<div class="ig-aviso" style="margin-top:12px">${svg('bad', 18)}<div>${curtos} ${curtos === 1 ? 'produto fica' : 'produtos ficam'} negativo no CD (falta lançar a nota de compra ou ajustar o estoque).</div></div>` : ''}
    <p class="mu sm" style="margin-top:10px">Confira o que realmente saiu antes de confirmar. Se errar, dá para corrigir depois com um ajuste de estoque.</p>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" id="igRegN">Cancelar</button><button class="btn pri" id="igRegS">Confirmar</button></div>`);
  document.getElementById('igRegN').onclick = fechar;
  document.getElementById('igRegS').onclick = async e => {
    e.target.disabled = true; e.target.textContent = 'Registrando…';
    const ref = crypto.randomUUID(), linhas = [];
    for (const x of l) {
      linhas.push({ empresa_id: S.emp.id, local_id: A.cd.id, produto_id: x.p.id, tipo: 'transferencia_saida', quantidade: -x.q, custo_unit: x.custo || null, referencia: ref });
      linhas.push({ empresa_id: S.emp.id, local_id: loja.id, produto_id: x.p.id, tipo: 'transferencia_entrada', quantidade: x.q, custo_unit: x.custo || null, referencia: ref });
    }
    const r = await sb.from('estoque_mov').insert(linhas);
    if (r.error) { e.target.disabled = false; e.target.textContent = 'Confirmar'; toast('Não foi possível registrar: ' + r.error.message); return; }
    fechar(); toast(`Abastecimento da ${loja.nome} registrado`);
    for (const x of l) G.absQ.delete(loja.id + '|' + x.p.id);
    // a ordem de abastecimento desta loja fica feita na Central de ações
    if (G.base?.hoje) { const dia = G.base.hoje, todos = { ...(G.intel.feitos || {}) }, h = { ...(todos[dia] || {}) }; h['abs:' + loja.id] = { em: new Date().toISOString(), por: (S.user?.email || '').split('@')[0] }; todos[dia] = h; G.intel.feitos = todos; salvarIntel(C, { feitos: todos }).catch(() => {}); }
    try { await carregarJa(C); redesenhar(C); } catch (er) { /* a tela recarrega na próxima abertura */ }
  };
}

// usado pelos avisos do Painel: análise atual (carrega uma vez a cada 30 min)
export async function analiseParaAvisos(C) {
  await garantir(C, 30 * 60 * 1000);
  return { A: G.A, ins: insights(G.A, C.brl, C.bonito) };
}

function abaLoja(C) {
  const { $, esc } = C, A = G.A;
  if (!A.lojas.some(l => l.id === G.loja)) G.loja = (A.lojas.find(l => A.infoLoja.has(l.id)) || A.lojas[0])?.id || '';
  $('#igCtl').innerHTML = `<select id="igLoja" style="width:240px">${A.lojas.map(l => `<option value="${l.id}" ${l.id === G.loja ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select>
    <div class="fnseg fnseg-s" id="igFil">${[['atencao', 'Atenção'], ['vende', 'Com venda'], ['todos', 'Todos']].map(([k, t]) => `<button data-f="${k}" class="${G.filtro === k ? 'on' : ''}">${t}</button>`).join('')}</div><button class="btn sm pri" id="igLojaAbs">Abastecer esta loja</button>`;
  $('#igLoja').onchange = e => { G.loja = e.target.value; aba(C); };
  $('#igLojaAbs').onclick = () => { C.setLojaAbs?.(G.loja); C.ir('abs'); };
  $('#igFil').querySelectorAll('button').forEach(b => b.onclick = () => { G.filtro = b.dataset.f; aba(C); });
  let L = A.itensLoja.filter(x => x.loja.id === G.loja);
  if (G.filtro === 'atencao') L = L.filter(x => x.status === 'falta' || x.status === 'sumiu' || x.status === 'acaba');
  else if (G.filtro === 'vende') L = L.filter(x => x.r > 0);
  const ord = { falta: 0, sumiu: 0, acaba: 1, ok: 2, novo: 2, sem_saldo: 3, parado: 4 };
  L.sort((a, b) => (ord[a.status] - ord[b.status]) || ((a.dias ?? 999) - (b.dias ?? 999)) || (b.r - a.r));
  const info = A.infoLoja.get(G.loja);
  $('#igAba').innerHTML = `<div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">Vende</th><th class="n">Tem</th><th class="n">Acaba</th><th class="n">Levar</th><th class="n ig-hm">Máx.</th></tr></thead><tbody>
    ${L.slice(0, 300).map(x => `<tr class="${x.status === 'falta' || x.status === 'sumiu' ? 'ig-x' : x.status === 'acaba' ? 'ig-w' : ''}"><td>${nomeP(C, x.p, x.essencial)}</td>
      <td class="n num">${x.status === 'sumiu' ? `<span class="mu">era ${ritmoTxt(x.rPrev)}</span>` : ritmoTxt(x.r)}</td><td class="n num">${x.saldo == null ? '<span class="mu">—</span>' : nf(x.saldo)}${x.negativo ? ' <span class="ig-tag" title="Negativo no SAC">SAC −</span>' : ''}</td>
      <td class="n">${x.status === 'sumiu' ? '<b style="color:var(--badt)" title="Vendia e não vendeu nada nos últimos 7 dias">parou de vender</b>' : x.status === 'falta' ? '<b style="color:var(--badt)">em falta</b>' : x.r > 0 && x.saldo != null ? `<span style="color:${x.status === 'acaba' ? 'var(--warnt)' : 'inherit'};font-weight:${x.status === 'acaba' ? 700 : 400}">${quandoTxt(x.dias, A.hoje)}</span>` : '<span class="mu">—</span>'}</td>
      <td class="n num">${x.levar ? '<b>' + nf(x.levar) + '</b>' : '<span class="mu">—</span>'}</td><td class="n num ig-hm">${x.max || '<span class="mu">—</span>'}</td></tr>`).join('') || vazio(G.filtro === 'atencao' ? 'Nada em falta nem acabando nesta loja.' : 'Nenhum produto neste filtro.')}
    </tbody></table></div>
    <p class="mu sm" style="margin-top:10px">${info ? `Ritmo calculado com ${info.dias} dias de vendas, pesando mais a última semana${info.dias >= 28 ? ' e o dia da semana' : ''}.` : 'Esta loja ainda não tem vendas registradas.'} ${A.confianca.get(G.loja)?.ok === false ? `Estoque desta loja sem controle: "Levar" repõe o que vende em ${A.cfg.ciclo_abastecimento} dias.` : `"Levar" completa até o máximo ou até cobrir ${A.cfg.ciclo_abastecimento + A.cfg.seguranca} dias, o que for maior.`}</p>`;
}

function seletorModo(C) {
  const { $ } = C, el = $('#igCtl'), nF = Object.keys(G.ag?.fora_compra || {}).length; if (!el) return;
  // fora da compra: produtos sem venda na rede há mais de X dias (vale para todas as listas de compra)
  const lim = +(G.cfg?.compra_sem_venda_dias || 0), nSV = G.A.compraSemVenda?.length || 0;
  el.insertAdjacentHTML('afterbegin', `<label class="ig-sv" title="Produto que não vende há mais tempo que isso fica fora da lista de compras. Deixe vazio para incluir todos.">Não comprar sem venda há mais de<input class="inp-s num" id="igSemV" inputmode="numeric" value="${lim || ''}" placeholder="—" aria-label="Dias sem venda">dias${lim && nSV ? `<span class="pill warn" title="${C.esc(G.A.compraSemVenda.slice(0, 12).map(x => C.bonito(x.p.nome)).join(', '))}">${nSV} fora</span>` : ''}</label>`);
  $('#igSemV').onchange = async e => {
    const v = Math.max(0, Math.min(365, Math.round(+String(e.target.value).replace(',', '.') || 0)));
    e.target.disabled = true;
    try { await salvarIntel(C, { cfg: { ...(G.intel?.cfg || {}), compra_sem_venda_dias: v } }); G.intel = { ...(G.intel || {}), cfg: { ...(G.intel?.cfg || {}), compra_sem_venda_dias: v } }; await carregarJa(C); redesenhar(C); C.toast(v ? `Fora da compra: sem venda há mais de ${v} dias` : 'Todos os produtos voltam para a compra'); }
    catch (er) { e.target.disabled = false; C.toast('Não foi possível salvar: ' + er.message); }
  };
  if (!G.A.compra.length && !nF) return;
  el.insertAdjacentHTML('afterbegin', `<div class="fnseg fnseg-s" id="igModo">${[['agenda', 'Por agenda'], ['forn', 'Lista por fornecedor'], ...(nF ? [['fora', `Fora da lista (${nF})`]] : [])].map(([k, t]) => `<button data-m="${k}" class="${(G.compraModo || 'agenda') === k ? 'on' : ''}">${t}</button>`).join('')}</div>`);
  el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { G.compraModo = b.dataset.m; aba(C); });
}
// itens desta lista: tira os retirados só desta vez (ficam até recarregar a tela)
const listaCompra = () => G.A.compra.filter(x => !G.tirados?.has(x.p.id));
function abaCompra(C) {
  if (G.compraModo === 'fora') { abaCompraFora(C); return; }
  if (G.compraModo === 'forn' && G.A.compra.length) { abaCompraForn(C); return; }
  abaCompraAgenda(C); seletorModo(C); ligarTirar(C);
}
function abaCompraAgenda(C) {
  const { $, brl, esc } = C, A = G.A, L = listaCompra(), hoje = hojeD(), comAg = temAgendaCompra(G.ag);
  // grupos por agenda de fornecedor (ou um grupo só, sem agenda); dentro, urgentes primeiro
  const grupos = new Map();
  for (const x of L) { const k = x.agenda ? x.agenda.id : '-'; const g = grupos.get(k) || { ag: x.agenda, itens: [] }; g.itens.push(x); grupos.set(k, g); }
  const lista = [...grupos.values()].sort((a, b) => (a.ag?.ateP1 ?? 99) - (b.ag?.ateP1 ?? 99));
  const tot = L.reduce((s, x) => s + x.valor, 0);
  $('#igCtl').innerHTML = L.length ? `<button class="btn sm" id="igIAemb" title="Usa as notas de compra para dizer em que embalagem cada produto vem">${svg('ia', 16)}Preencher com a Inteligência</button><button class="btn sm" id="igCopiar">Copiar lista</button>` : '';
  const sugE = pid => G.fb?.emb?.prod[pid];
  const embCel = x => {
    const t = tipoEmb(x), pid = x.p.id, sg = sugE(pid);
    const extra = sg && sg.fator !== x.fator ? `<button class="ig-sug" data-usar="${pid}" data-f="${sg.fator}" title="Última nota de compra${sg.d ? ' de ' + sg.d.split('-').reverse().join('/') : ''}">Nota: ${sg.fator} un por embalagem · usar</button>`
      : x.fator > 1 && !G.ag.emb_ok[pid] ? `<button class="ig-sug" data-conf="${pid}" title="Confirme uma vez; depois a lista usa direto">Conferir: ${embNome(t, 1)} de ${x.fator}</button>` : '';
    return `<div class="ig-emb"><select data-embt="${pid}" aria-label="Embalagem de ${esc(C.bonito(x.p.nome))}">${Object.keys(EMB).map(k => `<option value="${k}" ${k === t ? 'selected' : ''}>${EMB[k][0]}</option>`).join('')}</select>${t !== 'un' ? `<span class="mu sm">de</span><input class="inp-s num" inputmode="numeric" data-fator="${pid}" value="${x.fator > 1 ? x.fator : ''}" placeholder="un" aria-label="Unidades por embalagem" title="Unidades em cada embalagem">` : ''}</div>${extra}`;
  };
  const topo = L.length ? [...L].sort((a, b) => (b.urgente - a.urgente) || (b.valor - a.valor))[0] : null;
  const conta = x => { const cob = x.agenda ? `${x.diasCobrir} dias até a entrega de ${diaTxt(x.agenda.a2, hoje)}` : `${x.diasCobrir} dias (Ajustes)`;
    return `${ritmoTxt(x.r)} × (${cob} + ${A.cfg.seguranca} de folga) = ${nf(x.alvo, 1)} − ${nf(x.saldoCD)} no CD${x.caminho ? ` − ${nf(x.caminho)} a caminho` : ''}`; };
  const linha = x => `<tr class="${x.urgente ? 'ig-w' : ''}"><td>${nomeP(C, x.p, x.essencial)}<div class="ig-why">${esc(conta(x))}</div></td><td class="n num">${ritmoTxt(x.r)}</td><td class="n num">${nf(x.saldoCD)}</td>
      <td class="n ig-hm">${x.saldoCD <= 0 ? '<b style="color:var(--badt)">zerado</b>' : x.cobre > 120 ? '+4 meses' : x.cobre + ' dias'}</td>
      <td>${embCel(x)}</td>
      <td class="n"><b class="num">${x.fator > 1 ? `${nf(x.caixas)} ${embNome(tipoEmb(x), x.caixas)}` : `${nf(x.qtd)} un`}</b>${x.fator > 1 ? `<div class="ig-why num">${nf(x.qtd)} un</div>` : ''}</td><td class="n num">${brl(Math.round(x.valor))}</td><td class="n ig-act"><button class="ig-tira" data-tirar="${x.p.id}" title="Retirar da lista ou não contar mais" aria-label="Opções de ${esc(C.bonito(x.p.nome))}">${svg('x', 15)}</button></td></tr>`;
  const cab = `<thead><tr><th>Produto</th><th class="n">Rede vende</th><th class="n">CD tem</th><th class="n ig-hm">Cobre</th><th title="Como o produto é comprado: fardo, caixa, pacote… e quantas unidades vêm em cada um">Embalagem</th><th class="n">Comprar</th><th class="n">Valor</th><th class="ig-act"><span class="sr">Opções</span></th></tr></thead>`;
  const bloco = g => {
    const v = g.itens.reduce((s, x) => s + x.valor, 0), a = g.ag;
    const feitoHj = a && G.ag.pedidos.find(p => p.agenda === a.id && p.feito === G.base.hoje);
    const head = a ? `<div class="ig-grp"><div class="ig-grpi"><h3>${esc(a.id === 'geral' ? 'Compra geral' : a.nome)}</h3><p class="mu sm">Pedido ${diaTxt(a.p1, hoje)} · chega ${diaTxt(a.a1, hoje)} · próxima compra ${diaTxt(a.p2, hoje)}, entrega ${diaTxt(a.a2, hoje)}${a.minimo ? ` · pedido mínimo ${brl(a.minimo)}` : ''}</p></div>
      <div class="ig-grpb">${feitoHj ? `<span class="ig-pill ok" title="Já conta como a caminho">Pedido de hoje feito · chega ${diaTxt(dataDe(feitoHj.chega), hoje)}</span>` : ''}<span class="ig-pill ${a.ateP1 === 0 ? 'w' : ''}">${a.ateP1 === 0 ? 'Pedir hoje' : 'Pedir ' + diaTxt(a.p1, hoje)}</span>${a.minimo && v < a.minimo ? `<span class="ig-pill b" title="Abaixo do pedido mínimo">abaixo do mínimo</span>` : ''}<b class="num">${brl(Math.round(v))}</b>
      <button class="btn sm" data-zap="${esc(a.id)}">WhatsApp</button><button class="btn sm pri" data-ped="${esc(a.id)}">Pedido feito</button></div></div>` : '';
    return `${head}<div class="tblwrap" style="margin-bottom:18px"><table class="tbl ig-tbl">${cab}<tbody>${g.itens.map(linha).join('')}</tbody></table></div>`;
  };
  $('#igAba').innerHTML = L.length ? `<div class="ig-frase"><span class="ig-fi">${svg('info', 20)}</span><p>${esc(fraseCompra(topo, G.base.hoje, C.bonito))}</p></div>
    ${!comAg ? `<div class="ig-aviso">${svg('cal', 18)}<div>Ainda sem agenda de compras: a lista usa prazos fixos (${A.cfg.prazo_fornecedor} dias de entrega + ${A.cfg.ciclo_compra} até a próxima compra). <button class="lnk" id="igAgL">Cadastre os dias de pedido e entrega na Logística</button> para a conta ir até a próxima data real.</div></div>` : ''}
    ${avisoTirados()}${lista.map(bloco).join('')}
    <div class="ig-totl"><span>Total da lista</span><b class="num">${brl(Math.round(tot))}</b></div>
    <p class="mu sm" style="margin-top:10px">Cada compra precisa durar até chegar a próxima${comAg ? ', pela agenda de cada fornecedor na Logística' : ''}, mais ${A.cfg.seguranca} dias de folga, descontando o que o CD tem. Em "Embalagem", diga como o produto é comprado (fardo, caixa, pacote, saco, palete…) e quantas unidades vêm em cada um, ou clique em Preencher com a Inteligência para tirar das notas de compra. A quantidade passa a sair em embalagens fechadas e fica salva no produto.</p>`
    : `${avisoTirados()}<div class="tblwrap"><table class="tbl ig-tbl"><tbody>${vazio(G.tirados?.size ? 'Todos os produtos foram retirados desta lista.' : 'O CD cobre a venda das lojas até a próxima compra. Nada a pedir.')}</tbody></table></div>`;
  const al = $('#igAgL'); if (al) al.onclick = () => { try { sessionStorage.setItem('logAba', 'agenda'); } catch (e) { /* sem sessionStorage */ } C.ir('log'); };
  // texto que vai ao fornecedor: embalagem dele (igual ao PDF) e sem preço
  const fbJa = async () => { try { return await baseFornecedores(C); } catch (e) { return null; } };
  const texto = (g, fb) => `Pedido ${g.ag ? (g.ag.id === 'geral' ? '' : g.ag.nome + ' ') : ''}(${new Date().toLocaleDateString('pt-BR')})\n` + g.itens.map(x => `• ${C.bonito(x.p.nome)}: ${embTxt(qtdForn(x, fb ? escolhaDe(x, fb) : '', fb))}`).join('\n');
  const cp = $('#igCopiar');
  if (cp) cp.onclick = async () => { const fb = await fbJa(); try { await navigator.clipboard.writeText(lista.map(g => texto(g, fb)).join('\n\n')); C.toast('Lista copiada'); } catch (e) { C.toast('Não foi possível copiar'); } };
  $('#igAba').querySelectorAll('[data-zap]').forEach(b => b.onclick = async () => { const g = lista.find(x => x.ag?.id === b.dataset.zap); if (!g) return; const n = g.ag.zap ? (g.ag.zap.length <= 11 ? '55' + g.ag.zap : g.ag.zap) : ''; const w = window.open('', '_blank'); const fb = await fbJa(); const u = `https://wa.me/${n}?text=${encodeURIComponent(texto(g, fb))}`; if (w) w.location.href = u; else window.open(u, '_blank', 'noopener'); });
  // "Pedido feito": guarda o pedido com a data prevista de chegada; a Inteligência desconta o que está a caminho e avisa se não chegar
  $('#igAba').querySelectorAll('[data-ped]').forEach(b => b.onclick = () => {
    const g = lista.find(x => x.ag?.id === b.dataset.ped); if (!g) return;
    const row = G.ag.fornecedores.find(f => f.id === g.ag.id) || { id: 'geral', regra: 'apos', prazo: G.ag.compra_geral.prazo, modo: 'entrega' };
    const prev = chegada(row, hoje), v = g.itens.reduce((s, x) => s + x.valor, 0);
    C.modal(`<h2>Pedido feito: ${esc(g.ag.id === 'geral' ? 'Compra geral' : g.ag.nome)}</h2><p class="mu">${g.itens.length} produtos, ${brl(Math.round(v))}. A Inteligência passa a contar essa mercadoria como "a caminho" e avisa na Central de ações se não chegar na data.</p>
      <label class="f" style="margin-top:12px">${row.modo === 'retirada' ? 'Retirada prevista' : 'Entrega prevista'}<input type="date" id="igPedD" value="${isoDe(prev)}" min="${isoDe(hoje)}"></label>
      <p class="mu sm" style="margin-top:6px">${row.regra === 'ate' ? `Regra do fornecedor: até ${row.prazo} dias. O aviso de atraso sai depois dessa data.` : row.regra === 'data' ? 'Regra do fornecedor: data certa. Confira a data combinada.' : 'Calculada pela regra do fornecedor na Logística. Mude se combinou outra data.'}</p>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="igPedS">Salvar pedido</button></div>`);
    C.$('#igPedS').onclick = async e => {
      const d = C.$('#igPedD').value || isoDe(prev);
      e.target.disabled = true;
      try {
        const ped = { id: novoId(), agenda: g.ag.id, nome: g.ag.id === 'geral' ? 'Compra geral' : g.ag.nome, feito: isoDe(hoje), chega: d, itens: g.itens.map(x => [x.p.id, x.qtd]), valor: Math.round(v), recebido: null };
        G.ag = await salvarLogistica(C, log => { log.pedidos = [...(log.pedidos || []), ped]; return log; });
        C.fechar(); C.toast('Pedido salvo. Previsão: ' + d.split('-').reverse().join('/'));
        G.A = null; await carregarJa(C); redesenhar(C);
      } catch (er) { e.target.disabled = false; C.toast('Não foi possível salvar: ' + er.message); }
    };
  });
  // embalagem: tipo e unidades gravados no produto; a confirmação fica na agenda (emb_ok)
  const A2 = $('#igAba');
  A2.querySelectorAll('[data-embt]').forEach(sel => sel.onchange = () => {
    const pid = sel.dataset.embt, x = L.find(z => z.p.id === pid), t = sel.value;
    G.embTmp = { ...(G.embTmp || {}), [pid]: t };
    if (t === 'un') salvarEmb(C, pid, { tipo: 'un', fator: 1, ok: true });
    else if (x && x.fator > 1) salvarEmb(C, pid, { tipo: t, fator: x.fator, ok: true });
    else { aba(C); C.$(`[data-fator="${pid}"]`)?.focus(); }
  });
  A2.querySelectorAll('[data-fator]').forEach(i => i.onchange = () => {
    const v = Math.round(+String(i.value).replace(',', '.') || 0), pid = i.dataset.fator;
    if (i.value !== '' && (v < 1 || v > 10000)) { C.toast('Use de 1 a 10.000 unidades'); return; }
    i.disabled = true;
    const x = L.find(z => z.p.id === pid);
    salvarEmb(C, pid, { tipo: v > 1 ? (x ? tipoEmb(x, true) : 'caixa') : 'un', fator: v || 1, ok: true });
  });
  A2.querySelectorAll('[data-usar]').forEach(b => b.onclick = () => { const x = L.find(z => z.p.id === b.dataset.usar); salvarEmb(C, b.dataset.usar, { tipo: x ? tipoEmb(x, true) : 'caixa', fator: +b.dataset.f, ok: true }); });
  A2.querySelectorAll('[data-conf]').forEach(b => b.onclick = () => { const x = L.find(z => z.p.id === b.dataset.conf); salvarEmb(C, b.dataset.conf, { tipo: tipoEmb(x), fator: null, ok: true }); });
  const ie = $('#igIAemb'); if (ie) ie.onclick = () => preencherEmbalagens(C);
  // as sugestões da nota chegam depois (busca as notas uma vez a cada 5 minutos)
  if (!G.fb) baseFornecedores(C).then(() => { if ((G.modo || G.aba) === 'compra' && G.compraModo !== 'forn' && $('#igAba')) aba(C); }).catch(() => {});
}
// tipo de embalagem de um item da lista; semUn: quando vai ganhar unidades, nunca "unidade"
function tipoEmb(x, semUn) {
  const tmp = G.embTmp?.[x.p.id];
  if (tmp && (tmp !== 'un' || !semUn)) return tmp;
  if (x.fator > 1 || semUn) return G.ag.emb[x.p.id] || (x.emb && x.emb !== 'un' ? x.emb : embPadrao(x.p.nome));
  return 'un';
}
// grava embalagem: unidades e código no produto, tipo e conferência na agenda; depois recalcula a lista
async function salvarEmb(C, pid, { tipo, fator, ok }) {
  try {
    if (fator != null) {
      const r = await C.sb.from('produtos').update({ fator_embalagem: fator, unidade_compra: EMB[tipo][2] }).eq('id', pid).eq('empresa_id', C.S.emp.id).select('id');
      if (r.error || !r.data?.length) throw new Error(r.error?.message || 'sem permissão');
    }
    G.ag = await salvarLogistica(C, log => { log.emb = { ...(log.emb || {}) }; log.emb_ok = { ...(log.emb_ok || {}) }; if (tipo === 'un') { delete log.emb[pid]; delete log.emb_ok[pid]; } else { log.emb[pid] = tipo; if (ok) log.emb_ok[pid] = true; } return log; });
    if (G.embTmp) delete G.embTmp[pid];
    C.toast(tipo === 'un' ? 'Comprado por unidade' : fator != null ? `Salvo: ${embNome(tipo, 1)} de ${fator}` : 'Embalagem conferida');
  } catch (e) { C.toast('Não foi possível salvar: ' + e.message); }
  try { await carregarJa(C); redesenhar(C); } catch (e) { /* recarrega na próxima abertura */ }
}
// "Preencher com a Inteligência" na embalagem: lê as notas e mostra o que muda; nada é gravado sem o clique
async function preencherEmbalagens(C) {
  const { esc } = C, L = G.A.compra;
  C.modal('<h2>Preencher com a Inteligência</h2><p class="mu">Lendo as notas de compra…</p>');
  try { G.fb = null; await baseFornecedores(C); } catch (e) { C.modal(`<h2>Preencher com a Inteligência</h2><p class="mu">Não foi possível ler as notas: ${esc(e.message)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Fechar</button></div>`); return; }
  const lin = L.map(x => ({ x, sg: G.fb.emb.prod[x.p.id] })).filter(o => o.sg ? o.sg.fator !== o.x.fator || !G.ag.emb_ok[o.x.p.id] : o.x.fator > 1 && !G.ag.emb_ok[o.x.p.id]);
  if (!lin.length) { C.modal(`<h2>Preencher com a Inteligência</h2><p class="mu">${Object.keys(G.fb.emb.prod).length ? 'As embalagens da lista já batem com as notas de compra e estão conferidas.' : (G.fb.nXml ? 'As notas de compra lidas não trazem embalagem (fardo, caixa…) para os produtos desta lista: vieram por unidade. Preencha à mão o que for comprado fechado.' : 'Ainda não há notas de compra com embalagem (fardo, caixa…). Preencha à mão; quando as notas chegarem, a Inteligência sugere sozinha.')}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Fechar</button></div>`); return; }
  C.modal(`<h2>Embalagens pelas notas de compra</h2><p class="mu">Para cada produto, a última nota diz quantas unidades vêm em cada embalagem. Confira o tipo, desmarque o que não estiver certo e clique em Usar. Depois disso a lista sai em embalagens fechadas.</p>
    <div class="ig-ial">${lin.map(({ x, sg }, i) => { const f = sg ? sg.fator : x.fator, t = (!G.ag.emb[x.p.id] && sg?.tipo) ? (sg.tipo === 'caixa' ? embPadrao(x.p.nome) : sg.tipo) : tipoEmb(x, true); return `<div class="ig-iar"><input type="checkbox" data-ie="${i}" checked aria-label="Usar"><div><b>${esc(C.bonito(x.p.nome))}</b><p>${sg ? `Nota${sg.d ? ' de ' + sg.d.split('-').reverse().join('/') : ''}: <em>${f} unidades</em> por embalagem${x.fator > 1 && x.fator !== f ? ` (hoje está ${x.fator})` : ''}` : `Já cadastrado com <em>${x.fator} unidades</em>, falta conferir`}</p></div>
      <select data-iet="${i}" aria-label="Tipo de embalagem">${Object.keys(EMB).filter(k => k !== 'un').map(k => `<option value="${k}" ${k === t ? 'selected' : ''}>${EMB[k][0]} de ${f}</option>`).join('')}</select></div>`; }).join('')}</div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="igIEok">Usar as marcadas</button></div>`);
  C.$('#igIEok').onclick = async e => {
    e.target.disabled = true; e.target.textContent = 'Salvando…';
    const marc = lin.map((o, i) => ({ ...o, t: document.querySelector(`[data-iet="${i}"]`)?.value || 'caixa', on: document.querySelector(`[data-ie="${i}"]`)?.checked })).filter(o => o.on);
    let ok = 0;
    for (const o of marc) {
      const f = o.sg ? o.sg.fator : o.x.fator;
      const r = await C.sb.from('produtos').update({ fator_embalagem: f, unidade_compra: EMB[o.t][2] }).eq('id', o.x.p.id).eq('empresa_id', C.S.emp.id).select('id');
      if (!r.error && r.data?.length) ok++;
    }
    try { G.ag = await salvarLogistica(C, log => { log.emb = { ...(log.emb || {}) }; log.emb_ok = { ...(log.emb_ok || {}) }; for (const o of marc) { log.emb[o.x.p.id] = o.t; log.emb_ok[o.x.p.id] = true; } return log; }); } catch (er) { C.toast('Não foi possível salvar a conferência: ' + er.message); }
    C.fechar(); C.toast(`${ok} ${ok === 1 ? 'embalagem salva' : 'embalagens salvas'}`);
    try { await carregarJa(C); redesenhar(C); } catch (er) { /* recarrega na próxima abertura */ }
  };
}

// ---------------- tirar da lista ----------------
function avisoTirados() {
  const n = G.tirados?.size || 0;
  return n ? `<div class="ig-tirados">${n} ${n === 1 ? 'produto retirado' : 'produtos retirados'} desta lista <button class="lnk" id="igDesTira">Desfazer</button></div>` : '';
}
function ligarTirar(C) {
  const A2 = C.$('#igAba'); if (!A2) return;
  const d = C.$('#igDesTira'); if (d) d.onclick = () => { G.tirados = new Set(); aba(C); };
  A2.querySelectorAll('[data-tirar]').forEach(b => b.onclick = () => {
    const x = G.A.compra.find(z => z.p.id === b.dataset.tirar); if (!x) return;
    const nome = C.esc(C.bonito(x.p.nome));
    C.modal(`<h2>${nome}</h2><p class="mu">O que fazer com este produto na lista de compras do CD?</p>
      <div class="ig-opts"><button class="ig-opt" id="igOpT"><b>Retirar desta lista</b><span>Só desta vez. A Inteligência volta a sugerir na próxima lista.</span></button>
      <button class="ig-opt" id="igOpF"><b>Não contar em listas de compras</b><span>Para o que não se compra mais ou chega de outro jeito. Fica em "Fora da lista" e você reativa quando quiser.</span></button></div>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancelar</button></div>`);
    C.$('#igOpT').onclick = () => { (G.tirados = G.tirados || new Set()).add(x.p.id); C.fechar(); aba(C); C.toast(`${C.bonito(x.p.nome)} retirado desta lista`); };
    C.$('#igOpF').onclick = async e => {
      e.currentTarget.disabled = true;
      try {
        G.ag = await salvarLogistica(C, log => { log.fora_compra = { ...(log.fora_compra || {}), [x.p.id]: isoDe(hojeD()) }; return log; });
        C.fechar(); C.toast(`${C.bonito(x.p.nome)} não entra mais nas listas de compra`);
        G.A = null; await carregarJa(C); redesenhar(C);
      } catch (er) { C.toast('Não foi possível salvar: ' + er.message); }
    };
  });
}
function abaCompraFora(C) {
  const { $, esc } = C, F = G.ag?.fora_compra || {};
  const prods = new Map((C.S.produtos || []).map(p => [p.id, p]));
  const L = Object.entries(F).map(([pid, d]) => ({ pid, d, p: prods.get(pid) })).sort((a, b) => String(a.p?.nome || '').localeCompare(String(b.p?.nome || '')));
  $('#igCtl').innerHTML = '';
  $('#igAba').innerHTML = `<div class="ig-frase"><span class="ig-fi">${svg('info', 20)}</span><p>Produtos que você tirou das listas de compra do CD. A Inteligência não sugere comprar nenhum deles, nem na lista por agenda, nem por fornecedor, nem no Pergunte. O abastecimento das lojas continua normal.</p></div>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">Fora desde</th><th class="n"></th></tr></thead><tbody>
    ${L.map(o => `<tr><td>${o.p ? nomeP(C, o.p, false) : '<span class="mu">Produto removido do cadastro</span>'}</td><td class="n num">${esc(o.d.split('-').reverse().join('/'))}</td><td class="n"><button class="btn sm" data-volta="${o.pid}">Voltar a contar</button></td></tr>`).join('') || vazio('Nenhum produto fora da lista.')}
    </tbody></table></div>`;
  seletorModo(C);
  $('#igAba').querySelectorAll('[data-volta]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try {
      G.ag = await salvarLogistica(C, log => { const f = { ...(log.fora_compra || {}) }; delete f[b.dataset.volta]; log.fora_compra = f; return log; });
      C.toast('Voltou para as listas de compra'); if (!Object.keys(G.ag.fora_compra).length) G.compraModo = 'agenda';
      G.A = null; await carregarJa(C); redesenhar(C);
    } catch (er) { b.disabled = false; C.toast('Não foi possível salvar: ' + er.message); }
  });
}

// ---------------- lista de compras por fornecedor ----------------
// Cada item mostra os fornecedores que já venderam aquele produto (notas de entrada, compras antigas ou cadastro manual)
// com o último preço pago. Você escolhe um por item e o PagNow monta um pedido por fornecedor: texto para WhatsApp ou PDF.
// notas de compra guardadas em XML (as que vieram da SEFAZ e do SAC Varejo): cada nota é lida uma vez e fica na memória
async function itensDasNotasXml(C) {
  const { sb, S } = C; if (typeof C.lerNFe !== 'function') return [];
  const so = v => String(v || '').replace(/\D/g, '');
  const r = await sb.from('nfe_recebidas').select('chave,emitente_cnpj,emitente_nome,emissao').eq('empresa_id', S.emp.id).eq('status', 'xml').gte('emissao', isoDe(new Date(Date.now() - 365 * 864e5))).order('emissao', { ascending: false }).limit(300);
  if (r.error || !r.data?.length) return [];
  const cache = G.xmlNotas || (G.xmlNotas = new Map()), falta = r.data.filter(n => !cache.has(n.chave));
  let i = 0;
  const ler = async () => {
    while (i < falta.length) {
      const n = falta[i++]; let its = [];
      try { const { data: f, error } = await sb.storage.from('notas').download(`${S.emp.id}/${n.chave}.xml`); if (!error && f) its = C.lerNFe(await f.text()).itens || []; } catch (e) { /* nota ilegível: fica de fora */ }
      cache.set(n.chave, its.map(t => ({ codigo: t.codigo, ean: t.eanUn || '', ean2: t.ean || '', uCom: t.uCom, qCom: t.qCom, fator: t.fator, desc: t.desc, custoUn: t.custoUn })));
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, falta.length) }, ler));
  const porEan = new Map(); for (const p of S.produtos || []) if (p.ean) porEan.set(p.ean, p.id); for (const c of S.codigos || []) if (c.ean) porEan.set(c.ean, c.produto_id);
  const porCod = new Map(); for (const c of S.codForn || []) porCod.set(so(c.fornecedor_cnpj) + '|' + c.codigo, c);
  const out = [];
  for (const n of r.data) {
    const cnpj = so(n.emitente_cnpj);
    for (const t of cache.get(n.chave) || []) {
      const cf = porCod.get(cnpj + '|' + t.codigo), pid = cf?.produto_id || porEan.get(t.ean) || porEan.get(t.ean2);
      if (!pid) continue;
      const fz = fatorDaNota({ ...t, fator: t.fator > 1 ? t.fator : (+cf?.fator > 1 ? +cf.fator : 1) });
      const custo = fz.fator > 1 && !(t.fator > 1) ? Math.round(t.custoUn / fz.fator) : t.custoUn;
      out.push({ produto_id: pid, fator: fz.fator, tipo: fz.tipo, emb_qtd: t.qCom, quantidade: t.qCom * fz.fator, custo_unit: custo, notas_entrada: { fornecedor_cnpj: cnpj, emissao: String(n.emissao || '').slice(0, 10), nome: n.emitente_nome || '' } });
    }
  }
  return out;
}
async function baseFornecedores(C) {
  if (G.fb && Date.now() - G.fb.em < 5 * 60 * 1000) return G.fb;
  const { sb, S } = C;
  const [fs, it] = await Promise.all([
    sb.from('fornecedores').select('id,cnpj,razao_social,nome_fantasia,telefone').eq('empresa_id', S.emp.id).order('nome_fantasia'),
    sb.from('notas_entrada_itens').select('produto_id,custo_unit,fator,quantidade,notas_entrada(fornecedor_cnpj,emissao,lancada_em)').eq('empresa_id', S.emp.id).order('criado_em', { ascending: false }).limit(5000),
  ]);
  const forn = (fs.data || []).map(f => ({ id: f.id, nome: f.nome_fantasia || f.razao_social || 'Fornecedor', cnpj: String(f.cnpj || '').replace(/\D/g, ''), tel: String(f.telefone || '').replace(/\D/g, '') }));
  const porCnpj = new Map(forn.map(f => [f.cnpj, f.id]));
  const por = new Map(); // produto -> Map(fornecedor -> { p, d, fonte })
  const por2 = (pid, fid, p, d, fonte) => { if (!pid || !fid) return; const m = por.get(pid) || new Map(); const a = m.get(fid); if (!a || (d && (!a.d || d > a.d))) m.set(fid, { p: p || (a && a.p) || 0, d: d || (a && a.d) || null, fonte }); por.set(pid, m); };
  for (const [pid, m] of Object.entries(G.ag?.prod_forn || {})) for (const [fid, v] of Object.entries(m)) por2(pid, fid, v.p, v.d, 'base');
  let xml = []; try { xml = await itensDasNotasXml(C); } catch (e) { /* segue só com as notas lançadas */ }
  // quem vendeu pelas notas mas ainda não está no cadastro de fornecedores entra como opção (marcado "das notas")
  const nomeNota = v => String(v || '').toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(Ltda|S\.?a\.?|Me|Epp|Eireli)\b\.?/gi, w => w.toUpperCase()).replace(/\b[^\s\daeiouáéíóúâêôãõ-]{2,5}\b/gi, w => w.toUpperCase()).trim();
  for (const x of xml) { const c = x.notas_entrada.fornecedor_cnpj; if (c && !porCnpj.has(c) && !G.ag?.forn_inativo?.[raizCnpj(c)]) { const f = { id: 'cnpj:' + c, nome: nomeNota(x.notas_entrada.nome) || 'Fornecedor ' + c, cnpj: c, tel: '', daNota: true }; forn.push(f); porCnpj.set(c, f.id); } }
  const todos = [...(it.data || []), ...xml].sort((a, b) => String(b.notas_entrada?.lancada_em || b.notas_entrada?.emissao || '').localeCompare(String(a.notas_entrada?.lancada_em || a.notas_entrada?.emissao || '')));
  for (const x of todos) { const n = x.notas_entrada; const fid = n && porCnpj.get(String(n.fornecedor_cnpj || '').replace(/\D/g, '')); por2(x.produto_id, fid, x.custo_unit, String(n?.lancada_em || n?.emissao || '').slice(0, 10) || null, 'nota'); }
  // fornecedor marcado "não compro mais" (Logística › Fornecedores) sai das opções; o histórico das notas continua guardado
  const inat = G.ag?.forn_inativo || {}, ativos = forn.filter(f => !inat[raizCnpj(f.cnpj)]);
  G.fb = { em: Date.now(), forn: ativos, por, emb: sugerirEmbalagens(todos, porCnpj), nXml: xml.length };
  return G.fb;
}
// fornecedores que já venderam o produto (notas, compras antigas, escolhas salvas), do menor último preço para o maior
const fornDoProduto = (x, fb) => [...(fb.por.get(x.p.id) || new Map()).entries()].filter(([fid]) => fb.forn.some(f => f.id === fid)).sort((a, b) => (a[1].p || 9e9) - (b[1].p || 9e9));
// quantidade como vai ao fornecedor: pela embalagem dele (manual na Logística ou da nota dele), senão pela do produto
function regraForn(x, fid, fb) { const m = G.ag.regra_pf?.[x.p.id]?.[fid], n = fb?.emb?.pf?.[x.p.id]?.[fid]; return { fator: m?.fator || n?.fator || x.fator, min: m?.min || 0, tipo: m?.tipo || null, daNota: !m?.fator && n?.fator && n.fator !== x.fator }; }
function qtdForn(x, fid, fb) {
  if (!fid) return { fator: x.fator, emb: x.caixas, qtd: x.qtd, tipo: tipoEmb(x), min: 0 };
  const r = regraForn(x, fid, fb), q = qtdNoFornecedor(x.precisa ?? x.qtd, x.fator, r);
  return { ...q, min: r.min, daNota: r.daNota, tipo: q.fator > 1 ? (r.tipo || tipoEmb(x, true)) : 'un' };
}
// texto da quantidade igual ao do PDF: "2 fardos de 24"; "un" só para o que é comprado por unidade
const embTxt = q => (q.fator > 1 ? `${nf(q.emb)} ${embNome(q.tipo, q.emb)} de ${q.fator}` : `${nf(q.qtd)} un`);
// escolha: a sua (salva ao gerar as listas); senão, se as notas mostram um fornecedor só, ele; com mais de um, fica para você orçar
function escolhaDe(x, fb) {
  const e = G.ag?.escolha?.[x.p.id];
  if (e && fb.forn.some(f => f.id === e)) return e;
  const k = fornDoProduto(x, fb);
  if (k.length === 1) return k[0][0];
  if (k.length > 1) return '';
  const ag = x.agenda && G.ag?.fornecedores.find(f => f.id === x.agenda.id);
  return ag?.fornecedor_id && fb.forn.some(f => f.id === ag.fornecedor_id) ? ag.fornecedor_id : '';
}
async function abaCompraForn(C) {
  const { $, esc, brl } = C, A = G.A, L = listaCompra();
  $('#igAba').innerHTML = '<p class="vazio">Buscando fornecedores e últimos preços…</p>';
  let fb;
  try { fb = await baseFornecedores(C); } catch (e) { $('#igAba').innerHTML = `<p class="vazio">Não foi possível buscar os fornecedores: ${esc(e.message)}</p>`; return; }
  if (G.compraModo !== 'forn' || !$('#igAba')) return;
  G.escolhaTmp = G.escolhaTmp || {};
  const esc2 = x => G.escolhaTmp[x.p.id] ?? escolhaDe(x, fb);
  const precoDe = (x, fid) => fb.por.get(x.p.id)?.get(fid)?.p || 0;
  const dBr = d => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '');
  const opcoes = x => {
    const m = fb.por.get(x.p.id) || new Map(), sel = esc2(x);
    const conhecidos = [...m.entries()].sort((a, b) => (a[1].p || 9e9) - (b[1].p || 9e9));
    const resto = fb.forn.filter(f => !m.has(f.id));
    return `<option value="">Escolher…</option>${conhecidos.length ? `<optgroup label="Já vendeu este produto">${conhecidos.map(([fid, v]) => { const f = fb.forn.find(z => z.id === fid); return f ? `<option value="${fid}" ${fid === sel ? 'selected' : ''}>${esc(f.nome)}${f.daNota ? ' (das notas)' : ''}${v.p ? ' · ' + brl(v.p) : ''}${v.d ? ' · ' + dBr(v.d) : ''}</option>` : ''; }).join('')}</optgroup>` : ''}
      <optgroup label="${conhecidos.length ? 'Outros fornecedores' : 'Fornecedores'}">${resto.filter(f => !f.daNota).map(f => `<option value="${f.id}" ${f.id === sel ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</optgroup>`;
  };
  // como cada fornecedor vende o produto: unidades por embalagem (manual ou da nota dele) e mínimo em embalagens
  const regraPar = (x, fid) => regraForn(x, fid, fb);
  const qf = x => qtdForn(x, esc2(x), fb);
  const dica = x => { const k = fornDoProduto(x, fb); if (!k.length) return '<div class="ig-why">sem compra nas notas</div>'; if (k.length === 1) return '<div class="ig-why">único fornecedor nas notas</div>';
    const f = fb.forn.find(z => z.id === k[0][0]); return `<div class="ig-why ig-orc">${k.length} fornecedores nas notas${k[0][1].p ? ` · menor ${brl(k[0][1].p)} (${esc(f?.nome || '')})` : ''}</div>`; };
  const qtxt = q => (q.fator > 1 ? `${nf(q.emb)} ${embNome(q.tipo, q.emb)} de ${q.fator} (${nf(q.qtd)} un)` : `${nf(q.qtd)} un`);
  const valor = x => { const p = precoDe(x, esc2(x)); return p ? p * qf(x).qtd : x.valor; };
  const semF = L.filter(x => !esc2(x)).length;
  $('#igCtl').innerHTML = '';
  $('#igAba').innerHTML = `<div class="ig-frase"><span class="ig-fi">${svg('forn', 20)}</span><p>A Inteligência olha as notas de compra: se o produto só veio de um fornecedor, ele já fica escolhido; se veio de mais de um, todos aparecem como opção com o último preço, e <b>Pedir orçamento</b> monta a cotação para cada um; <b>Preencher com a Inteligência</b> escolhe o de menor preço recente. Em "Mín." vai o pedido mínimo daquele fornecedor para o produto, em embalagens. Depois clique em <b>Gerar listas</b>: sai um pedido por fornecedor, pronto para WhatsApp ou PDF. Se um fornecedor não tiver o produto, troque aqui e gere de novo.</p></div>
    ${avisoTirados()}<div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">Comprar</th><th style="min-width:240px">Fornecedor</th><th class="n" title="Mínimo que este fornecedor vende do produto, em embalagens">Mín.</th><th class="n ig-hm">Último preço</th><th class="n">Valor</th><th class="ig-act"><span class="sr">Opções</span></th></tr></thead><tbody>
    ${L.map(x => { const p = precoDe(x, esc2(x)), q = qf(x); return `<tr class="${x.urgente ? 'ig-w' : ''}"><td>${nomeP(C, x.p, x.essencial)}</td><td class="n"><b class="num" data-q="${x.p.id}">${esc(qtxt(q))}</b>${q.subiu ? '<div class="ig-why">subiu para o mínimo</div>' : q.daNota ? '<div class="ig-why">embalagem da nota deste fornecedor</div>' : ''}</td>
      <td><select data-forn="${x.p.id}" aria-label="Fornecedor de ${esc(C.bonito(x.p.nome))}">${opcoes(x)}</select>${dica(x)}</td><td class="n"><input class="inp-s num ig-min" inputmode="numeric" data-pfmin="${x.p.id}" value="${q.min || ''}" placeholder="—" ${esc2(x) ? '' : 'disabled'} aria-label="Mínimo do fornecedor em embalagens"></td><td class="n num ig-hm">${p ? brl(p) + '<div class="ig-why">por unidade</div>' : '<span class="mu">—</span>'}</td><td class="n num">${brl(Math.round(valor(x)))}</td><td class="n ig-act"><button class="ig-tira" data-tirar="${x.p.id}" title="Retirar da lista ou não contar mais" aria-label="Opções de ${esc(C.bonito(x.p.nome))}">${svg('x', 15)}</button></td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="row" style="margin-top:14px"><span class="mu sm" id="igSemF">${semF ? `${semF} ${semF === 1 ? 'produto sem fornecedor escolhido' : 'produtos sem fornecedor escolhido'}` : 'Todos os produtos com fornecedor.'}</span><span class="sp"></span>${L.some(x => !esc2(x) && fornDoProduto(x, fb).length > 1) ? '<button class="btn" id="igOrc" title="Monta um pedido de cotação para cada fornecedor dos produtos que têm mais de uma opção">Pedir orçamento</button>' : ''}${fb.forn.some(f => f.daNota) ? `<button class="btn" id="igCadForn" title="Fornecedores que aparecem nas notas mas não estão cadastrados">${svg('ia', 16)}Cadastrar ${fb.forn.filter(f => f.daNota).length} das notas</button>` : ''}<button class="btn" id="igIAforn" title="Escolhe, em cada produto, o fornecedor com o menor preço nas compras dos últimos 120 dias">${svg('ia', 16)}Preencher com a Inteligência</button><button class="btn pri" id="igGerar">Gerar listas por fornecedor</button></div>
    <div id="igListas"></div>`;
  seletorModo(C); ligarTirar(C);
  $('#igAba').querySelectorAll('[data-pfmin]').forEach(i => i.onchange = async () => {
    const pid = i.dataset.pfmin, fid = esc2(L.find(z => z.p.id === pid)), v = Math.max(0, Math.min(10000, Math.round(+i.value || 0)));
    if (!fid) return;
    i.disabled = true;
    try { G.ag = await salvarLogistica(C, log => { log.regra_pf = { ...(log.regra_pf || {}) }; const m = { ...(log.regra_pf[pid] || {}) }; m[fid] = { ...(m[fid] || {}), min: v }; log.regra_pf[pid] = m; return log; }); C.toast(v ? `Mínimo de ${v} ${v === 1 ? 'embalagem' : 'embalagens'} salvo para este fornecedor` : 'Mínimo removido'); }
    catch (e) { C.toast('Não foi possível salvar: ' + e.message); }
    abaCompraForn(C);
  });
  $('#igIAforn').onclick = () => {
    const lim = isoDe(new Date(Date.now() - 120 * 864e5)); let n = 0;
    for (const x of L) {
      const m = fb.por.get(x.p.id); if (!m) continue;
      const rec = [...m.entries()].filter(([fid, v]) => v.p > 0 && (!v.d || v.d >= lim) && fb.forn.some(f => f.id === fid)).sort((a, b) => a[1].p - b[1].p)[0];
      if (rec && rec[0] !== esc2(x)) { G.escolhaTmp[x.p.id] = rec[0]; n++; }
    }
    abaCompraForn(C);
    C.toast(n ? `${n} ${n === 1 ? 'produto trocado' : 'produtos trocados'} para o menor preço recente. Confira e gere as listas.` : 'Os fornecedores escolhidos já são os de menor preço recente.');
  };
  $('#igAba').querySelectorAll('[data-forn]').forEach(s => s.onchange = () => {
    G.escolhaTmp[s.dataset.forn] = s.value;
    const x = L.find(z => z.p.id === s.dataset.forn), q = x && qf(x), el = $(`[data-q="${s.dataset.forn}"]`), mi = $(`[data-pfmin="${s.dataset.forn}"]`);
    if (q && el) el.textContent = qtxt(q); if (mi) { mi.disabled = !s.value; mi.value = q?.min || ''; }
    const n = L.filter(x => !esc2(x)).length; $('#igSemF').textContent = n ? `${n} ${n === 1 ? 'produto sem fornecedor escolhido' : 'produtos sem fornecedor escolhido'}` : 'Todos os produtos com fornecedor.';
    if ($('#igListas').innerHTML) gerar();
  });
  const empresa = C.S.emp.nome_exibicao || C.S.emp.razao_social || '';
  const texto = (f, itens) => `*Pedido de compra${empresa ? ' · ' + empresa : ''}*\nFornecedor: ${f.nome}\nData: ${new Date().toLocaleDateString('pt-BR')}\n\n` + itens.map(x => `• ${C.bonito(x.p.nome)}: ${embTxt(qf(x))}`).join('\n') + `\n\nObs.: quantidade em embalagens fechadas (fardo, caixa, pacote…) quando indicado. Se faltar algum item, por favor avise antes de faturar.`;
  const grupos = () => { const g = new Map(); for (const x of L) { const fid = esc2(x); if (!fid) continue; (g.get(fid) || g.set(fid, []).get(fid)).push(x); } return [...g.entries()].map(([fid, itens]) => ({ f: fb.forn.find(z => z.id === fid), itens })).filter(o => o.f); };
  const pdf = (f, itens) => {
    const w = window.open('', '_blank'); if (!w) { C.toast('Permita pop-ups para gerar o PDF'); return; }
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Pedido ${esc(f.nome)}</title><style>
      body{font:14px/1.45 Inter,Arial,sans-serif;color:#111;margin:32px}h1{font-size:22px;margin:0}p{margin:4px 0;color:#444}table{width:100%;border-collapse:collapse;margin-top:18px}
      th{font-size:11px;text-transform:uppercase;letter-spacing:.05em;text-align:left;color:#555;border-bottom:2px solid #111;padding:8px 6px}td{border-bottom:1px solid #ddd;padding:9px 6px}.n{text-align:right;font-variant-numeric:tabular-nums}
      .obs{margin-top:18px;font-size:12px;color:#444}.topo{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:4px solid #ffd60a;padding-bottom:12px}@media print{body{margin:14mm}}</style></head><body>
      <div class="topo"><div><h1>Pedido de compra</h1><p>${esc(empresa)}</p></div><div style="text-align:right"><p><b>${esc(f.nome)}</b></p><p>${new Date().toLocaleDateString('pt-BR')}</p></div></div>
      <table><thead><tr><th>Produto</th><th class="n">Quantidade</th><th class="n">Unidades</th></tr></thead><tbody>
      ${itens.map(x => `<tr><td>${esc(C.bonito(x.p.nome))}</td>${(() => { const q = qf(x); return `<td class="n">${embTxt(q)}</td><td class="n">${nf(q.qtd)}</td>`; })()}</tr>`).join('')}
      </tbody></table><p class="obs">Quantidade em fardos/caixas fechados quando indicado. Se faltar algum item, por favor avise antes de faturar.</p>
      <script>setTimeout(function(){print()},300)<\/script></body></html>`);
    w.document.close();
  };
  const gerar = () => {
    const G2 = grupos();
    $('#igListas').innerHTML = G2.length ? `<h2 style="font-size:17px;margin:24px 0 12px">Pedidos por fornecedor</h2>${G2.map((o, i) => `<div class="ig-lista"><div class="ig-grp"><div><h3>${esc(o.f.nome)}</h3><p class="mu sm">${o.itens.length} ${o.itens.length === 1 ? 'produto' : 'produtos'}</p></div><span class="sp"></span>
      <button class="btn sm" data-cp="${i}">Copiar texto</button><button class="btn sm" data-wz="${i}">WhatsApp</button><button class="btn sm pri" data-pdf="${i}">PDF</button></div><pre class="ig-pre">${esc(texto(o.f, o.itens))}</pre></div>`).join('')}` : '<p class="vazio">Escolha o fornecedor de pelo menos um produto.</p>';
    $('#igListas').querySelectorAll('[data-cp]').forEach(b => b.onclick = async () => { const o = G2[+b.dataset.cp]; try { await navigator.clipboard.writeText(texto(o.f, o.itens)); C.toast('Texto copiado: cole no WhatsApp'); } catch (e) { C.toast('Não foi possível copiar'); } });
    $('#igListas').querySelectorAll('[data-wz]').forEach(b => b.onclick = () => { const o = G2[+b.dataset.wz], ag = G.ag?.fornecedores.find(f => f.fornecedor_id === o.f.id); let n = ag?.zap || (/^\d{2}9\d{8}$/.test(o.f.tel) ? o.f.tel : ''); if (n && n.length <= 11) n = '55' + n; window.open(`https://wa.me/${n}?text=${encodeURIComponent(texto(o.f, o.itens))}`, '_blank', 'noopener'); });
    $('#igListas').querySelectorAll('[data-pdf]').forEach(b => b.onclick = () => { const o = G2[+b.dataset.pdf]; pdf(o.f, o.itens); });
    // guarda as escolhas para a próxima lista e alimenta a base produto x fornecedor
    const novo = {}; for (const x of L) { const fid = esc2(x); if (fid) novo[x.p.id] = fid; }
    salvarLogistica(C, log => { log.escolha = { ...(log.escolha || {}), ...novo }; log.prod_forn = { ...(log.prod_forn || {}) }; for (const [pid, fid] of Object.entries(novo)) { const m = { ...(log.prod_forn[pid] || {}) }; if (!m[fid]) m[fid] = { p: 0, d: null }; log.prod_forn[pid] = m; } return log; })
      .then(ag => { G.ag = { ...G.ag, escolha: ag.escolha, prod_forn: ag.prod_forn }; }).catch(() => {});
    $('#igListas').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $('#igGerar').onclick = gerar;
  const cf = $('#igCadForn');
  if (cf) cf.onclick = async () => { try { const m = await import('./logistica.js?v=21'); await m.cadastrarFornecedoresDasNotas(C, async () => { G.fb = null; G.ag = lerAgenda((await C.sb.from('empresas').select('inteligencia').eq('id', C.S.emp.id).maybeSingle()).data?.inteligencia || {}); if (G.compraModo === 'forn') abaCompraForn(C); }); } catch (e) { C.toast('Não foi possível abrir: ' + e.message); } };
  // orçamento: produtos com mais de um fornecedor nas notas e sem escolha; uma cotação por fornecedor
  const orc = $('#igOrc');
  if (orc) orc.onclick = () => {
    const g = new Map();
    for (const x of L) { if (esc2(x)) continue; const k = fornDoProduto(x, fb); if (k.length < 2) continue; for (const [fid] of k) (g.get(fid) || g.set(fid, []).get(fid)).push(x); }
    const O = [...g.entries()].map(([fid, itens]) => ({ f: fb.forn.find(z => z.id === fid), itens })).filter(o => o.f);
    const txt = (f, itens) => `*Pedido de orçamento${empresa ? ' · ' + empresa : ''}*\nFornecedor: ${f.nome}\nData: ${new Date().toLocaleDateString('pt-BR')}\n\nPor favor, envie o preço e a disponibilidade de:\n` + itens.map(x => `• ${C.bonito(x.p.nome)}: ${embTxt(qtdForn(x, f.id, fb))}`).join('\n') + `\n\nInforme também como vem cada item (fardo, caixa…) e o pedido mínimo. Obrigado!`;
    $('#igListas').innerHTML = `<h2 style="font-size:17px;margin:24px 0 6px">Pedidos de orçamento</h2><p class="mu sm" style="margin:0 0 12px">Mande para cada fornecedor. Quando chegarem os preços, escolha o melhor na coluna Fornecedor e clique em Gerar listas.</p>${O.map((o, i) => `<div class="ig-lista"><div class="ig-grp"><div><h3>${esc(o.f.nome)}</h3><p class="mu sm">${o.itens.length} ${o.itens.length === 1 ? 'produto' : 'produtos'} para cotar</p></div><span class="sp"></span>
      <button class="btn sm" data-ocp="${i}">Copiar texto</button><button class="btn sm pri" data-owz="${i}">WhatsApp</button></div><pre class="ig-pre">${esc(txt(o.f, o.itens))}</pre></div>`).join('')}`;
    $('#igListas').querySelectorAll('[data-ocp]').forEach(b => b.onclick = async () => { const o = O[+b.dataset.ocp]; try { await navigator.clipboard.writeText(txt(o.f, o.itens)); C.toast('Texto copiado: cole no WhatsApp'); } catch (e) { C.toast('Não foi possível copiar'); } });
    $('#igListas').querySelectorAll('[data-owz]').forEach(b => b.onclick = () => { const o = O[+b.dataset.owz], ag = G.ag?.fornecedores.find(f => f.fornecedor_id === o.f.id); let n = ag?.zap || (/^\d{2}9\d{8}$/.test(o.f.tel) ? o.f.tel : ''); if (n && n.length <= 11) n = '55' + n; window.open(`https://wa.me/${n}?text=${encodeURIComponent(txt(o.f, o.itens))}`, '_blank', 'noopener'); });
    $('#igListas').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
}

function abaMinmax(C) {
  const { $, esc, sb } = C, A = G.A, L = A.ajustes.slice().sort((a, b) => a.loja.nome.localeCompare(b.loja.nome) || b.r - a.r);
  $('#igCtl').innerHTML = L.length ? `<button class="btn sm pri" id="igAplicar">Aplicar sugestões</button>` : '';
  const rot = { subir: 'Falta antes do abastecimento', descer: 'Sobra por mais de um mês', definir: 'Vende e não tem padrão' };
  $('#igAba').innerHTML = `<div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th>Loja</th><th class="n">Vende</th><th class="n">Máx. atual</th><th class="n">Sugerido</th><th class="ig-hm">Por quê</th></tr></thead><tbody>
    ${L.map(x => `<tr><td>${nomeP(C, x.p, x.essencial)}</td><td>${esc(x.loja.nome)}</td><td class="n num">${ritmoTxt(x.r)}</td><td class="n num">${x.ajuste.de || '—'}</td><td class="n num"><b style="color:${x.ajuste.tipo === 'descer' ? 'var(--newt)' : 'var(--warnt)'}">${x.ajuste.para}</b></td><td class="ig-hm mu sm">${rot[x.ajuste.tipo]}</td></tr>`).join('') || vazio('Os mínimos e máximos estão de acordo com o que cada loja vende.')}
    </tbody></table></div><p class="mu sm" style="margin-top:10px">É aqui que a inteligência aprende: compara o máximo de cada loja com o ritmo real de venda. Aplicar muda só o máximo (o mínimo continua o seu, ou vai para metade do novo máximo se ficar maior que ele).</p>`;
  const ap = $('#igAplicar');
  if (ap) ap.onclick = async () => {
    if (!confirm(`Aplicar ${L.length} sugestões de máximo nas lojas?`)) return;
    ap.disabled = true; ap.textContent = 'Aplicando…';
    const porLoja = new Map();
    for (const x of L) { const mn = x.min > x.ajuste.para ? Math.floor(x.ajuste.para / 2) : x.min; (porLoja.get(x.loja.id) ?? porLoja.set(x.loja.id, []).get(x.loja.id)).push({ produto_id: x.p.id, min: mn, max: x.ajuste.para }); }
    let ok = 0;
    for (const [loja, itens] of porLoja) { const r = await sb.rpc('salvar_minmax', { p_local: loja, p_itens: itens }); if (r.error) { C.toast('Erro: ' + r.error.message); break; } ok += itens.length; }
    try { await C.carregar(); } catch (_) {}
    C.toast(`${ok} máximos ajustados`);
    G.A = null; redesenhar(C);
  };
}

function abaEssencial(C) {
  const { $, esc } = C, A = G.A;
  const L = [...A.essencial.entries()].map(([id, motivos]) => {
    const it = A.itensLoja.filter(x => x.p.id === id);
    return { p: it[0]?.p || C.S.produtos.find(p => p.id === id), motivos, falta: it.filter(x => x.status === 'falta' || x.status === 'sumiu').length, acaba: it.filter(x => x.status === 'acaba').length, lojas: it.length, abc: A.abc.get(id), mao: (G.cfg.essenciais || []).includes(id) };
  }).filter(x => x.p).sort((a, b) => (b.falta - a.falta) || (b.acaba - a.acaba) || (a.abc || 'Z').localeCompare(b.abc || 'Z'));
  $('#igCtl').innerHTML = `<button class="btn sm" id="igMarcar">Marcar produto</button>`;
  $('#igAba').innerHTML = `<div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="ig-hm">Por quê</th><th class="n">Lojas</th><th class="n">Em falta</th><th class="n">Acabando</th><th></th></tr></thead><tbody>
    ${L.map(x => `<tr class="${x.falta ? 'ig-x' : x.acaba ? 'ig-w' : ''}"><td>${nomeP(C, x.p, true)}${x.abc === 'A' ? '<span class="ig-tag a">Curva A</span>' : ''}</td><td class="ig-hm ig-why">${esc(x.motivos.join(' · '))}</td><td class="n num">${x.lojas}</td>
      <td class="n num">${x.falta ? `<b style="color:var(--badt)">${x.falta}</b>` : '0'}</td><td class="n num">${x.acaba ? `<b style="color:var(--warnt)">${x.acaba}</b>` : '0'}</td>
      <td class="n">${x.mao ? `<button class="lnk" data-tira="${x.p.id}">Desmarcar</button>` : ''}</td></tr>`).join('') || vazio('Ainda não há vendas para saber quais produtos não podem faltar.')}
    </tbody></table></div><p class="mu sm" style="margin-top:10px">Entram sozinhos os produtos da curva A (somam 80% do faturamento) e os que vendem quase todo dia. Você pode marcar outros.</p>`;
  $('#igAba').querySelectorAll('[data-tira]').forEach(b => b.onclick = () => salvarEssenciais(C, (G.cfg.essenciais || []).filter(id => id !== b.dataset.tira)));
  $('#igMarcar').onclick = () => {
    C.modal(`<h2>Marcar "não pode faltar"</h2><label class="f">Produto<input id="igBusca" placeholder="Digite o nome ou o código de barras" autocomplete="off"></label><div id="igRes" style="max-height:300px;overflow:auto"></div><div class="row"><span class="sp"></span><button class="btn" data-close>Fechar</button></div>`);
    const res = $('#igRes');
    $('#igBusca').oninput = e => {
      const q = e.target.value.trim().toLowerCase();
      const r = q.length < 2 ? [] : C.S.produtos.filter(p => p.ativo !== false && (p.nome.toLowerCase().includes(q) || (p.ean || '').includes(q))).slice(0, 30);
      res.innerHTML = r.map(p => `<div class="at"><div class="tx"><b>${esc(C.bonito(p.nome))}</b><p>${esc(p.ean || '')}</p></div><button class="btn sm" data-m="${p.id}">Marcar</button></div>`).join('');
      res.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { C.fechar(); salvarEssenciais(C, [...new Set([...(G.cfg.essenciais || []), b.dataset.m])]); });
    };
    $('#igBusca').focus();
  };
}

async function salvarIntel(C, novo) {
  const { sb, S } = C;
  const { data: atual } = await sb.from('empresas').select('inteligencia').eq('id', S.emp.id).maybeSingle();
  const r = await sb.from('empresas').update({ inteligencia: { ...(atual?.inteligencia || {}), ...novo } }).eq('id', S.emp.id).select('id');
  if (r.error || !r.data?.length) throw new Error(r.error?.message || 'sem permissão (só dono(a) ou gerente)');
}
async function salvarEssenciais(C, lista) {
  try { await salvarIntel(C, { essenciais: lista }); C.toast('Salvo'); G.aba = 'essencial'; G.det = true; telaInteligencia(C); }
  catch (e) { C.toast('Não foi possível salvar: ' + e.message); }
}

function abaParado(C) {
  const { $, esc, brl } = C, A = G.A;
  const L = A.parados.slice().sort((a, b) => b.preso - a.preso), S2 = A.semVendaRede, SI = sugerirInativar(C);
  $('#igAba').innerHTML = `<section class="card" style="margin-bottom:16px"><div class="row" style="align-items:flex-start"><div><h2 style="font-size:17px">Sugestão: inativar</h2><p class="mu sm" style="margin:2px 0 8px">Sem venda em nenhuma loja há mais de ${SI.dias} dias e sem estoque em lugar nenhum. Inativo continua no cadastro, mas sai da venda, do abastecimento, das compras e das análises. Se aparecer numa nota de compra, a entrada avisa e ativa com um clique.</p></div><span class="sp"></span><button class="btn sm" id="igInaOutro">Inativar outro produto</button></div>
    ${SI.L.length ? `<div class="row" style="margin:4px 0 10px"><label class="chk"><input type="checkbox" id="igInaTodos"> Marcar todos (${SI.L.length})</label><span class="sp"></span><button class="btn sm pri" id="igInaOk" disabled>Inativar marcados</button></div>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th style="width:36px"></th><th>Produto</th><th class="n">Última venda</th><th class="n">Estoque</th></tr></thead><tbody>
    ${SI.L.map(x => `<tr><td><input type="checkbox" data-ina="${x.p.id}" aria-label="Inativar ${esc(C.bonito(x.p.nome))}"></td><td>${nomeP(C, x.p)}</td><td class="n num">${x.ult ? new Date(x.ult + 'T12:00:00').toLocaleDateString('pt-BR') : '<span class="mu">sem venda em 90 dias</span>'}</td><td class="n num">${nf(x.saldo)}</td></tr>`).join('')}
    </tbody></table></div>` : `<p class="vazio">Nenhum produto ativo sem venda e sem estoque agora.</p>`}</section>
    `;
  $('#igAba').insertAdjacentHTML('beforeend', `<section class="card" style="margin-bottom:16px"><h2 style="font-size:17px">Candidatos a sair do portfólio</h2><p class="mu sm" style="margin:2px 0 8px">Não venderam em nenhuma loja nos últimos ${Math.min(90, A.resumo.diasRede)} dias.</p>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">No mix de</th><th class="n">Estoque</th><th class="n">Dinheiro parado</th></tr></thead><tbody>
    ${S2.slice(0, 200).map(x => `<tr><td>${nomeP(C, x.p)}</td><td class="n num">${x.lojas} ${x.lojas === 1 ? 'loja' : 'lojas'}</td><td class="n num">${nf(x.saldo)}</td><td class="n num">${x.preso ? brl(Math.round(x.preso)) : '<span class="mu">—</span>'}</td></tr>`).join('') || vazio(A.resumo.diasRede < A.cfg.parado_dias ? `Precisa de ${A.cfg.parado_dias} dias de vendas para julgar.` : 'Todo produto do mix vendeu em alguma loja.')}
    </tbody></table></div></section>
    <section class="card"><h2 style="font-size:17px">Parados na prateleira</h2><p class="mu sm" style="margin:2px 0 8px">Têm estoque na loja e não vendem há ${A.cfg.parado_dias} dias ou mais. Se vendem bem em outra loja, vale transferir.</p>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th>Loja</th><th class="n">Tem</th><th class="n">Parado</th><th class="ig-hm">Vende em</th></tr></thead><tbody>
    ${L.slice(0, 300).map(x => { const outras = A.itensLoja.filter(y => y.p.id === x.p.id && y.r > 0).map(y => y.loja.nome); return `<tr><td>${nomeP(C, x.p)}</td><td>${esc(x.loja.nome)}</td><td class="n num">${nf(x.saldo)}</td><td class="n num">${brl(Math.round(x.preso))}</td><td class="ig-hm ig-why">${outras.length ? esc(outras.slice(0, 3).join(', ')) + (outras.length > 3 ? '…' : '') : 'nenhuma loja'}</td></tr>`; }).join('') || vazio('Nenhum produto parado.')}
    </tbody></table></div></section>`);
  const marcados = () => [...document.querySelectorAll('[data-ina]:checked')].map(i => i.dataset.ina);
  const atual = () => { const b = $('#igInaOk'); if (b) { const n = marcados().length; b.disabled = !n; b.textContent = n ? `Inativar ${n} ${n === 1 ? 'produto' : 'produtos'}` : 'Inativar marcados'; } };
  document.querySelectorAll('[data-ina]').forEach(i => i.onchange = atual);
  if ($('#igInaTodos')) $('#igInaTodos').onchange = e => { document.querySelectorAll('[data-ina]').forEach(i => { i.checked = e.target.checked; }); atual(); };
  if ($('#igInaOk')) $('#igInaOk').onclick = () => confirmarAtivo(C, marcados(), false);
  $('#igInaOutro').onclick = () => abrirInativar(C, '', 'inativar');
}

// ---------------- produto inativo ----------------
// sugestão: ativo, sem venda na rede há mais de N dias (ou nunca vendeu) e sem estoque em nenhum local
function sugerirInativar(C) {
  const dias = Math.max(60, +(G.cfg?.parado_dias || 30)), hoje = hojeD(), ess = new Set(G.cfg?.essenciais || []);
  const ult = new Map(), saldo = new Map();
  for (const v of G.base?.produtos || []) if (v.ultima && (!ult.get(v.produto_id) || v.ultima > ult.get(v.produto_id))) ult.set(v.produto_id, v.ultima);
  for (const x of G.base?.saldos || []) saldo.set(x.produto_id, (saldo.get(x.produto_id) || 0) + (+x.saldo || 0));
  const L = (C.S.produtos || []).filter(p => p.ativo !== false && !ess.has(p.id)).map(p => ({ p, ult: ult.get(p.id) || null, saldo: saldo.get(p.id) || 0 }))
    .filter(x => x.saldo <= 0 && (!x.ult || (hoje - new Date(x.ult + 'T12:00:00')) / 864e5 > dias))
    .sort((a, b) => (a.ult || '').localeCompare(b.ult || '') || a.p.nome.localeCompare(b.p.nome));
  return { dias, L };
}
// pedido feito à Inteligência ("inativar coca lata", "reativar bis") ou botão "Inativar outro produto"
function abrirInativar(C, termo, modo) {
  const { esc, modal, fechar } = C, ativar = modo === 'ativar';
  if (!ativar && !termo && C.S.tela === 'int') abrirDet(C, 'parado');
  modal(`<h2>${ativar ? 'Reativar produto' : 'Inativar produto'}</h2><p class="mu">${ativar ? 'Volta para a venda, o abastecimento e as compras.' : 'Continua no cadastro, mas sai da venda, do abastecimento, das compras e das análises. Dá para reativar no cadastro ou na entrada de nota.'}</p>
    <input type="search" id="igInaQ" placeholder="Nome ou código de barras" value="${esc(termo)}" style="margin-top:12px" autocomplete="off">
    <div id="igInaR" class="ig-envl" style="margin-top:10px"></div>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" id="igInaN">Cancelar</button><button class="btn ${ativar ? 'pri' : 'dang'}" id="igInaS" disabled>${ativar ? 'Reativar' : 'Inativar'}</button></div>`);
  const sel = new Set(), q = document.getElementById('igInaQ'), r = document.getElementById('igInaR'), bt = document.getElementById('igInaS');
  const semAc = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const pinta = () => {
    const ws = semAc(q.value).trim().split(/\s+/).filter(w => w.length > 1);
    const L = ws.length ? (C.S.produtos || []).filter(p => (ativar ? p.ativo === false : p.ativo !== false) && ws.every(w => semAc(p.nome).includes(w) || (p.ean || '').includes(w))).slice(0, 40) : [];
    r.innerHTML = L.map(p => `<label class="ig-envi"><input type="checkbox" value="${p.id}" ${sel.has(p.id) ? 'checked' : ''}><span>${esc(C.bonito(p.nome))}</span><small>${esc(p.ean || 'sem código')}</small></label>`).join('') || `<p class="mu sm">${ws.length ? `Nenhum produto ${ativar ? 'inativo' : 'ativo'} com esse nome.` : 'Digite parte do nome.'}</p>`;
    r.querySelectorAll('input').forEach(i => i.onchange = () => { i.checked ? sel.add(i.value) : sel.delete(i.value); bt.disabled = !sel.size; bt.textContent = `${ativar ? 'Reativar' : 'Inativar'}${sel.size ? ' ' + sel.size : ''}`; });
  };
  q.oninput = pinta; pinta(); q.focus();
  document.getElementById('igInaN').onclick = fechar;
  bt.onclick = () => { const ids = [...sel]; fechar(); confirmarAtivo(C, ids, ativar, true); };
}
async function confirmarAtivo(C, ids, ativar, direto) {
  const { esc, modal, fechar, toast, sb, S } = C;
  if (!ids.length) return;
  const nomes = ids.map(id => S.produtos.find(p => p.id === id)).filter(Boolean);
  const exec = async () => {
    let ok = 0;
    for (let i = 0; i < ids.length; i += 200) {
      const r = await sb.from('produtos').update({ ativo: ativar, atualizado_em: new Date().toISOString() }).in('id', ids.slice(i, i + 200)).eq('empresa_id', S.emp.id).select('id');
      if (r.error) { toast('Não foi possível salvar: ' + r.error.message); break; }
      for (const x of r.data) { const p = S.produtos.find(y => y.id === x.id); if (p) p.ativo = ativar; ok++; }
    }
    if (ok) { toast(`${ok} ${ok === 1 ? 'produto' : 'produtos'} ${ativar ? 'reativado' + (ok === 1 ? '' : 's') : 'inativado' + (ok === 1 ? '' : 's')}`); try { await carregarJa(C); redesenhar(C); } catch (e) { /* recarrega na próxima abertura */ } }
  };
  if (direto && ids.length <= 3) { await exec(); return; }
  modal(`<h2>${ativar ? 'Reativar' : 'Inativar'} ${ids.length} ${ids.length === 1 ? 'produto' : 'produtos'}?</h2><p class="mu">${ativar ? 'Voltam para a venda, o abastecimento e as compras.' : 'Saem dos caixas em até 10 minutos, do abastecimento, das compras e das análises. O histórico fica guardado e dá para reativar quando quiser.'}</p>
    <p class="sm" style="margin-top:10px">${nomes.slice(0, 12).map(p => esc(C.bonito(p.nome))).join(', ')}${nomes.length > 12 ? ` e mais ${nomes.length - 12}` : ''}</p>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" id="igAtN">Cancelar</button><button class="btn ${ativar ? 'pri' : 'dang'}" id="igAtS">${ativar ? 'Reativar' : 'Inativar'}</button></div>`);
  document.getElementById('igAtN').onclick = fechar;
  document.getElementById('igAtS').onclick = async e => { e.target.disabled = true; fechar(); await exec(); };
}

function abaMargem(C) {
  const { $, esc, brl } = C, A = G.A, L = A.margemBaixa, ML = A.margemLoja, meta = A.cfg.margem_alvo;
  const tot = ML.reduce((s, x) => ({ bruto: s.bruto + x.bruto, cmv: s.cmv + x.cmv, sem: s.sem + x.semCusto, lucro: s.lucro + (x.lucro || 0) }), { bruto: 0, cmv: 0, sem: 0, lucro: 0 });
  const mTot = tot.bruto - tot.sem ? tot.lucro / (tot.bruto - tot.sem) : null;
  const cor = m => (m == null ? '' : m * 100 < meta * 0.6 ? 'baixa' : m * 100 < meta ? 'media' : 'boa');
  const P90 = G.X?.mov90, perdaLoja = id => P90?.porLoja.get(id) || 0;
  $('#igAba').innerHTML = `<div class="grid4 ig-kpi">
      <div class="kpi"><span>Margem da rede</span><b class="num"><span class="mg ${cor(mTot)}">${mTot == null ? '—' : nf(mTot * 100, 1) + '%'}</span></b><small>90 dias, após custo e taxas · meta ${meta}%</small></div>
      <div class="kpi"><span>Lucro bruto (90 dias)</span><b class="num">${brl(Math.round(tot.lucro))}</b><small>${P90 && P90.perdaValor ? `menos ${brl(P90.perdaValor)} de perdas = ${brl(Math.round(tot.lucro - P90.perdaValor))}` : 'sem aluguel e salários; nenhuma perda registrada'}</small></div>
      <div class="kpi"><span>Abaixo do custo</span><b class="num" style="color:${A.abaixoCusto.length ? 'var(--badt)' : 'inherit'}">${nf(A.abaixoCusto.length)}</b><small>${A.abaixoCusto.length ? 'cada venda dá prejuízo' : 'nenhum preço abaixo do custo'}</small></div>
      <div class="kpi"><span>Custo subiu na nota</span><b class="num" style="color:${A.custoSubiu.length ? 'var(--warnt)' : 'inherit'}">${nf(A.custoSubiu.length)}</b><small>${A.custoSubiu.length ? 'preço pode estar com custo antigo' : 'nenhuma alta acima de 5%'}</small></div>
    </div>
    <section class="card" style="margin-bottom:16px"><h2 style="font-size:17px">Margem por loja</h2><p class="mu sm" style="margin:2px 0 8px">Últimos 90 dias. Desconta o custo das mercadorias e a taxa média de ${nf(A.cfg.taxa_media, 2)}% de cartão e Pix${G.taxasSalvas ? ' (taxas do Financeiro)' : ' (taxa padrão: ajuste em Financeiro › Taxas)'}.</p>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Loja</th><th class="n">Vendeu</th><th class="n ig-hm">Custo</th><th class="n ig-hm">Taxas</th><th class="n">Lucro</th><th class="n">Margem</th><th class="n ig-hm">Com custo</th><th class="n ig-hm">Perdas</th></tr></thead><tbody>
    ${ML.map(x => `<tr><td><b>${esc(x.loja.nome)}</b></td><td class="n num">${brl(x.bruto)}</td><td class="n num ig-hm">${brl(Math.round(x.cmv))}</td><td class="n num ig-hm">${brl(x.taxas)}</td><td class="n num">${brl(Math.round(x.lucro))}</td><td class="n num"><b class="mg ${cor(x.margem)}">${x.margem == null ? '—' : nf(x.margem * 100, 1) + '%'}</b></td><td class="n num ig-hm ${x.cobertura < 0.9 ? 'mu' : ''}">${nf(x.cobertura * 100)}%</td><td class="n num ig-hm">${perdaLoja(x.loja.id) ? `<span style="color:var(--badt)">${brl(perdaLoja(x.loja.id))}</span>` : '<span class="mu">—</span>'}</td></tr>`).join('') || vazio('Ainda não há vendas para calcular a margem.')}
    </tbody></table></div><p class="mu sm" style="margin-top:8px">"Com custo" é quanto das vendas tem custo conhecido. A margem conta só essa parte. Perdas são os vencidos, avariados e quebras de estoque registrados, pelo custo.</p></section>
    ${P90?.produtos.length ? `<section class="card" style="margin-bottom:16px"><h2 style="font-size:17px">Produtos que mais deram perda</h2><p class="mu sm" style="margin:2px 0 8px">Vencidos, avariados e quebras nos últimos 90 dias. Produto que vence muito pede mínimo e máximo menores na loja.</p>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">Unidades</th><th class="n">Vencido</th><th class="n">Avariado</th><th class="n">Quebra</th><th class="n">Perda</th></tr></thead><tbody>
    ${P90.produtos.slice(0, 30).map(x => `<tr><td><b>${esc(C.bonito(x.nome))}</b></td><td class="n num">${nf(x.q)}</td><td class="n num">${x.venc ? brl(x.venc) : '—'}</td><td class="n num">${x.avar ? brl(x.avar) : '—'}</td><td class="n num">${x.queb ? brl(x.queb) : '—'}</td><td class="n num"><b style="color:var(--badt)">${brl(x.valor)}</b></td></tr>`).join('')}
    </tbody></table></div></section>` : ''}
    ${A.abaixoCusto.length ? `<section class="card" style="margin-bottom:16px"><h2 style="font-size:17px;margin-bottom:10px">Vendendo abaixo do custo</h2>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th>Loja</th><th class="n">Custo</th><th class="n">Preço</th><th class="n ig-hm">Prejuízo por semana</th><th>O que o cérebro viu</th></tr></thead><tbody>
    ${A.abaixoCusto.slice(0, 100).map(x => `<tr class="ig-x"><td>${nomeP(C, x.p, x.essencial)}</td><td>${esc(x.loja.nome)}</td><td class="n num">${brl(x.custo)}</td><td class="n num">${brl(x.preco)}</td><td class="n num ig-hm">${x.r ? brl(Math.round(x.r * 7 * (x.custo - x.preco))) : '<span class="mu">sem venda</span>'}</td><td class="ig-why">${x.diag ? `${esc(x.diag.texto)} <b>${esc(x.diag.correcao)}</b>` : ''}</td></tr>`).join('')}
    </tbody></table></div></section>` : ''}
    ${A.custoSubiu.length ? `<section class="card" style="margin-bottom:16px"><h2 style="font-size:17px;margin-bottom:10px">Custo subiu na última nota</h2>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">Custo antes</th><th class="n">Na nota</th><th class="n">Alta</th><th class="ig-hm">Fornecedor</th></tr></thead><tbody>
    ${A.custoSubiu.slice(0, 100).map(x => `<tr class="ig-w"><td>${nomeP(C, x.p)}</td><td class="n num">${brl(x.velho)}</td><td class="n num">${brl(x.novo)}</td><td class="n num"><b style="color:var(--warnt)">+${nf(x.alta * 100, 1)}%</b></td><td class="ig-hm ig-why">${esc(x.fornecedor || '')}</td></tr>`).join('')}
    </tbody></table></div></section>` : ''}
    <section class="card"><h2 style="font-size:17px">Mais vendidos com margem abaixo da meta</h2><p class="mu sm" style="margin:2px 0 8px">Produtos da curva A abaixo de ${meta}%, com o preço que bate a meta.</p>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">Custo</th><th class="n">Preço médio</th><th class="n">Margem</th><th class="n">Preço para ${meta}%</th><th class="n ig-hm">Vendeu (90 dias)</th></tr></thead><tbody>
    ${L.map(x => `<tr><td>${nomeP(C, x.p, true)}</td><td class="n num">${brl(x.custo)}</td><td class="n num">${brl(Math.round(x.preco))}</td><td class="n num"><b class="mg ${x.margem < 0.2 ? 'baixa' : 'media'}">${nf(x.margem * 100, 1)}%</b></td><td class="n num"><b>${brl(x.sugerido)}</b></td><td class="n num ig-hm">${brl(x.bruto)}</td></tr>`).join('') || vazio(`Os produtos que mais vendem estão com margem acima de ${meta}%.`)}
    </tbody></table></div><p class="mu sm" style="margin-top:10px">Custo da última nota lançada no PagNow; sem nota, o custo do cadastro. Preço sugerido arredondado para cima em 10 centavos.</p></section>`;
}

// ---------------- metas do dia ----------------
function abaMeta(C) {
  const { $, esc, brl } = C, M = G.M, L = M.lojas.slice().sort((a, b) => (b.aoVivo - a.aoVivo) || (b.meta - a.meta));
  const vivo = L.filter(x => x.aoVivo), metaV = vivo.reduce((s, x) => s + x.meta, 0), hjV = vivo.reduce((s, x) => s + x.hoje, 0), espV = vivo.reduce((s, x) => s + x.esperado, 0);
  const rot = { ok: ['No ritmo', 'ok'], abaixo: ['Um pouco abaixo', 'warn'], muito: ['Bem abaixo', 'bad'], cedo: ['Começando o dia', ''], novo: ['Sem histórico', ''], sem: ['Fora do PagNow', ''] };
  const var7 = x => (x.semAnt ? `${x.sem7 >= x.semAnt ? '+' : ''}${nf((x.sem7 / x.semAnt - 1) * 100)}%` : '—');
  $('#igAba').innerHTML = `<div class="grid4 ig-kpi">
      <div class="kpi"><span>Vendido hoje</span><b class="num">${brl(hjV)}</b><small>${vivo.length} ${vivo.length === 1 ? 'loja' : 'lojas'} vendendo pelo PagNow</small></div>
      <div class="kpi"><span>Meta de hoje</span><b class="num">${brl(metaV)}</b><small>média ${['domingo', 'sábado'].includes(M.dia) ? 'dos últimos 4' : 'das últimas 4'} ${M.dia}s</small></div>
      <div class="kpi"><span>Normal até agora</span><b class="num">${brl(espV)}</b><small>${nf(M.frac * 100)}% do dia de venda já passou</small></div>
      <div class="kpi"><span>Projeção do dia</span><b class="num">${M.frac > 0.15 ? brl(Math.round(hjV / M.frac)) : '—'}</b><small>${M.frac > 0.15 ? (metaV ? `${hjV / M.frac >= metaV ? 'bate' : 'fica abaixo d'}a meta` : 'pelo ritmo de hoje') : 'cedo para projetar'}</small></div>
    </div>
    <div class="ig-meta-g">${L.map(x => { const [t, c] = rot[x.st], alvo = x.aoVivo ? x.meta : 0, w = alvo ? Math.min(100, x.hoje / alvo * 100) : 0, mk = alvo ? Math.min(100, x.esperado / alvo * 100) : 0;
      return `<div class="ig-mc"><header><b>${esc(x.loja.nome)}</b><span class="pill ${c}">${t}</span></header>
        <div class="v">${x.aoVivo ? brl(x.hoje) : brl(x.meta)}<small>${x.aoVivo ? `de ${brl(x.meta)}` : 'meta de referência'}</small></div>
        <div class="ig-bar ${x.aoVivo ? c : 'sem'}"><b style="width:${x.aoVivo ? w : 0}%"></b>${x.aoVivo && alvo ? `<i style="left:${mk}%" title="Normal até esta hora"></i>` : ''}</div>
        ${x.aoVivo ? `<div class="lin"><span>Ontem</span><b>${brl(x.ontem)}${x.metaOntem ? ` <span class="mu">/ ${brl(Math.round(x.metaOntem))}</span>` : ''}</b></div>
        <div class="lin"><span>7 dias vs anteriores</span><b>${brl(x.sem7)} · ${var7(x)}</b></div>` : ''}
        ${!x.aoVivo ? `<p style="margin-top:8px">${x.ultimo ? `Último dia com venda registrada: ${x.ultimo.split('-').reverse().slice(0, 2).join('/')}.` : 'Sem vendas registradas.'} Acompanha ao vivo quando a loja vender pelo PagNow.</p>` : ''}</div>`; }).join('') || '<p class="vazio">Nenhuma loja ativa.</p>'}</div>
    <p class="mu sm" style="margin-top:12px">A meta de cada loja é a média do mesmo dia da semana nas últimas 4 semanas. O traço na barra mostra o normal até esta hora, pela curva de horas ${M.curvaReal ? 'real das suas vendas' : 'típica de mercadinho de condomínio (troca pela sua quando houver 150 vendas no PagNow)'}.</p>`;
}

// ---------------- caixas e segurança ----------------
function abaSeg(C) {
  const { $, esc } = C, V = G.V;
  const st = { on: ['Online', 'on'], oscila: ['Oscilando', 'oscila'], off: ['Sem sinal', 'off'], velho: ['Parado há +1 dia', 'velho'] };
  const tempo = m => (m === Infinity ? 'nunca' : m < 1 ? 'agora' : m < 60 ? Math.round(m) + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' dias');
  const on = V.caixas.filter(c => c.st === 'on').length;
  $('#igCtl').innerHTML = `${iaDisponivel(G.intel) ? `<button class="btn sm" id="igFurto">${svg('ia', 16)}Alerta de furto com IA</button>` : ''}<button class="btn sm" id="igVid">Ver gravações</button>`;
  $('#igVid').onclick = () => C.ir('vid');
  if ($('#igFurto')) $('#igFurto').onclick = () => iaX().then(m => { let el = $('#igFurtoX'); if (!el) { $('#igAba').insertAdjacentHTML('afterbegin', '<section class="card" id="igFurtoX" style="margin-bottom:16px"></section>'); el = $('#igFurtoX'); } m.analiseEm(C, el, 'furto'); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('#igAba').innerHTML = `<div class="grid4 ig-kpi">
      <div class="kpi"><span>Caixas no ar</span><b class="num" style="color:${on < V.caixas.length ? 'var(--warnt)' : 'inherit'}">${on} de ${V.caixas.length}</b><small>sinal a cada 30 segundos</small></div>
      <div class="kpi"><span>Contingência agora</span><b class="num" style="color:${V.abertas.length ? 'var(--warnt)' : 'inherit'}">${V.abertas.length}</b><small>${V.abertas.length ? 'vendendo pelo app do cliente' : 'nenhuma loja sem internet'}</small></div>
      <div class="kpi"><span>Ocorrências hoje</span><b class="num">${nf(V.porLoja.reduce((s, x) => s + x.totHoje, 0))}</b><small>${V.porLoja.some(x => x.fora) ? `<span style="color:var(--badt);font-weight:700">fora do normal em ${V.porLoja.filter(x => x.fora).map(x => esc(x.loja.nome)).join(', ')}</span>` : 'dentro do normal'}</small></div>
      <div class="kpi"><span>Ocorrências 7 dias</span><b class="num">${nf(V.porLoja.reduce((s, x) => s + x.tot7, 0))}</b><small>canceladas, itens tirados e recusados</small></div>
    </div>
    <section class="card" style="margin-bottom:16px"><h2 style="font-size:17px;margin-bottom:10px">Caixas</h2>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Caixa</th><th>Loja</th><th>Situação</th><th class="n">Último sinal</th></tr></thead><tbody>
    ${V.caixas.sort((a, b) => b.min - a.min).map(c => `<tr class="${c.st === 'off' ? 'ig-x' : c.st === 'oscila' ? 'ig-w' : ''}"><td><b>${esc(c.nome)}</b></td><td>${esc(c.loja)}</td><td><span class="ig-cx ${st[c.st][1]}"><i></i>${st[c.st][0]}</span></td><td class="n num">${tempo(c.min)}</td></tr>`).join('') || vazio('Nenhum caixa ativado nas lojas.')}
    </tbody></table></div></section>
    <section class="card"><h2 style="font-size:17px">Ocorrências por loja</h2><p class="mu sm" style="margin:2px 0 8px">Compra cancelada, item tirado do carrinho e pagamento recusado. "Fora do normal" = hoje mais que o dobro da média diária dos últimos 30 dias, com 3 ou mais.</p>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Loja</th><th class="n">Hoje</th><th class="n">Canceladas (7d)</th><th class="n">Itens tirados (7d)</th><th class="n">Recusados (7d)</th><th class="n ig-hm">Cancelamento (30d)</th></tr></thead><tbody>
    ${V.porLoja.map(x => `<tr class="${x.fora ? 'ig-x' : ''}"><td><b>${esc(x.loja.nome)}</b>${x.fora ? ' <span class="pill bad">fora do normal</span>' : ''}</td><td class="n num">${x.totHoje}</td><td class="n num">${x.s7.venda_cancelada}</td><td class="n num">${x.s7.item_removido}</td><td class="n num">${x.s7.pagamento_negado}</td><td class="n num ig-hm">${x.taxaCancel == null ? '—' : nf(x.taxaCancel * 100, 1) + '% das compras'}</td></tr>`).join('') || vazio('Nenhuma ocorrência nos últimos 30 dias.')}
    </tbody></table></div></section>`;
}

// Caixas e segurança › Segurança: mesma vigilância da Inteligência, na tela dos caixas
export async function telaSeguranca(C) {
  estilo();
  const { $, esc } = C, M = $('#main');
  M.innerHTML = `<div class="head"><div><h1>Segurança</h1><p>Sinal de cada caixa e ocorrências por loja: compras canceladas, itens tirados do carrinho e pagamentos recusados.</p></div><div class="row" id="igCtl"></div></div>
    <div id="igAba"><p class="vazio">Carregando…</p></div>`;
  try { await carregarJa(C); }
  catch (e) { const el = $('#igAba'); if (el) el.innerHTML = `<p class="vazio">Não foi possível carregar: ${esc(e.message)}</p>`; return; }
  if (C.S.tela !== 'seg' || !$('#igAba')) return;
  calcularPlano(C); // a vigilância sai daqui: sem isso, abrir direto nesta tela dava erro
  abaSeg(C);
}

// ---------------- ajustes ----------------
function ajustes(C) {
  const c = G.cfg || CFG_PADRAO;
  const campo = (k, t, d) => `<label class="f">${t}<input type="number" min="0" max="365" step="1" data-k="${k}" value="${c[k]}"><span class="mu sm">${d}</span></label>`;
  C.modal(`<h2>Ajustes da inteligência</h2><p class="mu sm">Prazos que a inteligência usa para prever falta e sugerir compra.</p>
    <div class="ig-cfg">${campo('ciclo_abastecimento', 'Dias entre abastecimentos', 'De quantos em quantos dias cada loja recebe mercadoria.')}${campo('prazo_fornecedor', 'Prazo de entrega (dias)', 'Do pedido até a mercadoria chegar no CD.')}
    ${campo('ciclo_compra', 'Dias entre compras', 'De quantos em quantos dias você faz pedido.')}${campo('seguranca', 'Dias de folga', 'Margem para atraso ou venda acima do normal.')}
    ${campo('parado_dias', 'Parado depois de (dias)', 'Sem venda por esse tempo, o item conta como parado.')}${campo('margem_alvo', 'Meta de margem (%)', 'Abaixo disso o produto aparece em Margem.')}</div>
    <div class="row"><span class="sp"></span><button class="btn" data-close>Cancelar</button><button class="btn pri" id="igSalvarCfg">Salvar</button></div>`);
  C.$('#igSalvarCfg').onclick = async () => {
    const novo = {};
    document.querySelectorAll('#mbox [data-k]').forEach(i => { const v = Math.max(0, Math.min(365, Math.round(+i.value || 0))); novo[i.dataset.k] = v; });
    try { await salvarIntel(C, { cfg: novo }); C.fechar(); C.toast('Ajustes salvos'); G.A = null; await carregarJa(C).catch(() => {}); redesenhar(C); }
    catch (e) { C.toast('Não foi possível salvar: ' + e.message); }
  };
}
