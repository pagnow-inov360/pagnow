// Código de barras do cadastro de produtos: gera EAN-13 interno, desenha a imagem e baixa em PNG, SVG ou etiqueta para imprimir.
// Código interno começa com "20" (faixa de circulação restrita do GS1: nunca colide com código de fábrica).
// Na NFC-e ele sai como "SEM GTIN" (regra já existente em supabase/functions/_shared/nfce.ts).

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const R = L.map(c => [...c].map(b => (b === '0' ? '1' : '0')).join(''));
const G = R.map(c => [...c].reverse().join(''));
const PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

export function digito(base12) {
  let s = 0;
  for (let i = 0; i < 12; i++) s += +base12[i] * (i % 2 ? 3 : 1);
  return String((10 - (s % 10)) % 10);
}
export const eanValido = c => /^\d{13}$/.test(c) && digito(c.slice(0, 12)) === c[12];
export const ehInterno = c => /^2\d{12}$/.test(c);

// próximo código interno livre da empresa: 20 + sequência de 10 dígitos + dígito verificador
export function gerarInterno(usados) {
  const z = s => String(s || '').replace(/^0+/, '');
  const ja = new Set([...usados].map(z));
  let n = 0;
  for (const c of usados) if (/^20\d{11}$/.test(c)) n = Math.max(n, +c.slice(2, 12));
  for (let i = n + 1; i < n + 100000; i++) {
    const b = '20' + String(i).padStart(10, '0'), c = b + digito(b);
    if (!ja.has(z(c))) return c;
  }
  throw new Error('Não consegui gerar um código livre');
}

export function barrasBits(c) {
  const p = PAR[+c[0]];
  let s = '101';
  for (let i = 1; i <= 6; i++) s += (p[i - 1] === 'L' ? L : G)[+c[i]];
  s += '01010';
  for (let i = 7; i <= 12; i++) s += R[+c[i]];
  return s + '101';
}

// SVG do código (escala em pixels por barra fina). Etiqueta opcional com nome e preço em cima.
export function svgEan13(c, { m = 3, nome = '', preco = '' } = {}) {
  if (!eanValido(c)) throw new Error('Código EAN-13 inválido');
  const bits = barrasBits(c), qz = 11, alt = 64, guarda = new Set([0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94]);
  const topo = nome || preco ? 30 : 6, w = (qz + 95 + 7) * m, fs = 11 * m / 2 + 4, h = topo + (alt + 20) * m / 2 + 10;
  const ab = alt * m / 2, ag = ab + 6 * m / 2;
  let r = '';
  for (let i = 0; i < 95; i++) if (bits[i] === '1') r += `<rect x="${(qz + i) * m}" y="${topo}" width="${m}" height="${guarda.has(i) ? ag : ab}"/>`;
  const ty = topo + ab + fs + 2, tx = (x, t, a = 'middle') => `<text x="${x}" y="${ty}" text-anchor="${a}">${t}</text>`;
  const esc = t => String(t).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
  const cab = nome || preco ? `<text x="${qz * m}" y="20" font-size="15" font-weight="700">${esc(String(nome).slice(0, 34))}</text>${preco ? `<text x="${(qz + 95) * m}" y="20" font-size="15" font-weight="800" text-anchor="end">${esc(preco)}</text>` : ''}` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000" font-family="Arial, Helvetica, sans-serif" font-size="${fs}">${cab}${r}${tx((qz - 2) * m, c[0], 'end')}${tx((qz + 3 + 21) * m, c.slice(1, 7))}${tx((qz + 50 + 21) * m, c.slice(7))}</g></svg>`;
}

const baixar = (url, nome) => { const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); };
const arquivo = (nome, c) => (String(nome || 'produto').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'produto') + '-' + c;

export function baixarSvg(c, nome) {
  const u = URL.createObjectURL(new Blob([svgEan13(c, { nome })], { type: 'image/svg+xml' }));
  baixar(u, arquivo(nome, c) + '.svg'); setTimeout(() => URL.revokeObjectURL(u), 4000);
}
export async function baixarPng(c, nome) {
  const svg = svgEan13(c, { m: 6, nome }), img = new Image();
  const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await new Promise((ok, er) => { img.onload = ok; img.onerror = () => er(new Error('Não consegui gerar a imagem')); img.src = u; });
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth * 2; cv.height = img.naturalHeight * 2;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
  URL.revokeObjectURL(u);
  baixar(cv.toDataURL('image/png'), arquivo(nome, c) + '.png');
}
// folha de etiquetas: abre a impressão do navegador (dá para salvar como PDF)
export function imprimirEtiquetas(c, { nome = '', preco = '', qtd = 1 } = {}) {
  const w = window.open('', '_blank');
  if (!w) throw new Error('O navegador bloqueou a janela de impressão. Libere pop-ups para este site.');
  const um = svgEan13(c, { m: 2, nome, preco });
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Etiquetas ${c}</title><style>@page{margin:8mm}body{margin:0;font-family:Arial,sans-serif}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(60mm,1fr));gap:4mm}.e{border:1px dashed #bbb;padding:2mm;display:grid;place-items:center;break-inside:avoid}.e svg{width:100%;height:auto}@media print{.e{border-color:#eee}}</style></head><body><div class="g">${Array.from({ length: Math.max(1, Math.min(200, qtd)) }, () => `<div class="e">${um}</div>`).join('')}</div><script>onload=()=>setTimeout(()=>print(),200)<\/script></body></html>`);
  w.document.close();
}
