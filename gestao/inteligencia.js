// Tela "Inteligência" do Painel: o cérebro do negócio.
// Os números vêm do banco (rpc inteligencia_base) e as contas ficam no motor (inteligencia-motor.js), sem IA externa.

import { analisar, insights, quandoTxt, ritmoTxt, CFG_PADRAO } from './inteligencia-motor.js?v=5';
import { montarDiario, metas, vigilancia, plano, conversar, diaDe, AREAS, SUGESTOES } from './inteligencia-comando.js?v=6';
import { iaDisponivel, perguntarIA } from './inteligencia-ia.js?v=1';

const ABAS = [['loja', 'Lojas'], ['meta', 'Metas do dia'], ['margem', 'Margem'], ['essencial', 'Não pode faltar'], ['parado', 'Parados'], ['seg', 'Caixas e segurança']];
// listas para executar moram em telas próprias do menu Mercadoria (abrem pela mesma análise)
const TELA_DE = { abs: 'abs', compra: 'comp', minmax: 'mm' };
const AREAS2 = { ...AREAS, sis: 'Sistema e fiscal' };
const G = { area: '', resp: null, aba: 'loja', loja: '', filtro: 'atencao', q: '', A: null, base: null, cfg: null, timer: null, feedI: 0 };
const nf = (v, c = 0) => (+v || 0).toLocaleString('pt-BR', { maximumFractionDigits: c, minimumFractionDigits: 0 });
const mil = c => { const r = c / 100; return r >= 1e6 ? nf(r / 1e6, 1) + ' mi' : r >= 1e4 ? nf(r / 1e3, 0) + ' mil' : nf(r, 0); };

const IC = {
  loja: '<path d="M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6"/>',
  cd: '<path d="M3 21V8l9-5 9 5v13M7 21v-8h10v8M7 17h10"/>',
  sefaz: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  forn: '<path d="M1 7h13v10H1zM14 10h4l3 3v4h-7"/><circle cx="5" cy="18.5" r="1.8"/><circle cx="17" cy="18.5" r="1.8"/>',
  fin: '<path d="M4 20V10M10 20V4M16 20v-7M2 20h20"/>',
  cx: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
  cfg: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  bad: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  warn: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  info: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  ok: '<path d="M20 6L9 17l-5-5"/>',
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
.ig-kl{text-align:left;font:inherit;color:inherit;cursor:pointer;transition:border-color .15s}.ig-kl:hover{border-color:var(--y)}
.ig-kl em{display:block;margin-top:6px;font-style:normal;font-size:12.5px;font-weight:600;color:var(--yt)}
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
  nos.forEach(n => { n.s = st[{ loja: 'lojas', cd: 'cd', fin: 'fin', sefaz: 'sefaz', forn: 'forn' }[n.k]]; });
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
  const dec = cp ? '' : [[-1, 131], [-1, 249], [1, 34], [1, 190], [1, 346]].map(([lado, y], k) => {
    const pts = trilha(y, lado < 0 ? 26 : W - 26, lado, 0), d = 'M' + pts.map(q => f(q[0]) + ' ' + f(q[1])).join('L'), e = pts[3];
    const tr = [0, 1, 2, 3].map(j => `<rect x="${f(e[0] - lado * (18 + j * 7) - 1.5)}" y="${f(e[1] - 1)}" width="3" height="2" class="ig-dec-d" opacity="${(0.25 + j * 0.15).toFixed(2)}"/>`).join('');
    return `<path class="ig-dec" d="${d}"/><circle class="ig-dec-p" cx="${f(e[0])}" cy="${f(e[1])}" r="3"/>${tr}
      <circle r="1.6" class="ig-dec-d"><animateMotion dur="${(3 + k * 0.6).toFixed(1)}s" repeatCount="indefinite" begin="-${(k * 0.9).toFixed(1)}s" path="${d}"/></circle>`;
  }).join('');
  const caixas = nos.map((n, i) => {
    const x = n.x - cw / 2, y = n.y - ch / 2, ty = (ch - 30) / 2;
    return `<g class="ig-node"><rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="12" style="animation-delay:${atraso(i)}"/>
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
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Núcleo da inteligência trocando dados com lojas, CD, financeiro, SEFAZ e fornecedores">
    ${halo}${dec}${linhas}${B}${caixas}</svg>`;
}
// desenha a rede no tamanho certo e redesenha só se a tela mudar de largo para estreito (ou o contrário)
function pintarRede(C, st) {
  const el = C.$('#igNet'); if (!el) return;
  G.st = st; const cp = el.clientWidth < 760; el.classList.toggle('cp', cp); G.cp = cp; el.innerHTML = rede(st, cp);
  if (!G.rz) { G.rz = true; addEventListener('resize', () => { const e = document.getElementById('igNet'); if (!e || !G.st) return; if ((e.clientWidth < 760) !== G.cp) pintarRede(C, G.st); }); }
}

// ---------------- carga ----------------
async function carregar(C) {
  const { sb, S } = C;
  const [b, e, p] = await Promise.all([
    sb.rpc('inteligencia_base', { p_empresa: S.emp.id, p_teste: false, p_tz: 'America/Fortaleza' }),
    sb.from('empresas').select('inteligencia,financeiro').eq('id', S.emp.id).maybeSingle(),
    (async () => { const out = []; for (let de = 0; ; de += 1000) { const r = await sb.from('produtos').select('id,fator_embalagem').eq('empresa_id', S.emp.id).range(de, de + 999); if (r.error) return r; out.push(...r.data); if (r.data.length < 1000) return { data: out }; } })(),
  ]);
  if (b.error) throw b.error;
  const intel = e.data?.inteligencia || {};
  const fat = new Map((p.data || []).map(x => [x.id, x.fator_embalagem]));
  // taxa média de cartão e Pix: as do Financeiro (ou o padrão), pesadas por um mix típico (Pix 40%, débito 30%, crédito 30%)
  const tx = { debito: 1.99, credito: 4.98, pix: 0.99, ...(e.data?.financeiro?.taxas || {}) };
  const taxaMedia = 0.4 * +tx.pix + 0.3 * +tx.debito + 0.3 * +tx.credito;
  G.taxasSalvas = !!e.data?.financeiro?.taxas;
  G.base = b.data; G.intel = intel; G.cfg = { ...CFG_PADRAO, ...(intel.cfg || {}), essenciais: intel.essenciais || [], taxa_media: Math.round(taxaMedia * 100) / 100 };
  const cad = { locais: S.locais, produtos: S.produtos.map(x => ({ ...x, fator_embalagem: fat.get(x.id) })), precos: S.precos, sacEstoque: intel.sac_estoque || null };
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
  const [hist, pdv, disp, ev, cont, contas, notas] = await Promise.all([
    seguro(pag(() => sb.from('vendas_historico').select('local_id,dia,valor').eq('empresa_id', e).gte('dia', desde).order('dia').order('local_id').order('produto_id'))),
    seguro(pag(() => sb.from('vendas').select('local_id,total,finalizada_em').eq('empresa_id', e).eq('status', 'paga').eq('teste', false).gte('finalizada_em', desde + 'T03:00:00Z').order('finalizada_em'))),
    seguro(sb.from('dispositivos').select('id,nome,local_id,ultimo_sinal').eq('empresa_id', e).eq('ativo', true).then(r => r.data || [])),
    seguro(pag(() => sb.from('eventos_seguranca').select('local_id,dispositivo_id,tipo,ocorrido_em').eq('empresa_id', e).gte('ocorrido_em', new Date(Date.now() - 31 * 864e5).toISOString()).order('ocorrido_em'))),
    seguro(sb.from('contingencias').select('id,local_id,inicio,fim').eq('empresa_id', e).is('fim', null).then(r => r.data || [])),
    seguro(import('./contas.js?v=1').then(m => m.avisosContas(C))),
    seguro(sb.from('nfe_recebidas').select('id', { count: 'exact', head: true }).eq('empresa_id', e).eq('status', 'xml').then(r => r.count || 0)),
  ]);
  return { hoje, hist: hist || [], pdv: pdv || [], diario: montarDiario(hist, pdv), disp: disp || [], ev: ev || [], cont: cont || [], contas, notas: notas || 0, taxasSalvas: G.taxasSalvas, base: G.base };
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
  const { $, esc } = C, M = $('#main');
  clearInterval(G.timer);
  try { const a = sessionStorage.getItem('igAba'); if (a) { G.aba = a; sessionStorage.removeItem('igAba'); } } catch (e) { /* sem sessionStorage */ }
  if (TELA_DE[G.aba]) { const t = TELA_DE[G.aba]; G.aba = 'loja'; C.ir(t); return; }
  G.modo = null;
  M.innerHTML = `<div class="head"><div><h1>Inteligência</h1><p>O cérebro do negócio: cruza vendas, estoque, compras e margem de todas as lojas e diz o que fazer.</p></div>
    <div class="row"><button class="btn sm" id="igCfg">${svg('cfg', 16)}Ajustes</button></div></div>
    <section class="ig-hero"><div class="ig-net" id="igNet"></div><div class="ig-feed"><div class="ig-feed-h"><b>Pensando agora</b><span class="ig-live"><i></i>ao vivo</span></div><div class="ig-pens"><i></i><i></i><i></i>Lendo vendas, estoque e notas…</div></div></section>
    <div id="igCorpo"></div>`;
  pintarRede(C, { lojas: '…', cd: '…', fin: '…', sefaz: '…', forn: '…' });
  $('#igCfg').onclick = () => ajustes(C);
  try { await carregarJa(C); }
  catch (e) { $('#igCorpo').innerHTML = `<p class="vazio">Não foi possível montar a inteligência: ${esc(e.message)}</p>`; return; }
  if (C.S.tela !== 'int') return;
  desenhar(C);
  if (G.rolar) { G.rolar = false; C.$('#igAbas')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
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
}

// ---------------- telas próprias: Abastecimento, Compras e sugestões de mínimo e máximo ----------------
// Mesmas contas da Inteligência, cada uma no seu lugar do menu. "el" desenha dentro de outra tela.
const OP = {
  abs: ['Abastecimento', 'Uma lista por loja, pelo que ela vende e pelo que tem. Confira, imprima, separe no CD e registre a saída.'],
  compra: ['Compras', 'Pedido sugerido para o CD cobrir a rede até a próxima compra, já descontando o que o CD tem.'],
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
    $('#main').innerHTML = `<div class="head"><div><h1>${t}</h1><p>${d}</p></div><div class="row">${qual === 'compra' ? `<button class="btn" id="opNf">Chegou a mercadoria? Lançar nota</button>` : ''}<button class="btn sm" id="opCfg">${svg('cfg', 16)}Prazos</button></div></div>${corpo}`;
    $('#opCfg').onclick = () => ajustes(C);
    if ($('#opNf')) $('#opNf').onclick = () => C.ir('nf');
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
  });
  void cdSaldo;

  calcularPlano(C);
  feed(C);

  const aviso = [];
  if (!R.lojasComDados) aviso.push('Ainda não há vendas para aprender. Assim que as lojas venderem pelo PagNow (ou o histórico for importado), as previsões aparecem aqui.');
  if (R.incerto.length) aviso.push(`Estoque sem controle em ${R.incerto.map(x => x.nome).join(', ')}: menos da metade dos produtos que vendem ali tem saldo positivo${R.fonteSac ? ' (foto do SAC Varejo, que só baixava as vendas)' : ''}. Nesses locais a previsão usa o ritmo de venda e avisa quando um produto para de vender de repente. Fica exata quando a loja começar a conferir o estoque pelo PagNow.`);
  else if (R.fonteSac) aviso.push(`Parte do estoque vem da foto do SAC Varejo de ${R.fonteSac.split('-').reverse().join('/')}. Saldo negativo no SAC conta como zero.`);
  if (R.desatualizadas.length) aviso.push(`Vendas de ${R.desatualizadas.map(x => `${x.nome} até ${x.ate.split('-').reverse().slice(0, 2).join('/')}`).join(', ')} (essas lojas ainda não vendem pelo PagNow). O ritmo é medido até o último dia com dados, para não parecer que tudo parou de vender.`);
  if (R.semSaldo.length) aviso.push(`Sem saldo de estoque para: ${R.semSaldo.join(', ')}. Para essas lojas a previsão mostra só o ritmo de venda.`);

  $('#igCorpo').innerHTML = `<form class="ig-ask" id="igAsk" autocomplete="off">${svg('ask', 20)}<input id="igQ" placeholder="Pergunte sobre vendas, faltas, metas, margem…" aria-label="Pergunte à inteligência" enterkeyhint="send"><button type="button" class="ig-ib" id="igFala" title="Responder falando" aria-pressed="${G.falar ? 'true' : 'false'}">${svg(G.falar ? 'som' : 'mudo', 18)}</button>${iaDisponivel(G.intel) ? `<button type="button" class="ig-ia-b${usarIA() ? ' on' : ''}" id="igIA" title="Responder com IA (cruza todos os dados)" aria-pressed="${usarIA()}">IA</button>` : ''}<button type="button" class="ig-ib" id="igMic" title="Conversar por voz">${svg('mic', 18)}</button><button class="btn sm pri" type="submit">Perguntar</button></form>
    <div class="ig-chips" id="igChips">${SUGESTOES.map(t => `<button type="button">${esc(t)}</button>`).join('')}</div><div id="igResp"></div>
    ${aviso.map(t => `<div class="ig-aviso">${svg('bad', 18)}<div>${esc(t)}</div></div>`).join('')}
    <div class="grid4 ig-kpi">
      <button class="kpi ig-kl" data-kl="falta"><span>Em falta agora</span><b class="num" style="color:${R.falta ? 'var(--badt)' : 'inherit'}">${nf(R.falta)}</b><small>${R.falta ? `${R.sumiu ? `${nf(R.sumiu)} pararam de vender · ` : ''}~${brl(Math.round(R.perdaDia))} por dia` : 'nenhum produto que vende está zerado'}</small><em>Ver produtos</em></button>
      <button class="kpi ig-kl" data-kl="abs"><span>Acabam até o abastecimento</span><b class="num" style="color:${R.acaba ? 'var(--warnt)' : 'inherit'}">${nf(R.acaba)}</b><small>${R.acabaEssencial ? `${R.acabaEssencial} são "não pode faltar"` : `nos próximos ${A.cfg.ciclo_abastecimento} dias`}</small><em>Montar abastecimento</em></button>
      <button class="kpi ig-kl" data-kl="comp"><span>Pedido de compra sugerido</span><b class="num">${brl(Math.round(R.compraValor))}</b><small>${R.compraItens ? `${R.compraItens} produtos, ${R.compraUrgente} urgentes` : 'o CD está coberto'}</small><em>Ver pedido</em></button>
      <button class="kpi ig-kl" data-kl="parado"><span>Dinheiro parado</span><b class="num">${brl(Math.round(R.parado))}</b><small>${R.paradoItens ? `${R.paradoItens} itens sem venda há ${A.cfg.parado_dias}+ dias` : 'nenhum item parado'}</small><em>Ver parados</em></button>
    </div>
    <p class="mu sm ig-cmdlink">As ordens do dia ficam na <button class="lnk" id="igIni">Central de ações, no Início</button>. As listas para executar ficam em Mercadoria: <button class="lnk" data-kl="abs">Abastecimento</button>, <button class="lnk" data-kl="comp">Compras</button> e <button class="lnk" data-kl="mm">Mínimo e máximo</button>.</p>
    <div class="ig-tab"><div class="fnseg" id="igAbas">${ABAS.map(([k, t]) => `<button data-a="${k}" class="${G.aba === k ? 'on' : ''}">${t}</button>`).join('')}</div><span class="sp"></span><div id="igCtl" class="row"></div></div>
    <div id="igAba"></div>`;
  $('#igAsk').onsubmit = ev => { ev.preventDefault(); perguntar(C, $('#igQ').value); };
  if ($('#igIA')) $('#igIA').onclick = () => { const v = !usarIA(); try { localStorage.setItem('igIA', v ? '1' : '0'); } catch (e) { /* sem storage */ } const b = $('#igIA'); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); C.toast(v ? 'Respostas com IA: cruza todos os dados' : 'Respostas só pelo motor interno'); };
  $('#igMic').onclick = () => (G.voz ? pararVoz(C) : iniciarVoz(C));
  $('#igFala').onclick = () => { G.falar = !G.falar; try { localStorage.setItem('igFalar', G.falar ? '1' : '0'); } catch (e) { /* sem storage */ } if (!G.falar) speechSynthesis?.cancel?.(); const b = $('#igFala'); b.innerHTML = svg(G.falar ? 'som' : 'mudo', 18); b.setAttribute('aria-pressed', G.falar); C.toast(G.falar ? 'Vou responder falando' : 'Respostas só por escrito'); };
  if (!RecVoz) { $('#igMic').disabled = true; $('#igMic').title = 'Este navegador não ouve voz. Use o Chrome ou o Edge.'; }
  $('#igChips').querySelectorAll('button').forEach(b => b.onclick = () => { $('#igQ').value = b.textContent; perguntar(C, b.textContent); });
  if (G.chat?.length) pintarResp(C);
  $('#igIni').onclick = () => C.ir('ini');
  $('#igCorpo').querySelectorAll('[data-kl]').forEach(b => b.onclick = () => {
    const k = b.dataset.kl;
    if (k === 'falta' || k === 'parado') { G.aba = k === 'falta' ? 'loja' : 'parado'; if (k === 'falta') G.filtro = 'atencao'; desenhar(C); C.$('#igAbas')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (k === 'mm') C.verSugestoesMM?.();
    C.ir(k);
  });
  $('#igAbas').querySelectorAll('button').forEach(b => b.onclick = () => { G.aba = b.dataset.a; desenhar(C); });
  aba(C);
}

function irPara(C, x) {
  if (!x) return;
  if (x.loja) G.loja = x.loja;
  if (x.ir === 'compra') { C.ir('comp'); return; }
  if (x.ir === 'minmax') { C.verSugestoesMM?.(); C.ir('mm'); return; }
  const mapa = { loja: 'loja', falta: 'loja', parado: 'parado', margem: 'margem' };
  G.aba = mapa[x.ir] || 'loja';
  if (x.loja) G.loja = x.loja;
  if (x.ir === 'falta' || x.ir === 'loja') G.filtro = 'atencao';
  desenhar(C);
  C.$('#igAbas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ordem do plano: abre a tela ou a aba certa
function irOrdem(C, ir) {
  if (!ir) return;
  if (ir.loja) G.loja = ir.loja;
  if (ir.tela) { C.ir(ir.tela); return; }
  const t = TELA_DE[ir.aba];
  if (t) { if (t === 'mm') C.verSugestoesMM?.(); C.ir(t); return; }
  G.aba = ir.aba || 'loja';
  if (G.aba === 'loja') G.filtro = 'atencao';
  if (C.S.tela !== 'int') { G.rolar = true; C.ir('int'); return; }
  desenhar(C);
  C.$('#igAbas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
  let r;
  try { r = conversar(q, G.ctx, G.A, G.X, G.M, G.V, C.brl, C.bonito); }
  catch (e) { r = { titulo: 'Não consegui responder', linhas: [], nota: 'Erro ao montar a resposta: ' + e.message }; }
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
function pintarResp(C, nova) {
  const { $, esc } = C, el = $('#igResp'); if (!el) return;
  const L = G.chat || [];
  if (!L.length) { el.innerHTML = ''; return; }
  const hora = d => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  el.innerHTML = `<div class="ig-conv">${L.map((r, k) => `<div class="ig-par${k ? ' velho' : ''}"><div class="ig-eu"><span>${esc(r.q)}</span><small>${hora(r.em)}</small></div>
    <div class="ig-resp" ${k ? '' : 'role="status" aria-live="polite"'}><header><b>${esc(r.tipo === 'nada' && (r.ia || r.iaPend) ? (r.ia ? 'Análise do cérebro' : 'Analisando…') : r.titulo)}</b><span class="sp"></span>${r.ir ? `<button class="btn sm" data-rir="${k}">Abrir${svg('seta', 14)}</button>` : ''}<button class="ig-ib sm" data-rfa="${k}" title="Ouvir a resposta">${svg('som', 16)}</button></header>
    ${r.iaPend ? `<div class="ig-ia-pend"><i></i><i></i><i></i><span>Cruzando os dados com a IA…</span></div>` : ''}${r.ia ? `<div class="ig-ia-r"><div class="ig-ctx">Resposta com IA</div>${iaHtml(esc, r.ia)}</div>` : ''}${r.iaErro ? `<p class="ig-ia-err">IA indisponível: ${esc(r.iaErro)} Abaixo, a resposta do motor interno.</p>` : ''}
    ${r.ia ? `<details class="ig-mot"${r.tipo === 'nada' ? ' hidden' : ''}><summary>Números do motor interno</summary>` : ''}${r.contexto ? `<div class="ig-ctx">Seguindo a conversa</div>` : ''}${r.analise?.length ? `<ul class="ig-an">${r.analise.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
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
  if (i) i.placeholder = st === 'ouvindo' ? 'Ouvindo… fale à vontade, eu espero você terminar' : st === 'falando' ? 'Respondendo…' : 'Pergunte sobre vendas, faltas, metas, margem…';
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
    now.innerHTML = `<div class="ig-k ${x.nivel}">${svg(x.nivel, 14)}${rot[x.nivel]}</div><h3><span id="igTit"></span><span class="ig-car"></span></h3><p id="igTx" style="opacity:0;transition:opacity .4s">${esc(x.texto)}</p>`;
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
  const a = { abs: 'Montar lista', compra: 'Ver pedido', minmax: 'Revisar sugestões', loja: 'Ver produtos', margem: 'Corrigir preços', parado: 'Ver parados', meta: 'Ver metas' }, t = { nf: 'Lançar notas', cp: 'Ver contas', cx: 'Ver caixas', vid: 'Assistir', fin: 'Abrir Financeiro', vend: 'Ver vendas', cfg: 'Configurar', pf: 'Ver portfólios', est: 'Ver estoque', app: 'Ver pedidos', abs: 'Montar lista' };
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
  const ord = { sumiu: 0, falta: 0, acaba: 1, ok: 2, sem_saldo: 2, parado: 3 };
  const L = A.itensLoja.filter(x => x.loja.id === lojaId && x.levar > 0 && x.status !== 'parado')
    .map(x => ({ ...x, q: G.absQ.get(lojaId + '|' + x.p.id) ?? x.levar }));
  L.sort((a, b) => (ord[a.status] - ord[b.status]) || (!!b.essencial - !!a.essencial) || (b.r - a.r));
  return L;
}
function cdDe(A, pid) {
  if (!A.cd) return { q: null };
  const s = A.saldoDe(A.cd.id, pid);
  return { q: s.q, incerto: s.fonte === 'incerto' };
}
function abaAbs(C) {
  const { $, esc, brl } = C, A = G.A;
  G.absQ = G.absQ || new Map();
  if (!A.lojas.some(l => l.id === G.loja)) G.loja = (A.lojas.find(l => A.infoLoja.has(l.id)) || A.lojas[0])?.id || '';
  const conta = new Map(A.lojas.map(l => [l.id, A.itensLoja.filter(x => x.loja.id === l.id && x.levar > 0 && x.status !== 'parado').length]));
  $('#igCtl').innerHTML = `<select id="igLojaA" style="width:240px">${A.lojas.map(l => `<option value="${l.id}" ${l.id === G.loja ? 'selected' : ''}>${esc(l.nome)} (${conta.get(l.id)})</option>`).join('')}</select>
    <button class="btn sm" id="igAbsCop">Copiar lista</button><button class="btn sm" id="igAbsImp">Imprimir</button><button class="btn sm pri" id="igAbsReg">Registrar abastecimento</button>`;
  $('#igLojaA').onchange = e => { G.loja = e.target.value; aba(C); };
  const loja = A.lojas.find(l => l.id === G.loja), L = listaAbs(A, G.loja), conf = A.confianca.get(G.loja);
  // o que o CD não cobre (desta lista) e o pedido sugerido para esses produtos
  const comp = new Map(A.compra.map(x => [x.p.id, x]));
  const faltaCD = L.map(x => ({ x, cd: cdDe(A, x.p.id) })).filter(o => o.cd.q != null && o.cd.q < o.x.q);
  const semCD = L.filter(x => cdDe(A, x.p.id).q == null).length;
  const incerta = conf?.ok === false;
  const unid = L.reduce((s, x) => s + x.q, 0);
  $('#igAba').innerHTML = `${incerta ? `<div class="ig-aviso">${svg('bad', 18)}<div>O estoque da ${esc(loja.nome)} ainda não está organizado no PagNow, então esta lista repõe o que a loja vendeu em ${A.cfg.ciclo_abastecimento} dias. Quando o estoque da loja estiver certo, ela passa a completar cada produto até o ideal.</div></div>` : ''}
    <div class="grid4 ig-kpi">
      <div class="kpi"><span>Produtos para levar</span><b class="num">${nf(L.length)}</b><small>${nf(unid)} unidades no total</small></div>
      <div class="kpi"><span>Urgentes</span><b class="num" style="color:${L.some(x => x.status === 'falta' || x.status === 'sumiu') ? 'var(--badt)' : 'inherit'}">${nf(L.filter(x => x.status === 'falta' || x.status === 'sumiu').length)}</b><small>em falta ou pararam de vender</small></div>
      <div class="kpi"><span>O CD não cobre</span><b class="num" style="color:${faltaCD.length ? 'var(--warnt)' : 'inherit'}">${nf(faltaCD.length)}</b><small>${faltaCD.length ? 'veja a compra abaixo' : semCD ? `${nf(semCD)} sem saldo confiável no CD` : 'o CD tem tudo'}</small></div>
      <div class="kpi"><span>Próximo abastecimento</span><b class="num" style="font-size:20px">em ${A.cfg.ciclo_abastecimento} dias</b><small>muda em Ajustes</small></div>
    </div>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">Vende</th><th class="n">Na loja</th><th class="n">No CD</th><th class="n">Levar</th><th class="ig-hm">Por quê</th></tr></thead><tbody>
    ${L.map(x => { const cd = cdDe(A, x.p.id), curto = cd.q != null && cd.q < x.q;
      const why = x.status === 'sumiu' ? 'Parou de vender: provável falta' : x.status === 'falta' ? 'Em falta' : x.status === 'acaba' ? `Acaba ${quandoTxt(x.dias, A.hoje)}` : x.saldo == null ? `Vendido em ${A.cfg.ciclo_abastecimento} dias` : 'Completa até o ideal';
      return `<tr class="${x.status === 'falta' || x.status === 'sumiu' ? 'ig-x' : x.status === 'acaba' ? 'ig-w' : ''}"><td>${nomeP(C, x.p, x.essencial)}</td><td class="n num">${ritmoTxt(x.status === 'sumiu' ? x.rPrev : x.r)}</td>
      <td class="n num">${x.saldo == null ? '<span class="mu">—</span>' : nf(x.saldo)}</td><td class="n num">${cd.q == null ? '<span class="mu">—</span>' : `<span style="color:${curto ? 'var(--warnt)' : 'inherit'}">${nf(cd.q)}</span>`}</td>
      <td class="n"><input class="inp-s num" style="width:64px;text-align:right" inputmode="numeric" data-absq="${x.p.id}" value="${x.q}" aria-label="Levar"></td><td class="ig-hm ig-why">${why}</td></tr>`; }).join('') || vazio('Nada para levar a esta loja agora.')}
    </tbody></table></div>
    ${faltaCD.length ? `<h2 style="font-size:17px;margin:22px 0 10px">Comprar para o CD</h2><p class="mu sm" style="margin:-4px 0 10px">O CD não tem o suficiente para esta lista. A quantidade já inclui o que a rede toda vai precisar até a próxima compra.</p>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">Precisa levar</th><th class="n">CD tem</th><th class="n">Comprar</th><th class="n ig-hm">Valor</th></tr></thead><tbody>
    ${faltaCD.map(({ x, cd }) => { const c = comp.get(x.p.id), q = c ? c.qtd : Math.ceil(x.q - Math.max(cd.q, 0));
      return `<tr><td>${nomeP(C, x.p, x.essencial)}${c?.fornecedor ? `<div class="ig-why">${esc(c.fornecedor)}</div>` : ''}</td><td class="n num">${nf(x.q)}</td><td class="n num">${nf(cd.q)}</td><td class="n num"><b>${nf(q)}</b>${c && c.fator > 1 ? ` <span class="mu">(${nf(c.caixas)} cx)</span>` : ''}</td><td class="n num ig-hm">${c ? brl(Math.round(c.valor)) : x.custo ? brl(Math.round(q * x.custo)) : '<span class="mu">sem custo</span>'}</td></tr>`; }).join('')}
    </tbody></table></div>` : ''}`;
  $('#igAba').querySelectorAll('[data-absq]').forEach(i => i.onchange = () => { const v = Math.max(0, Math.round(+String(i.value).replace(',', '.') || 0)); i.value = v; G.absQ.set(G.loja + '|' + i.dataset.absq, v); });
  const texto = () => { const l = listaAbs(A, G.loja).filter(x => x.q > 0); return `Abastecimento ${loja.nome} (${new Date().toLocaleDateString('pt-BR')})\n` + l.map(x => `${C.bonito(x.p.nome)}: ${x.q}`).join('\n') + `\nTotal: ${l.length} produtos, ${l.reduce((s, x) => s + x.q, 0)} unidades`; };
  $('#igAbsCop').onclick = async () => { try { await navigator.clipboard.writeText(texto()); C.toast('Lista copiada'); } catch (e) { C.toast('Não foi possível copiar'); } };
  $('#igAbsImp').onclick = () => window.print();
  $('#igAbsReg').onclick = () => registrarAbs(C, loja);
}
function registrarAbs(C, loja) {
  const { esc, modal, fechar, toast, sb, S } = C, A = G.A;
  if (!A.cd) { toast('Cadastre um CD para registrar o abastecimento'); return; }
  const l = listaAbs(A, loja.id).filter(x => x.q > 0);
  if (!l.length) { toast('Nada para levar nesta lista'); return; }
  const curtos = l.filter(x => { const c = cdDe(A, x.p.id); return c.q != null && c.q < x.q; }).length;
  modal(`<h2>Registrar abastecimento</h2><p class="mu">Tira ${l.reduce((s, x) => s + x.q, 0)} unidades de ${l.length} produtos do ${esc(A.cd.nome)} e coloca na ${esc(loja.nome)}.</p>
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
    <div class="fnseg fnseg-s" id="igFil">${[['atencao', 'Atenção'], ['vende', 'Com venda'], ['todos', 'Todos']].map(([k, t]) => `<button data-f="${k}" class="${G.filtro === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  $('#igLoja').onchange = e => { G.loja = e.target.value; aba(C); };
  $('#igFil').querySelectorAll('button').forEach(b => b.onclick = () => { G.filtro = b.dataset.f; aba(C); });
  let L = A.itensLoja.filter(x => x.loja.id === G.loja);
  if (G.filtro === 'atencao') L = L.filter(x => x.status === 'falta' || x.status === 'sumiu' || x.status === 'acaba');
  else if (G.filtro === 'vende') L = L.filter(x => x.r > 0);
  const ord = { falta: 0, sumiu: 0, acaba: 1, ok: 2, sem_saldo: 3, parado: 4 };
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

function abaCompra(C) {
  const { $, brl } = C, A = G.A, L = A.compra;
  $('#igCtl').innerHTML = L.length ? `<button class="btn sm" id="igCopiar">Copiar pedido</button>` : '';
  const tot = L.reduce((s, x) => s + x.valor, 0);
  $('#igAba').innerHTML = `<div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">Rede vende</th><th class="n">CD tem</th><th class="n">Cobre</th><th class="n">Comprar</th><th class="n ig-hm">Custo</th><th class="n">Valor</th></tr></thead><tbody>
    ${L.map(x => `<tr class="${x.urgente ? 'ig-w' : ''}"><td>${nomeP(C, x.p, x.essencial)}${x.fornecedor ? `<div class="ig-why">${C.esc(x.fornecedor)}</div>` : ''}</td><td class="n num">${ritmoTxt(x.r)}</td><td class="n num">${nf(x.saldoCD)}</td>
      <td class="n">${x.saldoCD <= 0 ? '<b style="color:var(--badt)">zerado</b>' : x.cobre > 120 ? '+4 meses' : x.cobre + ' dias'}</td>
      <td class="n num"><b>${nf(x.qtd)}</b>${x.fator > 1 ? ` <span class="mu">(${nf(x.caixas)} cx)</span>` : ''}</td><td class="n num ig-hm">${x.custo ? brl(x.custo) : '<span class="mu">sem custo</span>'}</td><td class="n num">${brl(Math.round(x.valor))}</td></tr>`).join('') || vazio('O CD cobre a venda das lojas até a próxima compra. Nada a pedir.')}
    ${L.length ? `<tr class="ig-tot"><td colspan="6">Total do pedido</td><td class="n num">${brl(Math.round(tot))}</td></tr>` : ''}</tbody></table></div>
    <p class="mu sm" style="margin-top:10px">Compra para cobrir ${A.cfg.prazo_fornecedor} dias de entrega + ${A.cfg.ciclo_compra} dias até a próxima compra + ${A.cfg.seguranca} de folga, já descontando o que o CD tem. Arredonda para caixa fechada quando o produto tem embalagem cadastrada. Mude os prazos em Ajustes.</p>`;
  const cp = $('#igCopiar');
  if (cp) cp.onclick = async () => {
    const t = 'Pedido sugerido\n' + L.map(x => `${C.bonito(x.p.nome)}: ${nf(x.qtd)}${x.fator > 1 ? ` (${nf(x.caixas)} cx)` : ''}`).join('\n') + `\nTotal estimado: ${brl(Math.round(tot))}`;
    try { await navigator.clipboard.writeText(t); C.toast('Pedido copiado'); } catch (e) { C.toast('Não foi possível copiar'); }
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
  if (r.error || !r.data?.length) throw new Error(r.error?.message || 'sem permissão (só dono ou gerente)');
}
async function salvarEssenciais(C, lista) {
  try { await salvarIntel(C, { essenciais: lista }); C.toast('Salvo'); G.aba = 'essencial'; telaInteligencia(C); }
  catch (e) { C.toast('Não foi possível salvar: ' + e.message); }
}

function abaParado(C) {
  const { $, esc, brl } = C, A = G.A;
  const L = A.parados.slice().sort((a, b) => b.preso - a.preso), S2 = A.semVendaRede;
  $('#igAba').innerHTML = `<section class="card" style="margin-bottom:16px"><h2 style="font-size:17px">Candidatos a sair do portfólio</h2><p class="mu sm" style="margin:2px 0 8px">Não venderam em nenhuma loja nos últimos ${Math.min(90, A.resumo.diasRede)} dias.</p>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th class="n">No mix de</th><th class="n">Estoque</th><th class="n">Dinheiro parado</th></tr></thead><tbody>
    ${S2.slice(0, 200).map(x => `<tr><td>${nomeP(C, x.p)}</td><td class="n num">${x.lojas} ${x.lojas === 1 ? 'loja' : 'lojas'}</td><td class="n num">${nf(x.saldo)}</td><td class="n num">${x.preso ? brl(Math.round(x.preso)) : '<span class="mu">—</span>'}</td></tr>`).join('') || vazio(A.resumo.diasRede < A.cfg.parado_dias ? `Precisa de ${A.cfg.parado_dias} dias de vendas para julgar.` : 'Todo produto do mix vendeu em alguma loja.')}
    </tbody></table></div></section>
    <section class="card"><h2 style="font-size:17px">Parados na prateleira</h2><p class="mu sm" style="margin:2px 0 8px">Têm estoque na loja e não vendem há ${A.cfg.parado_dias} dias ou mais. Se vendem bem em outra loja, vale transferir.</p>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Produto</th><th>Loja</th><th class="n">Tem</th><th class="n">Parado</th><th class="ig-hm">Vende em</th></tr></thead><tbody>
    ${L.slice(0, 300).map(x => { const outras = A.itensLoja.filter(y => y.p.id === x.p.id && y.r > 0).map(y => y.loja.nome); return `<tr><td>${nomeP(C, x.p)}</td><td>${esc(x.loja.nome)}</td><td class="n num">${nf(x.saldo)}</td><td class="n num">${brl(Math.round(x.preso))}</td><td class="ig-hm ig-why">${outras.length ? esc(outras.slice(0, 3).join(', ')) + (outras.length > 3 ? '…' : '') : 'nenhuma loja'}</td></tr>`; }).join('') || vazio('Nenhum produto parado.')}
    </tbody></table></div></section>`;
}

function abaMargem(C) {
  const { $, esc, brl } = C, A = G.A, L = A.margemBaixa, ML = A.margemLoja, meta = A.cfg.margem_alvo;
  const tot = ML.reduce((s, x) => ({ bruto: s.bruto + x.bruto, cmv: s.cmv + x.cmv, sem: s.sem + x.semCusto, lucro: s.lucro + (x.lucro || 0) }), { bruto: 0, cmv: 0, sem: 0, lucro: 0 });
  const mTot = tot.bruto - tot.sem ? tot.lucro / (tot.bruto - tot.sem) : null;
  const cor = m => (m == null ? '' : m * 100 < meta * 0.6 ? 'baixa' : m * 100 < meta ? 'media' : 'boa');
  $('#igAba').innerHTML = `<div class="grid4 ig-kpi">
      <div class="kpi"><span>Margem da rede</span><b class="num"><span class="mg ${cor(mTot)}">${mTot == null ? '—' : nf(mTot * 100, 1) + '%'}</span></b><small>90 dias, após custo e taxas · meta ${meta}%</small></div>
      <div class="kpi"><span>Lucro bruto (90 dias)</span><b class="num">${brl(Math.round(tot.lucro))}</b><small>sem aluguel, salários e perdas</small></div>
      <div class="kpi"><span>Abaixo do custo</span><b class="num" style="color:${A.abaixoCusto.length ? 'var(--badt)' : 'inherit'}">${nf(A.abaixoCusto.length)}</b><small>${A.abaixoCusto.length ? 'cada venda dá prejuízo' : 'nenhum preço abaixo do custo'}</small></div>
      <div class="kpi"><span>Custo subiu na nota</span><b class="num" style="color:${A.custoSubiu.length ? 'var(--warnt)' : 'inherit'}">${nf(A.custoSubiu.length)}</b><small>${A.custoSubiu.length ? 'preço pode estar com custo antigo' : 'nenhuma alta acima de 5%'}</small></div>
    </div>
    <section class="card" style="margin-bottom:16px"><h2 style="font-size:17px">Margem por loja</h2><p class="mu sm" style="margin:2px 0 8px">Últimos 90 dias. Desconta o custo das mercadorias e a taxa média de ${nf(A.cfg.taxa_media, 2)}% de cartão e Pix${G.taxasSalvas ? ' (taxas do Financeiro)' : ' (taxa padrão: ajuste em Financeiro › Taxas)'}.</p>
    <div class="tblwrap"><table class="tbl ig-tbl"><thead><tr><th>Loja</th><th class="n">Vendeu</th><th class="n ig-hm">Custo</th><th class="n ig-hm">Taxas</th><th class="n">Lucro</th><th class="n">Margem</th><th class="n ig-hm">Com custo</th></tr></thead><tbody>
    ${ML.map(x => `<tr><td><b>${esc(x.loja.nome)}</b></td><td class="n num">${brl(x.bruto)}</td><td class="n num ig-hm">${brl(Math.round(x.cmv))}</td><td class="n num ig-hm">${brl(x.taxas)}</td><td class="n num">${brl(Math.round(x.lucro))}</td><td class="n num"><b class="mg ${cor(x.margem)}">${x.margem == null ? '—' : nf(x.margem * 100, 1) + '%'}</b></td><td class="n num ig-hm ${x.cobertura < 0.9 ? 'mu' : ''}">${nf(x.cobertura * 100)}%</td></tr>`).join('') || vazio('Ainda não há vendas para calcular a margem.')}
    </tbody></table></div><p class="mu sm" style="margin-top:8px">"Com custo" é quanto das vendas tem custo conhecido. A margem conta só essa parte.</p></section>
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
  $('#igCtl').innerHTML = `<button class="btn sm" id="igVid">Ver gravações</button>`;
  $('#igVid').onclick = () => C.ir('vid');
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
