// Conferência de vencimento (app do abastecedor): a pessoa fotografa a embalagem e aqui a IA lê a data de validade.
// Usa a IA externa conectada pela empresa (Painel › Inteligência › IA externa: Claude ou ChatGPT). Sem ela, usa a
// chave OPENAI_API_KEY do servidor (a mesma do ditado). A foto não é guardada: só a data volta para o app,
// que mostra para a pessoa conferir antes de usar. Login pelo usuário (dono, gerente ou abastecedor).
// Cada leitura entra em ia_uso (acao "validade_foto") e respeita o limite de gasto do mês da IA externa.
import { createClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const DOLAR = 5.6;
const ANT = ["claude-haiku-5-5", "claude-haiku-4-5", "claude-sonnet-5-5"];
const OAI = "gpt-4o-mini";
const PRAZO_MS = 15000;
function preco(prov: string, modelo: string): [number, number] {
  const m = modelo.toLowerCase();
  if (prov === "anthropic") return /haiku-5/.test(m) ? [0.1, 0.5] : m.includes("haiku") ? [1, 5] : m.includes("sonnet") ? [2, 10] : [4, 20];
  return m.includes("mini") ? [0.4, 2] : [2.5, 10];
}

const hoje = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); // horário de Brasília
const instrucao = (h: string) => `Você lê embalagens de produtos de mercadinho no Brasil. Hoje é ${h}.
Ache na foto a DATA DE VALIDADE (VAL, VALIDADE, VENC, VENCIMENTO, "consumir até", "best before", EXP).
Ignore a data de fabricação (FAB, F, FABRICAÇÃO, P, "produzido em") e o lote (L, LOTE).
Se houver só uma data sem rótulo, considere-a validade quando for depois de hoje.
Datas no Brasil são dia/mês/ano. Ano com 2 dígitos é 20AA. Se houver só mês e ano (ex.: 08/2027 ou AGO 27), use o último dia do mês.
Responda SÓ com JSON: {"validade":"AAAA-MM-DD" ou null,"lido":"o texto da data como está impresso","certeza":"alta"|"media"|"baixa"}.
Use null quando não der para ler com segurança. Nunca invente.`;
const ESQUEMA = { type: "object", additionalProperties: false, required: ["validade", "lido", "certeza"], properties: {
  validade: { type: ["string", "null"] }, lido: { type: "string" }, certeza: { type: "string", enum: ["alta", "media", "baixa"] } } };

async function lerAnthropic(chave: string, img: string, tipo: string) {
  const client = new Anthropic({ apiKey: chave, timeout: PRAZO_MS, maxRetries: 0 });
  let ultimo: unknown = null;
  for (const modelo of ANT) {
    try {
      // deno-lint-ignore no-explicit-any
      const r: any = await client.messages.create({
        model: modelo, max_tokens: 300,
        messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: tipo, data: img } }, { type: "text", text: instrucao(hoje()) }] }],
        ...(modelo.includes("haiku-5") ? { thinking: { type: "disabled" }, output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA } } } : {}),
      // deno-lint-ignore no-explicit-any
      } as any);
      const texto = r.content.flatMap((b: { type: string; text?: string }) => (b.type === "text" ? [b.text] : [])).join("").trim();
      const u = r.usage || {};
      return { texto, modelo: String(r.model || modelo), tin: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0), tout: u.output_tokens || 0 };
    } catch (e) {
      ultimo = e;
      if (e instanceof Anthropic.NotFoundError || e instanceof Anthropic.BadRequestError) continue;
      throw e;
    }
  }
  throw ultimo;
}
async function lerOpenAI(chave: string, img: string, tipo: string) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), PRAZO_MS);
  try {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST", signal: ctl.signal, headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: OAI, max_completion_tokens: 300, response_format: { type: "json_object" },
        messages: [{ role: "user", content: [{ type: "text", text: instrucao(hoje()) }, { type: "image_url", image_url: { url: `data:${tipo};base64,${img}`, detail: "high" } }] }] }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error("openai " + r.status);
    const u = j.usage || {};
    return { texto: String(j.choices?.[0]?.message?.content || ""), modelo: String(j.model || OAI), tin: u.prompt_tokens || 0, tout: u.completion_tokens || 0 };
  } finally { clearTimeout(t); }
}

// confere a data que a IA devolveu: precisa existir no calendário e estar entre 2 anos atrás e 15 anos à frente
function dataOk(v: unknown): string | null {
  const s = String(v ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + "T12:00:00Z");
  if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return null;
  const ano = d.getUTCFullYear(), agora = new Date().getUTCFullYear();
  return ano >= agora - 2 && ano <= agora + 15 ? s : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ codigo: "metodo" }, 405);
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(tok);
  if (!u?.user) return json({ codigo: "login" }, 401);
  let b: { foto?: string; tipo?: string; empresa_id?: string } = {};
  try { b = await req.json(); } catch { return json({ codigo: "formato" }, 400); }
  const emp = String(b.empresa_id ?? "");
  const { data: m } = await db.from("membros").select("papel").eq("user_id", u.user.id).eq("empresa_id", emp).eq("ativo", true).in("papel", ["dono", "gerente", "repositor"]).limit(1);
  if (!m?.length) return json({ codigo: "acesso" }, 403);
  const tipo = b.tipo === "image/png" ? "image/png" : b.tipo === "image/webp" ? "image/webp" : "image/jpeg";
  const img = typeof b.foto === "string" ? b.foto.replace(/^data:[^,]+,/, "") : "";
  if (img.length < 2000 || img.length > 3_000_000) return json({ codigo: "foto" }, 400);

  // IA da empresa (se ligada e dentro do limite do mês) ou a chave do servidor
  const { data: e } = await db.from("empresas").select("inteligencia").eq("id", emp).maybeSingle();
  // deno-lint-ignore no-explicit-any
  const intel = (e?.inteligencia || {}) as Record<string, any>;
  const ia = intel.ia || {}, cfg = intel.ia_cfg || {};
  let prov: "anthropic" | "openai" | null = ia.ativo && (ia.provedor === "anthropic" || ia.provedor === "openai") ? ia.provedor : null;
  let chave = "";
  if (prov) {
    const limite = Math.round(Number(cfg.limite_mes ?? 0) * 100);
    const [{ data: k }, gasto] = await Promise.all([
      db.rpc("ia_conexao_chave", { p_empresa: emp }),
      limite > 0 ? db.rpc("ia_gasto_mes", { p_empresa: emp }).then((r) => Number(r.data || 0)) : Promise.resolve(0),
    ]);
    if (k && !(limite > 0 && gasto >= limite)) chave = String(k); else prov = null;
  }
  if (!prov) { const k = Deno.env.get("OPENAI_API_KEY"); if (k) { prov = "openai"; chave = k; } }
  if (!prov) return json({ codigo: "sem_ia" }, 503);

  const ini = Date.now();
  let r;
  try { r = prov === "anthropic" ? await lerAnthropic(chave, img, tipo) : await lerOpenAI(chave, img, tipo); }
  catch (err) { console.error("ler-validade", prov, err instanceof Error ? err.message : String(err)); return json({ codigo: "ia" }, 502); }
  const [pi, po] = preco(prov, r.modelo);
  db.from("ia_uso").insert({ empresa_id: emp, user_id: u.user.id, acao: "validade_foto", provedor: prov, modelo: r.modelo, tokens_in: r.tin, tokens_out: r.tout, custo_centavos: Math.round(((r.tin * pi + r.tout * po) / 1e6) * DOLAR * 100) }).then(({ error }) => { if (error) console.error("ler-validade: uso", error.message); });
  // deno-lint-ignore no-explicit-any
  let o: any = {};
  try { o = JSON.parse((r.texto.match(/\{[\s\S]*\}/) || ["{}"])[0]); } catch { o = {}; }
  const validade = dataOk(o.validade);
  return json({ validade, lido: String(o.lido ?? "").slice(0, 80), certeza: validade ? (["alta", "media", "baixa"].includes(o.certeza) ? o.certeza : "media") : "baixa", ms: Date.now() - ini });
});
