// Padroniza as fotos principais dos produtos (regra mãe de Tom, 04/12): 800 x 800, fundo branco,
// produto centralizado ocupando 88% (ver ../_shared/foto-padrao.ts).
// Chamada pelo banco a cada minuto (fotos_padrao_chamar), só quando há foto fora do padrão.
// Grava a foto nova em <empresa>/<produto>/padrao-<data>.jpg e guarda o caminho antigo em path_original
// (o arquivo original não é apagado). Foto que o servidor não consegue abrir fica com padrao = 0.
// Cada foto é "reservada" (padrao = -1) antes de abrir: se ela derrubar a função, a fila segue com as outras
// em vez de tentar a mesma foto para sempre (foi o que travou a fila em 04/12). Foto muito grande é pedida
// já reduzida ao Storage (até 1200 px) antes de abrir.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { FOTO_MAX_PIXELS, FOTO_VERSAO, padronizarFoto, tamanhoFoto } from "../_shared/foto-padrao.ts";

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
  const max = Math.min(4, Math.max(1, Number(corpo.max) || 3)); // a memória da função não aguenta muitas de uma vez
  // ids: padroniza primeiro estas fotos (uso manual, ex.: produtos recém-cadastrados)
  let q = db.from("produto_fotos").select("id,empresa_id,produto_id,path").eq("principal", true).is("padrao", null);
  if (Array.isArray(corpo.ids) && corpo.ids.length) q = q.in("id", corpo.ids.slice(0, 50).map(String));
  const { data: fotos, error } = await q.order("id", { ascending: false }).limit(200);
  if (error) return json({ erro: error.message }, 500);
  const t0 = Date.now(), feitas: string[] = [], falhas: string[] = [];
  for (const f of fotos || []) {
    if (feitas.length + falhas.length >= max || Date.now() - t0 > 40_000) break;
    // reserva: se esta foto derrubar a função, ela fica com -1 e não trava as próximas
    const { data: res } = await db.from("produto_fotos").update({ padrao: -1 }).eq("id", f.id).is("padrao", null).select("id");
    if (!res?.length) continue; // outra chamada já pegou
    let novo: Uint8Array | null = null;
    const { data: blob } = await db.storage.from("produtos").download(f.path);
    if (blob) {
      let bytes: Uint8Array | null = new Uint8Array(await blob.arrayBuffer());
      const t = tamanhoFoto(bytes);
      if (t && t.w * t.h > FOTO_MAX_PIXELS) {
        bytes = null; // grande demais: pede ao Storage a mesma foto reduzida
        const { data: menor } = await db.storage.from("produtos").download(f.path, { transform: { width: 1200, height: 1200, resize: "contain", format: "origin" } });
        if (menor) bytes = new Uint8Array(await menor.arrayBuffer());
      }
      if (bytes) novo = await padronizarFoto(bytes);
    }
    if (!novo) { await db.from("produto_fotos").update({ padrao: 0 }).eq("id", f.id).eq("padrao", -1); falhas.push(f.path); continue; }
    const path = `${f.empresa_id}/${f.produto_id}/padrao-${Date.now()}.jpg`;
    const { error: e2 } = await db.storage.from("produtos").upload(path, novo, { contentType: "image/jpeg", upsert: true });
    if (e2) { await db.from("produto_fotos").update({ padrao: null }).eq("id", f.id).eq("padrao", -1); falhas.push(f.path); continue; }
    // só troca se a foto não mudou enquanto isso
    const { data: up } = await db.from("produto_fotos").update({ path, path_original: f.path, padrao: FOTO_VERSAO }).eq("id", f.id).eq("path", f.path).eq("padrao", -1).select("id");
    if (up?.length) feitas.push(f.path);
    else await db.storage.from("produtos").remove([path]);
  }
  const { count } = await db.from("produto_fotos").select("id", { count: "exact", head: true }).eq("principal", true).is("padrao", null);
  return json({ feitas: feitas.length, falhas, faltam: count ?? null });
});
