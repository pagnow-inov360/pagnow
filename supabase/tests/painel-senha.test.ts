// E-mail de nova senha do Painel (sem rede). Rodar: node --experimental-strip-types --test supabase/tests/painel-senha.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { cartaPainelSenha, linkSenha } from "../functions/painel-senha/carta.ts";

test("link abre o Painel do PagNow, com o código depois do #", () => {
  const u = new URL(linkSenha("abc123"));
  assert.equal(u.origin + u.pathname, "https://app.pagnow.com.br/gestao/");
  assert.equal(u.hash, "#senha=abc123");
});
test("carta leva a marca, o login e o link, e escapa o e-mail", () => {
  const c = cartaPainelSenha("a'b&c@ex.com", "abc123");
  assert.match(c.assunto, /^PagNow/);
  assert.ok(c.html.includes("logo-email.png") && c.html.includes("#senha=abc123") && c.texto.includes("#senha=abc123"));
  assert.ok(!c.html.includes("a'b&c@"));
});
