// Ditado de estoque (app do abastecedor): a pessoa fala "pipoca bacon 5, fofura 3" e aqui a OpenAI transcreve.
// Quem entende produto e quantidade é o próprio app (sem IA), com a lista de produtos da empresa.
// Login pelo usuário (dono, gerente ou abastecedor). A chave fica só no segredo OPENAI_API_KEY.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

// palavras dos produtos da empresa, para a transcrição escrever certo as marcas
const dicas = new Map<string, { em: number; t: string }>();
async function dicaDa(emp: string) {
  const c = dicas.get(emp);
  if (c && Date.now() - c.em < 10 * 60 * 1000) return c.t;
  const { data } = await db.from("produtos").select("nome").eq("empresa_id", emp).eq("ativo", true).limit(3000);
  const conta = new Map<string, number>();
  for (const p of data ?? []) {
    for (const w of String(p.nome).split(/[^A-Za-zÀ-ÿ]+/)) {
      if (w.length < 4 || /^(LATA|PET|CERV|REFRIG|PACOTE|UNID|CAIXA|COM|SEM|SABOR|TRADICIONAL|ORIGINAL)$/i.test(w)) continue;
      const k = w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      conta.set(k, (conta.get(k) || 0) + 1);
    }
  }
  const t = [...conta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 120).map(([w]) => w).join(", ");
  dicas.set(emp, { em: Date.now(), t });
  return t;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ codigo: "metodo" }, 405);
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(tok);
  if (!u?.user) return json({ codigo: "login" }, 401);
  let b: { ouvir?: string; empresa_id?: string } = {};
  try { b = await req.json(); } catch { return json({ codigo: "formato" }, 400); }
  const emp = String(b.empresa_id ?? "");
  const { data: m } = await db.from("membros").select("papel").eq("user_id", u.user.id).eq("empresa_id", emp).eq("ativo", true).in("papel", ["dono", "gerente", "repositor"]).limit(1);
  if (!m?.length) return json({ codigo: "acesso" }, 403);
  const chave = Deno.env.get("OPENAI_API_KEY");
  if (!chave) return json({ codigo: "sem_chave" }, 503);
  if (typeof b.ouvir !== "string") return json({ codigo: "formato" }, 400);
  const bytes = Uint8Array.from(atob(b.ouvir), (c) => c.charCodeAt(0));
  if (bytes.length < 2000 || bytes.length > 2_000_000) return json({ codigo: "formato" }, 400);
  const dica = await dicaDa(emp).catch(() => "");
  const fd = new FormData();
  fd.append("file", new Blob([bytes], { type: "audio/wav" }), "fala.wav");
  fd.append("model", "gpt-4o-mini-transcribe");
  fd.append("language", "pt");
  // só vocabulário (sem exemplo de "produto e número"): com exemplo, em áudio sem fala o modelo inventava uma lista
  fd.append("prompt", `Mercadinho. Marcas e produtos: ${dica}.`.slice(0, 900));
  const ini = Date.now(), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", signal: ctl.signal, headers: { authorization: `Bearer ${chave}` }, body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error("ouvir-estoque", r.status, JSON.stringify(j).slice(0, 300)); return json({ codigo: "openai", status: r.status }, 502); }
    const seg = Math.max(0, (bytes.length - 44) / 32000);
    db.from("ia_uso").insert({ empresa_id: emp, acao: "voz_estoque", provedor: "openai", modelo: "gpt-4o-mini-transcribe", tokens_in: Math.round(seg * 10), tokens_out: 0, custo_centavos: 0 }).then(() => {}, () => {});
    // ninguém fala mais de um produto por segundo: lista maior que isso é invenção do modelo (ruído, silêncio)
    let texto = String(j.text ?? "").trim();
    const partes = texto.split(/[,;\n]|\s\d+\s/).filter((x) => x.trim()).length;
    if (partes > seg * 1.1 + 2 || /marcas e produtos|mercadinho\./i.test(texto)) { console.warn("ouvir-estoque: descartado", seg.toFixed(1), "s", partes, "partes"); texto = ""; }
    return json({ texto: texto.slice(0, 600), ms: Date.now() - ini });
  } catch (e) {
    return json({ codigo: (e as Error).name === "AbortError" ? "lenta" : "falha" }, 502);
  } finally { clearTimeout(t); }
});
