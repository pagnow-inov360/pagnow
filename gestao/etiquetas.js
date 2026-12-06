// Etiquetas de produtos (Painel › Produtos › Etiquetas): código de barras para o caixa e QR para o cliente.
// O QR abre a ficha do produto no app do cliente da loja (…/cliente/#l=<loja>&p=<código>), com a marca da
// empresa: nome, foto e preço, sem precisar criar acesso. Tudo em milímetros reais para sair certo na impressão.
import { barrasBits, eanValido } from './barras.js?v=2';

// formatos: folha A4 (posições medidas do padrão 63,5 × 38,1 mm, 21 por folha) ou rolo de impressora térmica
export const FORMATOS = {
  a4: { nome: 'Folha A4 · 21 etiquetas de 63,5 × 38,1 mm', w: 63.5, h: 38.1, folha: { cols: 3, rows: 7, top: 15.15, left: 7.21, gx: 2.54, gy: 0 }, p: 2.6, q: 17, bh: 11, nm: 7.6, pr: 12.5, linhas: 2 },
  r6040: { nome: 'Rolo térmico · 60 × 40 mm', w: 60, h: 40, p: 2.6, q: 18, bh: 12, nm: 8, pr: 13, linhas: 2 },
  r5030: { nome: 'Rolo térmico · 50 × 30 mm', w: 50, h: 30, p: 1.9, q: 13.5, bh: 8.6, nm: 7, pr: 10.5, linhas: 1 },
};
export const MODELOS = { ambos: 'Código de barras e QR', barras: 'Só código de barras', qr: 'Só QR para o cliente' };

const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = c => ((c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const linkProduto = (base, loja, ean) => `${base}cliente/#l=${loja}&p=${ean}`;

// código de barras EAN-13 em SVG com a largura e a altura pedidas (mm); números embaixo, barras de guarda mais longas.
// A margem branca da direita (7 módulos) fica por conta do respiro da etiqueta: a última barra alinha com o preço.
export function barrasSvg(c, wmm, hmm) {
  if (!eanValido(c)) return '';
  const bits = barrasBits(c), qz = 11, tot = qz + 95, mod = wmm / tot, H = hmm / mod, fs = 8.4, ab = H - fs - 1.6, ag = ab + 4.5;
  const guarda = new Set([0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94]);
  let d = '';
  for (let i = 0; i < 95;) {
    if (bits[i] !== '1') { i++; continue; }
    let j = i; while (j < 95 && bits[j] === '1' && guarda.has(j) === guarda.has(i)) j++;
    d += `M${qz + i} 0h${j - i}v${guarda.has(i) ? ag : ab}h${-(j - i)}z`; i = j;
  }
  const ty = H - 0.6, t = (x, s, a = 'middle') => `<text x="${x}" y="${ty}" text-anchor="${a}">${s}</text>`;
  return `<svg class="etq-bar" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tot} ${H.toFixed(2)}" style="width:${wmm}mm;height:${hmm}mm" shape-rendering="crispEdges"><path d="${d}" fill="#000"/><g font-family="'Helvetica Neue',Arial,sans-serif" font-size="${fs}" fill="#000" shape-rendering="auto">${t(qz - 1.5, c[0], 'end')}${t(qz + 3 + 21, c.slice(1, 7))}${t(qz + 50 + 21, c.slice(7))}</g></svg>`;
}

let Q = null;
// gerador de QR da própria casa (vendor/qrcode.js, o mesmo do caixa): funciona sem depender de CDN
async function qrLib() {
  if (Q) return Q;
  if (!window.qrcode) await new Promise((ok, er) => { const s = document.createElement('script'); s.src = new URL('../vendor/qrcode.js', import.meta.url).href; s.onload = ok; s.onerror = () => er(new Error('Não consegui carregar o gerador de QR')); document.head.appendChild(s); });
  return (Q = window.qrcode);
}
// QR em SVG com módulos inteiros (nítido na térmica); nível M aguenta etiqueta riscada
export async function qrSvg(txt, mm) {
  const lib = await qrLib(), q = lib(0, 'M'); q.addData(txt); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n;) { if (!q.isDark(r, c)) { c++; continue; } let k = c; while (k < n && q.isDark(r, k)) k++; d += `M${c} ${r}h${k - c}v1h${c - k}z`; c = k; }
  return `<svg class="etq-qr" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" style="width:${mm}mm;height:${mm}mm" shape-rendering="crispEdges"><path d="${d}" fill="#000"/></svg>`;
}

// estilo das etiquetas (preto puro: sai bem em qualquer impressora, inclusive térmica)
export const CSS = `.etq{box-sizing:border-box;position:relative;overflow:hidden;background:#fff;color:#000;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;display:flex;flex-direction:column}
.etq *{box-sizing:border-box;margin:0}
.etq-mc{font-size:5.2pt;font-weight:700;letter-spacing:.09em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#000;opacity:.62;line-height:1.25}
.etq-nm{font-weight:700;line-height:1.18;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;word-break:break-word}
.etq-pr{font-weight:800;letter-spacing:-.02em;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums}
.etq-base{display:flex;align-items:flex-end;margin-top:auto}
.etq-qrbox{display:flex;flex-direction:column;align-items:center;flex:none}
.etq-cap{font-size:4.6pt;font-weight:600;line-height:1.1;text-align:center;white-space:nowrap;margin-top:.5mm}
.etq-dir{display:flex;flex-direction:column;align-items:flex-end;justify-content:flex-end;min-width:0;flex:1}
.etq svg{display:block}`;

// uma etiqueta: {nome, preco (centavos), ean, link}; opt: {formato, modelo, marca, comPreco}
export async function etiquetaHtml(it, opt) {
  const F = FORMATOS[opt.formato] || FORMATOS.a4, m = opt.modelo || 'ambos', P = F.p, W = F.w - 2 * P, Hh = F.h - 2 * P;
  const preco = opt.comPreco !== false && it.preco > 0 ? brl(it.preco) : '';
  const caixa = `width:${F.w}mm;height:${F.h}mm;padding:${P}mm`;
  const nome = (n, pt, l) => `<p class="etq-nm" style="font-size:${pt}pt;-webkit-line-clamp:${l};max-height:${(pt * 0.3528 * 1.18 * l + 0.2).toFixed(2)}mm">${esc(n)}</p>`;
  const mc = opt.marca ? `<p class="etq-mc">${esc(opt.marca)}</p>` : '';
  if (m === 'qr') {
    const q = Math.min(Hh - 2.2, W * 0.46);
    return `<div class="etq" style="${caixa};flex-direction:row;gap:${(P * 0.9).toFixed(2)}mm;align-items:center"><div class="etq-qrbox">${await qrSvg(it.link, q)}</div><div style="display:flex;flex-direction:column;gap:.8mm;min-width:0;flex:1;align-self:stretch;justify-content:center">${mc}${nome(it.nome, F.nm + 0.6, F.linhas + 1)}${preco ? `<p class="etq-pr" style="font-size:${F.pr}pt;margin-top:.6mm">${preco}</p>` : ''}<p class="etq-cap" style="text-align:left;white-space:normal;margin-top:.6mm">Aponte a câmera do celular e veja no app da loja</p></div></div>`;
  }
  if (m === 'barras') {
    const bw = Math.min(W, 46), bh = Math.min(F.bh + 5, Hh - 11);
    return `<div class="etq" style="${caixa}">${mc}<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:2mm;margin-top:.4mm">${nome(it.nome, F.nm, F.linhas)}${preco ? `<p class="etq-pr" style="font-size:${F.pr}pt">${preco}</p>` : ''}</div><div class="etq-base" style="justify-content:center">${barrasSvg(it.ean, bw, bh)}</div></div>`;
  }
  const gap = P * 0.8, bw = W - F.q - gap;
  return `<div class="etq" style="${caixa}">${mc}<div style="margin-top:.4mm">${nome(it.nome, F.nm, F.linhas)}</div><div class="etq-base" style="gap:${gap.toFixed(2)}mm"><div class="etq-qrbox">${await qrSvg(it.link, F.q)}<p class="etq-cap">Veja no celular</p></div><div class="etq-dir">${preco ? `<p class="etq-pr" style="font-size:${F.pr}pt;margin-bottom:1.1mm">${preco}</p>` : ''}${barrasSvg(it.ean, bw, F.bh)}</div></div></div>`;
}

// folha para imprimir: itens [{nome, preco, ean, link, qtd}]; opt.pular = etiquetas já usadas na 1ª folha A4
export async function imprimir(itens, opt) {
  const F = FORMATOS[opt.formato] || FORMATOS.a4;
  const w = window.open('', '_blank');
  if (!w) throw new Error('O navegador bloqueou a janela de impressão. Libere pop-ups para este site.');
  w.document.write('<!doctype html><title>Preparando etiquetas…</title><p style="font:16px Arial;padding:24px">Preparando as etiquetas…</p>');
  const lista = [];
  for (const it of itens) { const h = await etiquetaHtml(it, opt); for (let i = 0; i < Math.min(500, it.qtd || 1); i++) lista.push(h); }
  let corpo = '', pagina = '';
  if (F.folha) {
    const f = F.folha, porFolha = f.cols * f.rows, pos = [...Array(Math.max(0, Math.min(porFolha - 1, opt.pular || 0))).fill(null), ...lista];
    for (let i = 0; i < pos.length; i += porFolha) {
      corpo += `<section class="folha">${pos.slice(i, i + porFolha).map((h, k) => h ? `<div class="pos" style="left:${(f.left + (k % f.cols) * (F.w + f.gx)).toFixed(2)}mm;top:${(f.top + Math.floor(k / f.cols) * (F.h + f.gy)).toFixed(2)}mm">${h}</div>` : '').join('')}</section>`;
    }
    pagina = '@page{size:A4;margin:0}.folha{position:relative;width:210mm;height:297mm;overflow:hidden;break-after:page;page-break-after:always}.folha:last-child{break-after:auto;page-break-after:auto}.pos{position:absolute}@media screen{body{background:#e9e9e6;padding:12px}.folha{background:#fff;margin:0 auto 12px;box-shadow:0 2px 12px rgba(0,0,0,.12)}.pos .etq{outline:1px dashed #d4d4d0}}';
  } else {
    corpo = lista.map(h => `<section class="rolo">${h}</section>`).join('');
    pagina = `@page{size:${F.w}mm ${F.h}mm;margin:0}.rolo{width:${F.w}mm;height:${F.h}mm;overflow:hidden;break-after:page;page-break-after:always}.rolo:last-child{break-after:auto;page-break-after:auto}@media screen{body{background:#e9e9e6;padding:12px;display:flex;flex-wrap:wrap;gap:8px}.rolo{background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.12)}}`;
  }
  w.document.open();
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiquetas · ${lista.length}</title><style>html,body{margin:0;padding:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}${pagina}${CSS}</style></head><body>${corpo}<script>onload=()=>setTimeout(()=>print(),250)<\/script></body></html>`);
  w.document.close();
  return lista.length;
}
