// Leitor de código de barras pela câmera frontal do tablet (caixa PagNow).
// Roda num Worker para não travar a tela: recebe um quadro (ImageBitmap) e devolve os códigos achados.
// Usa o mesmo leitor offline do app do cliente (zxing-wasm em cliente/vendor): funciona sem internet
// e a imagem não sai do tablet.
//
// A câmera frontal não tem foco automático e o cliente segura o produto perto: o código chega meio borrado.
// Por isso os quadros são lidos alternando: um como veio, o seguinte com o contraste das barras
// reforçado (máscara de nitidez em tons de cinza), o que dobra a leitura de código borrado nos testes.
/* global BarcodeDetectionAPI */
importScripts('cliente/vendor/barcode-detector.js');
const A = self.BarcodeDetectionAPI;
A.prepareZXingModule({ overrides: { locateFile: (f, pre) => f.endsWith('.wasm') ? new URL('cliente/vendor/zxing_reader.wasm', self.location.href).href : pre + f }, fireImmediately: true });
const det = new A.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] });

let cv = null, cx = null, vez = 2;
function pixels(img) {
  const w = img.width, h = img.height;
  if (!cv || cv.width !== w || cv.height !== h) { cv = new OffscreenCanvas(w, h); cx = cv.getContext('2d', { willReadFrequently: true }); }
  cx.drawImage(img, 0, 0);
  return cx.getImageData(0, 0, w, h);
}
// nitidez: cinza + (cinza - média 5x5) * 2, com a média por soma acumulada (rápido mesmo em tablet simples)
function nitido(d) {
  const w = d.width, h = d.height, p = d.data, n = w * h, g = new Float32Array(n), s = new Float32Array((w + 1) * (h + 1));
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = p[j] * 0.299 + p[j + 1] * 0.587 + p[j + 2] * 0.114;
  for (let y = 0; y < h; y++) { let lin = 0; for (let x = 0; x < w; x++) { lin += g[y * w + x]; s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + lin; } }
  const r = 2, k = 2;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const m = (s[y1 * (w + 1) + x1] - s[y0 * (w + 1) + x1] - s[y1 * (w + 1) + x0] + s[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      let v = g[y * w + x] + (g[y * w + x] - m) * k; v = v < 0 ? 0 : v > 255 ? 255 : v;
      const j = (y * w + x) * 4; p[j] = p[j + 1] = p[j + 2] = v;
    }
  }
  return d;
}
const achados = (r) => r.map((x) => ({ v: x.rawValue, f: x.format })).filter((x) => x.v);

self.onmessage = async (e) => {
  const { id, img } = e.data || {};
  const t0 = performance.now();
  // um passo por quadro, alternando (como veio / com nitidez): a resposta chega na metade do tempo num tablet simples
  let cods = [], passo = (vez = vez === 1 ? 2 : 1);
  try {
    cods = achados(await det.detect(passo === 1 ? img : nitido(pixels(img))));
  } catch (err) { /* quadro ruim: segue para o próximo */ }
  try { img && img.close && img.close(); } catch (_) {}
  self.postMessage({ id, cods, passo, ms: Math.round(performance.now() - t0) });
};
// aquece o leitor (baixa e compila o wasm) antes do primeiro quadro
det.detect(new ImageData(8, 8)).catch(() => {}).finally(() => self.postMessage({ pronto: true }));
