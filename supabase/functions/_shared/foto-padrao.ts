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

export async function padronizarFoto(bytes: Uint8Array): Promise<Uint8Array | null> {
  let img: Image;
  try {
    const d = await decode(bytes);
    if (!(d instanceof Image)) return null;
    img = d;
  } catch { return null; } // WebP e formatos raros: o servidor não abre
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
  const recorte = img.clone().crop(x0, y0, bw, bh).resize(nw, nh);
  const quadro = new Image(FOTO_LADO, FOTO_LADO).fill(0xffffffff);
  quadro.composite(recorte, Math.round((FOTO_LADO - nw) / 2), Math.round((FOTO_LADO - nh) / 2));
  return await quadro.encodeJPEG(86);
}
