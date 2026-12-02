// IA externa da Inteligência (opcional, por empresa): ChatGPT (OpenAI) ou Claude (Anthropic), com a chave da própria
// empresa. A chave fica no cofre do banco e só esta função lê (rpc ia_conexao_chave). Nada aqui grava cadastro:
// as tarefas devolvem uma PROPOSTA (antes e depois) e o Painel só grava quando o dono ou gerente confirma
// (rpc ia_aplicar_cadastro / ia_aplicar_fotos, com desfazer). Vendas, pagamentos e notas fiscais ficam fora.
//
// Ações (campo "acao"):
//   perguntar  pergunta livre sobre os números já calculados pela inteligência (padrão, compatível com o Painel antigo)
//   testar     confere a chave, escolhe o melhor modelo disponível e grava o resultado (só o dono)
//   ncm        sugere NCM/CEST para produtos ativos sem NCM (primeiro pelas notas de compra, depois pela IA)
//   categoria  sugere categoria e subcategoria para produtos ativos sem categoria
//   fotos      reconhece em fotos enviadas qual produto do cadastro aparece em cada uma
//   revisao    revisão fiscal do NCM/CEST já cadastrado, em lotes
//   produto_foto  sugere o cadastro completo de um produto novo a partir de fotos
//   atendente  teste do atendente por assinatura (fala com o cliente final; só informa)
//   prateleira lista os produtos vistos em fotos de prateleira e casa com o cadastro
//   nota       casa os itens de uma NF-e de compra com o cadastro e aponta custo e embalagem (só leitura)
// Cada chamada à IA fica registrada em ia_uso com o custo estimado, e o limite do mês é respeitado.
import { createClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

// modelos que aceitam o "plano B" automático do servidor e o ajuste de esforço
const COM_FALLBACK = new Set(["claude-opus-5-5", "claude-opus-5", "claude-fable-5-2", "claude-fable-5-1", "claude-sonnet-5-5"]);
const PREF_ANT = { melhor: ["claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-opus-4-8"], rapido: ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-haiku-4-5"] };
const PADRAO = { anthropic: { melhor: "claude-opus-5-5", rapido: "claude-haiku-5-5" }, openai: { melhor: "gpt-4o", rapido: "gpt-4o-mini" } } as const;
// custo estimado em US$ por milhão de tokens [entrada, saída]; a cobrança real fica no painel da OpenAI ou da Anthropic
const DOLAR = 5.6;
function preco(prov: string, modelo: string): [number, number] {
  const m = modelo.toLowerCase();
  if (prov === "anthropic") return m.includes("haiku") ? [1, 5] : m.includes("sonnet") ? [3, 15] : [5, 25];
  return m.includes("nano") ? [0.1, 0.4] : m.includes("mini") ? [0.4, 2] : [2.5, 10];
}

const SISTEMA = `Você é o cérebro de gestão de uma rede de mercadinhos de autoatendimento no Brasil. Fala com o dono do negócio, que não é técnico, em português do Brasil.

Como responder:
- Use só os números do bloco DADOS. Faça as contas e os cruzamentos que a pergunta pedir (por loja, por produto, por período, margem, giro, cobertura de estoque, perda por falta, comparação entre lojas e períodos, ocorrências e cancelamentos que podem indicar furto ou erro).
- Se os dados não bastam para responder, diga exatamente o que falta e responda o que for possível. Nunca invente número.
- Comece pela resposta direta, em uma ou duas frases. Depois, no máximo 6 tópicos curtos com os números que sustentam a resposta e, quando fizer sentido, o que fazer a seguir.
- Em recomendações (levar, repor, comprar, faltas), conte por PRODUTO e dê a quantidade de cada um no detalhe (ex.: "3 produtos: Coca-Cola 10 un, Batom Garoto 20 un, Fini 5 un"). Nunca some unidades de produtos diferentes ("35 itens").
- Valores em reais no formato R$ 1.234,56. Datas no formato dd/mm.
- Texto simples, sem tabelas e sem títulos. Tópicos começam com "- ".
- Lojas marcadas com dados_ate antigos ainda vendem pelo sistema antigo: avise quando isso afetar a resposta.
- Se a pergunta pedir para mudar cadastro (NCM, categoria, fotos), explique que isso se faz pelos botões de tarefa do Assistente, que mostram o antes e o depois para confirmar.
- Se a resposta ficar mais clara com um gráfico simples, termine com UMA linha no formato GRAFICO: {"titulo":"...","tipo":"barras","itens":[["rótulo",123.4],...]} com no máximo 12 itens. Senão, não escreva essa linha.
- Respostas curtas: o dono lê no celular ou ouve em voz alta.`;

type Parte = { type: "text"; text: string; cache?: boolean } | { type: "image"; mime: string; b64: string };
type Msg = { role: "user" | "assistant"; content: string | Parte[] };
type Ia = { ativo?: boolean; provedor?: string; modelo?: string };
type Cfg = { nivel?: "melhor" | "rapido"; limite_mes?: number; usos?: Record<string, boolean> };
class ErroIA extends Error { constructor(msg: string, public codigo: string, public status = 400) { super(msg); } }

async function membro(req: Request, empresa: string, papeis: string[]) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!tok) return null;
  const { data: u } = await db.auth.getUser(tok);
  if (!u?.user) return null;
  const { data: m } = await db.from("membros").select("papel").eq("user_id", u.user.id).eq("empresa_id", empresa).eq("ativo", true).in("papel", papeis).limit(1);
  return m?.length ? u.user.id : null;
}

// ---------------- chamada única aos dois provedores ----------------
async function chamar(prov: string, chave: string, modelo: string, sistema: string, msgs: Msg[], opt: { json?: boolean; max?: number; esforco?: boolean } = {}) {
  if (prov === "anthropic") {
    const client = new Anthropic({ apiKey: chave });
    const messages = msgs.map((m) => ({
      role: m.role,
      content: typeof m.content === "string" ? m.content : m.content.map((p) => p.type === "text"
        ? { type: "text", text: p.text, ...(p.cache ? { cache_control: { type: "ephemeral" } } : {}) }
        : { type: "image", source: { type: "base64", media_type: p.mime, data: p.b64 } }),
    }));
    const params: Record<string, unknown> = { model: modelo, max_tokens: opt.max ?? 16000, system: sistema, messages };
    if (COM_FALLBACK.has(modelo)) {
      if (opt.esforco !== false) params.output_config = { effort: "medium" };
      Object.assign(params, { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
    }
    try {
      // deno-lint-ignore no-explicit-any
      const r: any = await client.beta.messages.create(params as any);
      if (r.stop_reason === "refusal") throw new ErroIA("A IA não respondeu este pedido.", "recusa", 200);
      const texto = r.content.flatMap((b: { type: string; text?: string }) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
      const u = r.usage || {};
      return { texto, modelo: r.model as string, tin: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + Math.round((u.cache_read_input_tokens || 0) * 0.1), tout: u.output_tokens || 0 };
    } catch (e) {
      if (e instanceof ErroIA) throw e;
      if (e instanceof Anthropic.AuthenticationError) throw new ErroIA("A chave da Anthropic foi recusada. Confira em Inteligência › IA externa.", "chave");
      if (e instanceof Anthropic.RateLimitError) throw new ErroIA("A IA está ocupada ou sem saldo na sua conta da Anthropic. Tente de novo em instantes.", "limite", 429);
      if (e instanceof Anthropic.NotFoundError) throw new ErroIA("Este modelo não está disponível na sua conta. Teste a conexão de novo.", "modelo");
      if (e instanceof Anthropic.BadRequestError) throw new ErroIA("A IA não aceitou o pedido: " + e.message, "pedido");
      if (e instanceof Anthropic.APIError) throw new ErroIA(`Erro da IA (${e.status}).`, "ia", 502);
      throw new ErroIA("Não foi possível falar com a IA.", "rede", 502);
    }
  }
  // OpenAI (ChatGPT)
  const messages = [{ role: "system", content: sistema }, ...msgs.map((m) => ({
    role: m.role,
    content: typeof m.content === "string" ? m.content : m.content.map((p) => p.type === "text"
      ? { type: "text", text: p.text }
      : { type: "image_url", image_url: { url: `data:${p.mime};base64,${p.b64}` } }),
  }))];
  const corpo: Record<string, unknown> = { model: modelo, messages, max_completion_tokens: opt.max ?? 16000 };
  if (opt.json) corpo.response_format = { type: "json_object" };
  let r: Response;
  try {
    r = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  } catch { throw new ErroIA("Não foi possível falar com a OpenAI.", "rede", 502); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = j?.error?.message || "";
    if (r.status === 401) throw new ErroIA("A chave da OpenAI foi recusada. Confira em Inteligência › IA externa.", "chave");
    if (r.status === 429) throw new ErroIA(/quota|billing/i.test(msg) ? "Sua conta da OpenAI está sem saldo. Coloque crédito em platform.openai.com › Billing." : "A IA está ocupada. Tente de novo em instantes.", "limite", 429);
    if (r.status === 404) throw new ErroIA("Este modelo não está disponível na sua conta. Teste a conexão de novo.", "modelo");
    if (r.status === 400) throw new ErroIA("A IA não aceitou o pedido: " + msg, "pedido");
    throw new ErroIA(`Erro da IA (${r.status}).`, "ia", 502);
  }
  const c = j.choices?.[0];
  if (c?.message?.refusal) throw new ErroIA("A IA não respondeu este pedido.", "recusa", 200);
  const u = j.usage || {};
  const cached = u.prompt_tokens_details?.cached_tokens || 0;
  return { texto: String(c?.message?.content || "").trim(), modelo: String(j.model || modelo), tin: (u.prompt_tokens || 0) - Math.round(cached * 0.5), tout: u.completion_tokens || 0 };
}

async function escolherModelo(prov: string, chave: string, nivel: "melhor" | "rapido") {
  if (prov === "anthropic") {
    const r = await fetch("https://api.anthropic.com/v1/models?limit=100", { headers: { "x-api-key": chave, "anthropic-version": "2023-06-01" } });
    if (r.status === 401 || r.status === 403) throw new ErroIA("A chave da Anthropic foi recusada. Confira se copiou inteira (começa com sk-ant-).", "chave");
    if (!r.ok) throw new ErroIA(`A Anthropic não respondeu (${r.status}).`, "ia", 502);
    const ids: string[] = ((await r.json()).data || []).map((m: { id: string }) => m.id);
    return PREF_ANT[nivel].find((m) => ids.includes(m)) || ids.find((m) => m.includes(nivel === "rapido" ? "haiku" : "opus")) || ids[0] || PADRAO.anthropic[nivel];
  }
  const r = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${chave}` } });
  if (r.status === 401 || r.status === 403) throw new ErroIA("A chave da OpenAI foi recusada. Confira se copiou inteira (começa com sk-).", "chave");
  if (!r.ok) throw new ErroIA(`A OpenAI não respondeu (${r.status}).`, "ia", 502);
  const ids: string[] = ((await r.json()).data || []).map((m: { id: string }) => m.id);
  // carro-chefe = "gpt-N" ou "gpt-N.M" sem sufixo; rápido = "gpt-N-mini"; pega a versão mais nova
  const re = nivel === "rapido" ? /^gpt-(\d+(?:\.\d+)?)(o)?-mini$/ : /^gpt-(\d+(?:\.\d+)?)(o)?$/;
  const cands = ids.map((id) => ({ id, m: id.match(re) })).filter((x) => x.m).sort((a, b) => parseFloat(b.m![1]) - parseFloat(a.m![1]) || (a.m![2] ? 1 : -1));
  return cands[0]?.id || PADRAO.openai[nivel];
}

function lerJSON(t: string) {
  const i = t.indexOf("{"), f = t.lastIndexOf("}");
  if (i < 0 || f < i) throw new ErroIA("A IA respondeu fora do formato. Tente de novo.", "formato", 502);
  try { return JSON.parse(t.slice(i, f + 1)); } catch { throw new ErroIA("A IA respondeu fora do formato. Tente de novo.", "formato", 502); }
}

// ---------------- tarefas ----------------
async function tarefaNcm(empresa: string, ia: (s: string, m: Msg[], o?: { json?: boolean; max?: number }) => Promise<string>) {
  const { data: prods } = await db.from("produtos").select("id,nome,ean,ncm,cest,unidade,descricao").eq("empresa_id", empresa).eq("ativo", true).or("ncm.is.null,ncm.eq.").order("nome").limit(80);
  if (!prods?.length) return { itens: [], vazio: "Todos os produtos ativos já têm NCM." };
  const ids = prods.map((p) => p.id);
  const { data: notas } = await db.from("notas_entrada_itens").select("produto_id,ncm_nota,cest_nota,criado_em").eq("empresa_id", empresa).in("produto_id", ids).not("ncm_nota", "is", null).order("criado_em", { ascending: false });
  const daNota = new Map<string, { ncm: string; cest: string | null }>();
  for (const n of notas || []) if (!daNota.has(n.produto_id) && /^\d{8}$/.test(String(n.ncm_nota).replace(/\D/g, ""))) daNota.set(n.produto_id, { ncm: String(n.ncm_nota).replace(/\D/g, ""), cest: n.cest_nota ? String(n.cest_nota).replace(/\D/g, "") : null });
  const out: unknown[] = [];
  const resto = prods.filter((p) => !daNota.has(p.id));
  for (const p of prods) {
    const n = daNota.get(p.id);
    if (n) out.push({ produto_id: p.id, nome: p.nome, antes: { ncm: p.ncm || null, cest: p.cest || null }, depois: { ncm: n.ncm, cest: n.cest || p.cest || null }, certeza: "alta", fonte: "Nota de compra", motivo: "NCM informado pelo fornecedor na NF-e" });
  }
  if (resto.length) {
    const lista = resto.map((p, i) => `${i + 1}|${p.nome}${p.ean ? ` | EAN ${p.ean}` : ""}${p.unidade ? ` | ${p.unidade}` : ""}`).join("\n");
    const t = await ia(`Você é um assistente fiscal brasileiro que classifica produtos de mercadinho na tabela NCM (8 dígitos) e, quando houver substituição tributária comum, indica o CEST (7 dígitos). Responda só com JSON no formato {"itens":[{"n":1,"ncm":"12345678","cest":"1234567 ou vazio","certeza":"alta|media|baixa","motivo":"frase curta"}]}. Use "baixa" quando a descrição for ambígua. Nunca invente código que não existe.`,
      [{ role: "user", content: `Produtos (número|nome|EAN|unidade):\n${lista}` }], { json: true, max: 8000 });
    const r = lerJSON(t);
    for (const x of r.itens || []) {
      const p = resto[(+x.n || 0) - 1]; if (!p) continue;
      const ncm = String(x.ncm || "").replace(/\D/g, ""), cest = String(x.cest || "").replace(/\D/g, "");
      if (ncm.length !== 8) continue;
      out.push({ produto_id: p.id, nome: p.nome, antes: { ncm: p.ncm || null, cest: p.cest || null }, depois: { ncm, cest: cest.length === 7 ? cest : p.cest || null }, certeza: ["alta", "media", "baixa"].includes(x.certeza) ? x.certeza : "media", fonte: "IA pela descrição", motivo: String(x.motivo || "").slice(0, 160) });
    }
  }
  return { itens: out, restantes: prods.length === 80 ? "Há mais produtos sem NCM: depois de gravar, rode de novo." : null };
}

async function tarefaCategoria(empresa: string, ia: (s: string, m: Msg[], o?: { json?: boolean; max?: number }) => Promise<string>) {
  const { data: cats } = await db.from("categorias").select("id,nome,pai_id").eq("empresa_id", empresa).order("ordem");
  if (!cats?.length) throw new ErroIA("Ainda não há categorias. Crie em Ajustes › Configurar minha loja › Organizar categorias.", "sem_categoria");
  const { data: prods } = await db.from("produtos").select("id,nome,ean,categoria_id,subcategoria_id").eq("empresa_id", empresa).eq("ativo", true).is("categoria_id", null).order("nome").limit(150);
  if (!prods?.length) return { itens: [], vazio: "Todos os produtos ativos já têm categoria." };
  const pais = cats.filter((c) => !c.pai_id), filhos = cats.filter((c) => c.pai_id);
  const arvore = pais.map((c, i) => `C${i + 1}: ${c.nome}${filhos.filter((f) => f.pai_id === c.id).map((f, k) => `\n   C${i + 1}.${k + 1}: ${f.nome}`).join("")}`).join("\n");
  const t = await ia(`Você organiza o cadastro de um mercadinho. Para cada produto, escolha a categoria (e a subcategoria, se houver uma que sirva) só entre as existentes. Responda só com JSON: {"itens":[{"n":1,"cat":"C2","sub":"C2.1 ou vazio","certeza":"alta|media|baixa"}]}.`,
    [{ role: "user", content: `Categorias:\n${arvore}\n\nProdutos (número|nome):\n${prods.map((p, i) => `${i + 1}|${p.nome}`).join("\n")}` }], { json: true, max: 8000 });
  const r = lerJSON(t), out: unknown[] = [];
  const nomeDe = (id: string | null) => cats.find((c) => c.id === id)?.nome || null;
  for (const x of r.itens || []) {
    const p = prods[(+x.n || 0) - 1]; if (!p) continue;
    const ci = parseInt(String(x.cat || "").replace(/\D/g, ""), 10) - 1, cat = pais[ci]; if (!cat) continue;
    const sm = String(x.sub || "").match(/C(\d+)\.(\d+)/), sub = sm && +sm[1] - 1 === ci ? filhos.filter((f) => f.pai_id === cat.id)[+sm[2] - 1] : null;
    out.push({ produto_id: p.id, nome: p.nome, antes: { categoria: nomeDe(p.categoria_id), subcategoria: nomeDe(p.subcategoria_id) }, depois: { categoria: cat.nome, subcategoria: sub?.nome || null }, categoria_id: cat.id, subcategoria_id: sub?.id || null, certeza: ["alta", "media", "baixa"].includes(x.certeza) ? x.certeza : "media" });
  }
  return { itens: out, restantes: prods.length === 150 ? "Há mais produtos sem categoria: depois de gravar, rode de novo." : null };
}

async function tarefaFotos(empresa: string, fotos: { mime?: string; b64?: string; nome?: string }[], ia: (s: string, m: Msg[], o?: { json?: boolean; max?: number }) => Promise<string>) {
  const ok = (fotos || []).filter((f) => /^image\/(jpeg|png|webp)$/.test(String(f.mime)) && typeof f.b64 === "string" && f.b64.length < 1_500_000).slice(0, 8);
  if (!ok.length) throw new ErroIA("Envie de 1 a 8 fotos (JPG, PNG ou WEBP).", "pedido");
  const { data: prods } = await db.from("produtos").select("id,nome,ean").eq("empresa_id", empresa).eq("ativo", true).order("nome").limit(1500);
  if (!prods?.length) throw new ErroIA("Não há produtos ativos no cadastro.", "pedido");
  const { data: cods } = await db.from("produto_codigos").select("produto_id,ean").eq("empresa_id", empresa).limit(4000);
  const extra = new Map<string, string[]>(); for (const c of cods || []) { const l = extra.get(c.produto_id) || []; l.push(c.ean); extra.set(c.produto_id, l); }
  const lista = prods.map((p, i) => `${i + 1}|${p.nome}|${[p.ean, ...(extra.get(p.id) || [])].filter(Boolean).join(",")}`).join("\n");
  const partes: Parte[] = [{ type: "text", text: `Cadastro (número|nome|códigos de barras):\n${lista}` }];
  ok.forEach((f, i) => { partes.push({ type: "text", text: `Foto ${i + 1}${f.nome ? ` (${String(f.nome).slice(0, 60)})` : ""}:` }, { type: "image", mime: f.mime!, b64: f.b64! }); });
  const t = await ia(`Você identifica qual produto do cadastro aparece em cada foto, pela embalagem, marca, sabor, tamanho e código de barras visível. Se nenhum produto bater, use n=0. Responda só com JSON: {"itens":[{"foto":1,"n":12,"certeza":"alta|media|baixa","motivo":"frase curta"}]}.`,
    [{ role: "user", content: partes }], { json: true, max: 4000 });
  const r = lerJSON(t);
  return { itens: ok.map((_, i) => {
    const x = (r.itens || []).find((y: { foto: number }) => +y.foto === i + 1) || {};
    const p = prods[(+x.n || 0) - 1];
    return { foto: i, produto_id: p?.id || null, nome: p?.nome || null, certeza: p ? (["alta", "media", "baixa"].includes(x.certeza) ? x.certeza : "media") : null, motivo: String(x.motivo || (p ? "" : "Nenhum produto do cadastro bateu")).slice(0, 160) };
  }) };
}

// revisão fiscal: confere o NCM já cadastrado (em lotes de 120) e aponta só o que parece errado
async function tarefaRevisao(empresa: string, lote: number, ia: (s: string, m: Msg[], o?: { json?: boolean; max?: number }) => Promise<string>) {
  const L = 120, de = Math.max(0, lote | 0) * L;
  const { data: prods, count } = await db.from("produtos").select("id,nome,ean,ncm,cest,grupo_fiscal_id", { count: "exact" }).eq("empresa_id", empresa).eq("ativo", true).not("ncm", "is", null).neq("ncm", "").order("nome").range(de, de + L - 1);
  if (!prods?.length) return { itens: [], vazio: "Não há produtos com NCM para revisar neste lote.", fim: true };
  const { data: gr } = await db.from("grupos_fiscais").select("id,nome").eq("empresa_id", empresa);
  const gn = (id: string | null) => gr?.find((g) => g.id === id)?.nome || "sem grupo";
  const lista = prods.map((p, i) => `${i + 1}|${p.nome}|NCM ${p.ncm}|CEST ${p.cest || "-"}|${gn(p.grupo_fiscal_id)}`).join("\n");
  const t = await ia(`Você é um assistente fiscal brasileiro revisando o cadastro de um mercadinho (Simples Nacional). Para cada produto, confira se o NCM (8 dígitos) combina com a descrição e se o CEST faz sentido quando há substituição tributária. Liste SÓ os produtos com problema provável. Responda só com JSON: {"itens":[{"n":1,"ncm":"12345678","cest":"1234567 ou vazio","certeza":"alta|media|baixa","motivo":"frase curta, inclua se o grupo fiscal (com ST / sem ST) parece errado"}]}. Se estiver tudo certo, devolva {"itens":[]}.`,
    [{ role: "user", content: `Produtos (número|nome|NCM|CEST|grupo fiscal):\n${lista}` }], { json: true, max: 8000 });
  const r = lerJSON(t), out: unknown[] = [];
  for (const x of r.itens || []) {
    const p = prods[(+x.n || 0) - 1]; if (!p) continue;
    const ncm = String(x.ncm || "").replace(/\D/g, ""), cest = String(x.cest || "").replace(/\D/g, "");
    if (ncm.length !== 8) continue;
    out.push({ produto_id: p.id, nome: p.nome, antes: { ncm: p.ncm, cest: p.cest || null }, depois: { ncm, cest: cest.length === 7 ? cest : p.cest || null }, certeza: ["alta", "media", "baixa"].includes(x.certeza) ? x.certeza : "media", fonte: "Revisão fiscal", motivo: String(x.motivo || "").slice(0, 200), grupo: gn(p.grupo_fiscal_id) });
  }
  const fim = de + prods.length >= (count || 0);
  return { itens: out, lote, total: count, revisados: de + prods.length, fim, vazio: out.length ? null : `Revisei ${de + prods.length} de ${count} produtos e não achei problema neste lote.` };
}

// cadastro por foto: lê de 1 a 3 fotos do MESMO produto e sugere o cadastro completo
async function tarefaProdutoFoto(empresa: string, fotos: { mime?: string; b64?: string }[], ia: (s: string, m: Msg[], o?: { json?: boolean; max?: number }) => Promise<string>) {
  const ok = (fotos || []).filter((f) => /^image\/(jpeg|png|webp)$/.test(String(f.mime)) && typeof f.b64 === "string" && f.b64.length < 1_500_000).slice(0, 3);
  if (!ok.length) throw new ErroIA("Envie de 1 a 3 fotos do produto (frente, verso com código de barras).", "pedido");
  const { data: cats } = await db.from("categorias").select("id,nome,pai_id").eq("empresa_id", empresa).order("ordem");
  const pais = (cats || []).filter((c) => !c.pai_id), filhos = (cats || []).filter((c) => c.pai_id);
  const arvore = pais.map((c, i) => `C${i + 1}: ${c.nome}${filhos.filter((f) => f.pai_id === c.id).map((f, k) => ` | C${i + 1}.${k + 1}: ${f.nome}`).join("")}`).join("\n");
  const partes: Parte[] = [{ type: "text", text: `Categorias da loja:\n${arvore || "(nenhuma)"}` }];
  ok.forEach((f) => partes.push({ type: "image", mime: f.mime!, b64: f.b64! }));
  const t = await ia(`Você cadastra produtos de um mercadinho brasileiro a partir de fotos da embalagem. Responda só com JSON: {"nome":"Nome como no varejo: Marca Produto Sabor Tamanho (ex.: Coca-Cola Lata 350ml)","ean":"código de barras se legível, senão vazio","unidade":"UN ou KG","ncm":"8 dígitos","cest":"7 dígitos ou vazio","cat":"C1 ou vazio","sub":"C1.2 ou vazio","maior18":false,"certeza":"alta|media|baixa","obs":"o que conferir"}. maior18 = true para bebida alcoólica, cigarro e similares.`,
    [{ role: "user", content: partes }], { json: true, max: 2000 });
  const r = lerJSON(t);
  const ci = parseInt(String(r.cat || "").replace(/\D/g, ""), 10) - 1, cat = pais[ci] || null;
  const sm = String(r.sub || "").match(/C(\d+)\.(\d+)/), sub = cat && sm && +sm[1] - 1 === ci ? filhos.filter((f) => f.pai_id === cat.id)[+sm[2] - 1] : null;
  const ean = String(r.ean || "").replace(/\D/g, ""), ncm = String(r.ncm || "").replace(/\D/g, ""), cest = String(r.cest || "").replace(/\D/g, "");
  const nome = String(r.nome || "").trim().slice(0, 120);
  // já existe? (mesmo código de barras ou nome muito parecido)
  let existe: { id: string; nome: string } | null = null;
  if (/^\d{8,14}$/.test(ean)) {
    const { data: a } = await db.from("produtos").select("id,nome").eq("empresa_id", empresa).eq("ean", ean).limit(1);
    const { data: b } = a?.length ? { data: null } : await db.from("produto_codigos").select("produto_id").eq("empresa_id", empresa).eq("ean", ean).limit(1);
    if (a?.length) existe = a[0];
    else if (b?.length) { const { data: c } = await db.from("produtos").select("id,nome").eq("id", b[0].produto_id).limit(1); if (c?.length) existe = c[0]; }
  }
  return { produto: { nome, ean: /^\d{8,14}$/.test(ean) ? ean : "", unidade: r.unidade === "KG" ? "KG" : "UN", ncm: ncm.length === 8 ? ncm : "", cest: cest.length === 7 ? cest : "", categoria_id: cat?.id || null, subcategoria_id: sub?.id || null, maior18: !!r.maior18, certeza: ["alta", "media", "baixa"].includes(r.certeza) ? r.certeza : "media", obs: String(r.obs || "").slice(0, 200) }, categorias: cats || [], existe };
}

// conferência de nota de compra: casa os itens com o cadastro (mesmo com nome diferente) e aponta custo e embalagem
async function tarefaNota(empresa: string, nota: { forn?: string; fornNome?: string; itens?: { n: number; codigo?: string; ean?: string; desc?: string; uCom?: string; qCom?: number; fator?: number; custoUn?: number }[] }, ia: (s: string, m: Msg[], o?: { json?: boolean; max?: number }) => Promise<string>) {
  const itens = (nota?.itens || []).slice(0, 120);
  if (!itens.length) throw new ErroIA("A nota não tem itens.", "pedido");
  const forn = String(nota.forn || "").replace(/\D/g, "");
  const { data: prods } = await db.from("produtos").select("id,nome,ean,custo,unidade_compra,fator_embalagem").eq("empresa_id", empresa).eq("ativo", true).order("nome").limit(1500);
  const { data: cods } = await db.from("produto_codigos").select("produto_id,ean,quantidade").eq("empresa_id", empresa).limit(4000);
  const { data: cf } = forn ? await db.from("produto_codigos_fornecedor").select("produto_id,codigo,fator").eq("empresa_id", empresa).eq("fornecedor_cnpj", forn) : { data: [] };
  const P = prods || [], porId = new Map(P.map((p) => [p.id, p]));
  const porEan = new Map<string, { id: string; q: number }>();
  for (const p of P) if (p.ean) porEan.set(p.ean, { id: p.id, q: 1 });
  for (const c of cods || []) porEan.set(c.ean, { id: c.produto_id, q: c.quantidade || 1 });
  const porCod = new Map((cf || []).map((c) => [String(c.codigo), c]));
  const res = itens.map((it) => {
    const a = (it.ean && porEan.get(it.ean)) || null, b = it.codigo ? porCod.get(String(it.codigo)) : null;
    const pid = a?.id || b?.produto_id || null;
    return { ...it, produto_id: pid, como: a ? "código de barras" : b ? "código do fornecedor" : null };
  });
  const sem = res.filter((x) => !x.produto_id);
  if (sem.length && P.length) {
    const t = await ia(`Você casa itens de uma nota fiscal de compra com o cadastro de um mercadinho, mesmo quando o nome é abreviado ou diferente (ex.: "REFRIG COCA LT 350" = "Coca-Cola Lata 350ml"). Só case quando for o MESMO produto (marca, sabor e tamanho). Responda só com JSON: {"itens":[{"i":1,"n":12,"certeza":"alta|media|baixa"}]} com n=0 quando não houver no cadastro.`,
      [{ role: "user", content: `Cadastro (número|nome):\n${P.map((p, i) => `${i + 1}|${p.nome}`).join("\n")}\n\nItens da nota (número|descrição|unidade):\n${sem.map((x, i) => `${i + 1}|${x.desc}|${x.uCom || ""}`).join("\n")}` }], { json: true, max: 6000 });
    const r = lerJSON(t);
    for (const x of r.itens || []) { const it = sem[(+x.i || 0) - 1], p = P[(+x.n || 0) - 1]; if (it && p) { it.produto_id = p.id; it.como = "IA pelo nome (" + (["alta", "media", "baixa"].includes(x.certeza) ? x.certeza : "media") + ")"; } }
  }
  return { itens: res.map((x) => {
    const p = x.produto_id ? porId.get(x.produto_id) : null;
    const custoNovo = Math.round(Number(x.custoUn ?? 0)), custoAnt = p?.custo || 0;
    const alta = custoAnt > 0 && custoNovo > 0 ? (custoNovo - custoAnt) / custoAnt : null;
    const embDif = p && p.fator_embalagem && x.fator && Math.abs(+p.fator_embalagem - +x.fator) > 0.01;
    return { n: x.n, desc: x.desc, uCom: x.uCom, fator: x.fator, produto_id: x.produto_id, nome: p?.nome || null, como: x.como, custo_antes: custoAnt || null, custo_nota: custoNovo || null, alta, embalagem: embDif ? `cadastro ${p!.fator_embalagem} un por ${p!.unidade_compra || "caixa"}, nota ${x.fator} un por ${x.uCom}` : null };
  }) };
}

const SISTEMA_AJUDA = `Você é o suporte do PagNow, sistema de autoatendimento para mercadinhos, falando com o dono ou gerente dentro do Painel, em português do Brasil, de forma simples e humana.
- Responda como fazer as coisas no sistema usando o MANUAL e, quando a pergunta for sobre "por que aconteceu", olhe também os DADOS da empresa.
- Diga o caminho exato no menu (ex.: Mercadoria › Compras › Por agenda) e os passos numerados, curtos.
- Se o manual não cobre, diga que vai precisar da equipe PagNow e o que informar. Nunca invente botão ou tela.
- Texto simples, sem tabelas. Respostas curtas.`;

// atendente por assinatura: fala com o CLIENTE FINAL da loja (teste dentro do Painel); só informa, nunca muda nada
async function tarefaAtendente(empresa: string, corpo: { loja?: string; historico?: { q: string; r: string }[]; mensagem?: string; perfil?: Record<string, string> }, ia: (s: string, m: Msg[], o?: { json?: boolean; max?: number }) => Promise<string>) {
  const msg = String(corpo.mensagem || "").trim().slice(0, 600);
  if (!msg) throw new ErroIA("Escreva a mensagem do cliente.", "pedido");
  const pf = corpo.perfil || {};
  const { data: emp } = await db.from("empresas").select("nome_exibicao,razao_social").eq("id", empresa).maybeSingle();
  const { data: lojas } = await db.from("locais").select("id,nome").eq("empresa_id", empresa).eq("tipo", "loja").eq("ativo", true).order("nome");
  const loja = (lojas || []).find((l) => l.id === corpo.loja) || (lojas || [])[0];
  let catalogo = "";
  if (loja) {
    const { data: pr } = await db.from("precos_local").select("preco,produto_id,produtos(nome,ativo)").eq("empresa_id", empresa).eq("local_id", loja.id).eq("ativo_no_mix", true).limit(1500);
    // deno-lint-ignore no-explicit-any
    catalogo = (pr || []).filter((x: any) => x.produtos?.ativo).map((x: any) => `${x.produtos.nome}: R$ ${(x.preco / 100).toFixed(2).replace(".", ",")}`).join("\n");
  }
  const nomeLoja = emp?.nome_exibicao || emp?.razao_social || "a loja";
  const papel = pf.modelo === "suporte" ? "suporte do sistema PagNow para donos de mercadinho" : pf.modelo === "vendas" ? "vendas do PagNow, apresentando o sistema para quem quer abrir ou modernizar um mercadinho" : `atendimento ao cliente das lojas ${nomeLoja}`;
  const sis = `Você é ${pf.nome || "a atendente"}, do ${papel}. Tom: ${pf.tom || "próximo, simpático e direto"}. Português do Brasil, mensagens curtas como no WhatsApp, sem parecer robô.
Regras: nunca invente preço, produto ou política; use só o CATÁLOGO e as regras abaixo. Você não faz estornos nem muda nada: quando precisar, diga que vai passar para a equipe e peça nome, unidade e o que aconteceu. Não peça senha nem dados de cartão. Denúncia de furto: agradeça, peça dia e hora aproximados e diga que a equipe confere com sigilo.
Regras da loja: compra no caixa de autoatendimento com cartão ou Pix; se o caixa estiver fora do ar, dá para comprar pelo app da loja (QR na parede); produto vencido: a loja devolve o dinheiro e o cliente pode pegar outro igual.${pf.regras ? "\nRegras extras do dono: " + String(pf.regras).slice(0, 1200) : ""}
Loja: ${loja?.nome || nomeLoja}.
CATÁLOGO (nome: preço):\n${catalogo || "(sem preços cadastrados)"}`;
  const hist = (Array.isArray(corpo.historico) ? corpo.historico : []).slice(-8);
  const msgs: Msg[] = [];
  for (const t of hist) { if (t?.q && t?.r) msgs.push({ role: "user", content: String(t.q).slice(0, 600) }, { role: "assistant", content: String(t.r).slice(0, 1500) }); }
  msgs.push({ role: "user", content: msg });
  return { texto: await ia(sis, msgs, { max: 1500 }) };
}

// loja nova por foto da prateleira: lista o que aparece e casa com o cadastro
async function tarefaPrateleira(empresa: string, fotos: { mime?: string; b64?: string }[], ia: (s: string, m: Msg[], o?: { json?: boolean; max?: number }) => Promise<string>) {
  const ok = (fotos || []).filter((f) => /^image\/(jpeg|png|webp)$/.test(String(f.mime)) && typeof f.b64 === "string" && f.b64.length < 1_500_000).slice(0, 6);
  if (!ok.length) throw new ErroIA("Envie de 1 a 6 fotos das prateleiras.", "pedido");
  const { data: prods } = await db.from("produtos").select("id,nome").eq("empresa_id", empresa).eq("ativo", true).order("nome").limit(1500);
  const P = prods || [];
  const partes: Parte[] = [{ type: "text", text: `Cadastro (número|nome):\n${P.map((p, i) => `${i + 1}|${p.nome}`).join("\n")}` }];
  ok.forEach((f) => partes.push({ type: "image", mime: f.mime!, b64: f.b64! }));
  const t = await ia(`Você olha fotos de prateleiras e geladeiras de um mercadinho e lista cada produto DIFERENTE que aparece (marca, sabor, tamanho), com quantas frentes se vê. Para cada um, diga o número do produto no cadastro se for o mesmo produto, ou 0 se não houver. Responda só com JSON: {"itens":[{"nome":"Coca-Cola Lata 350ml","n":12,"frentes":3}]}.`,
    [{ role: "user", content: partes }], { json: true, max: 6000 });
  const r = lerJSON(t), vistos = new Set<string>();
  const itens = (r.itens || []).map((x: { nome?: string; n?: number; frentes?: number }) => {
    const p = P[(+(x.n ?? 0) || 0) - 1];
    return { nome: String(x.nome || "").slice(0, 120), produto_id: p?.id || null, cadastro: p?.nome || null, frentes: Math.max(1, Math.round(+(x.frentes ?? 1) || 1)) };
  }).filter((x: { nome: string; produto_id: string | null }) => { const k = x.produto_id || x.nome.toLowerCase(); if (!x.nome || vistos.has(k)) return false; vistos.add(k); return true; });
  return { itens };
}

// ---------------- servidor ----------------
type Troca = { q: string; r: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "método não aceito" }, 405);
  // deno-lint-ignore no-explicit-any
  let corpo: any;
  try { corpo = await req.json(); } catch { return json({ erro: "pedido inválido" }, 400); }
  const empresa = String(corpo.empresa || ""), acao = String(corpo.acao || "perguntar");
  if (!/^[0-9a-f-]{36}$/.test(empresa) || !["perguntar", "testar", "ncm", "categoria", "fotos", "revisao", "produto_foto", "nota", "atendente", "prateleira"].includes(acao)) return json({ erro: "pedido inválido" }, 400);
  const user = await membro(req, empresa, acao === "testar" ? ["dono"] : ["dono", "gerente"]);
  if (!user) return json({ erro: "sem acesso" }, 403);

  const { data: emp } = await db.from("empresas").select("inteligencia").eq("id", empresa).maybeSingle();
  const intel = (emp?.inteligencia || {}) as Record<string, unknown>;
  const ia = intel.ia as Ia | undefined, cfg = (intel.ia_cfg || {}) as Cfg;
  if (!ia?.ativo) return json({ erro: "Conecte o ChatGPT ou o Claude em Inteligência › IA externa.", codigo: "sem_ia" }, 400);
  const prov = ia.provedor === "openai" ? "openai" : ia.provedor === "anthropic" ? "anthropic" : null;
  if (!prov) return json({ erro: "Por enquanto a IA externa funciona com ChatGPT (OpenAI) ou Claude (Anthropic).", codigo: "provedor" }, 400);
  const { data: chave } = await db.rpc("ia_conexao_chave", { p_empresa: empresa });
  if (!chave) return json({ erro: "Chave da IA não encontrada. Conecte de novo.", codigo: "sem_ia" }, 400);
  const nivel = cfg.nivel === "rapido" ? "rapido" : "melhor";

  try {
    if (acao === "testar") {
      const t0 = Date.now();
      const modelo = await escolherModelo(prov, String(chave), nivel);
      const r = await chamar(prov, String(chave), modelo, "Responda só com a palavra OK.", [{ role: "user", content: "Teste de conexão." }], { max: 300, esforco: false });
      await registrar(empresa, user, "testar", prov, r.modelo, r.tin, r.tout);
      const novo = { ...ia, modelo, ok: true, testado_em: new Date().toISOString() };
      await db.from("empresas").update({ inteligencia: { ...intel, ia: novo } }).eq("id", empresa);
      return json({ ok: true, modelo, ms: Date.now() - t0 });
    }

    // limite do mês (em reais, definido pelo dono); 0 ou vazio = sem limite
    const limite = Math.round(Number(cfg.limite_mes ?? 0) * 100);
    if (limite > 0) {
      const { data: gasto } = await db.rpc("ia_gasto_mes", { p_empresa: empresa });
      if ((gasto || 0) >= limite) return json({ erro: "A IA chegou no limite de gasto deste mês. O dono pode aumentar em Inteligência › IA externa.", codigo: "limite_mes" }, 400);
    }
    const usos = cfg.usos || {};
    if (!["perguntar", "atendente"].includes(acao) && usos.tarefas === false) return json({ erro: "As tarefas de cadastro com IA estão desligadas em Inteligência › IA externa.", codigo: "desligado" }, 400);
    if (["perguntar", "atendente"].includes(acao) && usos.perguntas === false) return json({ erro: "As perguntas com IA estão desligadas em Inteligência › IA externa.", codigo: "desligado" }, 400);

    const modelo = /^[a-z0-9][a-z0-9.\-]{2,79}$/i.test(ia.modelo || "") ? ia.modelo! : PADRAO[prov][nivel];
    let usado = modelo;
    const chamarIA = async (sis: string, m: Msg[], o: { json?: boolean; max?: number } = {}) => {
      const r = await chamar(prov, String(chave), modelo, sis, m, o);
      usado = r.modelo;
      await registrar(empresa, user, acao, prov, r.modelo, r.tin, r.tout);
      return r.texto;
    };

    if (acao === "ncm") return json({ ...(await tarefaNcm(empresa, chamarIA)), modelo: usado });
    if (acao === "categoria") return json({ ...(await tarefaCategoria(empresa, chamarIA)), modelo: usado });
    if (acao === "fotos") return json({ ...(await tarefaFotos(empresa, corpo.fotos, chamarIA)), modelo: usado });
    if (acao === "revisao") return json({ ...(await tarefaRevisao(empresa, +corpo.lote || 0, chamarIA)), modelo: usado });
    if (acao === "produto_foto") return json({ ...(await tarefaProdutoFoto(empresa, corpo.fotos, chamarIA)), modelo: usado });
    if (acao === "nota") return json({ ...(await tarefaNota(empresa, corpo.nota, chamarIA)), modelo: usado });
    if (acao === "atendente") return json({ ...(await tarefaAtendente(empresa, corpo, chamarIA)), modelo: usado });
    if (acao === "prateleira") return json({ ...(await tarefaPrateleira(empresa, corpo.fotos, chamarIA)), modelo: usado });

    // perguntar
    const pergunta = String(corpo.pergunta || "").trim().slice(0, 800);
    if (!pergunta) return json({ erro: "pedido inválido" }, 400);
    const dados = JSON.stringify(corpo.dados ?? {});
    if (dados.length > 400_000) return json({ erro: "dados grandes demais" }, 413);
    const hist = (Array.isArray(corpo.historico) ? corpo.historico : []).slice(-6) as Troca[];
    const msgs: Msg[] = [
      // os dados vêm primeiro e ficam em cache: as próximas perguntas da conversa saem mais baratas
      { role: "user", content: [{ type: "text", text: corpo.modo === "ajuda" ? `MANUAL E DADOS:\n${dados}` : `DADOS (calculados pela inteligência do sistema hoje):\n${dados}`, cache: true }] },
      { role: "assistant", content: "Recebi os dados. Pode perguntar." },
    ];
    for (const t of hist) { if (t?.q && t?.r) msgs.push({ role: "user", content: String(t.q).slice(0, 800) }, { role: "assistant", content: String(t.r).slice(0, 3000) }); }
    msgs.push({ role: "user", content: pergunta });
    const texto = await chamarIA(corpo.modo === "ajuda" ? SISTEMA_AJUDA : SISTEMA, msgs);
    return json({ texto, modelo: usado, provedor: prov });
  } catch (e) {
    if (e instanceof ErroIA) return json({ erro: e.message, codigo: e.codigo }, e.status);
    return json({ erro: "Não foi possível falar com a IA.", codigo: "rede" }, 502);
  }
});

async function registrar(empresa: string, user: string, acao: string, prov: string, modelo: string, tin: number, tout: number) {
  const [pi, po] = preco(prov, modelo);
  const custo = Math.round(((tin * pi + tout * po) / 1e6) * DOLAR * 100);
  await db.from("ia_uso").insert({ empresa_id: empresa, user_id: user, acao, provedor: prov, modelo, tokens_in: tin, tokens_out: tout, custo_centavos: custo });
}
