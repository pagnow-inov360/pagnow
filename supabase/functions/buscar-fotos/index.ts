// Busca fotos de produtos pelo codigo de barras, em ritmo controlado.
// 1) base de imagens Cosmos (Bluesoft) 2) Open Food Facts (licenca aberta), se a primeira nao tiver.
// Uso: POST {eans: ["789...", ...]} (ate 40). So aceita usuario logado (verify_jwt).
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 BeepGestao/1.0 (gestao de mercadinhos)';

async function cosmos(code: string): Promise<{ url: string; bytes: number } | null | 'bloqueado'> {
  const url = `https://cdn-cosmos.bluesoft.com.br/products/${code}`;
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) }).catch(() => null);
  if (!r) return null;
  if (r.status === 429 || r.status === 403) return 'bloqueado';
  const tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim();
  if (!r.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(tipo)) { await r.body?.cancel(); return null; }
  const buf = await r.arrayBuffer();
  if (buf.byteLength < 2000) return null;
  return { url, bytes: buf.byteLength };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response(JSON.stringify({ erro: 'use POST' }), { status: 405, headers: { ...cors, 'content-type': 'application/json' } });
  let body: any;
  try { body = await req.json(); } catch { body = {}; }
  const eans: string[] = (Array.isArray(body?.eans) ? body.eans : [])
    .map((e: unknown) => String(e ?? '').replace(/\D/g, ''))
    .filter((e: string) => e.length >= 8 && e.length <= 14)
    .slice(0, 40);
  const resultados: Record<string, { url: string; nome: string; fonte: string; bytes?: number }> = {};
  const naoAchados: string[] = [];
  let cosmosBloqueado = false, offBloqueado = body?.semOff === true;
  for (const ean of eans) {
    const code = ean.replace(/^0+/, '');
    let achou = false;
    if (!cosmosBloqueado) {
      const c = await cosmos(code);
      await sleep(300);
      if (c === 'bloqueado') cosmosBloqueado = true;
      else if (c) { resultados[ean] = { url: c.url, nome: '', fonte: 'Cosmos', bytes: c.bytes }; achou = true; }
    }
    if (!achou && !offBloqueado) {
      const v = code.length > 8 && code.length < 13 ? code.padStart(13, '0') : code;
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${v}.json?fields=product_name,image_front_url,image_url`, { headers: { 'User-Agent': UA } }).catch(() => null);
      await sleep(1200);
      if (r?.status === 429) offBloqueado = true;
      else if (r?.ok) {
        const j = await r.json().catch(() => null);
        const u: string | undefined = j?.product?.image_front_url || j?.product?.image_url;
        if (u) { resultados[ean] = { url: u.replace(/\.(\d+)\.jpg$/, '.jpg'), nome: String(j.product.product_name || '').slice(0, 120), fonte: 'Open Food Facts' }; achou = true; }
      }
    }
    if (!achou) naoAchados.push(ean);
  }
  return new Response(JSON.stringify({ resultados, naoAchados, cosmosBloqueado, offBloqueado }), { headers: { ...cors, 'content-type': 'application/json' } });
});
