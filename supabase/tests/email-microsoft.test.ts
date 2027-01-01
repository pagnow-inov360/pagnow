// Envio de e-mail pela Microsoft, com a rede simulada. Rodar: node --experimental-strip-types --test supabase/tests/email-microsoft.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { ehMs, enviar, ErroSmtp, guardarMs } from "../functions/_shared/smtp.ts";

const carta = { de: "Beep Mercadinhos", para: "ana@ex.com", assunto: "Olá, ação", texto: "texto", html: "<b>olá</b>" };
const conta = (chave: string) => ({ host: "x", porta: 1, usuario: "suporte@ex.com", senha: guardarMs({ locatario: "loc", aplicativo: "app", chave }) });
function rede(envio: () => Response, login = () => Response.json({ access_token: "T", expires_in: 3600 })) {
  const idas: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => { idas.push({ url: String(url), init }); return String(url).includes("login.") ? login() : envio(); }) as typeof fetch;
  return idas;
}
test("manda a carta inteira pela caixa certa e reaproveita o passe", async () => {
  const idas = rede(() => new Response(null, { status: 202 })), c = conta("k1");
  assert.ok(ehMs(c.senha) && !ehMs("senha comum"));
  await enviar(c, carta); await enviar(c, carta);
  assert.equal(idas.filter((i) => i.url.includes("login.")).length, 1);
  assert.equal(idas[1].url, "https://graph.microsoft.com/v1.0/users/suporte%40ex.com/sendMail");
  const m = Buffer.from(String(idas[1].init.body), "base64").toString();
  assert.match(m, /^From: =\?UTF-8\?B\?.+\?= <suporte@ex\.com>\r\nTo: <ana@ex\.com>\r\n/);
  assert.ok(m.includes(Buffer.from("<b>olá</b>").toString("base64")));
});
test("chave errada vira erro de login, sem a chave no texto", async () => {
  rede(() => new Response(null, { status: 202 }), () => Response.json({ error: "invalid_client", error_codes: [7000215], error_description: "segredo k2" }, { status: 401 }));
  await assert.rejects(enviar(conta("k2")), (e: ErroSmtp) => e.message === "login" && e.detalhe === "7000215" && !JSON.stringify(e).includes("k2"));
});
test("sem permissão pede passe novo na próxima vez; destinatário recusado é separado", async () => {
  const c = conta("k3");
  let idas = rede(() => Response.json({ error: { code: "ErrorAccessDenied", message: "Access is denied." } }, { status: 403 }));
  await assert.rejects(enviar(c, carta), (e: ErroSmtp) => e.message === "permissão" && e.codigo === 403);
  idas = rede(() => Response.json({ error: { code: "ErrorInvalidRecipients", message: "x" } }, { status: 400 }));
  await assert.rejects(enviar(c, carta), (e: ErroSmtp) => e.message === "destinatário");
  assert.equal(idas.length, 2);
});
test("endereço com truque nem sai para a rede", async () => {
  const idas = rede(() => new Response(null, { status: 202 }));
  await assert.rejects(enviar(conta("k4"), { ...carta, para: "a@b.com>\r\nBcc: <x@y.com" }));
  assert.equal(idas.length, 0);
});
