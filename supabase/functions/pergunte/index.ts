// Pergunte com IA (opcional, por empresa). Só funciona se o dono conectou a própria conta de IA em
// Configurações › Conexão com IA. A chave fica no cofre do banco e só esta função lê (rpc ia_conexao_chave).
// O Painel manda a pergunta, as últimas trocas da conversa e um resumo dos números da empresa já calculados
// pela inteligência (vendas por dia, metas, margem, produtos com preço/custo/ritmo/estoque, faltas, compras,
// ocorrências, contas). A IA responde só com base nesses dados. Nada é gravado aqui.
import { createClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const MODELO_PADRAO = "claude-opus-5-5";
// modelos que aceitam o "plano B" automático do servidor quando o primeiro recusa
const COM_FALLBACK = new Set(["claude-opus-5-5", "claude-opus-5", "claude-fable-5-2", "claude-fable-5-1", "claude-sonnet-5-5"]);

const SISTEMA = `Você é o cérebro de gestão de uma rede de mercadinhos de autoatendimento no Brasil. Fala com o dono do negócio, que não é técnico, em português do Brasil.

Como responder:
- Use só os números do bloco DADOS. Faça as contas e os cruzamentos que a pergunta pedir (por loja, por produto, por período, margem, giro, cobertura de estoque, perda por falta, comparação entre lojas e períodos).
- Se os dados não bastam para responder, diga exatamente o que falta e responda o que for possível. Nunca invente número.
- Comece pela resposta direta, em uma ou duas frases. Depois, no máximo 6 tópicos curtos com os números que sustentam a resposta e, quando fizer sentido, o que fazer a seguir.
- Em recomendações (levar, repor, comprar, faltas), conte por PRODUTO e dê a quantidade de cada um no detalhe (ex.: "3 produtos: Coca-Cola 10 un, Batom Garoto 20 un, Fini 5 un"). Nunca some unidades de produtos diferentes ("35 itens").
- Valores em reais no formato R$ 1.234,56. Datas no formato dd/mm.
- Texto simples, sem tabelas e sem títulos. Tópicos começam com "- ".
- Lojas marcadas com dados_ate antigos ainda vendem pelo sistema antigo: avise quando isso afetar a resposta.
- Respostas curtas: o dono lê no celular ou ouve em voz alta.`;

async function podeUsar(req: Request, empresa: string) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!tok) return false;
  const { data: u } = await db.auth.getUser(tok);
  if (!u?.user) return false;
  const { data: m } = await db.from("membros").select("empresa_id").eq("user_id", u.user.id).eq("empresa_id", empresa).eq("ativo", true).in("papel", ["dono", "gerente"]).limit(1);
  return !!m?.length;
}

type Troca = { q: string; r: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "método não aceito" }, 405);
  let corpo: { empresa?: string; pergunta?: string; historico?: Troca[]; dados?: unknown };
  try { corpo = await req.json(); } catch { return json({ erro: "pedido inválido" }, 400); }
  const empresa = String(corpo.empresa || ""), pergunta = String(corpo.pergunta || "").trim().slice(0, 800);
  if (!/^[0-9a-f-]{36}$/.test(empresa) || !pergunta) return json({ erro: "pedido inválido" }, 400);
  if (!(await podeUsar(req, empresa))) return json({ erro: "sem acesso" }, 403);

  const dados = JSON.stringify(corpo.dados ?? {});
  if (dados.length > 400_000) return json({ erro: "dados grandes demais" }, 413);

  const { data: emp } = await db.from("empresas").select("inteligencia").eq("id", empresa).maybeSingle();
  const ia = (emp?.inteligencia as Record<string, unknown> | null)?.ia as { ativo?: boolean; provedor?: string; modelo?: string } | undefined;
  if (!ia?.ativo) return json({ erro: "IA não conectada", codigo: "sem_ia" }, 400);
  if (ia.provedor !== "anthropic") return json({ erro: "Por enquanto o Pergunte com IA funciona com a conta da Anthropic (Claude).", codigo: "provedor" }, 400);
  const { data: chave } = await db.rpc("ia_conexao_chave", { p_empresa: empresa });
  if (!chave) return json({ erro: "chave da IA não encontrada", codigo: "sem_ia" }, 400);

  const mod = (ia.modelo || "").trim();
  // ignora lixo no campo (ex.: e-mail preenchido pelo navegador)
  const modelo = /^[a-z0-9][a-z0-9.\-]{2,79}$/i.test(mod) ? mod : MODELO_PADRAO;
  const hist = (Array.isArray(corpo.historico) ? corpo.historico : []).slice(-6);
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    // os dados vêm primeiro e ficam guardados em cache: as próximas perguntas da conversa saem mais baratas
    { role: "user", content: [{ type: "text", text: `DADOS (calculados pela inteligência do sistema hoje):\n${dados}`, cache_control: { type: "ephemeral" } }] },
    { role: "assistant", content: "Recebi os dados. Pode perguntar." },
  ];
  for (const t of hist) {
    if (!t?.q || !t?.r) continue;
    messages.push({ role: "user", content: String(t.q).slice(0, 800) }, { role: "assistant", content: String(t.r).slice(0, 3000) });
  }
  messages.push({ role: "user", content: pergunta });

  const client = new Anthropic({ apiKey: String(chave) });
  try {
    const params: Anthropic.Beta.MessageCreateParamsNonStreaming = {
      model: modelo,
      max_tokens: 16000,
      system: SISTEMA,
      messages,
      output_config: { effort: "medium" },
    } as Anthropic.Beta.MessageCreateParamsNonStreaming;
    if (COM_FALLBACK.has(modelo)) Object.assign(params, { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
    const r = await client.beta.messages.create(params);
    if (r.stop_reason === "refusal") return json({ erro: "A IA não respondeu esta pergunta.", codigo: "recusa" }, 200);
    const texto = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
    return json({ texto, modelo: r.model, uso: r.usage });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ erro: "A chave da IA foi recusada. Confira em Configurações › Conexão com IA.", codigo: "chave" }, 400);
    if (e instanceof Anthropic.RateLimitError) return json({ erro: "A IA está ocupada. Tente de novo em instantes.", codigo: "limite" }, 429);
    if (e instanceof Anthropic.BadRequestError) return json({ erro: "A IA não aceitou o pedido: " + e.message, codigo: "pedido" }, 400);
    if (e instanceof Anthropic.APIError) return json({ erro: `Erro da IA (${e.status}).`, codigo: "ia" }, 502);
    return json({ erro: "Não foi possível falar com a IA.", codigo: "rede" }, 502);
  }
});
