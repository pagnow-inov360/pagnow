// Foto de produto enviada pelo cliente no WhatsApp do suporte (dono ou gerente). Entra como foto principal e o robô de
// fotos (fotos-padrao, a cada minuto) deixa no padrão de 800 x 800 com fundo branco. A foto anterior continua guardada.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { produtoDe } from "./planos.ts";

const MAX = 8 * 1024 * 1024;
function tipoDe(b: Uint8Array): { mime: string; ext: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { mime: "image/png", ext: "png" };
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42) return { mime: "image/webp", ext: "webp" };
  return null;
}

export async function fotoProduto(c: { db: SupabaseClient; emp: string; empresaNome: string; papel: string }, b: any) {
  if (!["dono", "gerente"].includes(c.papel)) return { status: 403, r: { erro: "Só o dono ou o gerente troca foto de produto" } };
  const pr = await produtoDe(c, b.produto ?? b.busca);
  if (pr.erro) return { status: 422, r: { erro: pr.erro } };
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(String(b.foto_b64 ?? "")), (x) => x.charCodeAt(0)); } catch { return { status: 400, r: { erro: "A foto não chegou inteira. Peça para mandar de novo." } }; }
  const t = bytes.length > 100 && bytes.length <= MAX ? tipoDe(bytes) : null;
  if (!t) return { status: 400, r: { erro: "Não veio foto nesta conversa. Peça a foto do produto por aqui." } };
  const id = pr.p.id as string, path = `${c.emp}/${id}/suporte-${Date.now()}.${t.ext}`;
  const { error: e1 } = await c.db.storage.from("produtos").upload(path, bytes, { contentType: t.mime });
  if (e1) return { status: 500, r: { erro: "Não consegui guardar a foto agora. Nada mudou." } };
  const { data: antes } = await c.db.from("produto_fotos").select("id, path").eq("empresa_id", c.emp).eq("produto_id", id).eq("principal", true).maybeSingle();
  const { error: e2 } = antes
    ? await c.db.from("produto_fotos").update({ path, path_original: antes.path, padrao: null }).eq("id", antes.id)
    : await c.db.from("produto_fotos").insert({ empresa_id: c.emp, produto_id: id, path, principal: true, ordem: 0 });
  if (e2) { await c.db.storage.from("produtos").remove([path]); return { status: 500, r: { erro: "Não consegui trocar a foto agora. Nada mudou." } }; }
  return { status: 200, r: { ok: true, produto: pr.p.nome, trocou: !!antes, foto_anterior: antes?.path ?? null, leia: "A foto entrou. Em até 2 minutos ela fica recortada no padrão das outras e o caixa recebe em até 10." } };
}
