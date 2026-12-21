// Painel de gestão: o dono cadastra a credencial do Mercado Pago (e a chave da Stone, se usar Stone Smart) da própria empresa.
// - Só o dono (login do painel) cadastra, remove e estorna vendas; dono e gerente veem o status.
// - O token é validado no Mercado Pago antes de salvar e nunca volta para o navegador (só os 4 últimos caracteres).
// - Fica no cofre criptografado do banco (Vault): a tabela integracoes_pagamento_dados guarda só o id da gaveta;
//   o gatilho do banco move para o cofre o que for gravado em access_token/webhook_secret. Só o servidor abre.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { segredosPagamento } from "../_shared/segredos.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (m: string, s = 400) => json({ erro: m }, s);
const URL_WH_CTEF = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "") + "/functions/v1/cartao?wh=connecttef";
const fim4 = (t?: string | null) => (t ? "…" + t.slice(-4) : null);
// nível de segurança da sessão (aal1 = só senha; aal2 = senha + código do celular). O token já foi validado por auth.getUser.
const aalDoToken = (t: string) => { try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal ?? null; } catch { return null; } };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return erro("use POST", 405);
  let b: Record<string, any>;
  try { b = await req.json(); } catch { return erro("JSON inválido"); }

  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = tok ? await db.auth.getUser(tok) : { data: { user: null } };
  if (!u?.user) return erro("Entre no painel de gestão de novo", 401);
  const { data: m } = await db.from("membros").select("empresa_id, papel").eq("user_id", u.user.id).eq("ativo", true).in("papel", ["dono", "gerente"]).limit(1);
  const emp = m?.[0]?.empresa_id, papel = m?.[0]?.papel;
  if (!emp) return erro("Sem permissão", 403);

  const atual = async () => {
    const d = (await db.from("integracoes_pagamento_dados").select("conta_nome, conta_id, atualizado_em, public_key").eq("empresa_id", emp).eq("provedor", "mercadopago").maybeSingle()).data;
    return d ? { ...d, ...(await segredosPagamento(db, emp, "mercadopago")) } : null;
  };

  if (b.acao === "status") {
    const c = await atual();
    const { count } = await db.from("dispositivos").select("id", { count: "exact", head: true }).eq("empresa_id", emp).eq("ativo", true).not("mp_terminal_id", "is", null);
    const { data: stInfo } = await db.from("integracoes_pagamento_dados").select("conta_nome, atualizado_em").eq("empresa_id", emp).eq("provedor", "stone").maybeSingle();
    const st = stInfo ? { ...stInfo, ...(await segredosPagamento(db, emp, "stone")) } : null;
    const { data: ctInfo } = await db.from("integracoes_pagamento_dados").select("atualizado_em").eq("empresa_id", emp).eq("provedor", "connecttef").maybeSingle();
    const ct = ctInfo ? { ...ctInfo, ...(await segredosPagamento(db, emp, "connecttef")) } : null;
    return json({
      connecttef: { configurado: !!ct?.access_token, token_final: fim4(ct?.access_token), webhook: !!ct?.webhook_secret, atualizado_em: ct?.atualizado_em ?? null, url_webhook: URL_WH_CTEF },
      stone: { configurado: !!st?.access_token, token_final: fim4(st?.access_token), conta: st?.conta_nome ?? null, atualizado_em: st?.atualizado_em ?? null },
      configurado: !!c?.access_token, token_final: fim4(c?.access_token), webhook: !!c?.webhook_secret,
      cartao_app: !!c?.public_key, public_key_final: fim4(c?.public_key),
      conta: c?.conta_nome ?? null, atualizado_em: c?.atualizado_em ?? null, caixas_com_maquininha: count ?? 0, pode_editar: papel === "dono",
    });
  }

  // dono faz tudo; gerente só vê o status (a tela esconde os botões dele, e aqui a recusa diz o motivo certo)
  if (papel !== "dono") return erro(b.acao === "estornar" ? "Só o dono da empresa pode estornar vendas. Peça para ele estornar no Painel, em Vendas." : "Só o dono pode mudar a credencial do Mercado Pago", 403);

  // mexer em credencial de pagamento ou estornar exige a sessão confirmada com o código do celular (verificação em duas etapas)
  if (aalDoToken(tok) !== "aal2") return erro("Por segurança, confirme a verificação em duas etapas: saia do Painel e entre de novo com o código do celular.", 403);

  // Stone Connect: chave secreta (sk_...) da conta Stone/Pagar.me da empresa. Validada na Stone antes de salvar.
  if (b.acao === "salvar_stone") {
    const sk = typeof b.secret_key === "string" ? b.secret_key.trim() : "";
    if (!/^sk_(test_)?[A-Za-z0-9]{16,80}$/.test(sk)) return erro("Cole a Secret Key da Stone (começa com sk_). Ela fica no Partner Hub ou no Dashboard Pagar.me, em Desenvolvimento > Chaves.");
    let r: Response;
    try {
      r = await fetch("https://api.pagar.me/core/v5/orders?size=1", { signal: AbortSignal.timeout(15_000), headers: { Authorization: "Basic " + btoa(sk + ":"), ServiceRefererName: (Deno.env.get("STONE_SERVICE_REFERER") ?? "").trim() } });
    } catch { return erro("Sem resposta da Stone. Tente de novo.", 504); }
    if (r.status === 401 || r.status === 403) return erro("A Stone não aceitou essa chave. Copie de novo a Secret Key de produção.");
    const { error } = await db.from("integracoes_pagamento_dados").upsert({ empresa_id: emp, provedor: "stone", access_token: sk, conta_nome: sk.startsWith("sk_test_") ? "Stone (teste)" : "Stone", atualizado_em: new Date().toISOString(), atualizado_por: u.user.id }, { onConflict: "empresa_id,provedor" });
    if (error) return erro("Não foi possível salvar", 500);
    return json({ ok: true, stone: { configurado: true, token_final: fim4(sk) } });
  }
  // ConnectTEF (Moderninha Smart e outras Smart POS): chave da API (ctef_key_...) do portal da revenda.
  // O token do webhook é gerado aqui e mostrado UMA vez, para colar no portal (Configurações > Webhook > Token).
  if (b.acao === "salvar_connecttef") {
    const chave = typeof b.chave === "string" ? b.chave.trim() : "";
    const upd: Record<string, unknown> = { empresa_id: emp, provedor: "connecttef", conta_nome: "ConnectTEF", atualizado_em: new Date().toISOString(), atualizado_por: u.user.id };
    if (chave) {
      if (!/^ctef_key_[A-Za-z0-9_-]{20,100}$/.test(chave)) return erro("Cole a chave de produção da API do ConnectTEF (começa com ctef_key_). Ela fica no portal, em Configurações > Chave de API.");
      upd.access_token = chave;
    }
    const atualCt = await segredosPagamento(db, emp, "connecttef");
    if (!chave && !atualCt.access_token) return erro("Cole a chave da API do ConnectTEF");
    let novoToken: string | null = null;
    if (b.novo_token || !atualCt.webhook_secret) {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      novoToken = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      upd.webhook_secret = novoToken;
    }
    const { error } = await db.from("integracoes_pagamento_dados").upsert(upd, { onConflict: "empresa_id,provedor" });
    if (error) return erro("Não foi possível salvar", 500);
    const ct = await segredosPagamento(db, emp, "connecttef");
    return json({ ok: true, connecttef: { configurado: !!ct.access_token, token_final: fim4(ct.access_token), webhook: !!ct.webhook_secret, url_webhook: URL_WH_CTEF }, token_webhook: novoToken });
  }
  if (b.acao === "remover_connecttef") {
    await db.from("integracoes_pagamento_dados").delete().eq("empresa_id", emp).eq("provedor", "connecttef");
    return json({ ok: true });
  }

  if (b.acao === "remover_stone") {
    await db.from("integracoes_pagamento_dados").delete().eq("empresa_id", emp).eq("provedor", "stone");
    return json({ ok: true });
  }

  if (b.acao === "salvar") {
    const token = typeof b.access_token === "string" ? b.access_token.trim() : "";
    const segredo = typeof b.webhook_secret === "string" ? b.webhook_secret.trim() : "";
    const upd: Record<string, unknown> = { empresa_id: emp, provedor: "mercadopago", atualizado_em: new Date().toISOString(), atualizado_por: u.user.id };
    if (token) {
      if (!/^APP_USR-[A-Za-z0-9-]{20,}$/.test(token)) return erro("Use o Access Token de produção (começa com APP_USR-). Não é a Public Key.");
      // valida no Mercado Pago antes de guardar
      const r = await fetch("https://api.mercadopago.com/users/me", { headers: { Authorization: `Bearer ${token}` } });
      const me = await r.json().catch(() => ({}));
      if (!r.ok) return erro("O Mercado Pago não aceitou esse Access Token. Copie de novo em Credenciais de produção.");
      upd.access_token = token;
      upd.conta_nome = String(me.nickname ?? me.first_name ?? me.email ?? "").slice(0, 120) || null;
      upd.conta_id = me.id ? String(me.id) : null;
    }
    if (segredo) {
      if (!/^[A-Za-z0-9]{16,128}$/.test(segredo)) return erro("A assinatura secreta do webhook parece incompleta. Copie de novo na página de Webhooks.");
      upd.webhook_secret = segredo;
    }
    // Public Key: só serve para o app do cliente gerar o token do cartão no Mercado Pago (não é segredo)
    const pk = typeof b.public_key === "string" ? b.public_key.trim() : "";
    if (pk) {
      if (!/^APP_USR-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pk)) return erro("Use a Public Key de produção (começa com APP_USR- e não é o Access Token).");
      const r = await fetch("https://api.mercadopago.com/v1/identification_types?public_key=" + encodeURIComponent(pk), { signal: AbortSignal.timeout(8000) }).catch(() => null);
      if (r && (r.status === 401 || r.status === 403 || r.status === 404)) return erro("O Mercado Pago não reconheceu essa Public Key. Copie de novo em Credenciais de produção.");
      upd.public_key = pk;
    }
    if (b.remover_public_key === true) upd.public_key = null;
    if (!token && !segredo && !pk && b.remover_public_key !== true) return erro("Cole o Access Token, a Public Key e/ou a assinatura secreta");
    const { error } = await db.from("integracoes_pagamento_dados").upsert(upd, { onConflict: "empresa_id,provedor" });
    if (error) return erro("Não foi possível salvar", 500);
    const c = await atual();
    return json({ ok: true, configurado: !!c?.access_token, token_final: fim4(c?.access_token), webhook: !!c?.webhook_secret, cartao_app: !!c?.public_key, conta: c?.conta_nome ?? null });
  }

  // estorno total de uma venda paga no cartão da maquininha (devolve o dinheiro ao cliente e o produto ao estoque)
  if (b.acao === "estornar") {
    const vendaId = typeof b.venda_id === "string" && /^[0-9a-f-]{36}$/i.test(b.venda_id) ? b.venda_id : null;
    if (!vendaId) return erro("Venda inválida");
    const { data: c } = await db.from("cobrancas_cartao").select("id, mp_order_id, status, valor, provedor").eq("empresa_id", emp).eq("venda_id", vendaId).eq("status", "aprovado").maybeSingle();
    if (!c) {
      const { count } = await db.from("cobrancas_cartao").select("id", { count: "exact", head: true }).eq("empresa_id", emp).eq("venda_id", vendaId).eq("status", "estornado");
      if (count) return json({ ok: true, status: "estornado" });
      return erro("Esta venda não foi paga pelo Mercado Pago (maquininha ou Pix)", 404);
    }
    // a Stone não aceita estorno pelo sistema: faz na própria maquininha (ou no portal) e o PagNow registra sozinho pelo aviso
    if (c.provedor === "stone") return erro("Venda paga na maquininha Stone: estorne na própria maquininha Stone ou no portal da Stone. O PagNow registra o estorno e devolve o produto ao estoque sozinho.", 409);
    if (c.provedor === "connecttef") return erro("Venda paga na maquininha pelo ConnectTEF: estorne no app do PagBank na própria maquininha.", 409);
    const cred = await atual();
    if (!cred?.access_token) return erro("Credencial do Mercado Pago não cadastrada", 409);
    let r: Response;
    try {
      r = await fetch(`https://api.mercadopago.com/v1/orders/${encodeURIComponent(c.mp_order_id)}/refund`, {
        method: "POST", signal: AbortSignal.timeout(15_000),
        headers: { Authorization: `Bearer ${cred.access_token}`, "Content-Type": "application/json", "X-Idempotency-Key": `beep-estornar-${c.id}` },
      });
    } catch { return erro("Sem resposta do Mercado Pago. Tente de novo.", 504); }
    const o = await r.json().catch(() => ({}));
    if (!r.ok) return erro("O Mercado Pago não aceitou o estorno: " + String(o?.errors?.[0]?.message ?? o?.message ?? r.status).slice(0, 200), 502);
    if (o?.status === "refunded") {
      await db.rpc("estornar_venda_cartao", { p_cobranca: c.id, p_usuario: u.user.id });
      return json({ ok: true, status: "estornado" });
    }
    // o estorno pode levar alguns instantes: o aviso do Mercado Pago conclui sozinho
    return json({ ok: true, status: "estorno_pedido" });
  }

  if (b.acao === "remover") {
    await db.from("integracoes_pagamento_dados").delete().eq("empresa_id", emp).eq("provedor", "mercadopago");
    return json({ ok: true });
  }

  return erro("Ação desconhecida");
});
