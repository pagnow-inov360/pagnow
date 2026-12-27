// App do cliente: "Esqueci minha senha". O código de 6 números vai para o e-mail do cadastro e o cliente cria outra senha
// sozinho. Cadastro sem e-mail: o dono ou gerente gera o código no Painel (App do cliente › Nova senha).
// Fica separada da função "cliente" para não mexer no catálogo e nas compras. As contas de CPF, senha e sessão
// têm que ser IGUAIS às de cliente/index.ts: se mudar lá, mude aqui.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { emailOk, enviar, mascaraEmail } from "../_shared/smtp.ts";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (m: string, s = 400) => json({ erro: m }, s);
const uuidOk = (s: unknown) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (t: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
async function pinHash(pin: string, salt: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 120000, hash: "SHA-256" }, k, 256));
}
function cpfValido(c: string) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  for (const n of [9, 10]) {
    let s = 0;
    for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i);
    if (((s * 10) % 11) % 10 !== +c[n]) return false;
  }
  return true;
}
const cpfHash = (cpf: string) => sha256("beep-cpf:" + cpf);
const MAX_TENT = 5, BLOQ_MIN = 15;
const soDig = (s: unknown) => String(s ?? "").replace(/\D/g, "");

async function novaSessao(clienteId: string) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await db.from("sessoes_cliente").insert({ token_hash: await sha256(token), cliente_id: clienteId });
  await db.from("clientes_app").update({ ultimo_acesso: new Date().toISOString() }).eq("id", clienteId);
  return token;
}
async function lojaInfo(id: string) {
  const { data: l } = await db.from("locais").select("id, empresa_id, tipo, ativo").eq("id", id).maybeSingle();
  if (!l || l.tipo !== "loja" || !l.ativo) return null;
  return l;
}

const novoCodigo = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
const codHash = (clienteId: string, codigo: string) => sha256(`beep-nova-senha:${clienteId}:${codigo}`);

// ---------- código por e-mail ----------
const HOST = Deno.env.get("SMTP_TESTE_HOST") ?? "smtp.titan.email", PORTA = Number(Deno.env.get("SMTP_TESTE_PORTA") ?? 465);
const VALE_MIN = 30, POR_DIA = 5, INTERVALO_MS = 60_000, DIA_MS = 24 * 3600_000;
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// a carta leva a marca da empresa da loja, não a do PagNow
function cartaSenha(nome: string, empresa: string, codigo: string) {
  const oi = `Olá, ${nome}!`, a = `Este é o seu código para criar uma nova senha no app da ${empresa}:`, b = `Digite os 6 números no app. O código vale por ${VALE_MIN} minutos e uma vez só.`, z = "Não repasse este código a ninguém. Se não foi você que pediu, ignore este e-mail: sua senha continua a mesma.";
  return {
    assunto: `${codigo} é o seu código para criar uma nova senha`,
    texto: `${oi}\n\n${a}\n\n${codigo}\n\n${b}\n\n${z}\n\n${empresa}`,
    html: `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#16181d"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px"><tr><td align="center" style="background:#0b0c0e;border-radius:16px 16px 0 0;padding:22px;font-size:20px;line-height:26px;font-weight:bold;color:#ffffff">${esc(empresa)}</td></tr><tr><td style="padding:32px;font-size:16px;line-height:24px">${esc(oi)}<br><br>${esc(a)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td align="center" style="background:#f3f4f6;border-radius:12px;padding:20px 20px 20px 28px;font-size:34px;line-height:40px;font-weight:bold;letter-spacing:8px">${codigo}</td></tr></table>${esc(b)}<br><br><span style="font-size:14px;line-height:21px;color:#5b616e">${esc(z)}</span></td></tr></table></td></tr></table></body></html>`,
  };
}

type ClienteSenha = { id: string; nome: string; email: string; senha_email_em: string | null; senha_email_qtd: number; senha_cod_hash: string | null; senha_cod_expira: string | null };
async function enviarCodigo(c: ClienteSenha, empresaId: string): Promise<"ok" | "limite" | "falha"> {
  const antes = c.senha_email_em, passou = antes ? Date.now() - +new Date(antes) : Infinity;
  // acabou de sair um: vale o que já foi, não manda outro
  if (passou < INTERVALO_MS) return "ok";
  const qtd = passou > DIA_MS ? 0 : c.senha_email_qtd;
  if (qtd >= POR_DIA) return "limite";
  const { data: seg, error: es } = await db.rpc("email_segredo");
  const conta = Array.isArray(seg) ? seg[0] : seg;
  if (es || !conta?.senha) { console.error("cliente-senha: e-mail de envio não está ligado", es?.message ?? ""); return "falha"; }
  const { data: emp } = await db.from("empresas").select("nome_exibicao").eq("id", empresaId).maybeSingle();
  const empresa = String(emp?.nome_exibicao ?? "").replace(/\s+/g, " ").trim() || "loja";
  const codigo = novoCodigo(), agora = new Date().toISOString();
  // grava antes de enviar: dois toques não mandam dois e-mails. Solta o bloqueio por senha errada, porque quem erra 5 vezes
  // é justamente quem vem parar aqui; o limite por dia impede usar isso para adivinhar a senha.
  const reserva = db.from("clientes_app").update({ senha_cod_hash: await codHash(c.id, codigo), senha_cod_expira: new Date(Date.now() + VALE_MIN * 60000).toISOString(), senha_email_em: agora, senha_email_qtd: qtd + 1, tentativas: 0, bloqueado_ate: null }).eq("id", c.id);
  const { data: vez, error } = await (antes ? reserva.eq("senha_email_em", antes) : reserva.is("senha_email_em", null)).select("id");
  if (error) { console.error("cliente-senha: reserva", error.message); return "falha"; }
  if (!vez?.length) return "ok";
  try {
    await enviar({ host: HOST, porta: PORTA, usuario: conta.usuario, senha: conta.senha }, { de: empresa, para: c.email, ...cartaSenha(c.nome.trim().split(/\s+/)[0], empresa, codigo) });
    return "ok";
  } catch (e) {
    console.error("cliente-senha: envio", String((e as Error)?.message ?? e));
    // volta o código que valia antes (a loja pode ter gerado um) e deixa tentar de novo; a tentativa conta no limite do dia
    await db.from("clientes_app").update({ senha_cod_hash: c.senha_cod_hash, senha_cod_expira: c.senha_cod_expira, senha_email_em: antes }).eq("id", c.id).eq("senha_email_em", agora);
    return "falha";
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return erro("use POST", 405);
  let b: Record<string, any>;
  try { b = await req.json(); } catch { return erro("JSON inválido"); }
  const acao = b.acao;

  // "Esqueci minha senha": o código vai para o e-mail do cadastro. Sem e-mail (cadastro antigo) ou se o envio falhar,
  // avisa o Painel e a loja gera o código. CPF sem cadastro recebe a mesma resposta de quem não tem e-mail.
  if (acao === "esqueci_senha") {
    if (!uuidOk(b.loja)) return erro("Link da loja inválido");
    const l = await lojaInfo(b.loja);
    if (!l) return erro("Loja não encontrada", 404);
    const cpf = soDig(b.cpf);
    if (!cpfValido(cpf)) return erro("CPF inválido");
    const { data: c, error } = await db.from("clientes_app").select("id, nome, email, senha_email_em, senha_email_qtd, senha_cod_hash, senha_cod_expira").eq("empresa_id", l.empresa_id).eq("cpf_hash", await cpfHash(cpf)).eq("ativo", true).maybeSingle();
    if (error) return erro("Não foi possível enviar o pedido. Tente de novo.", 500);
    if (c && emailOk(c.email)) {
      const r = await enviarCodigo(c, l.empresa_id);
      if (r === "limite") return erro("Você já pediu vários códigos hoje. Use o último que chegou ou fale com a loja.", 429);
      if (r === "ok") return json({ ok: true, envio: "email", email: mascaraEmail(c.email) });
    }
    if (c) {
      const { error: e } = await db.from("clientes_app").update({ senha_pedida_em: new Date().toISOString() }).eq("id", c.id);
      if (e) return erro("Não foi possível enviar o pedido. Tente de novo.", 500);
    }
    return json({ ok: true, envio: "loja" });
  }

  // cria a nova senha com o código do e-mail (30 min) ou o que a loja gerou no Painel (24 h); uso único
  if (acao === "nova_senha") {
    if (!uuidOk(b.loja)) return erro("Link da loja inválido");
    const l = await lojaInfo(b.loja);
    if (!l) return erro("Loja não encontrada", 404);
    const cpf = soDig(b.cpf), codigo = soDig(b.codigo), pin = String(b.pin ?? "");
    if (!cpfValido(cpf)) return erro("CPF inválido");
    if (!/^\d{4}$/.test(pin)) return erro("A senha deve ter 4 números");
    const NAO = "Código incorreto ou vencido. Confira os números ou peça outro.";
    const { data: c } = await db.from("clientes_app").select("id, tentativas, bloqueado_ate, ativo, senha_cod_hash, senha_cod_expira").eq("empresa_id", l.empresa_id).eq("cpf_hash", await cpfHash(cpf)).maybeSingle();
    if (!c || !c.ativo) return erro(NAO, 401);
    if (c.bloqueado_ate && new Date(c.bloqueado_ate) > new Date()) return erro(`Muitas tentativas. Tente de novo em ${Math.ceil((+new Date(c.bloqueado_ate) - Date.now()) / 60000)} min.`, 429);
    const h = await codHash(c.id, codigo);
    const vale = codigo.length === 6 && c.senha_cod_hash === h && c.senha_cod_expira && new Date(c.senha_cod_expira) > new Date();
    if (!vale) {
      const n = (c.bloqueado_ate ? 0 : c.tentativas) + 1;
      await db.from("clientes_app").update(n >= MAX_TENT ? { tentativas: 0, bloqueado_ate: new Date(Date.now() + BLOQ_MIN * 60000).toISOString() } : { tentativas: n, bloqueado_ate: null }).eq("id", c.id);
      return erro(n >= MAX_TENT ? `Muitas tentativas. Tente de novo em ${BLOQ_MIN} min.` : NAO, n >= MAX_TENT ? 429 : 401);
    }
    const salt = crypto.randomUUID();
    // o hash no filtro garante uso único mesmo com dois envios ao mesmo tempo
    const { data: ok } = await db.from("clientes_app").update({ pin_hash: await pinHash(pin, salt), pin_salt: salt, tentativas: 0, bloqueado_ate: null, senha_pedida_em: null, senha_cod_hash: null, senha_cod_expira: null, senha_email_qtd: 0 }).eq("id", c.id).eq("senha_cod_hash", h).select("id");
    if (!ok?.length) return erro(NAO, 401);
    // sai de todos os celulares onde a senha antiga estava aberta
    await db.from("sessoes_cliente").delete().eq("cliente_id", c.id);
    return json({ token: await novaSessao(c.id) });
  }

  // daqui para baixo: só com login de dono ou gerente no Painel
  // código para o cliente do app criar uma nova senha (6 números, 24 h, uso único); o banco guarda só o hash
  if (acao === "cliente_nova_senha") {
    const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u } = tok ? await db.auth.getUser(tok) : { data: { user: null } };
    if (!u?.user) return erro("Entre no painel de gestão de novo", 401);
    // lê com o login de quem pediu: as regras do banco garantem que é cliente de uma loja que ele acessa
    const meu = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${tok}` } } });
    const { data: c } = await meu.from("clientes_app").select("id, ativo").eq("id", String(b.cliente_id ?? "")).maybeSingle();
    if (!c) return erro("Cliente não encontrado", 404);
    if (!c.ativo) return erro("Cliente desativado. Reative antes de gerar o código.");
    const codigo = novoCodigo();
    const expira_em = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const { error } = await db.from("clientes_app").update({ senha_cod_hash: await codHash(c.id, codigo), senha_cod_expira: expira_em, senha_pedida_em: null, tentativas: 0, bloqueado_ate: null }).eq("id", c.id);
    if (error) return erro("Não foi possível gerar o código", 500);
    return json({ codigo, expira_em });
  }

  return erro("Ação desconhecida");
});
