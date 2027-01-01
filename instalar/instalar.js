// Guia de instalação: marca os passos neste celular (nada vai para o servidor) e abre a etapa que falta.
import { ETAPAS, MAQ, passosDe, conta } from './passos.js?v=1';

const $ = q => document.querySelector(q), M = $('#m'), CH = 'pn-instalar';
const zap = t => 'https://wa.me/5585992858209?text=' + encodeURIComponent('Olá! ' + t);
let st; try { st = JSON.parse(localStorage.getItem(CH)) || {}; } catch { st = {}; }
const feitos = new Set(Array.isArray(st.feitos) ? st.feitos : []); let maq = MAQ[st.maq] ? st.maq : 'point';
const salvar = () => { try { localStorage.setItem(CH, JSON.stringify({ feitos: [...feitos], maq })); } catch { /* aba anônima: vale só enquanto estiver aberta */ } };
const V = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
let aberta = conta(feitos, maq).atual;

const passo = (e, p) => { const k = e.id + '.' + p.id, on = feitos.has(k); return `<li class="${on ? 'feito' : ''}"><button class="mk" type="button" role="checkbox" aria-checked="${on}" aria-label="${p.t}" data-k="${k}"><i>${V}</i></button><div><b>${p.t}</b><p>${p.d}</p>
  ${p.qr ? `<div class="qr"><div data-qr="${p.qr}" role="img" aria-label="Código para baixar o aplicativo no tablet"></div><span>Está lendo isto no próprio tablet? <a href="${p.qr}">Baixe por aqui</a>.</span></div>` : ''}
  ${p.m || p.zap ? `<div class="ln">${p.m ? `<a class="bt" href="../manual/#${p.m}" target="_blank" rel="noopener">Ver com imagens</a>` : ''}${p.zap ? `<a class="bt pri" href="${zap(p.zap)}" target="_blank" rel="noopener">Pedir no WhatsApp</a>` : ''}</div>` : ''}</div></li>`; };

function desenhar() {
  const c = conta(feitos, maq);
  M.innerHTML = (c.atual ? '' : `<section class="fim"><h2>Loja pronta para vender</h2><p>Tudo marcado. Você acompanha vendas, estoque e avisos pelo Painel.</p><div class="ln"><a class="bt" href="../gestao/">Abrir o Painel</a></div></section>`)
    + ETAPAS.map((e, i) => { const x = c.etapas[i], on = aberta === e.id; return `<section class="et${x.ok ? ' ok' : ''}${c.atual === e.id ? ' atual' : ''}${on ? ' on' : ''}" id="e-${e.id}"><button type="button" aria-expanded="${on}" aria-controls="c-${e.id}" data-e="${e.id}"><span class="num">${x.ok ? V : i + 1}</span><span><h2>${e.t}</h2><small>${x.ok ? 'Pronto' : x.n ? `${x.n} de ${x.de} prontos` : e.onde}</small></span><svg class="seta" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
      <div class="cp" id="c-${e.id}"${on ? '' : ' hidden'}>${e.nota ? `<p class="nt">${e.nota}</p>` : ''}${e.escolha ? `<div class="op" role="radiogroup" aria-label="Como a loja recebe">${Object.entries(MAQ).map(([k, [t, d]]) => `<button type="button" role="radio" aria-checked="${maq === k}" data-maq="${k}"><i></i><span><b>${t}</b><span>${d}</span></span></button>`).join('')}</div>` : ''}
      <ul class="ps">${passosDe(e, maq).map(p => passo(e, p)).join('')}</ul><div class="ln">${e.acao ? `<a class="bt pri" href="${e.acao[1]}" target="_blank" rel="noopener">${e.acao[0]}</a>` : ''}<a class="bt" href="${zap(`Estou instalando o PagNow e travei na etapa ${i + 1}, ${e.t}.`)}" target="_blank" rel="noopener">Travei aqui</a></div></div></section>`; }).join('')
    + '<div class="pe"><a class="bt" href="../manual/">Manual completo</a><button class="bt" type="button" id="zera">Começar outra loja</button></div>';
  const t = $('#tr'); t.setAttribute('aria-valuemax', c.de); t.setAttribute('aria-valuenow', c.n); t.firstElementChild.style.width = Math.round(c.n / c.de * 100) + '%'; $('#an').textContent = `${c.n} de ${c.de}`;
  qr();
}
async function qr() {
  const d = M.querySelector('.cp:not([hidden]) [data-qr]'); if (!d) return;
  try { const QR = (await import('../vendor/qr-esm.js')).default, q = QR(0, 'M'); q.addData(d.dataset.qr); q.make(); d.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch { d.closest('.qr').querySelector('div').hidden = true; }
}
const foco = q => M.querySelector(q)?.focus({ preventScroll: true });
M.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.k) {
    const k = b.dataset.k, e = k.split('.')[0]; feitos.has(k) ? feitos.delete(k) : feitos.add(k); salvar();
    const c = conta(feitos, maq), acabou = c.etapas.find(x => x.id === e).ok && feitos.has(k);
    if (acabou) aberta = c.atual; // etapa completa: abre a que falta
    desenhar();
    if (acabou) { const alvo = c.atual ? '#e-' + c.atual : '.fim'; M.querySelector(alvo).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }); foco(c.atual ? `[data-e="${c.atual}"]` : '.fim a'); } else foco(`[data-k="${k}"]`);
  } else if (b.dataset.e) { aberta = aberta === b.dataset.e ? null : b.dataset.e; desenhar(); foco(`[data-e="${b.dataset.e}"]`); }
  else if (b.dataset.maq) { maq = b.dataset.maq; salvar(); desenhar(); foco(`[data-maq="${maq}"]`); }
  else if (b.id === 'zera' && confirm('Limpar as marcas deste celular e começar a instalação de outra loja?')) { feitos.clear(); salvar(); aberta = ETAPAS[0].id; desenhar(); scrollTo(0, 0); }
});
desenhar();
