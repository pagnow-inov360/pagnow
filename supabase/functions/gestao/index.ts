// Painel de gestão: aceitar convite de uso único e criar o login do dono/gerente.
// O código do convite só existe como hash no banco. Senha mínima de 8 caracteres.
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (m: string, s = 400) => json({ erro: m }, s);
async function sha256(t: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const normCodigo = (c: unknown) => String(c ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
// formato real da imagem pelos primeiros bytes (muitos sites informam o tipo errado)
function tipoPeloConteudo(b: Uint8Array): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return erro("use POST", 405);
  let b: Record<string, any>;
  try { b = await req.json(); } catch { return erro("JSON inválido"); }

  if (b.acao === "aceitar_convite") {
    const codigo = normCodigo(b.codigo);
    const email = String(b.email ?? "").trim().toLowerCase();
    const senha = String(b.senha ?? "");
    if (codigo.length !== 8) return erro("Código do convite inválido");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return erro("E-mail inválido");
    if (senha.length < 8) return erro("A senha precisa ter pelo menos 8 caracteres");
    const { data: c } = await db.from("convites").select("*").eq("codigo_hash", await sha256(codigo)).maybeSingle();
    if (!c || c.usado_em || new Date(c.expira_em) < new Date() || c.tentativas >= 10) return erro("Convite inválido, vencido ou já usado", 403);
    // reserva o convite antes de criar o login (evita uso duplo em paralelo)
    const { data: reservou } = await db.from("convites").update({ usado_em: new Date().toISOString() }).eq("id", c.id).is("usado_em", null).select("id");
    if (!reservou?.length) return erro("Convite já usado", 409);
    const { data: criado, error } = await db.auth.admin.createUser({ email, password: senha, email_confirm: true });
    if (error || !criado?.user) {
      await db.from("convites").update({ usado_em: null, tentativas: c.tentativas + 1 }).eq("id", c.id);
      const jaExiste = /already|registered|exists/i.test(error?.message ?? "");
      return erro(jaExiste ? "Este e-mail já tem login. Use outro e-mail ou peça um novo convite." : "Não foi possível criar o login", jaExiste ? 409 : 500);
    }
    const uid = criado.user.id;
    const { error: e2 } = await db.from("membros").insert({ empresa_id: c.empresa_id, user_id: uid, papel: c.papel, ativo: true });
    if (e2) { await db.auth.admin.deleteUser(uid); await db.from("convites").update({ usado_em: null }).eq("id", c.id); return erro("Não foi possível liberar o acesso", 500); }
    await db.from("convites").update({ usado_por: uid }).eq("id", c.id);
    return json({ ok: true });
  }

  // daqui para baixo: só com login de dono ou gerente
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = tok ? await db.auth.getUser(tok) : { data: { user: null } };
  if (!u?.user) return erro("Entre no painel de gestão de novo", 401);
  const { data: m } = await db.from("membros").select("empresa_id, papel").eq("user_id", u.user.id).eq("ativo", true).in("papel", ["dono", "gerente"]).limit(1);
  const emp = m?.[0]?.empresa_id;
  if (!emp) return erro("Sem permissão", 403);

  // importa a foto principal de um produto a partir de uma imagem pública (https)
  if (b.acao === "importar_foto") {
    const { data: p } = await db.from("produtos").select("id").eq("id", b.produto_id).eq("empresa_id", emp).maybeSingle();
    if (!p) return erro("Produto não encontrado", 404);
    let url: URL;
    try { url = new URL(String(b.url)); } catch { return erro("Endereço da imagem inválido"); }
    const h = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || /^(localhost|.*\.local|.*\.internal)$/.test(h) || /^[\d.]+$/.test(h) || h.includes(":") || h.endsWith(".supabase.co")) return erro("Use um endereço https público da imagem");
    let r: Response;
    try { r = await fetch(url, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 BeepGestao" }, signal: AbortSignal.timeout(15000) }); } catch { return erro("Não consegui baixar a imagem"); }
    if (new URL(r.url).protocol !== "https:") return erro("A imagem redirecionou para um endereço inseguro");
    if (!r.ok) return erro("O site da imagem não liberou o download");
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length < 2000 || buf.length > 3_000_000) return erro("Imagem pequena demais ou maior que 3 MB");
    const tipo = tipoPeloConteudo(buf);
    if (!tipo) return erro("O endereço não é uma imagem JPG, PNG ou WebP");
    const ext = tipo === "image/png" ? "png" : tipo === "image/webp" ? "webp" : "jpg";
    const path = `${emp}/${p.id}/principal.${ext}`;
    const { error: e1 } = await db.storage.from("produtos").upload(path, buf, { contentType: tipo, upsert: true });
    if (e1) return erro("Não foi possível salvar a imagem", 500);
    await db.from("produto_fotos").delete().eq("produto_id", p.id).eq("principal", true);
    const { error: e2 } = await db.from("produto_fotos").insert({ empresa_id: emp, produto_id: p.id, path, principal: true, ordem: 0 });
    if (e2) return erro("Não foi possível registrar a foto", 500);
    return json({ ok: true, path, bytes: buf.length });
  }

  // código de ativação de um caixa novo (uso único, 72 horas); só o código sai daqui, o banco guarda o hash
  if (b.acao === "gerar_ativacao") {
    const ALF = "ACDEFHJKMNPRTUVWXY34679";
    const rnd = crypto.getRandomValues(new Uint32Array(8));
    const codigo = [...rnd].map((n) => ALF[n % ALF.length]).join("");
    const { error } = await db.from("dispositivo_ativacoes").insert({ empresa_id: emp, codigo_hash: await sha256(codigo), expira_em: new Date(Date.now() + 72 * 3600 * 1000).toISOString() });
    if (error) return erro("Não foi possível gerar o código", 500);
    return json({ codigo: codigo.slice(0, 4) + "-" + codigo.slice(4), expira_em: new Date(Date.now() + 72 * 3600 * 1000).toISOString() });
  }

  // código para o cliente do app criar uma nova senha (6 números, 24 h, uso único); o banco guarda só o hash
  if (b.acao === "cliente_nova_senha") {
    // lê com o login de quem pediu: as regras do banco garantem que é cliente de uma loja que ele acessa
    const meu = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${tok}` } } });
    const { data: c } = await meu.from("clientes_app").select("id, ativo").eq("id", String(b.cliente_id ?? "")).maybeSingle();
    if (!c) return erro("Cliente não encontrado", 404);
    if (!c.ativo) return erro("Cliente desativado. Reative antes de gerar o código.");
    const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    const expira_em = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const { error } = await db.from("clientes_app").update({ senha_cod_hash: await sha256(`beep-nova-senha:${c.id}:${codigo}`), senha_cod_expira: expira_em, senha_pedida_em: null, tentativas: 0, bloqueado_ate: null }).eq("id", c.id);
    if (error) return erro("Não foi possível gerar o código", 500);
    return json({ codigo, expira_em });
  }

  return erro("Ação desconhecida");
});
