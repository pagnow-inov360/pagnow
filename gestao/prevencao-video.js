// Prevenção › Enviar vídeos: vídeos baixados do app Mibo (Intelbras), sem nada instalado na loja.
// Tudo roda no navegador: lê a hora gravada no canto da imagem, procura pessoas (só "pessoa", sem reconhecimento
// facial), confere as áreas marcadas (fora da loja / produtos) e pergunta à IA se pegou produto e quantos.
// Para o PagNow só vai o intervalo da visita; o vídeo sobe apenas quando a visita vira alerta (7 dias).
const VIS = new URL('../vendor/visao/', import.meta.url).href;
const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
let carregando = null;
function script(src) {
  return new Promise((ok, falha) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => falha(new Error('não carregou ' + src)); document.head.appendChild(s) });
}
// bibliotecas grandes: só quando a pessoa envia vídeos (o navegador guarda depois da primeira vez)
export function carregarVisao(aviso) {
  carregando ??= (async () => {
    aviso?.('Preparando a leitura dos vídeos (só na primeira vez demora)…');
    if (!window.tf) await script(VIS + 'tf.min.js');
    if (!window.cocoSsd) await script(VIS + 'coco-ssd.min.js');
    if (!window.Tesseract) await script(VIS + 'tesseract.min.js');
    try { await tf.setBackend('webgl') } catch (_) { await tf.setBackend('cpu') }
    const modelo = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
    const simd = WebAssembly.validate(SIMD);
    const ocr = await Tesseract.createWorker('eng', 1, {
      workerPath: VIS + 'worker.min.js', corePath: VIS + (simd ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'),
      langPath: VIS.replace(/\/$/, ''), gzip: true, cacheMethod: 'refresh',
    });
    await ocr.setParameters({ tessedit_char_whitelist: '0123456789-:/ ', tessedit_pageseg_mode: '7' });
    return { modelo, ocr };
  })().catch(e => { carregando = null; throw e });
  return carregando;
}

const esperar = (el, ev) => new Promise((ok, falha) => { const f = () => { el.removeEventListener(ev, f); el.removeEventListener('error', g); ok() }, g = () => { el.removeEventListener(ev, f); falha(new Error('vídeo ilegível')) }; el.addEventListener(ev, f); el.addEventListener('error', g) });
async function irPara(v, t) { if (Math.abs(v.currentTime - t) < 0.01) return; v.currentTime = t; await esperar(v, 'seeked') }

// recorte da hora (canto de baixo à esquerda), só o texto branco com contorno escuro, ampliado 3x
function recorteHora(v) {
  const W = v.videoWidth, H = v.videoHeight, cw = Math.round(W * 0.55), ch = Math.max(16, Math.round(H * 0.075)), y0 = H - ch;
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(v, 0, y0, cw, ch, 0, 0, cw, ch);
  const d = x.getImageData(0, 0, cw, ch).data, g = new Float32Array(cw * ch);
  for (let i = 0; i < cw * ch; i++) g[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3;
  const E = 3, P = 20, o = document.createElement('canvas'); o.width = cw * E + P * 2; o.height = ch * E + P * 2;
  const ox = o.getContext('2d'); ox.fillStyle = '#fff'; ox.fillRect(0, 0, o.width, o.height); ox.fillStyle = '#000';
  for (let yy = 0; yy < ch; yy++) for (let xx = 0; xx < cw; xx++) {
    if (g[yy * cw + xx] <= 180) continue;
    let perto = false;
    for (let dy = -2; dy <= 2 && !perto; dy++) for (let dx = -2; dx <= 2; dx++) { const a = yy + dy, b = xx + dx; if (a >= 0 && a < ch && b >= 0 && b < cw && g[a * cw + b] < 90) { perto = true; break } }
    if (perto) ox.fillRect(P + xx * E, P + yy * E, E, E);
  }
  return o;
}
const segDoDia = (h, m, s) => h * 3600 + m * 60 + s;
// hora do começo do vídeo: lê 5 quadros; vale o valor em que pelo menos 2 leituras concordam (±1,5 s)
async function lerHora(v, ocr) {
  const D = v.duration, ts = [0.3, D * 0.25, D * 0.5, D * 0.75, Math.max(0.3, D - 0.6)];
  const offs = [], datas = [];
  for (const t of ts) {
    await irPara(v, t);
    const { data } = await ocr.recognize(recorteHora(v));
    const tx = data.text || '';
    const h = tx.match(/(\d{2})\s*:\s*(\d{2})\s*:\s*(\d{2})/);
    if (h && +h[1] < 24 && +h[2] < 60 && +h[3] < 60) offs.push(segDoDia(+h[1], +h[2], +h[3]) - t);
    const d = tx.match(/(\d{2})[-/](\d{2})[-/](20\d{2})/);
    if (d && +d[1] >= 1 && +d[1] <= 31 && +d[2] >= 1 && +d[2] <= 12) datas.push(`${d[3]}-${d[2]}-${d[1]}`);
  }
  let base = null, melhor = 0;
  for (const a of offs) { const n = offs.filter(b => Math.abs(a - b) <= 1.5).length; if (n > melhor) { melhor = n; base = offs.filter(b => Math.abs(a - b) <= 1.5).reduce((s, b) => s + b, 0) / n } }
  const cont = new Map(); for (const d of datas) cont.set(d, (cont.get(d) || 0) + 1);
  const data = [...cont].sort((a, b) => b[1] - a[1])[0];
  return { base: melhor >= 2 ? base : null, data: data && data[1] >= 2 ? data[0] : null, leituras: offs.length };
}

const dentro = (px, py, r) => px >= r[0] && px <= r[0] + r[2] && py >= r[1] && py <= r[1] + r[3];
function sobrepoe(b, r) { // fração do corpo da pessoa que cai na área
  const ix = Math.max(0, Math.min(b[0] + b[2], r[0] + r[2]) - Math.max(b[0], r[0])), iy = Math.max(0, Math.min(b[1] + b[3], r[1] + r[3]) - Math.max(b[1], r[1]));
  return (ix * iy) / Math.max(1e-6, b[2] * b[3]);
}
function quadro(v, cam, larg = 512) {
  const c = document.createElement('canvas'), k = larg / v.videoWidth; c.width = larg; c.height = Math.round(v.videoHeight * k);
  const x = c.getContext('2d'); x.drawImage(v, 0, 0, c.width, c.height);
  x.strokeStyle = '#ffd60a'; x.lineWidth = 2; for (const r of cam?.produtos || []) x.strokeRect(r[0] * c.width, r[1] * c.height, r[2] * c.width, r[3] * c.height);
  return c.toDataURL('image/jpeg', 0.72);
}

// analisa um vídeo: hora, quando havia gente dentro da loja, tempo na área de produtos e quadros para a IA
export async function analisarVideo(arquivo, cam, ctx, progresso) {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
  const url = URL.createObjectURL(arquivo); v.src = url;
  try {
    await esperar(v, 'loadeddata');
    if (!isFinite(v.duration) || v.duration <= 0) throw new Error('vídeo sem duração');
    progresso?.('Lendo a hora gravada…');
    const hora = await lerHora(v, ctx.ocr);
    const fora = cam?.fora || [], prod = cam?.produtos || [], comZonas = !!(fora.length || prod.length);
    const D = v.duration, passo = Math.max(1, D / 120);
    let tIni = null, tFim = null, tProd = 0, melhor = { s: 0, t: null };
    const momentos = [];
    for (let t = 0.2; t < D; t += passo) {
      progresso?.(`Procurando pessoas… ${Math.round(t * 100 / D)}%`);
      await irPara(v, t);
      const W = v.videoWidth, H = v.videoHeight;
      const ps = (await ctx.modelo.detect(v, 10, 0.45)).filter(p => p.class === 'person');
      let naLoja = false, noProd = false;
      for (const p of ps) {
        const b = [p.bbox[0] / W, p.bbox[1] / H, p.bbox[2] / W, p.bbox[3] / H], pe = [b[0] + b[2] / 2, b[1] + b[3]];
        if (fora.some(r => dentro(pe[0], pe[1], r))) continue;   // passando lá fora: não conta
        naLoja = true;
        if (prod.some(r => sobrepoe(b, r) >= 0.15)) noProd = true;
        if (p.score > melhor.s) melhor = { s: p.score, t };
      }
      if (naLoja) { tIni ??= t; tFim = t }
      if (noProd) { tProd += passo; momentos.push(t) }
    }
    const r = { duracao: D, hora, comZonas, tIni, tFim, tProd, pessoa: tIni != null, fotos: [], capa: null };
    if (r.pessoa) {
      await irPara(v, melhor.t ?? tIni); r.capa = quadro(v, null, 640);
      // até 6 quadros espalhados pelo tempo na área de produtos (ou pela visita toda, se não houver áreas)
      const base = momentos.length ? momentos : [];
      if (!base.length && !comZonas) for (let t = tIni; t <= tFim; t += Math.max(passo, (tFim - tIni) / 5 || 1)) base.push(t);
      const esc = base.length <= 6 ? base : Array.from({ length: 6 }, (_, i) => base[Math.round(i * (base.length - 1) / 5)]);
      for (const t of esc) { await irPara(v, t); r.fotos.push(quadro(v, cam)) }
    }
    return r;
  } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load() }
}

// primeira imagem de um vídeo ou foto, para marcar as áreas da câmera
export async function primeiraImagem(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    if (arquivo.type.startsWith('image/')) { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/jpeg', 0.8) }
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = url;
    await esperar(v, 'loadeddata'); await irPara(v, Math.min(1, v.duration / 2));
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); return c.toDataURL('image/jpeg', 0.8);
  } finally { URL.revokeObjectURL(url) }
}
