// TEMPORÁRIA (04/12): monta uma imagem antes/depois de fotos padronizadas e devolve um link de 7 dias. Só com a chave interna.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { decode, Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
async function abrir(path: string, L: number): Promise<Image> {
  const q = new Image(L, L).fill(0xffffffff);
  const { data } = await db.storage.from("produtos").download(path, { transform: { width: L, height: L, resize: "contain", format: "origin" } });
  if (!data) return q;
  try { const i = await decode(new Uint8Array(await data.arrayBuffer())) as Image; const k = Math.min(L / i.width, L / i.height); i.resize(Math.max(1, Math.round(i.width * k)), Math.max(1, Math.round(i.height * k))); q.composite(i, Math.round((L - i.width) / 2), Math.round((L - i.height) / 2)); } catch { /* */ }
  return q;
}
Deno.serve(async (req) => {
  const { data: chave } = await db.rpc("fiscal_chave_interna");
  if (!chave || req.headers.get("x-beep-interno") !== String(chave)) return new Response("nao", { status: 401 });
  const { ids, lado } = await req.json();
  const L = Number(lado) || 260;
  const { data: fs } = await db.from("produto_fotos").select("id,path,path_original").in("id", ids);
  const lista = ids.map((id: string) => (fs || []).find((f) => f.id === id)).filter(Boolean);
  const g = 16, W = L * 2 + g * 3, H = lista.length * (L + g) + g;
  const out = new Image(W, H).fill(0xd9d9d9ff);
  let y = g;
  for (const f of lista) {
    out.composite(await abrir(f.path_original, L), g, y);
    out.composite(await abrir(f.path, L), g * 2 + L, y);
    y += L + g;
  }
  const path = `previas/antes-depois-${Date.now()}.jpg`;
  await db.storage.from("produtos").upload(path, await out.encodeJPEG(85), { contentType: "image/jpeg", upsert: true });
  const { data: s } = await db.storage.from("produtos").createSignedUrl(path, 7 * 86400);
  return new Response(s?.signedUrl || "erro");
});
