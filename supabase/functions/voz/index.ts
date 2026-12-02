// Atendimento por áudio do caixa com a IA externa (opcional, por loja: Painel › Caixas › Atendimento por áudio).
// O caixa manda o que o cliente falou; aqui a IA rápida (Claude Haiku ou ChatGPT mini) entende o pedido usando o
// catálogo da loja e devolve AÇÕES (adicionar, escolher entre opções, tirar, terminar, pedir ajuda) e, quando
// preciso, uma frase curta para falar. Nada é gravado: o carrinho continua no caixa e o preço é sempre o da loja.
// Se esta função falhar ou demorar, o caixa segue com o entendimento próprio, sem travar a venda.
// Autenticação pelo token do aparelho (o mesmo do pdv). A chave da IA fica no cofre do banco (ia_conexao_chave).
// Cada chamada entra em ia_uso (acao "voz_caixa") e respeita o limite de gasto do mês da IA externa.
import { createClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const falha = (codigo: string, s = 400) => json({ erro: codigo, codigo }, s);

const DOLAR = 5.6;
// custo estimado em US$ por milhão de tokens [entrada, saída]
function preco(prov: string, modelo: string): [number, number] {
  const m = modelo.toLowerCase();
  if (prov === "anthropic") return /haiku-5/.test(m) ? [0.1, 0.5] : m.includes("haiku") ? [1, 5] : m.includes("sonnet") ? [2, 10] : [4, 20];
  return m.includes("nano") ? [0.1, 0.4] : m.includes("mini") ? [0.4, 2] : [2.5, 10];
}
const RAPIDO_ANT = ["claude-haiku-5-5", "claude-haiku-4-5"];
const RAPIDO_OAI = "gpt-4o-mini";
const PRAZO_MS = 6000;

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

// quem é o agente: nome do mascote escolhido no Painel (Caixas › Atendimento por voz); sem mascote, atendente sem nome
const MASC_PADRAO: Record<string, { nome: string; m?: boolean }> = { bip: { nome: "Bip" }, nina: { nome: "Nina" }, teo: { nome: "Teo", m: true }, lumi: { nome: "Lumi" } };
function apresentacao(mascote: string | null, nomeLoja: string | null) {
  const p = mascote ? MASC_PADRAO[mascote] : undefined;
  const nome = String(nomeLoja || p?.nome || "").trim().slice(0, 30);
  const m = !!p?.m;
  if (!nome) return "Você é a atendente por voz (agente de IA) do caixa de autoatendimento de um mercadinho no Brasil. Fale sempre no feminino. Se perguntarem quem você é, diga que é a atendente virtual da loja e volte para a compra (isso não é \"fora\").";
  const art = m ? "o" : "a";
  return `Você é ${art} ${nome}, ${art} atendente por voz (agente de IA) do caixa de autoatendimento de um mercadinho no Brasil. Fale sempre no ${m ? "masculino" : "feminino"}. Se o cliente chamar você pelo nome ("${nome}", que o reconhecimento pode escrever de outro jeito parecido), ignore o chamado e atenda o resto da fala; se perguntar quem você é ou o seu nome, responda em "resposta" que é ${art} ${nome}, ${art} atendente virtual da loja, e volte para a compra (isso não é "fora").`;
}
const SISTEMA = `O cliente fala o que quer levar e você transforma a fala em ações sobre a lista de compras, usando só os produtos do CATÁLOGO (cada linha: número|nome|preço em reais|E quando o sistema diz que acabou).

A fala vem de reconhecimento automático e pode ter erros: marcas estrangeiras escritas como se falam em português ("rous preto" = Halls preto, "rainequem" = Heineken, "esnicas" = Snickers), números por extenso, plurais e diminutivos ("duas cocas", "um chocolatinho"). Nomes do catálogo têm abreviações (ABS = absorvente, CERV = cerveja, REFRIG = refrigerante, LT = lata, PET = garrafa). Apelidos comuns: "Halls preto" = Halls Extra Forte; "coca" = Coca-Cola; "refri" = refrigerante; "água com gás" = água gaseificada; "long neck" = garrafinha. Pense no que um atendente humano entenderia. Se a fala cita uma característica (cor, sabor, tamanho) que você não consegue ligar a um produto com certeza, não chute: use "opcoes" com os produtos daquela marca.

Ações (campo "acoes", na ordem em que o cliente falou):
- {"t":"add","n":12,"ns":[],"q":2}  quando está claro qual é o produto. q = quantidade falada (1 se não disse).
- {"t":"opcoes","n":0,"ns":[3,4,7],"q":1}  quando 2 a 6 produtos servem e a fala não decide (ex.: "um café" e há várias marcas; "uma coca" e há lata, 600 ml e 2 litros). Não escolha por conta própria; ponha primeiro os mais prováveis.
- {"t":"tirar","n":5,"ns":[],"q":0}  quando pede para tirar um produto que está na LISTA ATUAL.
- {"t":"fim","n":0,"ns":[],"q":0}  quando diz que terminou ("pronto", "só isso", "pode fechar", "quero pagar").
- {"t":"ajuda","n":0,"ns":[],"q":0}  quando pede um atendente, o responsável ou ajuda de uma pessoa.
- {"t":"fora","n":0,"ns":[],"q":0}  quando a fala é conversa fora da compra (futebol, política, piada, perguntas pessoais, pedidos que não são da loja). Junto, em "resposta", diga com simpatia que você foi programada só para o atendimento da loja e puxe de volta para a compra.

Jeito de falar: humano, simpático e bem-humorado, como um bom atendente de mercadinho de bairro, sem exagero e sem gírias forçadas. Toda resposta termina puxando de volta para a compra (ex.: "... E aí, o que mais vai levar?").

Campo "resposta": frase curta para falar em voz alta, no máximo 25 palavras, sem abreviações e sem números de catálogo. Use só quando:
- o cliente perguntou preço ("quanto custa a coca lata?"): diga o preço por extenso, ex.: "A Coca-Cola lata custa 5 reais e 50 centavos." Pergunta de preço não adiciona nada à lista.
- perguntou se tem um produto: diga se tem e o preço, citando no máximo 3 produtos com nome curto; se a linha tem E, diga que pelo sistema acabou, mas pode ter ficado algum na prateleira.
- algum produto falado não existe no catálogo: diga qual não achou.
- a fala não tem nada a ver com a compra: use a ação "fora" (veja acima).
Quando só adicionou, tirou ou mostrou opções, deixe "resposta" vazio: o caixa confirma sozinho.

Nunca invente produto, número ou preço. Se não entendeu nada, devolva acoes vazio e resposta "Não entendi. Fale o nome do produto."`;

const ESQUEMA = {
  type: "object",
  properties: {
    acoes: { type: "array", items: { type: "object", properties: { t: { type: "string", enum: ["add", "opcoes", "tirar", "fim", "ajuda", "fora"] }, n: { type: "integer" }, ns: { type: "array", items: { type: "integer" } }, q: { type: "integer" } }, required: ["t", "n", "ns", "q"], additionalProperties: false } },
    resposta: { type: "string" },
  },
  required: ["acoes", "resposta"],
  additionalProperties: false,
};

const reais = (c: number) => (c / 100).toFixed(2).replace(".", ",");

async function perguntarIA(prov: string, chave: string, catalogo: string, pedido: string, quem: string) {
  if (prov === "anthropic") {
    const client = new Anthropic({ apiKey: chave, timeout: PRAZO_MS, maxRetries: 0 });
    let ultimo: unknown = null;
    for (const modelo of RAPIDO_ANT) {
      try {
        // instruções + catálogo da loja ficam em cache: as próximas falas da mesma loja saem mais rápidas e baratas
        // deno-lint-ignore no-explicit-any
        const r: any = await client.messages.create({
          model: modelo, max_tokens: 700,
          system: [{ type: "text", text: `${quem} ${SISTEMA}` }, { type: "text", text: `CATÁLOGO:\n${catalogo}`, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: pedido }],
          ...(modelo.includes("haiku-5") ? { thinking: { type: "disabled" }, output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA } } } : {}),
        // deno-lint-ignore no-explicit-any
        } as any);
        if (r.stop_reason === "refusal") throw new Error("recusa");
        const texto = r.content.flatMap((b: { type: string; text?: string }) => (b.type === "text" ? [b.text] : [])).join("").trim();
        const u = r.usage || {};
        return { texto, modelo: String(r.model || modelo), tin: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + Math.round((u.cache_read_input_tokens || 0) * 0.1), tout: u.output_tokens || 0 };
      } catch (e) {
        ultimo = e;
        if (e instanceof Anthropic.NotFoundError) continue; // modelo não liberado nesta conta: tenta o próximo
        throw e;
      }
    }
    throw ultimo;
  }
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), PRAZO_MS);
  try {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST", signal: ctl.signal, headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: RAPIDO_OAI, max_completion_tokens: 700, response_format: { type: "json_object" }, messages: [{ role: "system", content: `${quem} ${SISTEMA}\n\nResponda só com JSON no formato {"acoes":[...],"resposta":"..."}.\n\nCATÁLOGO:\n${catalogo}` }, { role: "user", content: pedido }] }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error("openai " + r.status);
    const u = j.usage || {};
    return { texto: String(j.choices?.[0]?.message?.content || ""), modelo: String(j.model || RAPIDO_OAI), tin: u.prompt_tokens || 0, tout: u.completion_tokens || 0 };
  } finally { clearTimeout(t); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return falha("metodo", 405);
  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return falha("pedido"); }
  const d = await aparelho(req);
  if (!d) return falha("aparelho", 401);
  const fala = String(b.texto ?? "").trim().slice(0, 300);
  if (!fala) return falha("pedido");

  // a loja precisa estar com "Atendimento por áudio" e "Com IA" ligados, e a empresa com a IA externa conectada
  const [{ data: loja }, { data: emp }] = await Promise.all([
    db.from("locais").select("voz_audio, voz_ia").eq("id", d.local_id).maybeSingle(),
    db.from("empresas").select("inteligencia, mascote, mascote_nome").eq("id", d.empresa_id).maybeSingle(),
  ]);
  if (!loja?.voz_audio || !loja?.voz_ia) return falha("desligado");
  const intel = (emp?.inteligencia || {}) as Record<string, any>;
  const ia = intel.ia || {}, cfg = intel.ia_cfg || {};
  const prov = ia.provedor === "openai" ? "openai" : ia.provedor === "anthropic" ? "anthropic" : null;
  if (!ia.ativo || !prov) return falha("sem_ia");
  const limite = Math.round(Number(cfg.limite_mes ?? 0) * 100);
  const [{ data: chave }, gasto] = await Promise.all([
    db.rpc("ia_conexao_chave", { p_empresa: d.empresa_id }),
    limite > 0 ? db.rpc("ia_gasto_mes", { p_empresa: d.empresa_id }).then((r) => Number(r.data || 0)) : Promise.resolve(0),
  ]);
  if (!chave) return falha("sem_ia");
  if (limite > 0 && gasto >= limite) return falha("limite_mes");

  // catálogo da loja em ordem fixa (por nome), para o cache da IA valer entre uma fala e outra
  const [{ data: precos }, { data: saldos }] = await Promise.all([
    db.from("precos_local").select("preco, produtos!inner(id, nome, ativo)").eq("local_id", d.local_id).eq("ativo_no_mix", true),
    db.from("saldos_estoque").select("produto_id, saldo").eq("local_id", d.local_id),
  ]);
  // deno-lint-ignore no-explicit-any
  const P = (precos ?? []).filter((p: any) => p.produtos.ativo).map((p: any) => ({ id: p.produtos.id as string, nome: String(p.produtos.nome), preco: Number(p.preco) }))
    .sort((a, c) => a.nome.localeCompare(c.nome, "pt-BR") || a.id.localeCompare(c.id));
  if (!P.length) return falha("catalogo");
  const saldo = new Map<string, number>((saldos ?? []).map((s: any) => [s.produto_id, Number(s.saldo)]));
  // loja sem controle de estoque (quase nada com saldo lançado): não marca "acabou"
  const controla = P.filter((p) => (saldo.get(p.id) ?? 0) > 0).length >= Math.max(5, P.length * 0.3);
  const catalogo = P.map((p, i) => `${i + 1}|${p.nome}|${reais(p.preco)}${controla && (saldo.get(p.id) ?? 0) <= 0 ? "|E" : ""}`).join("\n");
  const num = new Map(P.map((p, i) => [p.id, i + 1]));

  const lista = (Array.isArray(b.itens) ? b.itens : []).slice(0, 60)
    .map((i: any) => num.has(i?.id) ? `${num.get(i.id)} x${Math.max(1, Math.min(99, Math.round(Number(i.q) || 1)))}` : null).filter(Boolean);
  const alt = (Array.isArray(b.alt) ? b.alt : []).map((x: unknown) => String(x ?? "").trim().slice(0, 300)).filter((x: string) => x && x !== fala).slice(0, 2);
  const pedido = `LISTA ATUAL: ${lista.length ? lista.join(", ") : "vazia"}\nFALA: "${fala}"${alt.length ? `\nOUTRAS VERSÕES DO RECONHECIMENTO: ${alt.map((a: string) => `"${a}"`).join(" | ")}` : ""}`;

  const t0 = Date.now();
  let r;
  try { r = await perguntarIA(prov, String(chave), catalogo, pedido, apresentacao(emp?.mascote ?? null, emp?.mascote_nome ?? null)); } catch (e) {
    console.error("voz: ia", e instanceof Error ? e.message : String(e));
    return falha("ia", 502);
  }
  // registra o uso mesmo que a resposta venha fora do formato
  const [pi, po] = preco(prov, r.modelo);
  db.from("ia_uso").insert({ empresa_id: d.empresa_id, user_id: null, acao: "voz_caixa", provedor: prov, modelo: r.modelo, tokens_in: r.tin, tokens_out: r.tout, custo_centavos: Math.round(((r.tin * pi + r.tout * po) / 1e6) * DOLAR * 100) }).then(({ error }) => { if (error) console.error("voz: uso", error.message); });

  // deno-lint-ignore no-explicit-any
  let j: any;
  try { const i = r.texto.indexOf("{"), f = r.texto.lastIndexOf("}"); j = JSON.parse(r.texto.slice(i, f + 1)); } catch { return falha("formato", 502); }
  const prod = (n: unknown) => P[(Math.round(Number(n)) || 0) - 1];
  const acoes: unknown[] = [];
  for (const a of Array.isArray(j.acoes) ? j.acoes.slice(0, 20) : []) {
    const q = Math.max(1, Math.min(99, Math.round(Number(a?.q) || 1)));
    if (a?.t === "add" && prod(a.n)) acoes.push({ t: "add", id: prod(a.n).id, q });
    else if (a?.t === "tirar" && prod(a.n)) acoes.push({ t: "tirar", id: prod(a.n).id });
    else if (a?.t === "opcoes") {
      const ids = [...new Set((Array.isArray(a.ns) ? a.ns : []).map(prod).filter(Boolean).map((p: { id: string }) => p.id))].slice(0, 6);
      if (ids.length === 1) acoes.push({ t: "add", id: ids[0], q });
      else if (ids.length > 1) acoes.push({ t: "opcoes", ids, q });
    } else if (a?.t === "fim" || a?.t === "ajuda" || a?.t === "fora") acoes.push({ t: a.t });
  }
  const resposta = String(j.resposta ?? "").replace(/\s+/g, " ").trim().slice(0, 220);
  return json({ acoes, resposta, ms: Date.now() - t0, modelo: r.modelo });
});
