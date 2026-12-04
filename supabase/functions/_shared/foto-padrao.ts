// PADRÃO DAS FOTOS DE PRODUTO (regra mãe de Tom, 04/12): toda foto sai igual, venha de onde vier
// (código de barras, IA, Painel ou assistente):
//   quadrado de 800 x 800 px, fundo branco, JPEG;
//   o produto é recortado das bordas brancas ou transparentes e centralizado;
//   o lado maior do produto ocupa 88% do quadrado (6% de respiro em cada lado).
// O Painel faz a mesma conta no navegador (gestao/index.html, fotoPadrao), com os mesmos números.
import { decode, Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

export const FOTO_LADO = 800;
export const FOTO_OCUPA = 0.88;
export const FOTO_VERSAO = 1;

// fundo é "quase branco": todos os canais acima disto
const CLARO = 236;
// acima disto (largura x altura) o servidor não abre a foto: estoura a memória da função e trava a fila.
// Quem chama deve pedir antes ao Storage uma versão reduzida (até 1200 px).
export const FOTO_MAX_PIXELS = 6_000_000;

const ehWebp = (b: Uint8Array) => b.length > 30 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;

// WebP: o imagescript não abre; usa o decodificador oficial do WebP (@jsquash/webp), carregado só quando precisa.
let webpDec: ((b: ArrayBuffer) => Promise<{ data: Uint8ClampedArray; width: number; height: number }>) | null = null;
async function abrirWebp(b: Uint8Array): Promise<Image | null> {
  try {
    if (!webpDec) {
      const m = await import("https://esm.sh/@jsquash/webp@1.5.0/decode.js");
      const wasm = await WebAssembly.compile(await (await fetch("https://cdn.jsdelivr.net/npm/@jsquash/webp@1.5.0/codec/dec/webp_dec.wasm")).arrayBuffer());
      await m.init(wasm);
      webpDec = m.default;
    }
    const r = await webpDec!(b.slice().buffer);
    const img = new Image(r.width, r.height);
    img.bitmap.set(r.data);
    return img;
  } catch (e) { console.error("webp", e); return null; }
}

// Lê largura e altura do cabeçalho do JPEG, PNG ou WebP, sem abrir a imagem. null = formato desconhecido.
export function tamanhoFoto(b: Uint8Array): { w: number; h: number } | null {
  if (ehWebp(b)) {
    const c = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (c === "VP8X") return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    if (c === "VP8 ") return { w: (b[26] | (b[27] << 8)) & 0x3fff, h: (b[28] | (b[29] << 8)) & 0x3fff };
    if (c === "VP8L") { const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1 }; }
    return null;
  }
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { w: v.getUint32(16), h: v.getUint32(20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      const len = (b[i + 2] << 8) | b[i + 3];
      if ((m >= 0xc0 && m <= 0xcf) && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      }
      i += 2 + len;
    }
  }
  return null;
}

export async function padronizarFoto(bytes: Uint8Array): Promise<Uint8Array | null> {
  const t = tamanhoFoto(bytes);
  if (!t || t.w * t.h > FOTO_MAX_PIXELS) return null; // formato desconhecido ou foto grande demais: não abre (não pode derrubar a função)
  let img: Image;
  if (ehWebp(bytes)) {
    const d = await abrirWebp(bytes);
    if (!d) return null;
    img = d;
  } else {
    try {
      const d = await decode(bytes);
      if (!(d instanceof Image)) return null;
      img = d;
    } catch { return null; } // formatos raros: o servidor não abre
  }
  const w = img.width, h = img.height, px = img.bitmap; // RGBA
  // 1) põe em fundo branco (PNG transparente vira branco, nunca preto)
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3];
    if (a < 255) {
      const k = a / 255;
      px[i] = Math.round(px[i] * k + 255 * (1 - k));
      px[i + 1] = Math.round(px[i + 1] * k + 255 * (1 - k));
      px[i + 2] = Math.round(px[i + 2] * k + 255 * (1 - k));
      px[i + 3] = 255;
    }
  }
  // 2) acha o produto: linhas e colunas com pixels que não são fundo claro
  const linhas = new Uint32Array(h), colunas = new Uint32Array(w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (px[i] < CLARO || px[i + 1] < CLARO || px[i + 2] < CLARO) { linhas[y]++; colunas[x]++; }
    }
  }
  // ignora sujeira: uma linha ou coluna só conta com pelo menos 0,4% de pixels do produto
  const minL = Math.max(2, Math.round(w * 0.004)), minC = Math.max(2, Math.round(h * 0.004));
  let y0 = 0, y1 = h - 1, x0 = 0, x1 = w - 1;
  while (y0 < h && linhas[y0] < minL) y0++;
  while (y1 > y0 && linhas[y1] < minL) y1--;
  while (x0 < w && colunas[x0] < minC) x0++;
  while (x1 > x0 && colunas[x1] < minC) x1--;
  if (y0 >= h || x0 >= w) { y0 = 0; y1 = h - 1; x0 = 0; x1 = w - 1; } // imagem toda clara: usa inteira
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  // 3) encaixa no quadrado: lado maior = 88% de 800
  const alvo = Math.round(FOTO_LADO * FOTO_OCUPA), k = alvo / Math.max(bw, bh);
  const nw = Math.max(1, Math.round(bw * k)), nh = Math.max(1, Math.round(bh * k));
  const recorte = img.crop(x0, y0, bw, bh).resize(nw, nh); // sem clone: economiza memória
  const quadro = new Image(FOTO_LADO, FOTO_LADO).fill(0xffffffff);
  quadro.composite(recorte, Math.round((FOTO_LADO - nw) / 2), Math.round((FOTO_LADO - nh) / 2));
  return await quadro.encodeJPEG(86);
}
