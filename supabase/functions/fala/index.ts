// Voz do caixa com a OpenAI (gpt-4o-mini-tts). O caixa manda a frase e recebe o áudio (mp3) para tocar.
// Autenticação pelo token do aparelho (o mesmo do pdv). A chave fica só no segredo OPENAI_API_KEY do servidor.
// Se esta função falhar, o caixa continua com a voz do próprio tablet.
// Também transcreve a fala do cliente (campo "ouvir": wav em base64); se falhar, o caixa volta ao reconhecedor do tablet.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const VOZES = ["nova", "coral", "shimmer", "sage", "marin", "alloy", "ballad", "verse", "cedar", "ash", "echo", "fable", "onyx"];
const JEITO = "Fale em português do Brasil, com sotaque brasileiro natural. Você é uma atendente simpática e bem-humorada de um mercadinho de bairro: tom acolhedor, leve e sorridente, ritmo um pouco ágil, sem soar robótica.";

async function sha256(t: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function aparelho(req: Request) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (tok.length < 40) return null;
  const { data } = await db.from("dispositivos").select("id, empresa_id, local_id, ativo").eq("token_hash", await sha256(tok)).maybeSingle();
  return data && data.ativo ? data : null;
}

// mascotes do sistema (Painel › Caixas › Atendimento por voz). cx/cy: centro da cabeça em % da imagem, para as ondas.
const PUB = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/mascotes`;
const MASCOTES: Record<string, { url: string; nome: string; cx: number; cy: number; m?: boolean }> = {
  bip: { url: "mascotes/bip.webp", nome: "Bip", cx: 61, cy: 21 },
  nina: { url: `${PUB}/nina.webp`, nome: "Nina", cx: 60, cy: 15 },
  teo: { url: `${PUB}/teo.webp`, nome: "Teo", cx: 38, cy: 17, m: true },
  lumi: { url: `${PUB}/lumi.webp`, nome: "Lumi", cx: 52, cy: 37 },
};
async function mascoteDa(empresa: string) {
  const { data: e } = await db.from("empresas").select("mascote, mascote_nome, mascote_path").eq("id", empresa).maybeSingle();
  if (!e?.mascote) return null;
  const nome = String(e.mascote_nome || "").trim().slice(0, 30);
  if (e.mascote === "proprio") {
    if (!e.mascote_path) return null;
    const { data } = await db.storage.from("marca").createSignedUrl(e.mascote_path, 60 * 60 * 24 * 30);
    return data?.signedUrl ? { url: data.signedUrl, nome, cx: 50, cy: 22, v: e.mascote_path } : null;
  }
  const m = MASCOTES[e.mascote];
  return m ? { url: m.url, nome: nome || m.nome, cx: m.cx, cy: m.cy, m: m.m || undefined, v: e.mascote + ":4" } : null;
}

// palavras dos produtos da loja (marcas e nomes), para o reconhecimento escrever certo "Heineken", "Halls", "Snickers"…
const dicas = new Map<string, { em: number; t: string }>();
async function dicaDa(local: string) {
  const c = dicas.get(local);
  if (c && Date.now() - c.em < 10 * 60 * 1000) return c.t;
  const { data } = await db.from("precos_local").select("produtos!inner(nome, ativo)").eq("local_id", local).eq("ativo_no_mix", true);
  const conta = new Map<string, number>();
  // deno-lint-ignore no-explicit-any
  for (const p of (data ?? []) as any[]) {
    if (!p.produtos.ativo) continue;
    for (const w of String(p.produtos.nome).split(/[^A-Za-zÀ-ÿ]+/)) {
      if (w.length < 4 || /^(LATA|PET|CERV|REFRIG|PACOTE|UNID|CAIXA|COM|SEM|SABOR|TRADICIONAL|ORIGINAL)$/i.test(w)) continue;
      const k = w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      conta.set(k, (conta.get(k) || 0) + 1);
    }
  }
  const t = [...conta.entries()].sort((a, c) => c[1] - a[1]).slice(0, 160).map(([w]) => w).join(", ");
  dicas.set(local, { em: Date.now(), t });
  return t;
}

// escuta: o caixa grava a fala do cliente (wav curto) e aqui a OpenAI transcreve. Bem mais firme que o reconhecedor
// do tablet com barulho de loja e cliente longe do aparelho.
async function transcrever(ap: { empresa_id: string; local_id: string }, b64: string, nome: string, chave: string) {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  if (bytes.length < 2000 || bytes.length > 2_000_000) return json({ codigo: "formato" }, 400);
  const dica = await dicaDa(ap.local_id).catch(() => "");
  const fd = new FormData();
  const wav = bytes[0] === 0x52 && bytes[1] === 0x49; // "RIFF"; senão, mp3
  fd.append("file", new Blob([bytes], { type: wav ? "audio/wav" : "audio/mpeg" }), wav ? "fala.wav" : "fala.mp3");
  fd.append("model", "gpt-4o-mini-transcribe");
  fd.append("language", "pt");
  fd.append("prompt", `Cliente pedindo produtos no caixa de um mercadinho${nome ? `, falando com a atendente ${nome}` : ""}. Produtos: ${dica}.`.slice(0, 1500));
  const ini = Date.now(), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", signal: ctl.signal, headers: { authorization: `Bearer ${chave}` }, body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error("fala: ouvir", r.status, JSON.stringify(j).slice(0, 300)); return json({ codigo: "openai", status: r.status, detalhe: String(j?.error?.message ?? "").slice(0, 200) }, 502); }
    const seg = Math.max(0, (bytes.length - 44) / 32000);
    db.from("ia_uso").insert({ empresa_id: ap.empresa_id, acao: "voz_ouvir", provedor: "openai", modelo: "gpt-4o-mini-transcribe", tokens_in: Math.round(seg * 10), tokens_out: 0, custo_centavos: 0 }).then(() => {}, () => {});
    return json({ texto: String(j.text ?? "").trim().slice(0, 300), ms: Date.now() - ini });
  } catch (e) {
    return json({ codigo: (e as Error).name === "AbortError" ? "lenta" : "falha" }, 502);
  } finally { clearTimeout(t); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ codigo: "metodo" }, 405);
  const ap = await aparelho(req);
  if (!ap) return json({ codigo: "aparelho" }, 401);
  let b: { texto?: string; voz?: string; b64?: boolean; jeito?: string; amostra?: boolean; consulta?: boolean; ouvir?: string; nome?: string } = {};
  try { b = await req.json(); } catch { return json({ codigo: "formato" }, 400); }
  if (typeof b.ouvir === "string") {
    const k = Deno.env.get("OPENAI_API_KEY");
    if (!k) return json({ codigo: "sem_chave" }, 503);
    return transcrever(ap, b.ouvir, String(b.nome ?? "").slice(0, 30), k);
  }
  // o caixa pergunta, ao sincronizar, qual voz a loja escolheu (Painel › Caixas › Voz do caixa); null = voz do tablet
  if (b.consulta) {
    const { data: l } = await db.from("locais").select("voz_audio, voz_fala").eq("id", ap.local_id).maybeSingle();
    const v = l && l.voz_audio !== false && VOZES.includes(String(l.voz_fala)) ? l.voz_fala : null;
    return json({ voz: Deno.env.get("OPENAI_API_KEY") ? v : null, mascote: await mascoteDa(ap.empresa_id) });
  }
  const chave = Deno.env.get("OPENAI_API_KEY");
  if (!chave) return json({ codigo: "sem_chave" }, 503);
  const texto = String(b.texto ?? "").trim().slice(0, 400);
  if (!texto) return json({ codigo: "formato" }, 400);
  const voz = VOZES.includes(String(b.voz)) ? String(b.voz) : "nova";
  const ini = Date.now();
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST", signal: ctl.signal,
      headers: { authorization: `Bearer ${chave}`, "content-type": "application/json" },
      body: JSON.stringify({ model: "gpt-4o-mini-tts", voice: voz, input: texto, instructions: String(b.jeito ?? "").slice(0, 400) || JEITO, response_format: "mp3" }),
    });
    if (!r.ok) return json({ codigo: "openai", status: r.status, detalhe: (await r.text()).slice(0, 300) }, 502);
    const audio = new Uint8Array(await r.arrayBuffer());
    db.from("ia_uso").insert({ empresa_id: ap.empresa_id, acao: "voz_fala", provedor: "openai", modelo: "gpt-4o-mini-tts", tokens_in: texto.length, tokens_out: 0, custo_centavos: 0 }).then(() => {}, () => {});
    if (b.amostra) {
      // prévia para o dono ouvir as vozes: guarda o mp3 e devolve um link temporário (7 dias)
      const nome = `amostras/${voz}.mp3`;
      const up = await db.storage.from("voz").upload(nome, audio, { contentType: "audio/mpeg", upsert: true });
      if (up.error) return json({ codigo: "storage", detalhe: up.error.message }, 500);
      const { data } = await db.storage.from("voz").createSignedUrl(nome, 7 * 24 * 3600);
      return json({ voz, ms: Date.now() - ini, url: data?.signedUrl });
    }
    if (b.b64) {
      let s = ""; for (let i = 0; i < audio.length; i += 0x8000) s += String.fromCharCode(...audio.subarray(i, i + 0x8000));
      return json({ voz, ms: Date.now() - ini, mp3: btoa(s) });
    }
    return new Response(audio, { headers: { ...CORS, "Content-Type": "audio/mpeg", "Cache-Control": "no-store", "X-Ms": String(Date.now() - ini) } });
  } catch (e) {
    return json({ codigo: (e as Error).name === "AbortError" ? "lenta" : "falha" }, 502);
  } finally { clearTimeout(t); }
});
