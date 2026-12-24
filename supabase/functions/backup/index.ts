// Backup dos dados do cliente (Painel › Configurações › Backup).
// - "estado": como está o backup da empresa (Drive conectado? último envio?).
// - "baixar": devolve um .json.gz com todos os dados da empresa (só o dono).
// - "drive_conectar": devolve o endereço do Google para o dono autorizar a pasta no Drive dele.
//   O Google volta para esta mesma função (GET ?code=…&state=…), que guarda o acesso no cofre e cria a pasta.
// - "drive_enviar": manda uma cópia agora. "drive_desconectar": apaga o acesso guardado.
// - "noturno": chamado pelo banco de madrugada (chave interna); envia as empresas que ainda não receberam hoje.
// Permissão pedida ao Google: drive.file (o PagNow só vê os arquivos que ele mesmo criou) e o e-mail da conta.
// verify_jwt = false (o Google volta por GET sem login; a função confere o login ou a chave interna).
import { createClient } from "jsr:@supabase/supabase-js@2";

const SB = Deno.env.get("SUPABASE_URL")!;
const db = createClient(SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const PAINEL = "https://app.pagnow.com.br/gestao/";
const VOLTA = "https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/backup";
const ESCOPO = "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email";
const GUARDAR = 30; // cópias mantidas na pasta do cliente
const POR_CHAMADA = 4; // empresas por chamada noturna (o banco chama de novo a cada 15 min)
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Expose-Headers": "content-disposition" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (m: string, s = 400) => json({ erro: m }, s);

function igual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const b64url = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function chaveInterna() { const { data } = await db.rpc("fiscal_chave_interna"); return String(data || ""); }
async function assinar(txt: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(await chaveInterna()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(txt))));
}
async function googleCfg() {
  let id = Deno.env.get("GOOGLE_CLIENT_ID") || "", segredo = Deno.env.get("GOOGLE_CLIENT_SECRET") || "";
  if (!id) id = String((await db.rpc("drive_segredo", { p_nome: "google_client_id" })).data || "");
  if (!segredo) segredo = String((await db.rpc("drive_segredo", { p_nome: "google_client_secret" })).data || "");
  return id && segredo ? { id, segredo } : null;
}
const hoje = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
const nomeArq = (nome: string) => `pagnow-backup-${(nome || "empresa").normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase()}-${hoje()}.json.gz`;

// ---------- dados ----------
async function gerarCopia(empresa: string) {
  // tabela por tabela, em páginas de 5.000 linhas (cada chamada ao banco fica curta)
  const ler = async (tabela: string) => {
    const linhas: unknown[] = [];
    for (let pg = 0; ; pg++) {
      const { data, error } = await db.rpc("backup_exportar_tabela", { p_empresa: empresa, p_tabela: tabela, p_pagina: pg });
      if (error) throw new Error(`Não foi possível ler ${tabela}: ${error.message}`);
      const parte = (data || []) as unknown[];
      for (const l of parte) linhas.push(l);
      if (parte.length < 5000) return linhas;
    }
  };
  const empLinhas = await ler("empresas");
  if (!empLinhas.length) throw new Error("Empresa não encontrada");
  const { data: lista, error } = await db.rpc("backup_tabelas");
  if (error) throw new Error("Não foi possível listar as tabelas: " + error.message);
  const dados: Record<string, unknown[]> = { empresas: empLinhas };
  const fila = [...((lista || []) as string[])];
  await Promise.all(Array.from({ length: 6 }, async () => { for (let t = fila.shift(); t; t = fila.shift()) dados[t] = await ler(t); }));
  const emp = empLinhas[0] as Record<string, string>;
  const ordenado = Object.fromEntries(Object.keys(dados).sort().map((k) => [k, dados[k]]));
  const tabelas = Object.fromEntries(Object.entries(ordenado).map(([k, v]) => [k, v.length]));
  const corpo = JSON.stringify({ formato: "pagnow-backup", versao: 1, gerado_em: new Date().toISOString(), empresa: { id: empresa, nome: emp.nome_exibicao || emp.razao_social || "", cnpj: emp.cnpj || "" }, linhas_por_tabela: tabelas, dados: ordenado });
  const gz = new Uint8Array(await new Response(new Blob([corpo]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  return { gz, nome: nomeArq(emp.nome_exibicao || emp.razao_social), empresaNome: emp.nome_exibicao || emp.razao_social || "Empresa" };
}

// ---------- Google ----------
async function acessoDrive(empresa: string) {
  const cfg = await googleCfg();
  if (!cfg) throw new Error("Conexão com o Google Drive ainda não liberada na plataforma");
  const refresh = String((await db.rpc("drive_segredo", { p_nome: "drive_" + empresa })).data || "");
  if (!refresh) throw new Error("Google Drive não conectado");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: cfg.id, client_secret: cfg.segredo, refresh_token: refresh, grant_type: "refresh_token" }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === "invalid_grant") { await db.from("drive_backup").update({ ativo: false }).eq("empresa_id", empresa); throw new Error("O acesso ao Google Drive foi retirado. Conecte de novo."); }
    throw new Error("Google recusou o acesso (" + (j.error || r.status) + ")");
  }
  return String(j.access_token);
}
async function criarPasta(tok: string, nome: string) {
  const r = await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name", { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ name: nome, mimeType: "application/vnd.google-apps.folder" }) });
  const j = await r.json();
  if (!r.ok) throw new Error("Não consegui criar a pasta no Drive");
  return { id: String(j.id), nome: String(j.name) };
}
async function pastaExiste(tok: string, id: string) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,trashed`, { headers: { authorization: "Bearer " + tok } });
  if (!r.ok) return false;
  const j = await r.json();
  return !j.trashed;
}
async function subir(tok: string, pasta: string, nome: string, gz: Uint8Array) {
  const ini = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json; charset=UTF-8", "x-upload-content-type": "application/gzip", "x-upload-content-length": String(gz.length) }, body: JSON.stringify({ name: nome, parents: [pasta], mimeType: "application/gzip" }) });
  const onde = ini.headers.get("location");
  if (!ini.ok || !onde) throw new Error("Drive recusou o envio (" + ini.status + ")");
  const r = await fetch(onde, { method: "PUT", headers: { "content-type": "application/gzip" }, body: gz });
  if (!r.ok) throw new Error("Falha ao enviar o arquivo ao Drive (" + r.status + ")");
  return (await r.json()).id as string;
}
async function limpar(tok: string, pasta: string) {
  const q = encodeURIComponent(`'${pasta}' in parents and trashed = false and name contains 'pagnow-backup-'`);
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=200&fields=files(id)`, { headers: { authorization: "Bearer " + tok } });
  if (!r.ok) return;
  const sobra = ((await r.json()).files || []).slice(GUARDAR);
  for (const f of sobra) await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}`, { method: "DELETE", headers: { authorization: "Bearer " + tok } });
}
async function enviarDrive(empresa: string) {
  try {
    const { data: reg } = await db.from("drive_backup").select("*").eq("empresa_id", empresa).maybeSingle();
    if (!reg?.ativo) throw new Error("Google Drive não conectado");
    const tok = await acessoDrive(empresa);
    const c = await gerarCopia(empresa);
    let pasta = reg.pasta_id as string | null;
    if (!pasta || !(await pastaExiste(tok, pasta))) {
      const p = await criarPasta(tok, `PagNow · Backup ${c.empresaNome}`);
      pasta = p.id;
      await db.from("drive_backup").update({ pasta_id: p.id, pasta_nome: p.nome }).eq("empresa_id", empresa);
    }
    await subir(tok, pasta, c.nome, c.gz);
    await limpar(tok, pasta);
    const fim = { ultimo_envio_em: new Date().toISOString(), ultimo_arquivo: c.nome, ultimo_tamanho: c.gz.length, ultimo_erro: null, ultimo_erro_em: null };
    await db.from("drive_backup").update(fim).eq("empresa_id", empresa);
    return { ok: true, arquivo: c.nome, bytes: c.gz.length };
  } catch (e) {
    const msg = String((e as Error).message || e).slice(0, 300);
    await db.from("drive_backup").update({ ultimo_erro: msg, ultimo_erro_em: new Date().toISOString() }).eq("empresa_id", empresa);
    return { ok: false, erro: msg };
  }
}

// ---------- vídeos do caixa no Drive do cliente ----------
// deno-lint-ignore no-explicit-any
async function imagemUrl(req: Request, b: Record<string, any>) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (tok.length < 40) return erro("Aparelho não autorizado", 401);
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tok)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const { data: d } = await db.from("dispositivos").select("empresa_id, ativo, locais(nome)").eq("token_hash", hash).maybeSingle();
  if (!d?.ativo) return erro("Aparelho não autorizado", 401);
  const { data: emp } = await db.from("empresas").select("imagens_servidor, imagens_destino, nome_exibicao").eq("id", d.empresa_id).single();
  if (emp?.imagens_servidor || emp?.imagens_destino !== "drive") return erro("Esta empresa não guarda os vídeos no Google Drive", 409);
  const tipo = b.tipo === "video/mp4" ? "video/mp4" : "video/webm", bytes = Math.trunc(Number(b.bytes));
  if (!(bytes > 0 && bytes < 500 * 1048576)) return erro("Tamanho inválido");
  try {
    const { data: reg } = await db.from("drive_backup").select("ativo, imagens_pasta_id").eq("empresa_id", d.empresa_id).maybeSingle();
    if (!reg?.ativo) return erro("Google Drive não conectado", 409);
    const acesso = await acessoDrive(d.empresa_id);
    let pasta = reg.imagens_pasta_id as string | null;
    if (!pasta || !(await pastaExiste(acesso, pasta))) {
      pasta = (await criarPasta(acesso, `PagNow · Vídeos ${emp?.nome_exibicao || ""}`.trim())).id;
      await db.from("drive_backup").update({ imagens_pasta_id: pasta }).eq("empresa_id", d.empresa_id);
    }
    const loja = (d.locais as unknown as { nome: string } | null)?.nome || "Loja";
    const nome = `${loja} ${String(b.nome || "video")}`.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 160);
    // o Google libera o envio pelo navegador só para o endereço informado aqui
    const ini = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", { method: "POST", headers: { authorization: "Bearer " + acesso, "content-type": "application/json; charset=UTF-8", "x-upload-content-type": tipo, "x-upload-content-length": String(bytes), origin: new URL(PAINEL).origin }, body: JSON.stringify({ name: nome, parents: [pasta], mimeType: tipo }) });
    const url = ini.headers.get("location");
    if (!ini.ok || !url) return erro("O Google Drive recusou o envio (" + ini.status + ")", 502);
    return json({ url, nome });
  } catch (e) { return erro((e as Error).message, 502); }
}

// ---------- volta do Google ----------
async function voltaGoogle(u: URL) {
  const ir = (q: string) => Response.redirect(PAINEL + "?drive=" + q + "#cfg", 302);
  if (u.searchParams.get("error")) return ir("cancelado");
  const code = u.searchParams.get("code") || "", state = u.searchParams.get("state") || "";
  const [carga, ass] = state.split(".");
  if (!carga || !ass || !igual(ass, await assinar(carga))) return ir("erro");
  let st: { e: string; u: string; x: number };
  try { st = JSON.parse(new TextDecoder().decode(deB64url(carga))); } catch { return ir("erro"); }
  if (!st?.e || Date.now() > st.x) return ir("vencido");
  const cfg = await googleCfg();
  if (!cfg) return ir("erro");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: cfg.id, client_secret: cfg.segredo, redirect_uri: VOLTA, grant_type: "authorization_code" }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.refresh_token) return ir("erro");
  if (!String(j.scope || "").includes("drive.file")) return ir("sem-permissao");
  const info = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", { headers: { authorization: "Bearer " + j.access_token } }).then((x) => x.json()).catch(() => ({}));
  await db.rpc("drive_guardar", { p_empresa: st.e, p_token: j.refresh_token });
  const { data: emp } = await db.from("empresas").select("nome_exibicao, razao_social").eq("id", st.e).single();
  let pasta: { id: string; nome: string } | null = null;
  try { pasta = await criarPasta(j.access_token, `PagNow · Backup ${emp?.nome_exibicao || emp?.razao_social || "Empresa"}`); } catch { /* cria no primeiro envio */ }
  await db.from("drive_backup").upsert({ empresa_id: st.e, email: info.email || null, pasta_id: pasta?.id || null, pasta_nome: pasta?.nome || null, conectado_em: new Date().toISOString(), conectado_por: st.u, ativo: true, ultimo_erro: null, ultimo_erro_em: null });
  // primeira cópia já na hora
  await enviarDrive(st.e);
  return ir("ok");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const u = new URL(req.url);
  if (req.method === "GET") return u.searchParams.has("state") || u.searchParams.has("error") ? voltaGoogle(u) : erro("use POST", 405);
  if (req.method !== "POST") return erro("use POST", 405);
  // deno-lint-ignore no-explicit-any
  let b: Record<string, any>;
  try { b = await req.json(); } catch { return erro("JSON inválido"); }

  // chamada do banco (madrugada)
  const interno = req.headers.get("x-beep-interno");
  if (interno) {
    const chave = await chaveInterna();
    if (!chave || !igual(interno, chave)) return erro("Não autorizado", 401);
    if (b.acao !== "noturno") return erro("Ação desconhecida");
    const limite = new Date(Date.now() - 20 * 3600 * 1000).toISOString();
    const { data: lista } = await db.from("drive_backup").select("empresa_id").eq("ativo", true).not("pasta_id", "is", null)
      .or(`ultimo_envio_em.is.null,ultimo_envio_em.lt.${limite}`).order("ultimo_envio_em", { ascending: true, nullsFirst: true }).limit(POR_CHAMADA);
    const res = [];
    for (const l of lista || []) res.push({ empresa: l.empresa_id, ...(await enviarDrive(l.empresa_id)) });
    return json({ ok: true, enviados: res });
  }

  // o tablet pede um link para mandar o vídeo direto ao Drive do cliente (o arquivo não passa por aqui)
  if (b.acao === "imagem_url") return imagemUrl(req, b);

  // daqui para baixo: login do Painel, só o dono
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: us } = tok ? await db.auth.getUser(tok) : { data: { user: null } };
  if (!us?.user) return erro("Entre no Painel de novo", 401);
  let q = db.from("membros").select("empresa_id, papel").eq("user_id", us.user.id).eq("ativo", true).eq("papel", "dono");
  if (b.empresa_id) q = q.eq("empresa_id", b.empresa_id);
  const { data: m } = await q.limit(1);
  const emp = m?.[0]?.empresa_id as string | undefined;
  if (!emp) return erro("Só o dono da empresa pode mexer no backup", 403);

  if (b.acao === "estado") {
    const { data: reg } = await db.from("drive_backup").select("email, pasta_id, pasta_nome, conectado_em, ativo, ultimo_envio_em, ultimo_arquivo, ultimo_tamanho, ultimo_erro, ultimo_erro_em").eq("empresa_id", emp).maybeSingle();
    return json({ liberado: !!(await googleCfg()), drive: reg || null, guardar: GUARDAR });
  }
  if (b.acao === "baixar") {
    try {
      const c = await gerarCopia(emp);
      return new Response(c.gz, { headers: { ...CORS, "Content-Type": "application/gzip", "Content-Disposition": `attachment; filename="${c.nome}"` } });
    } catch (e) { return erro((e as Error).message, 500); }
  }
  if (b.acao === "drive_conectar") {
    const cfg = await googleCfg();
    if (!cfg) return erro("A conexão com o Google Drive ainda não foi liberada. Fale com o suporte PagNow.", 409);
    const carga = b64url(new TextEncoder().encode(JSON.stringify({ e: emp, u: us.user.id, x: Date.now() + 15 * 60 * 1000 })));
    const url = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: cfg.id, redirect_uri: VOLTA, response_type: "code", scope: ESCOPO, access_type: "offline", prompt: "consent", include_granted_scopes: "true", state: carga + "." + (await assinar(carga)) });
    return json({ url });
  }
  if (b.acao === "drive_enviar") {
    const r = await enviarDrive(emp);
    return r.ok ? json(r) : erro(r.erro || "Falhou", 502);
  }
  if (b.acao === "drive_desconectar") {
    const refresh = String((await db.rpc("drive_segredo", { p_nome: "drive_" + emp })).data || "");
    if (refresh) await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: refresh }) }).catch(() => {});
    await db.rpc("drive_apagar", { p_empresa: emp });
    await db.from("drive_backup").delete().eq("empresa_id", emp);
    return json({ ok: true });
  }
  return erro("Ação desconhecida");
});
