// Padroniza as fotos principais dos produtos (regra mãe de Tom, 04/12): 800 x 800, fundo branco,
// produto centralizado ocupando 88% (ver ../_shared/foto-padrao.ts).
// Chamada pelo banco a cada minuto (fotos_padrao_chamar), só quando há foto fora do padrão.
// Grava a foto nova em <empresa>/<produto>/padrao-<data>.jpg e guarda o caminho antigo em path_original
// (o arquivo original não é apagado). Foto que o servidor não consegue abrir (WebP) fica com padrao = 0.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { FOTO_VERSAO, padronizarFoto } from "../_shared/foto-padrao.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
function igual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);
  const interno = req.headers.get("x-beep-interno") || "";
  const { data: chave } = await db.rpc("fiscal_chave_interna");
  if (!interno || !chave || !igual(interno, String(chave))) return json({ erro: "Não autorizado" }, 401);
  let corpo: { max?: number; ids?: string[] } = {};
  try { corpo = await req.json(); } catch { /* vazio */ }
  const max = Math.min(12, Math.max(1, Number(corpo.max) || 6));
  // ids: padroniza primeiro estas fotos (uso manual, ex.: produtos recém-cadastrados)
  let q = db.from("produto_fotos").select("id,empresa_id,produto_id,path").eq("principal", true).is("padrao", null);
  if (Array.isArray(corpo.ids) && corpo.ids.length) q = q.in("id", corpo.ids.slice(0, 50).map(String));
  const { data: fotos, error } = await q.order("id", { ascending: false }).limit(200);
  if (error) return json({ erro: error.message }, 500);
  const t0 = Date.now(), feitas: string[] = [], falhas: string[] = [];
  for (const f of fotos || []) {
    if (feitas.length + falhas.length >= max || Date.now() - t0 > 40_000) break;
    const { data: blob, error: e1 } = await db.storage.from("produtos").download(f.path);
    if (e1 || !blob) { await db.from("produto_fotos").update({ padrao: 0 }).eq("id", f.id); falhas.push(f.path); continue; }
    const novo = await padronizarFoto(new Uint8Array(await blob.arrayBuffer()));
    if (!novo) { await db.from("produto_fotos").update({ padrao: 0 }).eq("id", f.id); falhas.push(f.path); continue; }
    const path = `${f.empresa_id}/${f.produto_id}/padrao-${Date.now()}.jpg`;
    const { error: e2 } = await db.storage.from("produtos").upload(path, novo, { contentType: "image/jpeg", upsert: true });
    if (e2) { falhas.push(f.path); continue; }
    // só troca se a foto não mudou enquanto isso
    const { data: up } = await db.from("produto_fotos").update({ path, path_original: f.path, padrao: FOTO_VERSAO }).eq("id", f.id).eq("path", f.path).is("padrao", null).select("id");
    if (up?.length) feitas.push(f.path);
    else await db.storage.from("produtos").remove([path]);
  }
  const { count } = await db.from("produto_fotos").select("id", { count: "exact", head: true }).eq("principal", true).is("padrao", null);
  return json({ feitas: feitas.length, falhas, faltam: count ?? null });
});
