// Recuperar o acesso ao Painel pelo suporte: só a equipe PagNow (kit_admins com o código do celular), em /pagnow/ > Suporte.
// As regras (quem pode, três motivos, 24 h entre celular e senha) estão no banco, em equipe_acesso_reservar. Aqui a troca é feita:
// celular: apaga o código antigo. email: troca o e-mail do login, se for o caso, e manda o link da nova senha para ele.
// senha: devolve o link para a equipe enviar no WhatsApp já cadastrado. Nenhuma senha é criada nem vista por aqui.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { emailOk, enviar } from "../_shared/smtp.ts";
import { linkSenha } from "../painel-senha/carta.ts";
import { cartaAcesso, cartaAviso } from "./cartas.ts";

const URL_ = Deno.env.get("SUPABASE_URL")!, ORIGEM = "https://app.pagnow.com.br";
const db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = (req: Request) => {
  const o = req.headers.get("origin") ?? "";
  return { "Access-Control-Allow-Origin": /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) ? o : ORIGEM, "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
};

// mesmo link do "Esqueci minha senha" (painel-senha): o código fica depois do #, então a prévia do WhatsApp não gasta o link
async function gerarLink(email: string) {
  const { data, error } = await db.auth.admin.generateLink({ type: "recovery", email });
  if (error || !data?.properties?.hashed_token) throw new Error("link: " + (error?.message ?? "sem código"));
  return linkSenha(data.properties.hashed_token);
}
async function carteiro() {
  const { data } = await db.rpc("email_segredo");
  const c = Array.isArray(data) ? data[0] : data;
  return async (para: string, carta: { assunto: string; texto: string; html: string }) => {
    if (!c?.senha || !emailOk(para)) return false;
    try { await enviar({ host: "smtp.titan.email", porta: 465, usuario: c.usuario, senha: c.senha }, { de: "PagNow", para, ...carta }); return true; }
    catch (e) { console.error("acesso: e-mail", String((e as Error)?.message ?? e)); return false; }
  };
}

Deno.serve(async (req) => {
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors(req), "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST") return json({ erro: "método" }, 405);
  let reserva = "";
  try {
    const b = await req.json().catch(() => ({}));
    const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    // confere o login de verdade (não só o token) antes de qualquer coisa
    const { data: u } = tok ? await db.auth.getUser(tok) : { data: { user: null } };
    if (!u?.user) return json({ erro: "Entre de novo" }, 401);
    if (b.acao !== "liberar") return json({ erro: "ação desconhecida" }, 400);
    const meu = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${tok}` } } });
    const { data: r, error } = await meu.rpc("equipe_acesso_reservar", { p_chamado: b.chamado, p_empresa: b.empresa ?? null, p_user: b.user, p_tipo: b.tipo, p_prova: b.prova, p_email_novo: b.email_novo ?? null });
    if (error) return json({ erro: error.message }, error.code === "42501" ? 403 : 400);
    reserva = r.id;
    const email: string = r.email_novo ?? r.email;

    if (r.email_novo) {
      const { error: e } = await db.auth.admin.updateUserById(b.user, { email: r.email_novo, email_confirm: true });
      if (e) throw new Error("trocar e-mail: " + e.message);
    }
    const { error: fim } = await db.rpc("acesso_concluir", { p_id: r.id, p_ok: true });
    if (fim) throw new Error("concluir: " + fim.message);
    reserva = "";

    // daqui em diante a troca já valeu: falha no link ou no e-mail vira orientação, não erro
    let link: string | null = null;
    if (b.tipo !== "celular") try { link = await gerarLink(email); } catch (e) { console.error("acesso:", (e as Error).message); }
    const mandar = await carteiro();
    const alertar = [...new Set<string>([...(r.email_novo ? [r.email] : []), ...r.donos])];
    const [saiu, ...avisos] = await Promise.all([mandar(email, cartaAcesso(b.tipo, r.empresa, b.tipo === "email" ? link : null)), ...alertar.map((para) => mandar(para, cartaAviso(b.tipo, r.empresa, r.email)))]);
    let enviado = saiu;
    if (!saiu && b.tipo === "email") { // nosso envio fora do ar: vai o e-mail do Supabase, como no "Esqueci minha senha"
      const { error: e } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${ORIGEM}/gestao/` });
      if (e) console.error("acesso: e-mail reserva", e.message); else { enviado = true; link ??= "enviado"; }
    }
    return json({ ok: true, tipo: b.tipo, email, telefone: r.telefone, enviado, link: b.tipo === "senha" ? link : null, sem_link: b.tipo !== "celular" && !link, sem_aviso: avisos.filter((x) => !x).length ? alertar.filter((_, i) => !avisos[i]) : [] });
  } catch (e) {
    console.error("acesso", String((e as Error)?.message ?? e));
    if (reserva) await db.rpc("acesso_concluir", { p_id: reserva, p_ok: false });
    return json({ erro: "Não deu certo agora. Confira o login na lista e tente de novo em instantes." }, 500);
  }
});
