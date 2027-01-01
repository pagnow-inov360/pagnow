// Envio de e-mail. Com a chave da Microsoft no cofre (senha "ms:{…}") sai pela API da Microsoft (Graph), que é onde está
// o e-mail da INOV 360; com senha comum sai por SMTP com TLS direto (porta 465; o Supabase bloqueia 25 e 587).
export type Conta = { host: string; porta: number; usuario: string; senha: string };
export type Carta = { de: string; para: string; assunto: string; texto: string; html: string };
export class ErroSmtp extends Error {
  codigo: number; detalhe: string;
  constructor(m: string, codigo: number, detalhe = "") { super(m); this.codigo = codigo; this.detalhe = detalhe; }
}

const b64 = (t: string) => { const b = new TextEncoder().encode(t); let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
const linhas = (t: string) => b64(t).replace(/.{76}/g, "$&\r\n");
const palavra = (t: string) => `=?UTF-8?B?${b64(t)}?=`;
// só um endereço simples: nada de quebra de linha, vírgula ou sinal que mude o destinatário
export const emailOk = (v: unknown): v is string => typeof v === "string" && v.length <= 120 && /^[^\s@<>,;:"()\\]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(v);
// para mostrar na tela sem revelar o endereço inteiro: ma•••@gmail.com
export const mascaraEmail = (e: string) => e.replace(/^(.{1,2}).*(@.+)$/, "$1•••$2");

export function montarCarta(c: Carta, usuario: string, agora = new Date()): string {
  const m = "pn" + crypto.randomUUID().replaceAll("-", "");
  const parte = (tipo: string, corpo: string) => `--${m}\r\nContent-Type: ${tipo}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${linhas(corpo)}\r\n`;
  return [`From: ${palavra(c.de)} <${usuario}>`, `To: <${c.para}>`, `Subject: ${palavra(c.assunto)}`, `Date: ${agora.toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: <${m}@${usuario.split("@")[1]}>`, "MIME-Version: 1.0", "Auto-Submitted: auto-generated", `Content-Type: multipart/alternative; boundary="${m}"`].join("\r\n")
    + "\r\n\r\n" + parte("text/plain", c.texto) + parte("text/html", c.html) + `--${m}--\r\n`;
}

// ---------------- Microsoft ----------------
export type ChaveMs = { locatario: string; aplicativo: string; chave: string };
export const guardarMs = (c: ChaveMs) => "ms:" + JSON.stringify(c);
export const ehMs = (senha: unknown): senha is string => typeof senha === "string" && senha.startsWith("ms:");
let passe: { de: string; token: string; ate: number } | null = null; // vale cerca de 1 hora; a chave nova não aproveita o passe da antiga

async function passeMs(senha: string): Promise<string> {
  if (passe && passe.de === senha && passe.ate > Date.now()) return passe.token;
  const c = JSON.parse(senha.slice(3)) as ChaveMs;
  const r = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(c.locatario)}/oauth2/v2.0/token`, {
    method: "POST", signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({ client_id: c.aplicativo, client_secret: c.chave, scope: "https://graph.microsoft.com/.default", grant_type: "client_credentials" }),
  });
  const j = await r.json().catch(() => ({}));
  // só o código do erro (AADSTS…): o texto da Microsoft pode repetir parte do que foi enviado
  if (!j.access_token) throw new ErroSmtp(r.status === 400 || r.status === 401 ? "login" : "microsoft", r.status, String(j.error_codes?.[0] ?? j.error ?? ""));
  passe = { de: senha, token: j.access_token, ate: Date.now() + (Number(j.expires_in) || 3600) * 1000 - 300_000 };
  return passe.token;
}

async function enviarMs(conta: Conta, carta?: Carta): Promise<void> {
  const token = await passeMs(conta.senha);
  if (!carta) return;
  const r = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(conta.usuario)}/sendMail`, {
    method: "POST", signal: AbortSignal.timeout(20_000),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "text/plain" }, body: b64(montarCarta(carta, conta.usuario)),
  });
  if (r.ok) { await r.body?.cancel(); return; }
  const e = (await r.json().catch(() => ({})))?.error ?? {};
  if (r.status === 401 || r.status === 403) passe = null; // a permissão pode ter acabado de mudar
  const nome = /recipient/i.test(String(e.code)) ? "destinatário" : r.status === 401 || r.status === 403 ? "permissão" : "microsoft";
  throw new ErroSmtp(nome, r.status, `${e.code ?? ""} ${e.message ?? ""}`.replace(/\s+/g, " ").trim().slice(0, 200));
}

// sem carta: só confere se o e-mail e a senha entram
export async function enviar(conta: Conta, carta?: Carta): Promise<void> {
  if (carta && !emailOk(carta.para)) throw new ErroSmtp("destinatário inválido", 0);
  if (ehMs(conta.senha)) return await enviarMs(conta, carta);
  let con: Deno.TlsConn | undefined, venceu = false;
  const relogio = setTimeout(() => { venceu = true; try { con?.close(); } catch { /* já fechou */ } }, 20_000);
  try {
    con = await Deno.connectTls({ hostname: conta.host, port: conta.porta });
    if (venceu) throw new Error("tempo");
    const c = con, ler = new TextDecoder(), buf = new Uint8Array(4096);
    let resto = "", dito = "";
    const resposta = async (): Promise<number> => {
      for (;;) {
        const fim = resto.match(/^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\n/);
        if (fim) { dito = fim[0]; resto = resto.slice(fim[0].length); return Number(fim[1]); }
        const n = await c.read(buf);
        if (n === null) throw new Error("conexão fechada");
        resto += ler.decode(buf.subarray(0, n), { stream: true });
      }
    };
    const mandar = async (t: string) => { const b = new TextEncoder().encode(t); for (let i = 0; i < b.length;) i += await c.write(b.subarray(i)); };
    const passo = async (cmd: string | null, ok: number, nome: string) => {
      if (cmd !== null) await mandar(cmd + "\r\n");
      const r = await resposta();
      if (Math.floor(r / 100) !== ok) throw new ErroSmtp(nome, r, nome === "login" ? "" : dito.replace(/\s+/g, " ").trim().slice(0, 200)); // o comando nunca entra na mensagem: pode ser a senha
    };
    await passo(null, 2, "saudação"); await passo("EHLO app.pagnow.com.br", 2, "ehlo");
    await passo("AUTH LOGIN", 3, "login"); await passo(b64(conta.usuario), 3, "login"); await passo(b64(conta.senha), 2, "login");
    if (carta) {
      await passo(`MAIL FROM:<${conta.usuario}>`, 2, "remetente"); await passo(`RCPT TO:<${carta.para}>`, 2, "destinatário");
      await passo("DATA", 3, "dados"); await passo(montarCarta(carta, conta.usuario) + ".", 2, "mensagem");
    }
    await mandar("QUIT\r\n").catch(() => {});
  } finally { clearTimeout(relogio); try { con?.close(); } catch { /* já fechou */ } }
}
