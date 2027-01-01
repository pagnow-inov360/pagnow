// "Esqueci minha senha" do Painel: envia o link com a marca PagNow, pela conta da função "email" (suporte@inov360.com.br).
// Sem login (quem pede esqueceu a senha). A resposta é a mesma para e-mail sem acesso, pedido repetido e limite do dia,
// para não revelar quem tem cadastro. Se o envio falhar, responde erro e o Painel pede o e-mail padrão do Supabase.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { emailOk, enviar, ErroSmtp } from "../_shared/smtp.ts";
import { cartaPainelSenha } from "./carta.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const HOST = Deno.env.get("SMTP_TESTE_HOST") ?? "smtp.titan.email", PORTA = Number(Deno.env.get("SMTP_TESTE_PORTA") ?? 465);
const CORS = { "Access-Control-Allow-Origin": "https://app.pagnow.com.br", "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ erro: "método" }, 405);
  const b = await req.json().catch(() => ({}));
  const email = String(b?.email ?? "").trim().toLowerCase();
  if (!emailOk(email)) return json({ erro: "E-mail inválido" }, 400);
  let vez: string | null = null;
  try {
    const { data: seg, error: es } = await db.rpc("email_segredo");
    const conta = Array.isArray(seg) ? seg[0] : seg;
    if (es || !conta?.senha) throw new Error("e-mail de envio não está ligado " + (es?.message ?? ""));
    const r = await db.rpc("painel_senha_reservar", { p_email: email });
    if (r.error) throw new Error(r.error.message);
    vez = r.data as string | null;
    if (!vez) return json({ ok: true });
    const { data: l, error: el } = await db.auth.admin.generateLink({ type: "recovery", email });
    const codigo = l?.properties?.hashed_token;
    if (el || !codigo) throw new Error("link " + (el?.message ?? "vazio"));
    await enviar({ host: HOST, porta: PORTA, usuario: conta.usuario, senha: conta.senha }, { de: "PagNow", para: email, ...cartaPainelSenha(email, codigo) });
    return json({ ok: true });
  } catch (e) {
    console.error("painel-senha", String((e as Error)?.message ?? e), e instanceof ErroSmtp ? `${e.codigo} ${e.detalhe}` : "");
    // deixa tentar de novo sem esperar o minuto; a tentativa conta no limite do dia
    if (vez) await db.from("painel_senha_pedidos").update({ em: null }).eq("user_id", vez);
    return json({ erro: "envio" }, 502);
  }
});
