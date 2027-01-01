// E-mail da equipe PagNow, sai de suporte@inov360.com.br (Microsoft). Só kit_admins com o código do celular (aal2).
// ver: qual conta está ligada. guardar: confere a chave na Microsoft e guarda no Vault. testar: manda um e-mail para quem pediu. contrato_codigo: envia o código do contrato.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { ehMs, emailOk, enviar, ErroSmtp, guardarMs } from "../_shared/smtp.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const HOST = Deno.env.get("SMTP_TESTE_HOST") ?? "smtp.titan.email", PORTA = Number(Deno.env.get("SMTP_TESTE_PORTA") ?? 465);
const ORIGEM = "https://app.pagnow.com.br";
const cors = (req: Request) => {
  const o = req.headers.get("origin") ?? "";
  return { "Access-Control-Allow-Origin": /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) ? o : ORIGEM, "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
};
class Recusa extends Error { constructor(m: string, public s = 400) { super(m); } }
const falha = (m: string, s = 400): never => { throw new Recusa(m, s); };
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const aal2 = (t: string) => { try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal === "aal2"; } catch { return false; } };

async function conta() {
  const { data, error } = await db.rpc("email_segredo");
  if (error) throw new Error(error.message);
  const l = Array.isArray(data) ? data[0] : data;
  return { usuario: String(l?.usuario ?? ""), senha: String(l?.senha ?? "") };
}
async function smtp(c: { usuario: string; senha: string }, carta?: Parameters<typeof enviar>[1]) {
  try { await enviar({ host: HOST, porta: PORTA, ...c }, carta); }
  catch (e) {
    const x = e instanceof ErroSmtp ? e : null;
    console.error("smtp", x ? `${x.message} ${x.codigo} ${x.detalhe}` : String((e as Error)?.message ?? e));
    if (x?.message === "login") falha("A Microsoft não aceitou a chave. Copie de novo a coluna Valor (não a ID do segredo) e confira se ela não venceu.");
    if (x?.message === "permissão") falha("A chave está certa, mas a Microsoft ainda não liberou o envio. Depois de uma mudança isso pode levar até 2 horas. Tente de novo mais tarde.", 409);
    if (x?.message === "destinatário") falha("O endereço do cliente foi recusado. Confira o e-mail dele no contrato.");
    falha("O servidor de e-mail não respondeu. Tente de novo em instantes.", 502);
  }
}

const cartaTeste = () => ({
  assunto: "PagNow: o envio de e-mail está funcionando",
  texto: "Este é um teste pedido em PagNow › Cobrança e preço. Os e-mails do PagNow estão saindo deste endereço.\n\nPagNow · INOV 360",
  html: `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#16181d"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px"><tr><td align="center" style="background:#0b0c0e;border-radius:16px 16px 0 0;padding:22px;font-size:22px;font-weight:bold;color:#ffffff">Pag<span style="color:#ffd60a">Now</span></td></tr><tr><td style="padding:32px;font-size:16px;line-height:24px"><b>O envio de e-mail está funcionando.</b><br><br>Este é um teste pedido em PagNow › Cobrança e preço. Os e-mails do PagNow estão saindo deste endereço.</td></tr></table><p style="margin:20px 0 0;font-size:13px;color:#5b616e">PagNow · INOV 360</p></td></tr></table></body></html>`,
});

function cartaCodigo(nome: string, cliente: string, codigo: string) {
  const oi = `Olá, ${nome}!`, a = `Este é o código para assinar o contrato do PagNow de ${cliente}:`, b = "Digite os 6 números na página do contrato. O link vai separado, pelo WhatsApp.", z = "Não repasse este código. Se você não esperava este e-mail, pode ignorar.";
  return {
    assunto: "Seu código para assinar o contrato do PagNow",
    texto: `${oi}\n\n${a}\n\n${codigo}\n\n${b}\n\n${z}\n\nPagNow · INOV 360`,
    html: `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#16181d"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px"><tr><td align="center" style="background:#0b0c0e;border-radius:16px 16px 0 0;padding:22px;font-size:22px;font-weight:bold;color:#ffffff">Pag<span style="color:#ffd60a">Now</span></td></tr><tr><td style="padding:32px;font-size:16px;line-height:24px">${esc(oi)}<br><br>${esc(a)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td align="center" style="background:#f3f4f6;border-radius:12px;padding:20px;font-size:34px;line-height:40px;font-weight:bold;letter-spacing:8px">${codigo}</td></tr></table>${esc(b)}<br><br><span style="font-size:14px;line-height:21px;color:#5b616e">${esc(z)}</span></td></tr></table><p style="margin:20px 0 0;font-size:13px;color:#5b616e">PagNow · INOV 360</p></td></tr></table></body></html>`,
  };
}

Deno.serve(async (req) => {
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors(req), "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST") return json({ erro: "método" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u } = tok ? await db.auth.getUser(tok) : { data: { user: null } };
    const uid = u?.user?.id ?? falha("Entre de novo", 401);
    const { data: k } = await db.from("kit_admins").select("user_id").eq("user_id", uid).maybeSingle();
    if (!k) falha("Só a equipe PagNow", 403);
    if (!aal2(tok)) falha("Por segurança, saia e entre de novo com o código do celular.", 403);

    const { data: cfg, error: ec } = await db.from("email_config").select("usuario, locatario, aplicativo, chave_vence").eq("id", true).single();
    if (ec) throw new Error(ec.message);
    if (b.acao === "ver") { const c = await conta(); return json({ usuario: c.usuario, ligado: ehMs(c.senha), vence: cfg.chave_vence }); }
    if (b.acao === "testar") {
      const c = await conta(), para = u!.user!.email;
      if (!ehMs(c.senha)) falha("Falta a chave da Microsoft.", 409);
      if (!emailOk(para)) falha("Seu login não tem um e-mail válido.");
      await smtp(c, { de: "PagNow", para: para!, ...cartaTeste() });
      return json({ ok: true, para });
    }
    if (b.acao === "guardar") {
      const chave = String(b.chave ?? "").trim(), vence = String(b.vence ?? "");
      if (!cfg.locatario || !cfg.aplicativo) falha("Falta cadastrar o aplicativo da Microsoft no banco.", 409);
      if (chave.length < 20 || chave.length > 200 || /\s/.test(chave)) falha("Cole a chave da Microsoft inteira, sem espaços.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(vence) || !(Date.parse(vence) > Date.now())) falha("Informe até quando a chave vale. A data aparece ao lado dela na Microsoft.");
      const senha = guardarMs({ locatario: cfg.locatario, aplicativo: cfg.aplicativo, chave });
      await smtp({ usuario: cfg.usuario, senha });
      const { error } = await db.rpc("email_guardar", { p_usuario: cfg.usuario, p_senha: senha, p_quem: uid });
      if (error) throw new Error(error.message);
      const { error: ev } = await db.from("email_config").update({ chave_vence: vence }).eq("id", true);
      if (ev) throw new Error(ev.message);
      return json({ ok: true, usuario: cfg.usuario, ligado: true });
    }
    if (b.acao === "contrato_codigo") {
      if (!/^[0-9a-f-]{36}$/i.test(String(b.id))) falha("Contrato inválido");
      const { data: c } = await db.from("contratos").select("id, codigo, cliente_nome, dados, aceite_em, cancelado_em, expira_em, tentativas, codigo_enviado_em").eq("id", b.id).maybeSingle();
      if (!c) falha("Contrato não encontrado", 404);
      if (c!.aceite_em || c!.cancelado_em || new Date(c!.expira_em) < new Date() || c!.tentativas >= 5) falha("Este contrato não está aberto para assinar. Gere um novo código.", 409);
      const para = String(c!.dados?.cliente_email ?? "").trim();
      if (!emailOk(para)) falha("O e-mail do cliente no contrato é inválido.");
      const de = await conta();
      if (!de.senha) falha("Falta ligar o e-mail de envio em Cobrança e preço.", 409);
      // reserva antes de enviar: dois toques não mandam dois e-mails
      const agora = new Date().toISOString(), antes = c!.codigo_enviado_em as string | null;
      const reserva = db.from("contratos").update({ codigo_enviado_em: agora }).eq("id", c!.id).eq("codigo", c!.codigo);
      const { data: vez, error: ev } = antes && Date.now() - new Date(antes).getTime() < 20_000 ? { data: null, error: null }
        : await (antes ? reserva.eq("codigo_enviado_em", antes) : reserva.is("codigo_enviado_em", null)).select("id").maybeSingle();
      if (ev) throw new Error(ev.message);
      if (!vez) falha("O código acabou de ser enviado. Aguarde alguns segundos.", 409);
      try { await smtp(de, { de: "PagNow", para, ...cartaCodigo(String(c!.dados?.cliente_rep ?? "").trim().split(/\s+/)[0] || "tudo bem", c!.cliente_nome, c!.codigo) }); }
      catch (e) { await db.from("contratos").update({ codigo_enviado_em: antes }).eq("id", c!.id).eq("codigo_enviado_em", agora); throw e; }
      return json({ ok: true, para, de: de.usuario, em: agora });
    }
    return json({ erro: "ação desconhecida" }, 400);
  } catch (e) {
    if (e instanceof Recusa) return json({ erro: e.message }, e.s);
    console.error("email", String((e as Error)?.message ?? e));
    return json({ erro: "Algo falhou do nosso lado. Tente de novo em instantes." }, 500);
  }
});
