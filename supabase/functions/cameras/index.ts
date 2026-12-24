// Prevenção › Alertas de desvio: recebe do computador da loja (Frigate + ponte PagNow) só os EVENTOS
// "pessoa na câmera". Não recebe vídeo contínuo nem identifica ninguém (LGPD): vídeo e foto só sobem
// quando a visita vira alerta, e ficam 7 dias no bucket privado "seguranca".
// Autenticação: código de ativação de uso único (Painel › Prevenção › Câmeras) troca por um token; o banco guarda só o hash.
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import Anthropic from "npm:@anthropic-ai/sdk";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (m: string, s = 400) => json({ erro: m }, s);
const uuidOk = (s: unknown) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const fidOk = (s: unknown) => typeof s === "string" && /^[A-Za-z0-9._-]{1,80}$/.test(s);

const PUBLICA = "BLzX5j5PkB1yyecilY6cujpbCFVzKLFvM2Cmqo96UZYwktpE8ZwpuImyMeLmdGS81hu8k6iBHDCJJ6p3Cd51vmg";
const URL_PAINEL = "https://app.pagnow.com.br/gestao/";
function igual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ---------- resumo dos alertas (22h de Fortaleza, ou na hora pelo botão do Painel) ----------
type Assin = { id: string; empresa_id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
let vapidOk = false;
async function configurar() {
  if (vapidOk) return;
  let priv = Deno.env.get("VAPID_PRIVATE") || "";
  if (!priv) { const { data } = await db.rpc("avisos_vapid"); priv = String(data || ""); }
  if (!priv) throw new Error("chave das notificações não cadastrada");
  webpush.setVapidDetails("https://app.pagnow.com.br", PUBLICA, priv);
  vapidOk = true;
}
async function enviarPush(a: Assin, av: { titulo: string; texto: string; tela: string; chave: string }) {
  try {
    await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
      JSON.stringify({ title: av.titulo, body: av.texto, url: URL_PAINEL + "#" + av.tela, tag: av.chave }), { TTL: 6 * 3600 });
    await db.from("push_assinaturas").update({ ultimo_envio: new Date().toISOString() }).eq("id", a.id);
    return true;
  } catch (e) {
    const st = (e as { statusCode?: number }).statusCode;
    if (st === 404 || st === 410) await db.from("push_assinaturas").delete().eq("id", a.id);
    return false;
  }
}
const hojeFortaleza = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
const NOME_ALERTA: Record<string, string> = { recusado: "pagamento recusado", cancelado: "cancelou a compra", abandonado: "deixou a compra no caixa", zona_sem_pagar: "foi aos produtos e não pagou", pegou_sem_pagar: "pegou produto e saiu sem pagar", levou_mais: "levou mais do que pagou", tempo_sem_compra: "ficou e saiu sem compra" };
// texto do resumo do dia de uma empresa; null se ela não tem câmeras ligadas
async function resumoEmpresa(empId: string, dia: string) {
  // lojas com câmeras: computador ligado (Frigate) ou vídeos do Mibo enviados nos últimos 7 dias
  const [{ data: ps }, { data: vv }] = await Promise.all([
    db.from("cameras_pontes").select("local_id").eq("empresa_id", empId).eq("ativo", true).not("token_hash", "is", null),
    db.from("cameras_visitas").select("local_id").eq("empresa_id", empId).eq("origem", "video").gte("criado_em", new Date(Date.now() - 7 * 86400000).toISOString()).limit(500)]);
  const lojas = [...new Set([...(ps || []), ...(vv || [])].map((p) => p.local_id))];
  if (!lojas.length) return null;
  await db.rpc("cameras_avaliar");
  const ini = new Date(dia + "T03:00:00Z").toISOString(), fim = new Date(Date.parse(dia + "T03:00:00Z") + 86400000).toISOString();
  const { data: vs } = await db.from("cameras_visitas").select("local_id,situacao,alerta,revisao").eq("empresa_id", empId).gte("inicio", ini).lt("inicio", fim).limit(5000);
  const { data: ls } = await db.from("locais").select("id,nome").in("id", lojas);
  const nome = new Map((ls || []).map((l) => [l.id, l.nome]));
  const al = (vs || []).filter((v) => v.situacao === "alerta"), cl = (vs || []).filter((v) => ["com_compra", "sem_alerta", "alerta"].includes(v.situacao));
  const comp = cl.filter((v) => v.situacao === "com_compra").length;
  const visitas = `${cl.length} ${cl.length === 1 ? "visita" : "visitas"}, ${comp} com compra`;
  if (!al.length) return { titulo: "Desvios de hoje: nenhum alerta", texto: `Câmeras sem alerta hoje (${visitas}).` };
  const porLoja = new Map<string, typeof al>();
  for (const v of al) porLoja.set(v.local_id, [...(porLoja.get(v.local_id) || []), v]);
  const partes = [...porLoja].map(([l, a]) => {
    const t = new Map<string, number>(); for (const v of a) t.set(v.alerta, (t.get(v.alerta) || 0) + 1);
    return `${nome.get(l) || "Loja"}: ${[...t].map(([k, n]) => `${n} ${NOME_ALERTA[k] || k}`).join(", ")}`;
  });
  const pend = al.filter((v) => v.revisao === "pendente").length;
  return { titulo: `Desvios de hoje: ${al.length} ${al.length === 1 ? "alerta" : "alertas"}`, texto: `${partes.join(". ")}. ${visitas}. ${pend ? `Toque para ver os vídeos e revisar ${pend === 1 ? "o alerta" : `os ${pend}`}.` : "Todos já revisados."}` };
}
function querAviso(intel: any, papel: string) {
  const cfg = { ativo: true, papeis: { dono: true, gerente: true }, tipos: {}, ...(intel?.avisos || {}) };
  return cfg.ativo !== false && (cfg.tipos as any)?.prevencao !== false && ["dono", "gerente"].includes(papel) && (cfg.papeis as any)?.[papel] !== false;
}
async function resumoDiario() {
  await configurar();
  const dia = hojeFortaleza();
  const [{ data: ps }, { data: vv }, { data: vencidos }] = await Promise.all([
    db.from("cameras_pontes").select("empresa_id").eq("ativo", true).not("token_hash", "is", null),
    db.from("cameras_visitas").select("empresa_id").eq("origem", "video").gte("criado_em", new Date(Date.now() - 7 * 86400000).toISOString()).limit(2000),
    db.from("cameras_visitas").select("empresa_id").lt("midia_expira", new Date().toISOString()).limit(500)]);
  // apaga os vídeos de alerta com mais de 7 dias (também os enviados pelo Painel)
  for (const e of new Set((vencidos || []).map((x) => x.empresa_id))) { try { await limparMidia(e); } catch (x) { console.error("limpeza", (x as Error).message); } }
  let enviados = 0;
  for (const empId of [...new Set([...(ps || []), ...(vv || [])].map((p) => p.empresa_id))]) {
    const r = await resumoEmpresa(empId, dia);
    if (!r) continue;
    const { data: emp } = await db.from("empresas").select("inteligencia").eq("id", empId).maybeSingle();
    const { data: assins } = await db.from("push_assinaturas").select("id,empresa_id,user_id,endpoint,p256dh,auth").eq("empresa_id", empId);
    const { data: membros } = await db.from("membros").select("user_id,papel").eq("empresa_id", empId).eq("ativo", true);
    const papel = new Map((membros || []).map((m) => [m.user_id, m.papel as string]));
    for (const a of assins || []) {
      if (!querAviso(emp?.inteligencia, papel.get(a.user_id) || "")) continue;
      // um resumo por aparelho por dia, mesmo se o agendamento rodar duas vezes
      const { error } = await db.from("avisos_enviados").insert({ empresa_id: empId, user_id: a.user_id, chave: "desvios:" + a.id, dia });
      if (error) continue;
      if (await enviarPush(a as Assin, { ...r, tela: "prev", chave: "desvios" })) enviados++;
    }
  }
  return { enviados };
}

// ---------- IA: a pessoa pegou produto? (vídeos enviados pelo Painel) ----------
// Usa a IA externa da empresa (Painel › Inteligência › IA externa) ou, sem ela, a chave OPENAI_API_KEY do servidor.
// As imagens não são guardadas aqui; cada análise entra em ia_uso (acao "prevencao_pegou").
const DOLAR = 5.6;
const ANT = ["claude-haiku-5-5", "claude-haiku-4-5", "claude-sonnet-5-5"];
const OAI = "gpt-4o-mini";
const INSTR_PEGOU = `Estas imagens são de uma câmera de segurança de um mercadinho de autoatendimento, em ordem de tempo.
Os retângulos amarelos (se houver) marcam a área de produtos (prateleiras e geladeiras).
Pergunta: alguma pessoa PEGOU um produto (tirou da prateleira ou abriu a geladeira e tirou algo, ou aparece segurando um produto da loja)?
Não identifique nem descreva a pessoa (sem rosto, roupa, idade ou gênero). Descreva só a ação.
Se pegou, conte QUANTOS itens levou e o TIPO de cada um (garrafa, lata, pacote, caixa, pote, outro). Não tente dizer a marca.
Responda SÓ com JSON: {"pegou": true|false|null, "certeza": "alta"|"media"|"baixa", "itens": número ou null, "tipos": ["lata", ...], "resumo": "uma frase curta em português, ex.: abriu a geladeira e tirou 2 latas"}.
Use null quando as imagens não permitirem dizer.`;
const ESQ_PEGOU = { type: "object", additionalProperties: false, required: ["pegou", "certeza", "itens", "tipos", "resumo"], properties: {
  pegou: { type: ["boolean", "null"] }, certeza: { type: "string", enum: ["alta", "media", "baixa"] }, itens: { type: ["integer", "null"] },
  tipos: { type: "array", items: { type: "string" } }, resumo: { type: "string" } } };
function precoIA(prov: string, modelo: string): [number, number] {
  const m = modelo.toLowerCase();
  if (prov === "anthropic") return /haiku-5/.test(m) ? [0.1, 0.5] : m.includes("haiku") ? [1, 5] : m.includes("sonnet") ? [2, 10] : [4, 20];
  return m.includes("mini") ? [0.4, 2] : [2.5, 10];
}
async function iaPegou(prov: string, chave: string, fotos: string[]) {
  if (prov === "anthropic") {
    const client = new Anthropic({ apiKey: chave, timeout: 25000, maxRetries: 0 });
    let ultimo: unknown = null;
    for (const modelo of ANT) {
      try {
        // deno-lint-ignore no-explicit-any
        const r: any = await client.messages.create({
          model: modelo, max_tokens: 300,
          messages: [{ role: "user", content: [...fotos.map((f) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: f } })), { type: "text", text: INSTR_PEGOU }] }],
          ...(modelo.includes("haiku-5") ? { thinking: { type: "disabled" }, output_config: { effort: "low", format: { type: "json_schema", schema: ESQ_PEGOU } } } : {}),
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
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", signal: AbortSignal.timeout(25000), headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: OAI, max_completion_tokens: 300, response_format: { type: "json_object" },
      messages: [{ role: "user", content: [{ type: "text", text: INSTR_PEGOU }, ...fotos.map((f) => ({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${f}`, detail: "low" } }))] }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("openai " + r.status);
  const u = j.usage || {};
  return { texto: String(j.choices?.[0]?.message?.content || ""), modelo: String(j.model || OAI), tin: u.prompt_tokens || 0, tout: u.completion_tokens || 0 };
}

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

  // agendamento do banco (22h de Fortaleza): resumo do dia para dono e gerente
  const interno = req.headers.get("x-beep-interno");
  if (interno) {
    const { data: chave } = await db.rpc("fiscal_chave_interna");
    if (!chave || !igual(interno, String(chave))) return erro("Não autorizado", 401);
    if (acao === "resumo") { try { return json(await resumoDiario()); } catch (e) { return erro((e as Error).message, 500); } }
    return erro("ação desconhecida");
  }

  // Painel: "Enviar alertas agora" manda o resumo de hoje para os aparelhos da própria pessoa
  if (acao === "resumo_agora") {
    const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(tok);
    if (!u?.user) return erro("Entre no Painel de novo", 401);
    const { data: m } = await db.from("membros").select("empresa_id,papel").eq("user_id", u.user.id).eq("ativo", true).in("papel", ["dono", "gerente"]);
    if (!m?.length) return erro("Sem permissão", 403);
    const { data: assins } = await db.from("push_assinaturas").select("id,empresa_id,user_id,endpoint,p256dh,auth").eq("user_id", u.user.id);
    let enviados = 0, resumo = null;
    try {
      await configurar();
      for (const x of m) {
        const r = await resumoEmpresa(x.empresa_id, hojeFortaleza());
        if (!r) continue;
        resumo = r;
        for (const a of (assins || []).filter((y) => y.empresa_id === x.empresa_id)) if (await enviarPush(a as Assin, { ...r, tela: "prev", chave: "desvios" })) enviados++;
      }
    } catch (e) { return erro((e as Error).message, 500); }
    return json({ enviados, aparelhos: assins?.length ?? 0, resumo });
  }

  // Painel (vídeos do Mibo): a IA olha até 6 imagens do momento em que a pessoa esteve na área de produtos
  if (acao === "ia_pegou") {
    const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(tok);
    if (!u?.user) return erro("Entre no Painel de novo", 401);
    const emp = String(b.empresa_id ?? "");
    const { data: m } = await db.from("membros").select("papel").eq("user_id", u.user.id).eq("empresa_id", emp).eq("ativo", true).in("papel", ["dono", "gerente"]).limit(1);
    if (!m?.length) return erro("Sem permissão", 403);
    const fotos = (Array.isArray(b.fotos) ? b.fotos.slice(0, 6) : []).map((f: unknown) => String(f ?? "").replace(/^data:[^,]+,/, "")).filter((f: string) => f.length > 1000 && f.length < 600_000);
    if (!fotos.length) return erro("Sem imagens");
    const { data: e } = await db.from("empresas").select("inteligencia").eq("id", emp).maybeSingle();
    // deno-lint-ignore no-explicit-any
    const intel = (e?.inteligencia || {}) as Record<string, any>;
    const ia = intel.ia || {}, cfg = intel.ia_cfg || {};
    let prov: string | null = ia.ativo && (ia.provedor === "anthropic" || ia.provedor === "openai") ? ia.provedor : null;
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
    if (!prov) return json({ pegou: null, sem_ia: true });
    let r;
    try { r = await iaPegou(prov, chave, fotos); }
    catch (err) { console.error("ia_pegou", prov, err instanceof Error ? err.message : String(err)); return json({ pegou: null, erro_ia: true }); }
    const [pi, po] = precoIA(prov, r.modelo);
    db.from("ia_uso").insert({ empresa_id: emp, user_id: u.user.id, acao: "prevencao_pegou", provedor: prov, modelo: r.modelo, tokens_in: r.tin, tokens_out: r.tout, custo_centavos: Math.round(((r.tin * pi + r.tout * po) / 1e6) * DOLAR * 100) }).then(({ error }) => { if (error) console.error("ia_uso", error.message); });
    // deno-lint-ignore no-explicit-any
    let o: any = {};
    try { o = JSON.parse((r.texto.match(/\{[\s\S]*\}/) || ["{}"])[0]); } catch { o = {}; }
    const pegou = typeof o.pegou === "boolean" && o.certeza !== "baixa" ? o.pegou : null;
    const itens = pegou && Number.isInteger(o.itens) && o.itens >= 0 && o.itens <= 50 ? o.itens : null;
    return json({ pegou, certeza: o.certeza ?? null, itens, tipos: (Array.isArray(o.tipos) ? o.tipos : []).slice(0, 20).map((t: unknown) => String(t).slice(0, 20)), resumo: String(o.resumo ?? "").slice(0, 200) });
  }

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
    // imagem de cliente PagNow não sobe para o nosso servidor: não pede vídeo ao computador da loja
    const { data: cfgImg } = await db.from("empresas").select("imagens_servidor").eq("id", p.empresa_id).maybeSingle();
    if (cfgImg?.imagens_servidor !== true) return json({ ok: true, pedidos });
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
    // imagem de cliente PagNow não fica no nosso servidor; o vídeo continua no computador da loja (Frigate)
    const { data: cfgImg } = await db.from("empresas").select("imagens_servidor").eq("id", v.empresa_id).maybeSingle();
    if (cfgImg?.imagens_servidor !== true) return erro("As imagens desta empresa ficam no computador da loja", 403);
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
