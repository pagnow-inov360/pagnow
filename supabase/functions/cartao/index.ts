// Cobrança no cartão pela maquininha Mercado Pago Point e no Pix com QR na tela (API Orders).
// - O token do Mercado Pago de cada empresa fica só no servidor (cadastrado pelo dono no Painel); o tablet nunca o vê.
// - O valor cobrado é sempre o total calculado aqui, com os preços da loja.
// - A venda só é gravada quando o Mercado Pago confirma o pagamento (pela consulta ou pelo aviso/webhook),
//   numa única transação no banco (gravar_venda_cartao), uma vez só.
// - Toda chamada que cria ou muda algo no Mercado Pago leva uma chave de idempotência fixa por cobrança:
//   repetir a chamada (rede caiu, toque duplo) nunca cria uma segunda cobrança na maquininha.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { aplicarCupom, codigoCupom } from "../_shared/desconto.ts";
import { aplicarPromocoes } from "../_shared/promocoes.ts";
import { atendente, qrImagem } from "./atendente.ts";
import { ABERTOS, FINAIS, assinaturaValida, cobrancaDaReferencia, corpoCartaoOnline, cpfOk, dataOk, descricaoLoja, emailClienteMp, idMpOk, lerCartaoSalvo, lerOrdem, lerPix, metodoOk, motivo, pagadorLoja, reais, referencia, tipoCartaoOk, tokenCartaoOk } from "../_shared/mp.ts";
import { corpoStone, lerStone, msgStone, stone } from "../_shared/stone.ts";
import { segredosPagamento } from "../_shared/segredos.ts";
import { SEM_CONFIRMACAO, VIU_APROVADO, codigoCtef, corpoCtef, ctef, ctefLigada, decidirRemocao, lerCtef, maquininhaMuda, msgCtef, tokenValido } from "../_shared/connecttef.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const MP = "https://api.mercadopago.com";
const TESTE = () => Deno.env.get("MP_POINT_TEST_MODE") === "true";
// Credencial global (segredos MP_ACCESS_TOKEN / MP_WEBHOOK_SECRET) só vale se ligada de propósito.
// Desligada, uma empresa sem credencial própria nunca cobra na conta de outra.
const GLOBAL = () => Deno.env.get("MP_PERMITIR_CREDENCIAL_GLOBAL") === "true";
const TERMINAL_VIRTUAL = "NEWLAND_N950__SBX0000001";
// sinal que mantém a Point acordada (ação "acordar")
const PASSO_SINAL = 15; // minutos (Tom pediu 15 em 03/12, depois de a Point amanhecer fora do ar com 20)
const PASSO_SINAL_NOITE = 5; // minutos: todo dia das 22h às 6h (Brasília); para na primeira venda aprovada após as 5h (Tom, 04/12)
// teste de recusa: a Point do Benvinda (N950), depois de horas sem venda, cancela sozinha a cobrança em ~3 s (cancel_by_terminal)
// e só volta a aceitar quando alguém toca em Atualizar nela. O sinal deixa a cobrança de teste na tela por até este tempo
// antes de cancelar; se a própria maquininha cancelar nesse meio tempo, o sinal fica marcado como "recusou" e o dono é avisado.
const ESPERA_RECUSA = 6000; // ms
const AVISO_RECUSA_MIN = 180; // no máximo 1 aviso de recusa por caixa a cada 3 h
const EXPIRA = "PT3M"; // a maquininha desiste sozinha depois de 3 minutos
// marca da cobrança que não chegou na maquininha em 20 s (o caixa avisa); também aparece na conferência das 8h
const SEM_RESPOSTA = "Maquininha não respondeu em 20 s";
// Pix: o Mercado Pago exige no mínimo 30 minutos de validade. O caixa desiste antes (5 min) e cancela o pedido,
// e um pedido cancelado não aceita mais pagamento.
const EXPIRA_PIX = "PT30M";
// O Mercado Pago pede um e-mail de pagador no Pix. O cliente do caixa é anônimo: vai um e-mail fixo da operação.
const EMAIL_PIX = () => (Deno.env.get("MP_PIX_EMAIL_PAGADOR") ?? "").trim() || "cliente.caixa@beepsmart.com.br";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info, x-pagnow-chave", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (m: string, s = 400, extra: Record<string, unknown> = {}) => json({ erro: m, ...extra }, s);
const uuidOk = (s: unknown) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const agora = () => new Date().toISOString();

// falha do SISTEMA no pagamento (maquininha/Mercado Pago/ConnectTEF/Stone sem resposta ou com erro, Pix sem QR):
// avisa o dono/gerente no celular, no máximo 1 aviso por caixa a cada 30 min. Recusa normal do banco NÃO avisa (Tom, 21/12).
const FALHA_AVISO_MIN = 30;
const FALHA_MARCA = " [falha do sistema]";
async function avisarFalha(d: any, cob: any, prov: string, motivoTxt: string, sempre = false) {
  try {
    const desde = new Date(Date.now() - FALHA_AVISO_MIN * 60_000).toISOString();
    let q = db.from("cobrancas_cartao").select("id", { count: "exact", head: true });
    q = cob?.cliente_app_id && cob?.terminal_id ? q.eq("terminal_id", cob.terminal_id) : q.eq("dispositivo_id", d.id);
    q = q.like("erro", "%" + FALHA_MARCA).gte("atualizado_em", desde);
    if (cob?.id) q = q.neq("id", cob.id);
    const { count } = await q;
    if (cob?.id) await db.from("cobrancas_cartao").update({ erro: motivoTxt.slice(0, 300) + FALHA_MARCA }).eq("id", cob.id);
    if (count && !sempre) return false;
    const { data: chave } = await db.rpc("fiscal_chave_interna");
    const tipo = [cob?.forma ?? "", cob?.valor ?? 0, prov, cob?.id ?? "", motivoTxt.replace(/\s+/g, " ").slice(0, 160)].join(":");
    const r = await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/avisos", {
      method: "POST", signal: AbortSignal.timeout(15_000),
      headers: { "Content-Type": "application/json", "x-beep-interno": String(chave ?? "") },
      body: JSON.stringify({ acao: "caixa", dispositivo: d.id, evento: "cartao", tipo, desde: agora() }),
    });
    return r.ok;
  } catch { return false; /* aviso é extra: nunca atrapalha a venda */ }
}
// roda depois de responder ao caixa: o aviso nunca atrasa a resposta do pagamento
function noFundo(p: Promise<unknown>) {
  const er = (globalThis as any).EdgeRuntime;
  if (er?.waitUntil) er.waitUntil(p); else p.catch(() => {});
}
// ---------- credencial de cada empresa ----------
const credCache = new Map<string, { token: string; segredo: string; t: number }>();
async function credencial(empresaId: string) {
  const c = credCache.get(empresaId);
  if (c && Date.now() - c.t < 60_000) return c;
  const data = await segredosPagamento(db, empresaId, "mercadopago");
  const g = GLOBAL();
  const r = {
    token: (data?.access_token ?? (g ? Deno.env.get("MP_ACCESS_TOKEN") : "") ?? "").trim(),
    segredo: (data?.webhook_secret ?? (g ? Deno.env.get("MP_WEBHOOK_SECRET") : "") ?? "").trim(),
    t: Date.now(),
  };
  credCache.set(empresaId, r);
  return r;
}

// chave secreta da Stone (Stone Connect) de cada empresa: só no servidor
const stoneCache = new Map<string, { sk: string; t: number }>();
async function credStone(empresaId: string) {
  const c = stoneCache.get(empresaId);
  if (c && Date.now() - c.t < 60_000) return c.sk;
  const data = await segredosPagamento(db, empresaId, "stone");
  const sk = String(data?.access_token ?? "").trim();
  stoneCache.set(empresaId, { sk, t: Date.now() });
  return sk;
}
const stoneLigada = () => Deno.env.get("STONE_DESLIGADA") !== "true" && !!(Deno.env.get("STONE_SERVICE_REFERER") ?? "").trim();

async function sha256(t: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Conta pausada (mensalidade em atraso ou teste vencido): o aparelho continua da loja, só espera a liberação.
// 423 e não 401: com 401 o caixa apaga o acesso, o PIN e as vendas guardadas, e alguém teria que ir à loja ativar de novo.
const PAUSADA = "Conta em pausa. O caixa volta sozinho quando o Painel for liberado.";
async function aparelho(req: Request) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (tok.length < 40) return null;
  const { data } = await db.from("dispositivos").select("id, empresa_id, local_id, nome, ativo, pausado_licenca, mp_terminal_id, stone_serial, connecttef_smartpos, maquininha_principal").eq("token_hash", await sha256(tok)).maybeSingle();
  return data && (data.ativo || data.pausado_licenca) ? data : null;
}

// chamada ao Mercado Pago com tempo limite; status 0 = sem resposta (não sabemos se chegou)
async function mp(tk: string, path: string, init: RequestInit = {}, idem?: string) {
  const headers: Record<string, string> = { Authorization: `Bearer ${tk}`, "Content-Type": "application/json", ...(init.headers as Record<string, string> ?? {}) };
  if (idem) headers["X-Idempotency-Key"] = idem;
  try {
    const r = await fetch(MP + path, { ...init, headers, signal: AbortSignal.timeout(12_000) });
    const corpo = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, corpo };
  } catch (e) {
    return { ok: false, status: 0, corpo: { message: "sem resposta do Mercado Pago: " + String((e as Error)?.message ?? e).slice(0, 120) } };
  }
}
const msgMp = (r: { status: number; corpo: any }) => String(r.corpo?.errors?.[0]?.message ?? r.corpo?.message ?? `erro ${r.status}`).slice(0, 300);

// preços sempre do servidor
async function calcular(d: any, itensIn: any[], forma: string) {
  const itens = Array.isArray(itensIn) ? itensIn.slice(0, 100) : [];
  if (!itens.length) return { erro: "Carrinho vazio" };
  const ids = itens.map((i: any) => i.produto_id).filter(uuidOk);
  const { data: precos } = await db.from("precos_local").select("produto_id, preco, produtos!inner(custo, empresa_id)").eq("local_id", d.local_id).in("produto_id", ids);
  const mapa = new Map((precos ?? []).map((p: any) => [p.produto_id, p]));
  let total = 0;
  const linhas: any[] = [];
  for (const [k, i] of itens.entries()) {
    const p: any = mapa.get(i.produto_id);
    const q = Number(i.quantidade);
    if (!p || p.produtos.empresa_id !== d.empresa_id) return { erro: "Produto sem preço nesta loja" };
    if (!Number.isInteger(q) || q <= 0 || q > 99) return { erro: "Quantidade inválida" };
    total += p.preco * q;
    linhas.push({ seq: k + 1, produto_id: i.produto_id, quantidade: q, preco_unit: p.preco, custo_unit: p.produtos.custo });
  }
  // promoções da loja (Painel › Promoções): desconto por linha, antes do cupom
  const pr = await aplicarPromocoes(db, d.local_id, linhas);
  total -= pr.desconto;
  if (forma !== "pix" && total < 100) return { erro: "Valor mínimo no cartão: R$ 1,00" };
  return { total, linhas: pr.linhas };
}

const ehTeste = (c: any) => TESTE() || c.terminal_id === TERMINAL_VIRTUAL;

// grava a venda (transação única no banco; repetir é seguro)
async function gravarVenda(c: any) {
  const { data, error } = await db.rpc("gravar_venda_cartao", { p_cobranca: c.id, p_teste: ehTeste(c) });
  if (error) {
    await db.from("cobrancas_cartao").update({ erro: ("falha ao gravar venda: " + error.message).slice(0, 300), atualizado_em: agora() }).eq("id", c.id);
    return c;
  }
  if (data === "nao_encontrada" || data === "nao_aprovada") return c;
  const { data: c2 } = await db.from("cobrancas_cartao").select("*").eq("id", c.id).single();
  return c2 ?? c;
}

// aplica o que o Mercado Pago disse sobre o pedido
async function aplicarOrdem(c: any, ordem: any) {
  const o = c.provedor === "stone" ? lerStone(ordem) : c.provedor === "connecttef" ? lerCtef(ordem) : lerOrdem(ordem);
  // estorno (pelo Painel ou direto no Mercado Pago) vale sempre
  if (o.status === "estornado") {
    if (c.status === "estornado") return c;
    await db.rpc("estornar_venda_cartao", { p_cobranca: c.id, p_usuario: null });
    const { data } = await db.from("cobrancas_cartao").select("*").eq("id", c.id).single();
    return data ?? c;
  }
  // separada para conferência manual: não muda mais sozinha
  if (c.status_detail === "valor_divergente" || c.status_detail === "pagamento_em_dobro") return c;
  // um pedido aprovado com valor diferente do que cobramos nunca vira venda
  if (o.status === "aprovado" && o.valor_centavos != null && o.valor_centavos !== c.valor) {
    const { data } = await db.from("cobrancas_cartao").update({ status: "falhou", status_detail: "valor_divergente", mp_payment_id: o.mp_payment_id, erro: `Conferir e estornar no Mercado Pago: pago ${o.valor_centavos}, cobrado ${c.valor} (centavos)`, atualizado_em: agora() }).eq("id", c.id).select("*").single();
    return data ?? c;
  }
  if (c.status === o.status && c.status_detail === o.status_detail && c.mp_payment_id === o.mp_payment_id) return c;
  // uma cobrança terminada não muda, com uma exceção: o Mercado Pago aprovou (o dinheiro entrou de verdade),
  // mesmo que aqui ela tenha sido dada como cancelada ou sem resposta
  // (e a cobrança que ficou sem confirmação ainda aceita a recusa que chegar atrasada)
  if (FINAIS.has(c.status) && !(o.status === "aprovado" && c.status !== "aprovado") && !(c.status_detail === SEM_CONFIRMACAO && o.status === "recusado")) return c;
  let q = db.from("cobrancas_cartao").update({
    status: o.status, status_detail: o.status_detail, mp_payment_id: o.mp_payment_id ?? c.mp_payment_id, bandeira: o.bandeira ?? c.bandeira,
    autorizacao: o.autorizacao ?? c.autorizacao, nsu: o.nsu ?? c.nsu, atualizado_em: agora(),
  }).eq("id", c.id);
  // o aviso de aprovado pode ter chegado enquanto o cancelamento ia e voltava: nada passa por cima dele
  if (o.status !== "aprovado") q = q.eq("status", c.status);
  const { data, error } = await q.select("*").maybeSingle();
  if (!data && !error) return (await db.from("cobrancas_cartao").select("*").eq("id", c.id).single()).data ?? c;
  if (error?.code === "23505") {
    // outra cobrança desta mesma venda já foi aprovada: o cliente pagou duas vezes
    const { data: d2 } = await db.from("cobrancas_cartao").update({ status: "falhou", status_detail: "pagamento_em_dobro", mp_payment_id: o.mp_payment_id, erro: "Segundo pagamento aprovado para a mesma compra: estornar no Mercado Pago", atualizado_em: agora() }).eq("id", c.id).select("*").single();
    return d2 ?? c;
  }
  return data ?? c;
}

// consulta o Mercado Pago (se ainda não terminou, ou sempre quando "forcar"), atualiza e grava a venda quando aprovada
async function atualizar(c: any, tk: string, forcar = false) {
  // ConnectTEF não tem consulta: o resultado chega só pelo aviso (webhookCtef), que já atualizou a cobrança
  if (c.provedor === "connecttef") {
    if (c.status === "aprovado" && !c.venda_gravada) c = await gravarVenda(c);
    return c;
  }
  if (c.provedor === "stone") {
    if (c.mp_order_id && (forcar || !FINAIS.has(c.status))) {
      const r = await stone(await credStone(c.empresa_id), `/orders/${encodeURIComponent(c.mp_order_id)}`);
      if (r.ok) c = await aplicarOrdem(c, r.corpo);
    }
    if (c.status === "aprovado" && !c.venda_gravada) c = await gravarVenda(c);
    return c;
  }
  if (c.mp_order_id && (forcar || !FINAIS.has(c.status))) {
    const r = await mp(tk, `/v1/orders/${encodeURIComponent(c.mp_order_id)}`);
    if (r.ok) c = await aplicarOrdem(c, r.corpo);
  }
  if (c.status === "aprovado" && !c.venda_gravada) c = await gravarVenda(c);
  return c;
}

// chave do ConnectTEF e token do aviso (cofre, provedor "connecttef") de cada empresa: só no servidor
const ctefCache = new Map<string, { chave: string; token: string; t: number }>();
async function credCtef(empresaId: string) {
  const c = ctefCache.get(empresaId);
  if (c && Date.now() - c.t < 60_000) return c;
  const data = await segredosPagamento(db, empresaId, "connecttef");
  const v = { chave: String(data?.access_token ?? "").trim(), token: String(data?.webhook_secret ?? "").trim(), t: Date.now() };
  ctefCache.set(empresaId, v);
  return v;
}

// CNPJ da empresa (cliente no ConnectTEF), guardado por 5 minutos
const cnpjCache = new Map<string, { cnpj: string; t: number }>();
async function cnpjEmpresa(empresaId: string) {
  const c = cnpjCache.get(empresaId);
  if (c && Date.now() - c.t < 300_000) return c.cnpj;
  const { data } = await db.from("empresas").select("cnpj").eq("id", empresaId).maybeSingle();
  const cnpj = String(data?.cnpj ?? "").replace(/\D/g, "");
  cnpjCache.set(empresaId, { cnpj, t: Date.now() });
  return cnpj;
}

// nome da loja (para aparecer no app do Mercado Pago de quem recebe), guardado por 5 minutos
const lojaCache = new Map<string, { nome: string; t: number }>();
async function nomeLoja(localId: string | null) {
  if (!localId) return "";
  const c = lojaCache.get(localId);
  if (c && Date.now() - c.t < 300_000) return c.nome;
  const { data } = await db.from("locais").select("nome").eq("id", localId).maybeSingle();
  const nome = String(data?.nome ?? "");
  lojaCache.set(localId, { nome, t: Date.now() });
  return nome;
}

// cria (ou reencontra) o pedido na maquininha. Mesmo corpo + mesma chave = mesmo pedido.
// "loja" = nome da loja: vai na descrição e, no Pix, como nome do pagador (é o que o app do Mercado Pago mostra na lista).
function corpoOrdem(c: any, loja = "") {
  const descricao = loja ? descricaoLoja(loja) : "Compra Beep";
  if (c.forma === "pix") {
    const nome = loja ? pagadorLoja(loja) : null;
    return JSON.stringify({
      type: "online",
      processing_mode: "automatic",
      external_reference: referencia(c.id),
      description: descricao,
      total_amount: reais(c.valor),
      payer: { email: EMAIL_PIX(), ...(nome ?? {}) },
      transactions: { payments: [{ amount: reais(c.valor), payment_method: { id: "pix", type: "bank_transfer" }, expiration_time: EXPIRA_PIX }] },
    });
  }
  return JSON.stringify({
    type: "point",
    external_reference: referencia(c.id),
    description: descricao,
    expiration_time: EXPIRA,
    transactions: { payments: [{ amount: reais(c.valor) }] },
    config: { point: { terminal_id: c.terminal_id, print_on_terminal: "no_ticket" }, payment_method: c.forma === "debito" ? { default_type: "debit_card" } : { default_type: "credit_card", default_installments: 1, installments_cost: "seller" } }, // crédito sempre à vista (1x); installments_cost fixo evita a tela "tipo de parcelamento" na Point
  });
}
async function criarOrdem(c: any, tk: string, loja: string, chave: string) {
  let r = await mp(tk, "/v1/orders", { method: "POST", body: corpoOrdem(c, loja) }, chave);
  if (r.status === 0 || r.status >= 500) r = await mp(tk, "/v1/orders", { method: "POST", body: corpoOrdem(c, loja) }, chave); // repetir é seguro
  return r;
}
// cartão digitado no app do cliente: o token do cartão vale uma vez só e não é guardado, então o pedido não pode ser reenviado depois
const cartaoOnline = (c: any) => (c.provedor ?? "mercadopago") === "mercadopago" && c.forma !== "pix" && !c.terminal_id && !c.dispositivo_id && !!c.cliente_app_id;
async function enviarOrdem(c: any, tk: string) {
  if (cartaoOnline(c)) return { ok: false, status: 409, corpo: { message: "pagamento com cartão no app não é reenviado" } };
  if (c.provedor === "connecttef") {
    const cnpj = await cnpjEmpresa(c.empresa_id);
    if (!cnpj) return { ok: false, status: 400, corpo: { mensagem: "CNPJ da empresa não cadastrado" } };
    // a referência é o id da cobrança: repetir o pedido com ela não cria outra cobrança
    const { chave } = await credCtef(c.empresa_id);
    let r = await ctef(chave, "/v1/payments", corpoCtef(c, cnpj));
    if (r.status === 0 || r.status >= 500) r = await ctef(chave, "/v1/payments", corpoCtef(c, cnpj));
    // "referência duplicada" = o primeiro pedido chegou: a cobrança está na maquininha
    if (!r.ok && codigoCtef(r) === "REFERENCIA_DUPLICADA") r = { ok: true, status: 202, corpo: { status: "processando" } };
    if (r.status >= 500) r = { ...r, status: 0, ok: false }; // erro do lado deles: o pedido pode ter chegado, não é "não recebeu"
    if (r.ok) r = { ...r, corpo: { ...r.corpo, id: c.id } };
    return r;
  }
  const loja = await nomeLoja(c.local_id).catch(() => "");
  if (c.provedor === "stone") {
    const sk = await credStone(c.empresa_id);
    const corpo = corpoStone(c, referencia(c.id), loja);
    let r = await stone(sk, "/orders", { method: "POST", body: corpo }, `beep-criar-${c.id}`);
    if (r.status === 0 || r.status >= 500) r = await stone(sk, "/orders", { method: "POST", body: corpo }, `beep-criar-${c.id}`); // mesma chave: repetir é seguro
    return r;
  }
  const r = await criarOrdem(c, tk, loja, `beep-criar-${c.id}`);
  // segurança: se o Mercado Pago recusar o pedido com o nome da loja (400 = nada foi criado), cobra do jeito antigo,
  // com outra chave fixa (o corpo mudou). Assim o nome nunca impede uma venda.
  if (loja && r.status === 400) return await criarOrdem(c, tk, "", `beep-criar-${c.id}-sn`);
  return r;
}

async function estaMuda(serie: string) {
  const { data } = await db.from("cobrancas_cartao").select("criado_em, atualizado_em, status, status_detail, webhook_ok, erro, cliente_app_id").eq("provedor", "connecttef").eq("terminal_id", serie)
    .gte("criado_em", new Date(Date.now() - 2 * 3600_000).toISOString()).order("criado_em", { ascending: false }).limit(20);
  return maquininhaMuda((data ?? []) as any, Date.now());
}

async function cancelarNoMp(c: any, tk: string) {
  if (c.provedor === "connecttef") {
    // tira da fila / aborta enquanto a maquininha pede o cartão (PagBank e Stone). O aceite não prova que não houve
    // pagamento: se depois chegar "pagamento.aprovado", a cobrança volta para aprovada e a venda é gravada (aplicarOrdem).
    const cnpj = await cnpjEmpresa(c.empresa_id);
    const r = await ctef((await credCtef(c.empresa_id)).chave, "/v1/queue-removals", { referencia: crypto.randomUUID(), documentoCliente: cnpj, referenciaOperacao: c.id });
    const fim = decidirRemocao(r, Date.now() - Date.parse(c.criado_em));
    if (fim === "esperar") return { ...r, ok: false, corpo: { mensagem: msgCtef(r) } };
    return { ok: true, status: 200, corpo: { status: fim === "cancelado" ? "cancelado_api" : SEM_CONFIRMACAO } };
  }
  if (c.provedor === "stone") {
    // só cancela o que ainda não foi pago; o pedido some da maquininha em até 1 minuto
    return await stone(await credStone(c.empresa_id), `/orders/${encodeURIComponent(c.mp_order_id)}/closed`, { method: "PATCH", body: JSON.stringify({ status: "canceled" }) }, `beep-cancelar-${c.id}`);
  }
  const headers: Record<string, string> = c.forma === "pix" ? {} : { "x-allow-cancelable-status": "at_terminal" };
  return await mp(tk, `/v1/orders/${encodeURIComponent(c.mp_order_id)}/cancel`, { method: "POST", headers }, `beep-cancelar-${c.id}`);
}

const resposta = (c: any) => ({ cobranca: c.id, status: c.status, detalhe: c.status_detail, mensagem: motivo(c.status_detail, c.status), total: c.valor, bandeira: c.bandeira, venda_gravada: !!c.venda_gravada, venda_id: c.venda_id });

// ---------- aviso do Mercado Pago (webhook, tópico "order") ----------
async function webhook(req: Request) {
  const url = new URL(req.url);
  let b: any = {};
  try { b = await req.json(); } catch { /* corpo vazio */ }
  const dataId = String(url.searchParams.get("data.id") ?? b?.data?.id ?? "").slice(0, 80);
  const tipo = String(b?.type ?? url.searchParams.get("type") ?? "").slice(0, 40);

  // acha a cobrança: pelo id do pedido ou, se o aviso chegou antes de guardarmos o id, pela referência externa
  let { data: cob } = dataId ? await db.from("cobrancas_cartao").select("*").eq("mp_order_id", dataId).maybeSingle() : { data: null as any };
  if (!cob) {
    const id = cobrancaDaReferencia(b?.data?.external_reference);
    if (id) cob = (await db.from("cobrancas_cartao").select("*").eq("id", id).maybeSingle()).data;
  }
  // pedido de "sinal" (teste de conexão que mantém a maquininha acordada): não é venda, só confirma o aviso
  let empresaSinal: string | null = null;
  if (!cob) {
    const m = /^beepsinal([0-9a-f]{32})$/i.exec(String(b?.data?.external_reference ?? ""));
    if (m) {
      const h = m[1].toLowerCase();
      const { data: ds } = await db.from("dispositivos").select("empresa_id").eq("id", `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`).maybeSingle();
      empresaSinal = ds?.empresa_id ?? null;
    }
  }
  const cred = cob ? await credencial(cob.empresa_id) : empresaSinal ? await credencial(empresaSinal) : { token: "", segredo: GLOBAL() ? (Deno.env.get("MP_WEBHOOK_SECRET") ?? "").trim() : "" };
  const valido = await assinaturaValida({ segredo: cred.segredo, cabecalho: req.headers.get("x-signature"), requestId: req.headers.get("x-request-id"), dataId });
  // aviso inválido não guarda o corpo (evita encher a tabela com lixo de quem não é o Mercado Pago)
  await db.from("mp_webhooks").insert({ tipo, data_id: dataId || null, valido, corpo: valido ? b : null });
  if (!valido) return new Response("assinatura inválida", { status: 401 });
  if (!cob || !cred.token) return new Response("ok", { status: 200 });

  // a fonte da verdade é sempre a consulta ao Mercado Pago, nunca o corpo do aviso
  if (!cob.mp_order_id) {
    const r = await mp(cred.token, `/v1/orders/${encodeURIComponent(dataId)}`);
    if (!r.ok || cobrancaDaReferencia(r.corpo?.external_reference) !== cob.id) return new Response("ok", { status: 200 });
    const { data } = await db.from("cobrancas_cartao").update({ mp_order_id: dataId }).eq("id", cob.id).is("mp_order_id", null).select("*").maybeSingle();
    if (data) cob = data;
  }
  await db.from("cobrancas_cartao").update({ webhook_ok: true }).eq("id", cob.id);
  await atualizar(cob, cred.token, true); // forçado: também pega estorno feito depois da aprovação
  return new Response("ok", { status: 200 });
}

// ---------- aviso da Stone (webhook do Stone Connect: charge.paid, charge.refunded, order.*) ----------
// O corpo do aviso nunca é confiado: ele só diz qual pedido mudou, e o servidor consulta a Stone com a chave da empresa.
async function webhookStone(req: Request) {
  let b: any = {};
  try { b = await req.json(); } catch { /* corpo vazio */ }
  const tipo = String(b?.type ?? "").slice(0, 40);
  const d = b?.data ?? {};
  const orderId = String((String(tipo).startsWith("order.") ? d.id : d.order?.id) ?? "").slice(0, 80);
  const { data: cob } = /^or_[A-Za-z0-9]{6,60}$/.test(orderId) ? await db.from("cobrancas_cartao").select("*").eq("provedor", "stone").eq("mp_order_id", orderId).maybeSingle() : { data: null as any };
  await db.from("mp_webhooks").insert({ tipo: ("stone:" + tipo).slice(0, 60), data_id: orderId || null, valido: !!cob, corpo: cob ? b : null });
  if (!cob) return new Response("ok", { status: 200 });
  await db.from("cobrancas_cartao").update({ webhook_ok: true }).eq("id", cob.id);
  await atualizar(cob, "", true);
  return new Response("ok", { status: 200 });
}

// cobrança anterior deste caixa que ficou aberta: tenta encerrar antes de abrir outra
// ---------- aviso do ConnectTEF (pagamento.aprovado / pagamento.recusado) ----------
// A cobrança é achada pela referência (= id da cobrança); o aviso só vale com o token da empresa dela
// (Authorization: Bearer, cadastrado no portal do ConnectTEF) e tem de bater com o CNPJ e a maquininha do caixa.
// Repetir o aviso é seguro.
// A doc pede resposta em 1 a 2 s: o aviso é guardado e respondido na hora; a venda é gravada logo em seguida.
async function webhookCtef(req: Request) {
  const aut = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  let b: any = {};
  try { b = await req.json(); } catch { /* corpo vazio */ }
  const tipo = String(b?.tipo ?? req.headers.get("x-connecttef-event-type") ?? "").slice(0, 40);
  const d = b?.dados ?? {};
  const ref = String(d.referencia ?? "").slice(0, 36);
  const { data: cob } = uuidOk(ref) ? await db.from("cobrancas_cartao").select("*").eq("id", ref).eq("provedor", "connecttef").maybeSingle() : { data: null as any };
  const autorizado = !!cob && tokenValido(aut, (await credCtef(cob.empresa_id)).token);
  const confere = autorizado && String(d.smartposId ?? "") === String(cob.terminal_id ?? "") && String(d.documentoCliente ?? "").replace(/\D/g, "") === await cnpjEmpresa(cob.empresa_id);
  await db.from("mp_webhooks").insert({ tipo: ("connecttef:" + tipo).slice(0, 60), data_id: ref || null, valido: confere, corpo: autorizado ? b : null });
  if (cob && !autorizado) return new Response("unauthorized", { status: 401 });
  if (!confere || !tipo.startsWith("pagamento.")) return new Response("ok", { status: 200 });
  const processar = (async () => {
    await db.from("cobrancas_cartao").update({ webhook_ok: true }).eq("id", cob.id);
    const c = await aplicarOrdem(cob, b);
    if (c.status === "aprovado" && !c.venda_gravada) await gravarVenda(c);
  })().catch(() => { /* o caixa consulta de novo e grava; a conferência das 8h também vê */ });
  // deno-lint-ignore no-explicit-any
  const er = (globalThis as any).EdgeRuntime;
  if (er?.waitUntil) er.waitUntil(processar); else await processar;
  return new Response("ok", { status: 200 });
}

// a venda desta cobrança (ainda aberta) já foi paga por outra tentativa? Encerra esta (maquininha ou QR do Pix) e devolve a paga
async function jaPaga(c: any, tk: string) {
  if (FINAIS.has(c.status)) return null;
  const { data: paga } = await db.from("cobrancas_cartao").select("*").eq("venda_id", c.venda_id).eq("status", "aprovado").neq("id", c.id).maybeSingle();
  if (!paga) return null;
  await encerrarAnterior(c, tk);
  return await atualizar(paga, tk);
}

async function encerrarAnterior(a: any, tk: string) {
  if (!a.mp_order_id) {
    // ficou em "criando": pergunta de novo com a mesma chave; se o pedido existe, volta o mesmo
    const r = await enviarOrdem(a, tk);
    if (r.ok && r.corpo?.id) {
      const { data } = await db.from("cobrancas_cartao").update({ mp_order_id: String(r.corpo.id) }).eq("id", a.id).select("*").single();
      a = data ?? { ...a, mp_order_id: String(r.corpo.id) };
    } else if (r.status >= 400 && r.status < 500) {
      const { data } = await db.from("cobrancas_cartao").update({ status: "falhou", erro: msgMp(r), atualizado_em: agora() }).eq("id", a.id).select("*").single();
      return data ?? a;
    } else if (a.provedor === "connecttef" && Date.now() - Date.parse(a.criado_em) > 180_000) return await aplicarOrdem(a, { status: SEM_CONFIRMACAO }); // não prende o caixa
    else return a; // sem resposta: não dá para saber, continua aberta
  }
  a = await atualizar(a, tk);
  if (FINAIS.has(a.status)) return a;
  const r = await cancelarNoMp(a, tk);
  if (r.ok && r.corpo?.status) a = await aplicarOrdem(a, r.corpo);
  if (!FINAIS.has(a.status)) a = await atualizar(a, tk);
  return a;
}

// ---------- app do cliente: Pix no próprio celular ----------
// Vale quando a loja libera a compra no app, para clientes selecionados, para vendas travadas
// e na contingência (caixa da loja sem internet). A regra de quem pode comprar fica no banco (app_perm).
async function clienteSessao(req: Request, caixa?: unknown) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (tok.length < 30) return null;
  const { data: s } = await db.from("sessoes_cliente").select("cliente_id, expira_em").eq("token_hash", await sha256(tok)).maybeSingle();
  if (!s || new Date(s.expira_em) < new Date()) return null;
  const { data: c } = await db.from("clientes_app").select("id, empresa_id, local_id, ativo").eq("id", s.cliente_id).maybeSingle();
  if (!c || !c.ativo) return null;
  const { data: perm, error } = await db.rpc("app_perm", { p_cliente: c.id, p_caixa: uuidOk(caixa) ? caixa : null });
  if (error || !perm) return null;
  return { c, perm: perm as { compra: boolean; pendente: boolean; contingencia: boolean; maquininha?: boolean } };
}

// preços sempre do servidor, só produtos à venda nesta loja
async function calcularApp(c: any, itensIn: any[]) {
  const itens = Array.isArray(itensIn) ? itensIn.slice(0, 60) : [];
  if (!itens.length) return { erro: "Carrinho vazio" };
  const ids = itens.map((i: any) => i.produto_id).filter(uuidOk);
  const { data: precos } = await db.from("precos_local").select("produto_id, preco, ativo_no_mix, produtos!inner(custo, empresa_id, ativo, idade_minima)").eq("local_id", c.local_id).in("produto_id", ids);
  const mapa = new Map((precos ?? []).map((p: any) => [p.produto_id, p]));
  let total = 0, maior18 = false;
  const linhas: any[] = [];
  for (const [k, i] of itens.entries()) {
    const p: any = mapa.get(i.produto_id);
    const q = Number(i.quantidade);
    if (!p || !p.ativo_no_mix || !p.produtos.ativo || p.produtos.empresa_id !== c.empresa_id) return { erro: "Um produto do carrinho não está à venda nesta loja" };
    if (!Number.isInteger(q) || q <= 0 || q > 99) return { erro: "Quantidade inválida" };
    if ((p.produtos.idade_minima ?? 0) >= 18) maior18 = true;
    total += p.preco * q;
    linhas.push({ seq: k + 1, produto_id: i.produto_id, quantidade: q, preco_unit: p.preco, custo_unit: p.produtos.custo });
  }
  const pr = await aplicarPromocoes(db, c.local_id, linhas);
  total -= pr.desconto;
  if (total <= 0) return { erro: "Valor inválido" };
  return { total, linhas: pr.linhas, maior18 };
}

// compra do app (carrinho novo ou venda que a loja deixou para o cliente pagar): confere tudo no servidor.
// Devolve { r } com a resposta de erro, ou os dados da compra. Vale para o Pix, o cartão e a maquininha da loja
// (podeComprar: a maquininha tem liberação própria, perm.maquininha).
async function prepararCompraApp(s: any, b: Record<string, any>, podeComprar = !!s.perm.compra): Promise<{ r: Response } | { vendaId: string; calc: any; maior18: string | null }> {
  const erroR = (m: string, st = 400, extra: Record<string, unknown> = {}) => ({ r: erro(m, st, extra) });
  const okR = (j: unknown) => ({ r: json(j) });
  const travada = uuidOk(b.venda_id);
  const vendaId = travada ? b.venda_id : b.pedido;
  if (!uuidOk(vendaId)) return erroR("Pedido inválido");
  let calc: any;
  if (travada) {
    if (!s.perm.pendente) return erroR("Venda não encontrada", 404);
    const { data: v } = await db.from("vendas").select("id, total, status").eq("id", vendaId).eq("cliente_app_id", s.c.id).eq("origem", "pendente_app").maybeSingle();
    if (!v) return erroR("Venda não encontrada", 404);
    if (v.status === "paga") return okR({ status: "aprovado", venda_gravada: true, total: v.total, repetida: true });
    if (v.status !== "aberta") return erroR("Esta venda foi cancelada pela loja");
    const { data: its } = await db.from("venda_itens").select("seq, produto_id, quantidade, preco_unit, custo_unit, produtos(idade_minima)").eq("venda_id", v.id).order("seq");
    calc = { total: v.total, maior18: (its ?? []).some((i: any) => (i.produtos?.idade_minima ?? 0) >= 18),
      linhas: (its ?? []).map((i: any) => ({ seq: i.seq, produto_id: i.produto_id, quantidade: Number(i.quantidade), preco_unit: i.preco_unit, custo_unit: i.custo_unit })) };
  } else {
    if (!podeComprar) return erroR("A compra pelo celular não está liberada agora. Pague no caixa da loja.", 403);
    const { data: ja } = await db.from("vendas").select("id, total, cliente_app_id").eq("id", vendaId).maybeSingle();
    if (ja) return ja.cliente_app_id === s.c.id ? okR({ status: "aprovado", venda_gravada: true, total: ja.total, repetida: true }) : erroR("Pedido inválido");
    calc = await calcularApp(s.c, b.itens);
    if (calc.erro) return erroR(calc.erro);
    const cp = await aplicarCupom(db, s.c.empresa_id, s.c.local_id, b.cupom, calc.linhas, "app:" + s.c.id);
    if (cp && "erro" in cp) return erroR(cp.erro, 409, { cupom_invalido: true });
    if (cp && cp.total <= 0) return erroR("Com este cupom a compra fica sem valor: toque em Finalizar com cupom.", 409, { cupom_zera: true });
    if (cp) calc = { ...calc, total: cp.total, linhas: cp.linhas, cupom_id: cp.cupom_id, desconto: cp.desconto };
  }
  // bebida alcoólica: no celular vale a declaração de 18 anos ou mais, feita na hora da compra
  const maior18 = dataOk(b.maior18_em);
  if (calc.maior18 && !maior18) return erroR("Confirme que você tem 18 anos ou mais para comprar este produto.", 428, { maior18: true });
  return { vendaId, calc, maior18 };
}

// ---------- cartão no app do cliente: cliente e cartões guardados no Mercado Pago ----------
// O PagNow guarda só o id do cliente no Mercado Pago (clientes_app.mp_customer_id). Número, validade e nome
// do cartão ficam no Mercado Pago; o código de segurança não fica em lugar nenhum e é pedido a cada compra.
const CARTAO_DESLIGADO = () => Deno.env.get("MP_CARTAO_APP_DESLIGADO") === "true";
const chaveCache = new Map<string, { pk: string; t: number }>();
async function chavePublica(empresaId: string) {
  const c = chaveCache.get(empresaId);
  if (c && Date.now() - c.t < 60_000) return c.pk;
  const { data } = await db.from("integracoes_pagamento_dados").select("public_key").eq("empresa_id", empresaId).eq("provedor", "mercadopago").maybeSingle();
  const pk = String(data?.public_key ?? "").trim();
  chaveCache.set(empresaId, { pk, t: Date.now() });
  return pk;
}
async function clienteMp(s: any, tk: string, criar: boolean): Promise<string | null> {
  const { data: c } = await db.from("clientes_app").select("mp_customer_id").eq("id", s.c.id).maybeSingle();
  if (c?.mp_customer_id) return c.mp_customer_id;
  if (!criar) return null;
  const email = emailClienteMp(s.c.id);
  let r = await mp(tk, "/v1/customers", { method: "POST", body: JSON.stringify({ email, description: "Cliente do app PagNow" }) }, `beep-cliente-${s.c.id}`);
  let id = r.ok && r.corpo?.id ? String(r.corpo.id) : null;
  if (!id) {
    // já existe (criado antes, mas a resposta se perdeu): o e-mail é único deste cliente, então é ele mesmo
    r = await mp(tk, `/v1/customers/search?email=${encodeURIComponent(email)}`);
    const achado = r.ok ? (r.corpo?.results ?? []).find((x: any) => String(x?.email ?? "").toLowerCase() === email) : null;
    id = achado?.id ? String(achado.id) : null;
  }
  if (!id || !idMpOk(id)) return null;
  const { data: up } = await db.from("clientes_app").update({ mp_customer_id: id }).eq("id", s.c.id).is("mp_customer_id", null).select("mp_customer_id").maybeSingle();
  return up?.mp_customer_id ?? id;
}
async function cartoesDo(cid: string, tk: string) {
  const r = await mp(tk, `/v1/customers/${encodeURIComponent(cid)}/cards`);
  if (!r.ok || !Array.isArray(r.corpo)) return null;
  return r.corpo.map(lerCartaoSalvo).filter((c: any) => c.id && c.final);
}

// ---------- maquininhas de um caixa (usadas pelo caixa e pelo "pagar na maquininha" do app) ----------
// Mercado Pago Point, Stone Smart (Stone Connect) e ConnectTEF (Smart POS, ex.: Moderninha Smart 2).
// A principal cobra primeiro; a outra é a reserva (o caixa troca sozinho se a principal não responder).
// Para integrar outra adquirente direto (ex.: PagBank), basta acrescentar aqui e em enviarOrdem/cancelarNoMp/aplicarOrdem.
async function maquininhasDoCaixa(d: any, temToken: boolean) {
  const terminal = d.mp_terminal_id || (TESTE() ? TERMINAL_VIRTUAL : null);
  const sk = d.stone_serial && stoneLigada() ? await credStone(d.empresa_id) : "";
  const prontas: Record<string, boolean> = { mercadopago: temToken && !!terminal, stone: sk.length > 10 && !!d.stone_serial, connecttef: !!d.connecttef_smartpos && ctefLigada() && (await credCtef(d.empresa_id)).chave.length > 20 };
  const ordem = ["mercadopago", "stone", "connecttef"];
  const principal = prontas[d.maquininha_principal] ? d.maquininha_principal as string : ordem.find((k) => prontas[k]) ?? null;
  const reserva = principal ? ordem.find((k) => k !== principal && prontas[k]) ?? null : null;
  const serie = (prov: string | null): string | null => prov === "stone" ? String(d.stone_serial) : prov === "connecttef" ? String(d.connecttef_smartpos) : terminal;
  return { prontas, principal, reserva, terminal, serie };
}

// uma maquininha faz uma cobrança por vez. Enquanto a cobrança de outro (do caixa ou de um celular) for recente, ela está ocupada;
// depois deste tempo a cobrança foi abandonada (celular fechado, tablet desligado) e quem chega encerra e assume.
const OCUPADA_APP_MS = 3 * 60_000 + 15_000; // o app desiste em 3 min
const OCUPADA_CAIXA_MS = 5 * 60_000; // o caixa desiste em 4 min
async function liberarMaquininha(serie: string, minha: (a: any) => boolean, tk: string): Promise<"livre" | "ocupada"> {
  const { data: abertas } = await db.from("cobrancas_cartao").select("*").eq("terminal_id", serie).in("status", ABERTOS);
  for (const a of (abertas ?? []).filter((x: any) => !minha(x))) {
    if (Date.now() - Date.parse(a.criado_em) < (a.cliente_app_id ? OCUPADA_APP_MS : OCUPADA_CAIXA_MS)) return "ocupada";
    if (!FINAIS.has((await encerrarAnterior(a, tk)).status)) return "ocupada"; // se foi paga, a venda dela é gravada aqui
  }
  return "livre";
}

// ---------- app do cliente: pagar na maquininha da loja ----------
// O cliente monta a compra no celular e passa o cartão na maquininha do caixa. A cobrança fica no nome do cliente (cliente_app_id),
// sem caixa (dispositivo_id nulo), com a série da maquininha em terminal_id. A venda entra como "app_cliente".
const OLHE = "A maquininha não confirmou o seu cartão. Se ela mostrou APROVADO, não pague de novo: fale com a loja. Se não mostrou, toque em pagar outra vez.";
const DESISTENCIAS_MAX = 4; // cobranças abandonadas por um cliente em 15 min: protege a maquininha de quem brinca com ela à distância
async function maquininhasDaLoja(s: any, temToken: boolean) {
  if (!s.perm.maquininha) return [];
  const { data } = await db.from("dispositivos").select("id, empresa_id, local_id, nome, ativo, mp_terminal_id, stone_serial, connecttef_smartpos, maquininha_principal")
    .eq("local_id", s.c.local_id).eq("empresa_id", s.c.empresa_id).eq("ativo", true).order("nome");
  const l: { d: any; prov: string; serie: string; guia: string | null }[] = [];
  for (const d of data ?? []) {
    if (!d.mp_terminal_id && !d.stone_serial && !d.connecttef_smartpos) continue;
    const m = await maquininhasDoCaixa(d, temToken);
    const serie = m.principal ? m.serie(m.principal) : null;
    if (!m.principal || !serie || l.some((x) => x.serie === serie)) continue;
    l.push({ d, prov: m.principal, serie, guia: m.principal === "connecttef" ? "connecttef" : /^PAX_Q92__/i.test(serie) ? "q92" : null });
  }
  return l;
}

async function appMaquininhaPagar(s: any, b: Record<string, any>, tk: string) {
  const forma = b.forma === "debito" ? "debito" : b.forma === "credito" ? "credito" : null;
  if (!forma) return erro("Escolha crédito ou débito");
  // loja certa: o app manda a loja que o cliente confirmou (QR lido ou escolhida na lista). Se não for a mesma do servidor,
  // nada é cobrado. E só entram maquininhas de caixas desta loja (maquininhasDaLoja).
  if (!uuidOk(b.loja) || b.loja !== s.c.local_id) return erro("Confirme em qual loja você está antes de pagar.", 409, { loja_mudou: true });
  const maqs = await maquininhasDaLoja(s, tk.length > 20);
  if (!maqs.length) return erro("O pagamento na maquininha pelo celular não está disponível agora. Pague no caixa da loja.", 409);
  const m = maqs.length === 1 && !b.maquina ? maqs[0] : maqs.find((x) => x.d.id === b.maquina);
  if (!m) return erro("Escolha a maquininha", 409, { escolher: true });

  const pc = await prepararCompraApp(s, b, true);
  if ("r" in pc) return pc.r;
  const { vendaId, calc, maior18 } = pc;
  if (calc.total < 100) return erro("Valor mínimo no cartão: R$ 1,00.", 409);
  const nome = await nomeLoja(s.c.local_id).catch(() => "");
  const responder = (c: any) => json({ ...resposta(c), maquina: m.d.nome, guia: m.guia, loja: nome });

  const { data: aprovada } = await db.from("cobrancas_cartao").select("*").eq("venda_id", vendaId).eq("status", "aprovado").maybeSingle();
  if (aprovada) return responder(await atualizar(aprovada, tk));

  const { count: desistencias } = await db.from("cobrancas_cartao").select("id", { count: "exact", head: true }).eq("cliente_app_id", s.c.id)
    .not("terminal_id", "is", null).or("status.in.(cancelado,expirado),status_detail.eq." + SEM_CONFIRMACAO).gte("criado_em", new Date(Date.now() - 15 * 60_000).toISOString());
  if ((desistencias ?? 0) >= DESISTENCIAS_MAX) return erro("Muitas cobranças canceladas em pouco tempo. Aguarde 15 minutos ou pague no caixa da loja.", 429);

  if (m.prov === "connecttef" && await estaMuda(m.serie)) return erro("A maquininha desta loja está sem comunicação agora. Pague com Pix.", 409);

  // outro pagamento deste cliente em aberto: encerra antes (nunca cobra duas vezes)
  const { data: abertas } = await db.from("cobrancas_cartao").select("*").eq("cliente_app_id", s.c.id).in("status", ABERTOS);
  for (const a0 of abertas ?? []) {
    // toque duplo ou app reaberto: a mesma cobrança já está na maquininha
    if (a0.venda_id === vendaId && a0.terminal_id === m.serie && a0.forma === forma && a0.valor === calc.total && Date.now() - Date.parse(a0.criado_em) < OCUPADA_APP_MS) return responder(await atualizar(a0, tk));
    if (cartaoOnline(a0) && !a0.mp_order_id && Date.now() - Date.parse(a0.criado_em) < 45_000) return erro("Seu pagamento ainda está sendo processado. Aguarde um instante.", 409);
    const a = await encerrarAnterior(a0, tk);
    if (a.status === "aprovado") {
      if (a.venda_id === vendaId) return responder(a);
      return erro("Seu pagamento anterior foi aprovado e já está registrado. Confira o histórico de compras.", 409);
    }
    if (a.status_detail === SEM_CONFIRMACAO && a.venda_id === vendaId) return erro(OLHE, 409);
    if (!FINAIS.has(a.status)) return erro("A maquininha ainda está com a sua cobrança anterior. Cancele na maquininha e tente de novo.", 409);
  }

  const OCUPADA = "A maquininha está em uso por outro cliente. Aguarde um instante e tente de novo.";
  if (await liberarMaquininha(m.serie, (a) => a.cliente_app_id === s.c.id, tk) === "ocupada") return erro(OCUPADA, 409, { ocupada: true });
  // o sinal que mantém a Point acordada leva alguns segundos com um teste na tela dela
  if (m.prov === "mercadopago") {
    const { data: sinal } = await db.from("point_sinais").select("id").eq("terminal_id", m.serie).is("status_final", null).is("erro", null).gte("criado_em", new Date(Date.now() - 30_000).toISOString()).limit(1);
    if (sinal?.length) return erro(OCUPADA, 409, { ocupada: true });
  }

  const { data: cob, error } = await db.from("cobrancas_cartao").insert({
    empresa_id: s.c.empresa_id, local_id: s.c.local_id, dispositivo_id: null, cliente_app_id: s.c.id, venda_id: vendaId, forma,
    valor: calc.total, itens: calc.linhas, iniciada_em: agora(), maior18_em: maior18, terminal_id: m.serie, provedor: m.prov, status: "criando",
    cupom_id: calc.cupom_id ?? null, desconto: calc.desconto ?? 0,
  }).select("*").single();
  if (error?.code === "23505") return erro(OCUPADA, 409, { ocupada: true }); // o caixa chegou no mesmo instante
  if (error || !cob) return erro("Não foi possível registrar o pagamento", 500);

  const r = await enviarOrdem(cob, tk);
  if (r.status === 0) {
    // não sabemos se chegou na maquininha: o app acompanha esta cobrança e, se cancelar, o servidor confere antes
    noFundo(avisarFalha(m.d, cob, m.prov, `compra pelo app: sem resposta ao enviar a cobrança (${msgMp(r)})`));
    const { data: c0 } = await db.from("cobrancas_cartao").update({ erro: msgMp(r), atualizado_em: agora() }).eq("id", cob.id).select("*").single();
    return responder(c0 ?? cob);
  }
  if (!r.ok || !r.corpo?.id) {
    const t = m.prov === "stone" ? msgStone(r) : m.prov === "connecttef" ? msgCtef(r) : msgMp(r);
    await db.from("cobrancas_cartao").update({ status: "falhou", erro: t, atualizado_em: agora() }).eq("id", cob.id);
    noFundo(avisarFalha(m.d, cob, m.prov, `compra pelo app: a maquininha não recebeu a cobrança (${t})`));
    return erro("A maquininha não recebeu a cobrança. Tente de novo ou pague no caixa da loja.", 502);
  }
  const { data: c1 } = await db.from("cobrancas_cartao").update({ mp_order_id: String(r.corpo.id), erro: null, atualizado_em: agora() }).eq("id", cob.id).select("*").single();
  return responder(await aplicarOrdem(c1 ?? { ...cob, mp_order_id: String(r.corpo.id) }, r.corpo));
}

async function appCliente(req: Request, b: Record<string, any>) {
  const s = await clienteSessao(req, b.caixa);
  if (!s) return erro("Entre de novo no app", 401);
  const tk = (await credencial(s.c.empresa_id)).token;
  // a maquininha da loja pode ser de outra adquirente: essas ações não dependem do Mercado Pago
  if (b.acao === "app_maquininha_info") return json({ maquinas: (await maquininhasDaLoja(s, tk.length > 20)).map((m) => ({ id: m.d.id, nome: m.d.nome })) });
  if (b.acao === "app_maquininha_pagar") return appMaquininhaPagar(s, b, tk);
  if (tk.length <= 20 && !["app_status", "app_cancelar", "app_cupom", "app_cliente_viu"].includes(b.acao)) return erro("O Pix pelo app ainda não está disponível nesta loja. Pague no caixa.", 503);
  const minha = async (id: unknown) => uuidOk(id) ? (await db.from("cobrancas_cartao").select("*").eq("id", id).eq("cliente_app_id", s.c.id).maybeSingle()).data : null;

  if (b.acao === "app_pix") {
    if (Deno.env.get("MP_PIX_DESLIGADO") === "true") return erro("Pix desligado no momento", 409);
    const pc = await prepararCompraApp(s, b);
    if ("r" in pc) return pc.r;
    const { vendaId, calc, maior18 } = pc;

    const { data: aprovada } = await db.from("cobrancas_cartao").select("*").eq("venda_id", vendaId).eq("status", "aprovado").maybeSingle();
    if (aprovada) return json(resposta(await atualizar(aprovada, tk)));
    // um Pix aberto por cliente: encerra o anterior antes de gerar outro
    const { data: abertas } = await db.from("cobrancas_cartao").select("*").eq("cliente_app_id", s.c.id).in("status", ABERTOS);
    for (const a0 of abertas ?? []) {
      const a = await encerrarAnterior(a0, tk);
      if (a.status === "aprovado") {
        if (a.venda_id === vendaId) return json(resposta(a));
        return erro("Seu Pix anterior foi aprovado e já está registrado. Confira o histórico de compras.", 409);
      }
      if (a.status_detail === SEM_CONFIRMACAO && a.venda_id === vendaId) return erro(OLHE, 409);
      if (!FINAIS.has(a.status)) return erro("Ainda há um Pix seu em andamento. Aguarde um instante e tente de novo.", 409);
    }

    const { data: cob, error } = await db.from("cobrancas_cartao").insert({
      empresa_id: s.c.empresa_id, local_id: s.c.local_id, dispositivo_id: null, cliente_app_id: s.c.id, venda_id: vendaId, forma: "pix",
      valor: calc.total, itens: calc.linhas, iniciada_em: agora(), maior18_em: maior18, terminal_id: null, status: "criando", contingencia: !!s.perm.contingencia,
      cupom_id: calc.cupom_id ?? null, desconto: calc.desconto ?? 0,
    }).select("*").single();
    if (error?.code === "23505") return erro("Ainda há um Pix seu em andamento. Aguarde um instante e tente de novo.", 409);
    if (error || !cob) return erro("Não foi possível registrar o pagamento", 500);
    const r = await enviarOrdem(cob, tk);
    if (r.status === 0) {
      await db.from("cobrancas_cartao").update({ erro: msgMp(r), atualizado_em: agora() }).eq("id", cob.id);
      return erro("Sem resposta do Mercado Pago. Tente de novo.", 504);
    }
    if (!r.ok || !r.corpo?.id) {
      await db.from("cobrancas_cartao").update({ status: "falhou", erro: msgMp(r), atualizado_em: agora() }).eq("id", cob.id);
      return erro("O Mercado Pago não gerou o Pix. Tente de novo.", 502);
    }
    const { data: c1 } = await db.from("cobrancas_cartao").update({ mp_order_id: String(r.corpo.id), erro: null, atualizado_em: agora() }).eq("id", cob.id).select("*").single();
    const fim = await aplicarOrdem(c1 ?? { ...cob, mp_order_id: String(r.corpo.id) }, r.corpo);
    const pix = lerPix(r.corpo);
    if (!pix.qr && !pix.img && !FINAIS.has(fim.status)) {
      await cancelarNoMp(fim, tk);
      await atualizar(fim, tk, true);
      return erro("O Mercado Pago não devolveu o código do Pix. Tente de novo.", 502);
    }
    return json({ ...resposta(fim), pix_qr: pix.qr, pix_qr_img: pix.img });
  }

  // cupom no carrinho do app: só confere e devolve o desconto (nada é gravado)
  if (b.acao === "app_cupom") {
    const calc: any = await calcularApp(s.c, b.itens);
    if (calc.erro) return erro(calc.erro);
    const cp = await aplicarCupom(db, s.c.empresa_id, s.c.local_id, b.cupom, calc.linhas, "app:" + s.c.id);
    if (!cp) return erro("Digite o código do cupom");
    if ("erro" in cp) return erro(cp.erro, 409);
    return json({ ok: true, cupom: { codigo: cp.codigo, nome: cp.nome, subtotal: cp.subtotal, desconto: cp.desconto, total: cp.total } });
  }

  // compra que o cupom deixa em R$ 0,00: grava sem Pix e sem nota
  if (b.acao === "app_finalizar_cupom") {
    if (!s.perm.compra) return erro("A compra pelo celular não está liberada agora. Pague no caixa da loja.", 403);
    if (!uuidOk(b.pedido)) return erro("Pedido inválido");
    const calc: any = await calcularApp(s.c, b.itens);
    if (calc.erro) return erro(calc.erro);
    if (calc.maior18 && !dataOk(b.maior18_em)) return erro("Confirme que você tem 18 anos ou mais para comprar este produto.", 428, { maior18: true });
    const { data: r, error } = await db.rpc("gravar_venda_cupom", {
      p_venda: b.pedido, p_empresa: s.c.empresa_id, p_local: s.c.local_id, p_dispositivo: null, p_cliente_app: s.c.id, p_codigo: codigoCupom(b.cupom),
      p_linhas: calc.linhas, p_iniciada: null, p_teste: false, p_contingencia: !!s.perm.contingencia, p_quem: "app:" + s.c.id,
    });
    if (error || !r) return erro("Não foi possível registrar a compra agora. Tente de novo.", 500);
    if (r.erro) return erro(r.erro, 409);
    return json({ status: "aprovado", venda_gravada: true, total: 0, desconto: r.desconto ?? null, repetida: !!r.repetida });
  }

  if (b.acao === "app_status") {
    const c = await minha(b.cobranca);
    if (!c) return erro("Pagamento não encontrado", 404);
    return json(resposta(await jaPaga(c, tk) ?? await atualizar(c, tk)));
  }

  if (b.acao === "app_cancelar") {
    const c0 = await minha(b.cobranca);
    if (!c0) return erro("Pagamento não encontrado", 404);
    let c = await atualizar(c0, tk);
    if (FINAIS.has(c.status)) return json(resposta(c));
    // maquininha: confere se a cobrança chegou nela antes de dar como cancelada
    if (c.terminal_id) return json(resposta(await encerrarAnterior(c, tk)));
    if (!c.mp_order_id) {
      const { data } = await db.from("cobrancas_cartao").update({ status: "cancelado", status_detail: "canceled_by_api", atualizado_em: agora() }).eq("id", c.id).eq("status", "criando").is("mp_order_id", null).select("*").maybeSingle();
      return json(resposta(data ?? c));
    }
    const r = await cancelarNoMp(c, tk);
    if (r.ok && r.corpo?.status) c = await aplicarOrdem(c, r.corpo);
    if (!FINAIS.has(c.status)) c = await atualizar(c, tk);
    return json(resposta(c));
  }

  // a maquininha não confirmou e o cliente viu APROVADO nela: avisa a loja para conferir
  if (b.acao === "app_cliente_viu") {
    const c = await minha(b.cobranca);
    if (!c) return erro("Pagamento não encontrado", 404);
    if (c.status_detail === SEM_CONFIRMACAO && !String(c.erro ?? "").includes(VIU_APROVADO)) {
      const { data: dv } = await db.from("dispositivos").select("id").eq("empresa_id", c.empresa_id).eq("connecttef_smartpos", c.terminal_id).eq("ativo", true).limit(1).maybeSingle();
      if (dv) noFundo(avisarFalha(dv, c, c.provedor, VIU_APROVADO, true));
    }
    return json(resposta(c));
  }

  // ---------- cartão (crédito ou débito online) ----------
  if (b.acao === "app_cartao_info") {
    const pk = await chavePublica(s.c.empresa_id);
    const disponivel = !CARTAO_DESLIGADO() && /^APP_USR-[A-Za-z0-9-]{20,}$/.test(pk) && (s.perm.compra || s.perm.pendente);
    if (!disponivel) return json({ disponivel: false });
    const cid = await clienteMp(s, tk, false);
    return json({ disponivel: true, public_key: pk, cartoes: cid ? (await cartoesDo(cid, tk)) ?? [] : [] });
  }

  if (b.acao === "app_cartao_salvar") {
    if (CARTAO_DESLIGADO()) return erro("Pagamento com cartão desligado no momento. Use o Pix.", 409);
    if (!tokenCartaoOk(b.token)) return erro("Confira os dados do cartão");
    const cid = await clienteMp(s, tk, true);
    if (!cid) return erro("O Mercado Pago não respondeu. Tente de novo.", 502);
    const atuais = (await cartoesDo(cid, tk)) ?? [];
    if (atuais.length >= 5) return erro("Você já tem 5 cartões salvos. Remova um em Conta › Meus cartões.", 409);
    const r = await mp(tk, `/v1/customers/${encodeURIComponent(cid)}/cards`, { method: "POST", body: JSON.stringify({ token: b.token }) });
    if (!r.ok || !r.corpo?.id) return erro(r.status === 0 ? "O Mercado Pago não respondeu. Tente de novo." : "O Mercado Pago não aceitou este cartão. Confira os dados.", r.status === 0 ? 504 : 400);
    return json({ ok: true, cartao: lerCartaoSalvo(r.corpo) });
  }

  if (b.acao === "app_cartao_remover") {
    if (!idMpOk(b.cartao_id)) return erro("Cartão inválido");
    const cid = await clienteMp(s, tk, false);
    if (!cid) return erro("Cartão não encontrado", 404);
    const r = await mp(tk, `/v1/customers/${encodeURIComponent(cid)}/cards/${encodeURIComponent(b.cartao_id)}`, { method: "DELETE" });
    if (!r.ok && r.status !== 404) return erro("Não consegui remover agora. Tente de novo.", 502);
    return json({ ok: true, cartoes: (await cartoesDo(cid, tk)) ?? [] });
  }

  if (b.acao === "app_cartao_pagar") {
    if (CARTAO_DESLIGADO()) return erro("Pagamento com cartão desligado no momento. Use o Pix.", 409);
    if (!tokenCartaoOk(b.token)) return erro("Confira os dados do cartão");
    const pk = await chavePublica(s.c.empresa_id);
    if (!pk) return erro("O cartão pelo app ainda não está disponível nesta loja. Use o Pix.", 409);
    // cartão salvo: bandeira, tipo e CPF do titular vêm do Mercado Pago (e só vale cartão deste cliente)
    let metodo: string, tipo: "credit_card" | "debit_card", cpf: string | null, cid: string | null = null;
    if (b.cartao_id != null) {
      if (!idMpOk(b.cartao_id)) return erro("Cartão inválido");
      cid = await clienteMp(s, tk, false);
      const r = cid ? await mp(tk, `/v1/customers/${encodeURIComponent(cid)}/cards/${encodeURIComponent(b.cartao_id)}`) : null;
      if (!r?.ok || String(r.corpo?.id ?? "") !== String(b.cartao_id)) return erro("Cartão não encontrado. Cadastre de novo.", 404);
      const pm = r.corpo.payment_method ?? {};
      metodo = String(pm.id ?? ""); tipo = tipoCartaoOk(pm.payment_type_id) ? pm.payment_type_id : "credit_card";
      cpf = cpfOk(r.corpo.cardholder?.identification?.number);
    } else {
      if (!metodoOk(b.metodo) || !tipoCartaoOk(b.tipo)) return erro("Confira os dados do cartão");
      metodo = b.metodo; tipo = b.tipo; cpf = cpfOk(b.cpf);
      cid = await clienteMp(s, tk, false);
    }
    if (!metodoOk(metodo)) return erro("Bandeira do cartão não aceita. Use outro cartão ou o Pix.");

    const pc = await prepararCompraApp(s, b);
    if ("r" in pc) return pc.r;
    const { vendaId, calc, maior18 } = pc;
    if (calc.total < 100) return erro("Valor mínimo no cartão: R$ 1,00. Use o Pix.", 409);

    const { data: aprovada } = await db.from("cobrancas_cartao").select("*").eq("venda_id", vendaId).eq("status", "aprovado").maybeSingle();
    if (aprovada) return json(resposta(await atualizar(aprovada, tk)));
    const { data: abertas } = await db.from("cobrancas_cartao").select("*").eq("cliente_app_id", s.c.id).in("status", ABERTOS);
    for (const a0 of abertas ?? []) {
      // um cartão sendo cobrado agora mesmo (toque duplo): espera em vez de abrir outro
      if (cartaoOnline(a0) && !a0.mp_order_id && Date.now() - new Date(a0.criado_em).getTime() < 45_000) return erro("Seu pagamento ainda está sendo processado. Aguarde um instante.", 409);
      const a = await encerrarAnterior(a0, tk);
      if (a.status === "aprovado") {
        if (a.venda_id === vendaId) return json(resposta(a));
        return erro("Seu pagamento anterior foi aprovado e já está registrado. Confira o histórico de compras.", 409);
      }
      if (a.status_detail === SEM_CONFIRMACAO && a.venda_id === vendaId) return erro(OLHE, 409);
      if (!FINAIS.has(a.status)) return erro("Ainda há um pagamento seu em andamento. Aguarde um instante e tente de novo.", 409);
    }

    const { data: cob, error } = await db.from("cobrancas_cartao").insert({
      empresa_id: s.c.empresa_id, local_id: s.c.local_id, dispositivo_id: null, cliente_app_id: s.c.id, venda_id: vendaId, forma: tipo === "debit_card" ? "debito" : "credito",
      valor: calc.total, itens: calc.linhas, iniciada_em: agora(), maior18_em: maior18, terminal_id: null, status: "criando", contingencia: !!s.perm.contingencia,
      cupom_id: calc.cupom_id ?? null, desconto: calc.desconto ?? 0, bandeira: metodo,
    }).select("*").single();
    if (error?.code === "23505") return erro("Ainda há um pagamento seu em andamento. Aguarde um instante e tente de novo.", 409);
    if (error || !cob) return erro("Não foi possível registrar o pagamento", 500);

    const loja = await nomeLoja(s.c.local_id).catch(() => "");
    const corpo = corpoCartaoOnline(cob, { token: b.token, metodo, tipo, email: emailClienteMp(s.c.id), customerId: cid, cpf, loja });
    let r = await mp(tk, "/v1/orders", { method: "POST", body: corpo }, `beep-criar-${cob.id}`);
    if (r.status === 0 || r.status >= 500) r = await mp(tk, "/v1/orders", { method: "POST", body: corpo }, `beep-criar-${cob.id}`); // mesma chave: não cobra duas vezes
    if (r.status === 0) {
      // não sabemos se cobrou: fica aberta; o aviso do Mercado Pago (webhook) acha pela referência e grava a venda se aprovou
      await db.from("cobrancas_cartao").update({ erro: msgMp(r), atualizado_em: agora() }).eq("id", cob.id);
      return erro("O Mercado Pago demorou para responder. Aguarde: se o pagamento passar, a compra aparece aprovada.", 504, { cobranca: cob.id, pendente: true });
    }
    // recusa do cartão vem como 4xx com o pedido junto (status failed) ou só com o erro
    const ordem = r.corpo?.id ? r.corpo : r.corpo?.data?.id ? r.corpo.data : null;
    if (!ordem) {
      const det = String(r.corpo?.errors?.[0]?.code ?? r.corpo?.errors?.[0]?.details?.[0] ?? "").slice(0, 80) || null;
      const { data: f } = await db.from("cobrancas_cartao").update({ status: "recusado", status_detail: det, erro: msgMp(r), atualizado_em: agora() }).eq("id", cob.id).select("*").single();
      const m = motivo(det, "recusado");
      return erro(m && m !== "Pagamento recusado" ? m : "Pagamento não aprovado. Confira os dados do cartão ou use o Pix.", 402, { cobranca: cob.id, status: f?.status ?? "recusado" });
    }
    const { data: c1 } = await db.from("cobrancas_cartao").update({ mp_order_id: String(ordem.id), erro: null, atualizado_em: agora() }).eq("id", cob.id).select("*").single();
    let fim = await aplicarOrdem(c1 ?? { ...cob, mp_order_id: String(ordem.id) }, ordem);
    if (fim.status === "aprovado") fim = await atualizar(fim, tk);
    return json(resposta(fim));
  }

  return erro("Ação desconhecida");
}

const ctxAtendente = { db, json, erro, sha256, uuidOk, agora, credencial, enviarOrdem, aplicarOrdem, atualizar, cancelarNoMp, encerrarAnterior, msgMp };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  // imagem do QR do Pix gerado pelo atendente (link assinado, enviado como foto no WhatsApp)
  if (req.method === "GET" && new URL(req.url).searchParams.has("qr")) return qrImagem(ctxAtendente, new URL(req.url));
  if (req.method !== "POST") return erro("use POST", 405);
  if (new URL(req.url).searchParams.get("wh") === "1") return webhook(req);
  if (new URL(req.url).searchParams.get("wh") === "stone") return webhookStone(req);
  if (new URL(req.url).searchParams.get("wh") === "connecttef") return webhookCtef(req);

  let b: Record<string, any>;
  try { b = await req.json(); } catch { return erro("JSON inválido"); }
  if (typeof b.acao === "string" && b.acao.startsWith("app_")) return appCliente(req, b);
  // atendente externo (INOV Chat / WhatsApp): consulta produtos e cobra por Pix com a chave do atendente da empresa
  if (typeof b.acao === "string" && b.acao.startsWith("atendente_")) return atendente(ctxAtendente, req, b);
  const d = await aparelho(req);
  if (!d) return erro("Aparelho não autorizado. Ative de novo.", 401);
  // cobrança que já estava na maquininha quando a pausa entrou: acompanha e cancela normalmente
  if (!d.ativo && !["status", "cancelar", "sem_resposta", "cliente_viu"].includes(b.acao)) return json({ erro: PAUSADA, pausada: true }, 423);
  const acao = b.acao;
  const tk = (await credencial(d.empresa_id)).token; // token desta empresa, só nesta requisição
  const temToken = tk.length > 20;
  const { prontas, principal, reserva, terminal, serie } = await maquininhasDoCaixa(d, temToken);

  // o caixa pergunta se já pode cobrar no cartão
  if (acao === "config") return json({ provedor: principal ?? "mercadopago", pronto: !!principal, principal, reserva, mp_pronto: prontas.mercadopago, stone_pronto: prontas.stone, stone_serial: d.stone_serial ?? null, connecttef_pronto: prontas.connecttef, connecttef_smartpos: d.connecttef_smartpos ?? null, pix: temToken && Deno.env.get("MP_PIX_DESLIGADO") !== "true", credencial: temToken, terminal, teste: TESTE() || terminal === TERMINAL_VIRTUAL });

  // acompanhar e cancelar uma cobrança da Stone ou do ConnectTEF não dependem do Mercado Pago
  const semMp = (p: unknown) => p === "stone" || p === "connecttef";
  let cartaoStone = acao === "iniciar" && b.forma !== "pix" && semMp(b.maquininha === "reserva" ? reserva : principal);
  if (!temToken && ["status", "cancelar", "sem_resposta", "cliente_viu"].includes(acao) && uuidOk(b.cobranca)) {
    const { data: cs } = await db.from("cobrancas_cartao").select("provedor").eq("id", b.cobranca).eq("dispositivo_id", d.id).maybeSingle();
    cartaoStone = semMp(cs?.provedor);
  }
  if (!temToken && !cartaoStone) return erro("Credencial do Mercado Pago ainda não cadastrada. O dono cadastra no Painel, em Configurações.", 503);

  // configuração: maquininhas da conta
  if (acao === "terminais") {
    const r = await mp(tk, "/terminals/v1/list?limit=50&offset=0");
    if (!r.ok) return erro("Mercado Pago recusou a consulta das maquininhas", 502, { detalhe: msgMp(r) });
    const lista = (r.corpo?.data?.terminals ?? r.corpo?.terminals ?? r.corpo?.results ?? []).map((t: any) => ({ id: t.id, modo: t.operating_mode ?? null, loja: t.store_id ?? null, caixa: t.pos_id ?? null }));
    if (TESTE() && !lista.some((t: any) => t.id === TERMINAL_VIRTUAL)) lista.push({ id: TERMINAL_VIRTUAL, modo: "PDV", virtual: true });
    return json({ terminais: lista, atual: d.mp_terminal_id });
  }

  // configuração: liga esta maquininha a este caixa e coloca no modo PDV
  if (acao === "vincular") {
    const id = String(b.terminal_id ?? "").trim();
    if (!/^[A-Z0-9_]{6,80}$/i.test(id)) return erro("Maquininha inválida");
    if (id === TERMINAL_VIRTUAL && !TESTE()) return erro("A maquininha virtual só existe no modo teste");
    let aviso: string | null = null;
    if (id !== TERMINAL_VIRTUAL) {
      const r = await mp(tk, "/terminals/v1/setup", { method: "PATCH", body: JSON.stringify({ terminals: [{ id, operating_mode: "PDV" }] }) });
      if (!r.ok) aviso = `Não consegui ativar o modo PDV (${msgMp(r)}). Reinicie a maquininha e tente de novo.`;
    }
    await db.from("dispositivos").update({ mp_terminal_id: id }).eq("id", d.id);
    return json({ ok: true, terminal: id, aviso, reiniciar: !aviso && id !== TERMINAL_VIRTUAL });
  }

  // sinal para a maquininha não entrar em descanso: o caixa parado pergunta a cada 5 min e o servidor manda a cada PASSO_SINAL min.
  // Manda um pedido de R$ 1,00 ("teste de conexão"), espera aparecer na maquininha e cancela na hora.
  // Nunca vira venda; se alguém pagar por engano nesses segundos, estorna na hora.
  if (acao === "acordar") {
    if (!terminal || terminal === TERMINAL_VIRTUAL) return json({ ok: false, motivo: "sem_maquininha" });
    const { data: aberta } = await db.from("cobrancas_cartao").select("id").or(`dispositivo_id.eq.${d.id},terminal_id.eq.${terminal}`).in("status", ABERTOS).limit(1);
    if (aberta?.length) return json({ ok: false, motivo: "cobranca_aberta" });
    // intervalo: PASSO_SINAL min (o caixa pergunta a cada 5 min e o servidor decide)
    const agoraMs = Date.now();
    // noite: 22h às 6h de Brasília (UTC-3), 5 em 5 min; após as 5h, a primeira venda aprovada encerra
    const brt = new Date(agoraMs - 3 * 3600_000);
    const hBrt = brt.getUTCHours();
    let passo = PASSO_SINAL;
    if (hBrt >= 22 || hBrt < 6) {
      let vendeu = false;
      if (hBrt === 5) { // só entre 5h e 6h (às 22h–23h o dia ainda é o de antes)
        // a partir das 5h, a primeira venda aprovada devolve o sinal ao padrão
        const cincoH = Date.UTC(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate(), 5) + 3 * 3600_000;
        const { data: va } = await db.from("cobrancas_cartao").select("id").eq("dispositivo_id", d.id).eq("status", "aprovado").gte("criado_em", new Date(cincoH).toISOString()).limit(1);
        vendeu = !!va?.length;
      }
      if (!vendeu) passo = PASSO_SINAL_NOITE;
    }
    const gapMin = passo - 1;
    // última vez que a Point trabalhou: último sinal ou última cobrança no cartão deste caixa
    const { data: us } = await db.from("point_sinais").select("criado_em").eq("dispositivo_id", d.id).order("criado_em", { ascending: false }).limit(1);
    const { data: uc } = await db.from("cobrancas_cartao").select("criado_em").eq("dispositivo_id", d.id).neq("forma", "pix").order("criado_em", { ascending: false }).limit(1);
    const ultMs = Math.max(us?.[0] ? Date.parse(us[0].criado_em) : 0, uc?.[0] ? Date.parse(uc[0].criado_em) : 0);
    if (agoraMs - ultMs < gapMin * 60_000) return json({ ok: false, motivo: "cedo", intervalo_min: gapMin + 1 });
    const { data: sin } = await db.from("point_sinais").insert({ dispositivo_id: d.id, terminal_id: terminal }).select("id").single();
    const reg = async (x: Record<string, unknown>) => { if (sin) await db.from("point_sinais").update(x).eq("id", sin.id); };
    const ini = Date.now();
    const ref = "beepsinal" + d.id.replace(/-/g, "");
    const r = await mp(tk, "/v1/orders", { method: "POST", body: JSON.stringify({
      type: "point", external_reference: ref, description: "Teste de conexao", expiration_time: "PT3M",
      transactions: { payments: [{ amount: "1.00" }] },
      config: { point: { terminal_id: terminal, print_on_terminal: "no_ticket" }, payment_method: { default_type: "debit_card" } },
    }) }, `beep-sinal-${sin?.id ?? ini}`);
    if (!r.ok || !r.corpo?.id) { await reg({ erro: msgMp(r) }); return json({ ok: false, motivo: "mp_recusou", detalhe: msgMp(r) }); }
    const oid = String(r.corpo.id);
    let st = String(r.corpo.status ?? ""), chegou = false, ms: number | null = null;
    for (let i = 0; i < 6 && st === "created"; i++) {
      await new Promise((z) => setTimeout(z, 1500));
      const q = await mp(tk, `/v1/orders/${encodeURIComponent(oid)}`);
      if (q.ok) st = String(q.corpo?.status ?? st);
    }
    if (st !== "created") { chegou = true; ms = Date.now() - ini; }
    // espera alguns segundos sem cancelar: a maquininha que vai recusar a próxima compra cancela o teste sozinha
    let recusou = false;
    if (st === "at_terminal") {
      const ate = Date.now() + ESPERA_RECUSA;
      while (st === "at_terminal" && Date.now() < ate) {
        await new Promise((z) => setTimeout(z, 1500));
        const q = await mp(tk, `/v1/orders/${encodeURIComponent(oid)}`);
        if (q.ok) st = String(q.corpo?.status ?? st);
      }
      recusou = st === "canceled"; // ninguém pediu o cancelamento: foi a maquininha
    }
    const cancelar = (n: number) => mp(tk, `/v1/orders/${encodeURIComponent(oid)}/cancel`, { method: "POST", headers: { "x-allow-cancelable-status": "at_terminal" } }, `beep-sinal-cancelar-${oid}-${n}`);
    if (st === "created" || st === "at_terminal") {
      const c1 = await cancelar(1);
      st = String(c1.corpo?.status ?? st);
      if (!c1.ok) { await new Promise((z) => setTimeout(z, 1500)); const c2 = await cancelar(2); st = String(c2.corpo?.status ?? st); }
    }
    await new Promise((z) => setTimeout(z, 1200));
    const fim = await mp(tk, `/v1/orders/${encodeURIComponent(oid)}`);
    if (fim.ok) st = String(fim.corpo?.status ?? st);
    let estornado = false;
    if (st === "processed") { // alguém pagou o teste: devolve na hora
      const e = await mp(tk, `/v1/orders/${encodeURIComponent(oid)}/refund`, { method: "POST" }, `beep-sinal-estorno-${oid}`);
      estornado = e.ok;
      if (e.ok) st = String(e.corpo?.status ?? "refunded");
    }
    // recusou: avisa o dono/gerente no celular para tocarem em Atualizar na maquininha antes de a loja abrir.
    // De madrugada (antes das 5h) só registra; o primeiro sinal depois das 5h avisa. No máximo 1 aviso a cada 3 h.
    let avisou = false;
    if (recusou && hBrt >= 5 && hBrt < 22) {
      const { count } = await db.from("point_sinais").select("id", { count: "exact", head: true }).eq("dispositivo_id", d.id)
        .eq("avisou", true).gte("criado_em", new Date(Date.now() - AVISO_RECUSA_MIN * 60_000).toISOString());
      if (!count) {
        try {
          const { data: chave } = await db.rpc("fiscal_chave_interna");
          const r = await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/avisos", {
            method: "POST", signal: AbortSignal.timeout(15_000),
            headers: { "Content-Type": "application/json", "x-beep-interno": String(chave ?? "") },
            body: JSON.stringify({ acao: "caixa", dispositivo: d.id, evento: "maquininha", tipo: "recusa", desde: new Date(ini).toISOString() }),
          });
          avisou = r.ok;
        } catch { /* aviso é extra: nunca atrapalha o sinal */ }
      }
    }
    await reg({ chegou, ms, mp_order_id: oid, status_final: st, estornado, recusou, avisou });
    return json({ ok: true, chegou, ms, status: st, estornado, recusou });
  }

  // 1) inicia a cobrança: calcula o total e manda para a maquininha
  if (acao === "iniciar") {
    if (!uuidOk(b.venda_id)) return erro("id da venda inválido");
    const forma = b.forma === "debito" ? "debito" : b.forma === "credito" ? "credito" : b.forma === "pix" ? "pix" : null;
    if (!forma) return erro("Forma de pagamento inválida");
    if (forma === "pix" && Deno.env.get("MP_PIX_DESLIGADO") === "true") return erro("Pix desligado no momento", 409);
    const prov = forma === "pix" ? "mercadopago" : (b.maquininha === "reserva" ? reserva : principal);
    if (forma !== "pix" && !prov) return erro("Nenhuma maquininha ligada a este caixa", 409);
    const term = forma === "pix" ? null : serie(prov);
    // maquininha que aprova e não avisa: melhor mandar para o Pix do que cobrar e não registrar
    if (prov === "connecttef" && term && temToken && Deno.env.get("MP_PIX_DESLIGADO") !== "true" && await estaMuda(term)) return erro("A maquininha está sem comunicação agora. Toque em Outra forma e pague com Pix.", 409, { maquininha_muda: true });
    const { data: vendida } = await db.from("vendas").select("id").eq("id", b.venda_id).maybeSingle();
    if (vendida) return erro("Esta venda já foi paga", 409);
    const { data: aprovada } = await db.from("cobrancas_cartao").select("*").eq("venda_id", b.venda_id).eq("status", "aprovado").maybeSingle();
    if (aprovada) return json(resposta(await atualizar(aprovada, tk))); // já pagou: só termina de gravar

    // uma cobrança aberta por caixa: encerra a anterior que tenha ficado pendurada
    const { data: abertas } = await db.from("cobrancas_cartao").select("*").eq("dispositivo_id", d.id).in("status", ABERTOS);
    for (const a0 of abertas ?? []) {
      const a = await encerrarAnterior(a0, tk);
      if (a.status === "aprovado") {
        if (a.venda_id === b.venda_id) return json(resposta(a));
        return erro("Há um pagamento aprovado de outra compra neste caixa. Ele já foi registrado.", 409, { cobranca: a.id });
      }
      if (a.status_detail === SEM_CONFIRMACAO && a.venda_id === b.venda_id) return json(resposta(a)); // o caixa pergunta ao cliente antes de cobrar de novo
      if (!FINAIS.has(a.status)) return erro("A maquininha ainda está com a cobrança anterior. Cancele na maquininha e tente de novo.", 409, { cobranca: a.id });
    }

    // a maquininha pode estar com a compra de um cliente pelo celular: espera ela terminar
    const OCUPADA = "A maquininha está em uso por um cliente pagando pelo celular. Aguarde um instante e tente de novo" + (temToken && Deno.env.get("MP_PIX_DESLIGADO") !== "true" ? ", ou pague com Pix." : ".");
    if (term && await liberarMaquininha(term, (a) => a.dispositivo_id === d.id, tk) === "ocupada") return erro(OCUPADA, 409, { ocupada: true });

    const c0: any = await calcular(d, b.itens, forma);
    if (c0.erro) return erro(c0.erro);
    // cupom de desconto: o valor cobrado já sai com o desconto, calculado aqui
    const cp = await aplicarCupom(db, d.empresa_id, d.local_id, b.cupom, c0.linhas, "caixa:" + d.id);
    if (cp && "erro" in cp) return erro(cp.erro, 409, { cupom_invalido: true });
    if (cp && cp.total <= 0) return erro("Com este cupom a compra fica sem valor: toque em Finalizar com cupom.", 409, { cupom_zera: true });
    if (cp && forma !== "pix" && cp.total < 100) return erro("Valor mínimo no cartão: R$ 1,00. Pague com Pix.");
    const { data: cob, error } = await db.from("cobrancas_cartao").insert({
      empresa_id: d.empresa_id, local_id: d.local_id, dispositivo_id: d.id, venda_id: b.venda_id, forma, valor: cp ? cp.total : c0.total, itens: cp ? cp.linhas : c0.linhas,
      cupom_id: cp ? cp.cupom_id : null, desconto: cp ? cp.desconto : 0,
      iniciada_em: dataOk(b.iniciada_em), maior18_em: dataOk(b.maior18_em), terminal_id: term, provedor: prov, status: "criando",
    }).select("*").single();
    if (error?.code === "23505") return /maquininha/.test(error.message) ? erro(OCUPADA, 409, { ocupada: true }) : erro("Já há um pagamento em andamento neste caixa", 409);
    if (error || !cob) {
      noFundo(avisarFalha(d, { forma, valor: cp ? cp.total : c0.total }, prov, "o servidor do PagNow não conseguiu registrar a cobrança"));
      return erro("Não foi possível registrar a cobrança", 500);
    }

    const r = await enviarOrdem(cob, tk);
    const marca = prov === "stone" ? "da Stone" : prov === "connecttef" ? "do ConnectTEF" : "do Mercado Pago";
    if (r.status === 0) {
      // não sabemos se a maquininha recebeu: a cobrança fica "criando" e a próxima tentativa reencontra o pedido pela mesma chave
      await db.from("cobrancas_cartao").update({ erro: msgMp(r), atualizado_em: agora() }).eq("id", cob.id);
      noFundo(avisarFalha(d, cob, prov, `sem resposta ${marca} ao enviar a cobrança (${msgMp(r)})`));
      return erro(`Sem resposta ${marca}. Tente de novo.`, 504, { cobranca: cob.id });
    }
    if (!r.ok || !r.corpo?.id) {
      const m = prov === "stone" ? msgStone(r) : prov === "connecttef" ? msgCtef(r) : msgMp(r);
      await db.from("cobrancas_cartao").update({ status: "falhou", erro: m, atualizado_em: agora() }).eq("id", cob.id);
      noFundo(avisarFalha(d, cob, prov, `${forma === "pix" ? "o Mercado Pago não gerou o Pix" : "a maquininha não recebeu a cobrança"} (${m})`));
      return erro((forma === "pix" ? "O Mercado Pago não gerou o Pix: " : "A maquininha não recebeu a cobrança: ") + m, 502);
    }
    const { data: c1 } = await db.from("cobrancas_cartao").update({ mp_order_id: String(r.corpo.id), erro: null, atualizado_em: agora() }).eq("id", cob.id).select("*").single();
    const fim = await aplicarOrdem(c1 ?? { ...cob, mp_order_id: String(r.corpo.id) }, r.corpo);
    if (forma !== "pix") return json(resposta(fim));
    const pix = lerPix(r.corpo);
    if (!pix.img && !pix.qr && !FINAIS.has(fim.status)) {
      // sem QR não há como pagar: cancela para não deixar um Pix aberto
      await cancelarNoMp(fim, tk);
      await atualizar(fim, tk, true);
      noFundo(avisarFalha(d, fim, "mercadopago", "o Mercado Pago não devolveu o QR do Pix"));
      return erro("O Mercado Pago não devolveu o QR do Pix. Tente de novo.", 502);
    }
    return json({ ...resposta(fim), pix_qr: pix.qr, pix_qr_img: pix.img });
  }

  // 1a) a maquininha não confirmou e o cliente diz que ela mostrou APROVADO: a compra dele terminou (não paga de novo).
  // A palavra do cliente não vira venda: o dono é avisado para conferir o dinheiro, e o aviso atrasado ainda grava sozinho.
  if (acao === "cliente_viu") {
    if (!uuidOk(b.cobranca)) return erro("cobrança inválida");
    const { data: c } = await db.from("cobrancas_cartao").select("*").eq("id", b.cobranca).eq("dispositivo_id", d.id).maybeSingle();
    if (!c) return erro("Cobrança não encontrada", 404);
    if (c.status_detail === SEM_CONFIRMACAO && !String(c.erro ?? "").includes(VIU_APROVADO)) noFundo(avisarFalha(d, c, c.provedor, VIU_APROVADO, true));
    return json(resposta(c));
  }

  // 1b) a cobrança não chegou na maquininha em 20 s (tela apagada, desligada ou sem internet): o caixa já orientou o cliente;
  // aqui marca a cobrança e avisa o dono/gerente no celular, no máximo 1 aviso por caixa a cada 30 min
  if (acao === "sem_resposta") {
    if (!uuidOk(b.cobranca)) return erro("cobrança inválida");
    const { data: c } = await db.from("cobrancas_cartao").select("id, status, forma, criado_em, erro, provedor").eq("id", b.cobranca).eq("dispositivo_id", d.id).maybeSingle();
    // ConnectTEF não avisa quando a cobrança chega na maquininha: fica "na_maquininha" desde o pedido. O caixa só chama aos 30 s sem resposta.
    const ctef = c?.provedor === "connecttef";
    const pendente = ctef ? ["criando", "aguardando", "na_maquininha"] : ["criando", "aguardando"];
    if (!c || c.forma === "pix" || !pendente.includes(c.status) || Date.now() - Date.parse(c.criado_em) < (ctef ? 25_000 : 15_000)) return json({ ok: false });
    if (String(c.erro ?? "").startsWith(SEM_RESPOSTA)) return json({ ok: true, repetido: true });
    const { count } = await db.from("cobrancas_cartao").select("id", { count: "exact", head: true }).eq("dispositivo_id", d.id)
      .like("erro", SEM_RESPOSTA + "%").gte("criado_em", new Date(Date.now() - 30 * 60_000).toISOString());
    await db.from("cobrancas_cartao").update({ erro: SEM_RESPOSTA }).eq("id", c.id);
    let avisou = false;
    if (!count) {
      try {
        const { data: chave } = await db.rpc("fiscal_chave_interna");
        const r = await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/avisos", {
          method: "POST", signal: AbortSignal.timeout(15_000),
          headers: { "Content-Type": "application/json", "x-beep-interno": String(chave ?? "") },
          body: JSON.stringify({ acao: "caixa", dispositivo: d.id, evento: "maquininha", desde: c.criado_em, ...(ctef ? { tipo: "connecttef" } : {}) }),
        });
        avisou = r.ok;
      } catch { /* aviso é extra: nunca atrapalha a venda */ }
    }
    return json({ ok: true, avisou });
  }

  // 2) o caixa acompanha o pagamento
  if (acao === "status") {
    if (!uuidOk(b.cobranca)) return erro("cobrança inválida");
    const { data: c } = await db.from("cobrancas_cartao").select("*").eq("id", b.cobranca).eq("dispositivo_id", d.id).maybeSingle();
    if (!c) return erro("Cobrança não encontrada", 404);
    // o aprovado atrasado da tentativa anterior chegou com a segunda na tela: tira a segunda da maquininha e termina a compra
    const paga = await jaPaga(c, tk);
    return json(resposta(paga ?? await atualizar(c, tk)));
  }

  // 3) cancelar (o cliente desistiu ou o caixa expirou)
  if (acao === "cancelar") {
    if (!uuidOk(b.cobranca)) return erro("cobrança inválida");
    const { data: c0 } = await db.from("cobrancas_cartao").select("*").eq("id", b.cobranca).eq("dispositivo_id", d.id).maybeSingle();
    if (!c0) return erro("Cobrança não encontrada", 404);
    let c = await atualizar(c0, tk);
    if (FINAIS.has(c.status)) return json({ ...resposta(c), pedido: "ja_terminou" });
    if (!c.mp_order_id && c.provedor !== "connecttef") { // no ConnectTEF o pedido pode ter chegado mesmo sem resposta: tira pela referência
      const { data } = await db.from("cobrancas_cartao").update({ status: "cancelado", status_detail: "canceled_by_api", atualizado_em: agora() }).eq("id", c.id).eq("status", "criando").is("mp_order_id", null).select("*").maybeSingle();
      return json({ ...resposta(data ?? c), pedido: data ? "ok" : "nao_cancelou" });
    }
    const r = await cancelarNoMp(c, tk);
    // 200 = cancelado na hora; 202 = pedido aceito (a maquininha confirma em seguida, pela consulta ou pelo aviso)
    if (r.ok && r.corpo?.status) c = await aplicarOrdem(c, r.corpo);
    if (!FINAIS.has(c.status)) c = await atualizar(c, tk);
    if (c.status_detail === SEM_CONFIRMACAO && c.terminal_id && await estaMuda(c.terminal_id)) noFundo(avisarFalha(d, c, c.provedor, "a maquininha não está respondendo ao caixa. O cartão parou por 30 minutos e o caixa oferece o Pix. Reinicie a maquininha e confira o extrato", true));
    return json({ ...resposta(c), pedido: FINAIS.has(c.status) ? "ok" : r.status === 202 ? "cancelamento_pedido" : "nao_cancelou" });
  }

  return erro("Ação desconhecida");
});
