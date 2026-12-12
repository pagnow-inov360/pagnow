// Uso interno (uma vez): gera os mascotes genéricos do sistema com a OpenAI (gpt-image-2) sobre fundo verde,
// recorta o fundo (chroma key a partir das bordas) e guarda PNG transparente no bucket público "mascotes".
// Só aceita o aparelho de teste da Loja Demonstração.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";
import encodeWebp, { init as initWebp } from "npm:@jsquash/webp@1.4.0/encode.js";
let webpPronto: Promise<unknown> | null = null;
async function webp(im: Image, q: number) {
  webpPronto ??= (async () => { const w = await (await fetch("https://cdn.jsdelivr.net/npm/@jsquash/webp@1.4.0/codec/enc/webp_enc_simd.wasm")).arrayBuffer(); return initWebp(await WebAssembly.compile(w)); })();
  await webpPronto;
  const out = await encodeWebp({ data: new Uint8ClampedArray(im.bitmap.buffer, im.bitmap.byteOffset, im.bitmap.length), width: im.width, height: im.height, colorSpace: "srgb" } as ImageData, { quality: q, alpha_quality: 90, method: 6, exact: 0 });
  return new Uint8Array(out);
}
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
async function sha256(t: string) { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

function recortar(im: Image) {
  const w = im.width, h = im.height, px = im.bitmap; // RGBA
  const verde = (i: number) => { const r = px[i], g = px[i + 1], b = px[i + 2]; return g > 120 && g > r * 1.35 && g > b * 1.35; };
  const fundo = new Uint8Array(w * h);
  const fila: number[] = [];
  for (let x = 0; x < w; x++) { fila.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { fila.push(y * w, y * w + w - 1); }
  while (fila.length) {
    const p = fila.pop()!;
    if (fundo[p] || !verde(p * 4)) continue;
    fundo[p] = 1;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) fila.push(p - 1); if (x < w - 1) fila.push(p + 1); if (y > 0) fila.push(p - w); if (y < h - 1) fila.push(p + w);
  }
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (fundo[p]) { px[i + 3] = 0; continue; }
    const x = p % w, y = (p / w) | 0;
    const viz = (x > 0 && fundo[p - 1]) || (x < w - 1 && fundo[p + 1]) || (y > 0 && fundo[p - w]) || (y < h - 1 && fundo[p + w]);
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const lim = Math.max(r, b);
    if (g > lim) px[i + 1] = Math.round(lim + (g - lim) * 0.15);
    if (viz) px[i + 3] = 150;
  }
  return im;
}
function caixaDe(im: Image) {
  let x0 = im.width, y0 = im.height, x1 = 0, y1 = 0;
  for (let y = 1; y <= im.height; y++) for (let x = 1; x <= im.width; x++) { if ((im.getPixelAt(x, y) & 0xff) > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  return { x0, y0, x1, y1, w: im.width, h: im.height };
}
async function miniDe(im: Image, h: number) {
  const c = im.clone(); c.resize(Image.RESIZE_AUTO, h);
  const f = new Image(c.width, c.height); f.fill(0x1c1c2aff); f.composite(c, 0, 0);
  return b64(await f.encodeJPEG(60));
}

Deno.serve(async (req) => {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: d } = await db.from("dispositivos").select("id, ativo").eq("token_hash", await sha256(tok)).maybeSingle();
  if (!d?.ativo || d.id !== "90edc44f-0594-47dc-8a8a-d6da7ddfaa86") return json({ codigo: "aparelho" }, 401);
  const b = await req.json();
  const nome = String(b.nome).replace(/[^a-z0-9-]/g, "");
  if (b.mini || b.final) {
    const { data: blob } = await db.storage.from("mascotes").download(`${nome}${b.de || ""}.png`);
    const im = await Image.decode(new Uint8Array(await blob!.arrayBuffer())) as Image;
    if (b.mini) return json({ caixa: caixaDe(im), mini: await miniDe(im, Number(b.h) || 160) });
    // versão final leve: tira o verde que ficou preso dentro do desenho (buracos fechados), recorta e grava em WebP
    const px = im.bitmap;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], bl = px[i + 2];
      if (px[i + 3] && g >= 16 && r <= g * 0.7 && bl <= g * 0.7) px[i + 3] = (r < g * 0.4 && bl < g * 0.4) ? 0 : Math.min(px[i + 3], 120);
    }
    const c = caixaDe(im), m = 12;
    const x0 = Math.max(1, c.x0 - m), y0 = Math.max(1, c.y0 - m), x1 = Math.min(im.width, c.x1 + m), y1 = Math.min(im.height, c.y1 + m);
    const cr = im.clone().crop(x0 - 1, y0 - 1, x1 - x0 + 1, y1 - y0 + 1);
    cr.resize(Image.RESIZE_AUTO, Number(b.alt) || 720);
    const arq = await webp(cr, Number(b.q) || 78);
    const up = await db.storage.from("mascotes").upload(`${nome}.webp`, arq, { contentType: "image/webp", upsert: true });
    if (up.error) return json({ codigo: "storage", detalhe: up.error.message }, 500);
    return json({ bytes: arq.length, w: cr.width, h: cr.height, caixa: caixaDe(cr), mini: await miniDe(cr, Number(b.h) || 200) });
  }
  const prompt = `${b.prompt} The background is a perfectly flat, uniform, solid pure chroma-key green (#00FF00) with no gradient, no floor, no shadow and no reflection on it; the character has no green parts.`;
  const r = await fetch("https://api.openai.com/v1/images/generations", { method: "POST", headers: { authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}`, "content-type": "application/json" }, body: JSON.stringify({ model: b.modelo || "gpt-image-2", prompt, size: "1024x1536", quality: b.qualidade || "high", output_format: "png", n: 1 }) });
  const j = await r.json();
  if (!r.ok) return json({ codigo: "openai", detalhe: j }, 502);
  const bruto = Uint8Array.from(atob(j.data[0].b64_json), (c) => c.charCodeAt(0));
  const im = recortar(await Image.decode(bruto) as Image);
  const png = await im.encode(1);
  const up = await db.storage.from("mascotes").upload(`${nome}.png`, png, { contentType: "image/png", upsert: true });
  if (up.error) return json({ codigo: "storage", detalhe: up.error.message }, 500);
  const { data: pub } = db.storage.from("mascotes").getPublicUrl(`${nome}.png`);
  return json({ url: pub.publicUrl });
});
