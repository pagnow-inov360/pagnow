// Prevenção › Alertas de desvio: recebe do computador da loja (Frigate + ponte PagNow) só os EVENTOS
// "pessoa na câmera". Não recebe vídeo contínuo nem identifica ninguém (LGPD): vídeo e foto só sobem
// quando a visita vira alerta, e ficam 7 dias no bucket privado "seguranca".
// Autenticação: código de ativação de uso único (Painel › Prevenção › Câmeras) troca por um token; o banco guarda só o hash.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (m: string, s = 400) => json({ erro: m }, s);
const uuidOk = (s: unknown) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const fidOk = (s: unknown) => typeof s === "string" && /^[A-Za-z0-9._-]{1,80}$/.test(s);

async function sha256(t: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function tokenNovo() {
  const a = new Uint8Array(36); crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" }[c]!));
}
async function ponte(req: Request) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (tok.length < 40) return null;
  const { data } = await db.from("cameras_pontes").select("id, empresa_id, local_id, nome, ativo").eq("token_hash", await sha256(tok)).maybeSingle();
  return data && data.ativo ? data : null;
}

// apaga do Storage a mídia dos alertas vencidos (7 dias) da empresa; a visita fica, sem vídeo
async function limparMidia(empresa: string) {
  const { data } = await db.from("cameras_visitas").select("id, clipes").eq("empresa_id", empresa).lt("midia_expira", new Date().toISOString()).limit(50);
  for (const v of data ?? []) {
    const paths = (v.clipes ?? []).flatMap((c: any) => [c.video, c.foto]).filter(Boolean);
    if (paths.length) await db.storage.from("seguranca").remove(paths);
    await db.from("cameras_visitas").update({ clipes: [], midia_expira: null, clipe_pedido: false }).eq("id", v.id);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return erro("use POST", 405);
  let b: Record<string, any>;
  try { b = await req.json(); } catch { return erro("JSON inválido"); }
  const acao = b.acao;

  // 1) instalação: código de 8 letras do Painel -> token do computador da loja
  if (acao === "ativar") {
    const cod = String(b.codigo ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (cod.length !== 8) return erro("Código inválido", 403);
    const { data: p } = await db.from("cameras_pontes").select("id, local_id, codigo_expira, ativo").eq("codigo_hash", await sha256(cod)).maybeSingle();
    if (!p || !p.ativo || !p.codigo_expira || new Date(p.codigo_expira) < new Date()) return erro("Código inválido ou vencido. Gere outro no Painel › Prevenção › Câmeras.", 403);
    const token = tokenNovo();
    const { error } = await db.from("cameras_pontes").update({ token_hash: await sha256(token), codigo_hash: null, codigo_expira: null, ultimo_sinal: new Date().toISOString(), versao: String(b.versao ?? "").slice(0, 20) || null }).eq("id", p.id);
    if (error) return erro("Não foi possível ativar", 500);
    const { data: l } = await db.from("locais").select("nome").eq("id", p.local_id).single();
    return json({ token, loja: l?.nome ?? "" });
  }

  const p = await ponte(req);
  if (!p) return erro("Computador não autorizado. Gere um código novo no Painel › Prevenção › Câmeras.", 401);

  // 2) passagens de pessoa terminadas (lote). Reenviar o mesmo evento não duplica.
  if (acao === "eventos") {
    const evs = (Array.isArray(b.eventos) ? b.eventos.slice(0, 200) : [])
      .filter((e: any) => fidOk(e?.id) && (e.label ?? "person") === "person" && Number.isFinite(Number(e.start_time)));
    let novos = 0;
    for (const e of evs) {
      const ev = { id: e.id, camera: String(e.camera ?? "camera").slice(0, 60), start_time: Number(e.start_time), end_time: Number(e.end_time ?? e.start_time),
        zones: (Array.isArray(e.zones) ? e.zones : []).slice(0, 20).map((z: unknown) => String(z).slice(0, 40)), has_clip: !!e.has_clip, score: Number(e.score ?? e.top_score) || null };
      // ignora horário absurdo (relógio do computador errado)
      if (Math.abs(ev.start_time * 1000 - Date.now()) > 8 * 86400000) continue;
      const { data, error } = await db.rpc("cameras_registrar_evento", { p_ponte: p.id, ev });
      if (error) { console.error("eventos", error.message); return erro("Não foi possível gravar", 500); }
      if (data) novos++;
    }
    return json({ ok: true, recebidos: evs.length, novos });
  }

  // 3) sinal a cada minuto: status das câmeras, avaliação das visitas e pedido de vídeo dos alertas
  if (acao === "sinal") {
    const cams = (Array.isArray(b.cameras) ? b.cameras.slice(0, 16) : []).map((c: any) => ({ nome: String(c?.nome ?? "").slice(0, 60), ok: !!c?.ok, fps: Number(c?.fps) || 0 }));
    await db.from("cameras_pontes").update({ ultimo_sinal: new Date().toISOString(), versao: String(b.versao ?? "").slice(0, 20) || null, cameras: cams }).eq("id", p.id);
    await db.rpc("cameras_avaliar");
    try { await limparMidia(p.empresa_id); } catch (e) { console.error("limpeza", (e as Error).message); }
    const { data: vs } = await db.from("cameras_visitas").select("id, clipes").eq("local_id", p.local_id).eq("clipe_pedido", true).order("inicio").limit(5);
    const pedidos = [];
    for (const v of vs ?? []) {
      const { data: evs } = await db.from("cameras_eventos").select("frigate_id, camera").eq("visita_id", v.id).eq("ponte_id", p.id).order("inicio").limit(6);
      const feitos = new Set((v.clipes ?? []).map((c: any) => c.frigate_id));
      const faltam = (evs ?? []).filter((e) => !feitos.has(e.frigate_id));
      if (!faltam.length) { await db.from("cameras_visitas").update({ clipe_pedido: false }).eq("id", v.id); continue; }
      pedidos.push({ visita: v.id, eventos: faltam });
    }
    return json({ ok: true, pedidos });
  }

  // 4) link de envio de uso único para o vídeo (mp4) ou a foto (jpg) de um evento de um alerta
  if (acao === "midia_url") {
    if (!uuidOk(b.visita) || !fidOk(b.frigate_id) || !["mp4", "jpg"].includes(b.tipo)) return erro("Pedido inválido");
    const { data: v } = await db.from("cameras_visitas").select("id, empresa_id, local_id, inicio, situacao").eq("id", b.visita).eq("local_id", p.local_id).maybeSingle();
    if (!v || v.situacao !== "alerta") return erro("Visita sem alerta", 404);
    const { data: ev } = await db.from("cameras_eventos").select("id").eq("visita_id", v.id).eq("ponte_id", p.id).eq("frigate_id", b.frigate_id).maybeSingle();
    if (!ev) return erro("Evento não é desta visita", 404);
    const dia = String(v.inicio).slice(0, 10);
    const path = `${v.empresa_id}/${v.local_id}/cameras/${dia}/${v.id}_${b.frigate_id.replace(/[^A-Za-z0-9-]/g, "")}.${b.tipo}`;
    const { data: up, error } = await db.storage.from("seguranca").createSignedUploadUrl(path, { upsert: true });
    if (error || !up) return erro("Não foi possível preparar o envio", 500);
    return json({ url: up.signedUrl, path });
  }

  // 5) envio concluído: liga o arquivo ao alerta (o Painel mostra)
  if (acao === "midia_ok") {
    if (!uuidOk(b.visita) || !fidOk(b.frigate_id)) return erro("Pedido inválido");
    const { data: v } = await db.from("cameras_visitas").select("id, empresa_id, local_id, clipes").eq("id", b.visita).eq("local_id", p.local_id).maybeSingle();
    if (!v) return erro("Visita não encontrada", 404);
    const base = `${v.empresa_id}/${v.local_id}/cameras/`;
    const ok = (s: unknown) => typeof s === "string" && s.startsWith(base) ? s : null;
    const { data: ev } = await db.from("cameras_eventos").select("camera").eq("visita_id", v.id).eq("ponte_id", p.id).eq("frigate_id", b.frigate_id).maybeSingle();
    if (!ev) return erro("Evento não é desta visita", 404);
    const clipes = (v.clipes ?? []).filter((c: any) => c.frigate_id !== b.frigate_id);
    clipes.push({ frigate_id: b.frigate_id, camera: ev.camera, video: ok(b.video), foto: ok(b.foto), sem_video: !!b.sem_video });
    await db.from("cameras_visitas").update({ clipes }).eq("id", v.id);
    return json({ ok: true });
  }

  return erro("ação desconhecida");
});
