// Venda do PagNow pelo site (página /assinar/) e mensalidades, com o Mercado Pago da INOV 360.
// Sem login: info, cnpj, contrato, criar. Com o token da assinatura (link do cliente): ver, status, pix, cartao, trocar_cartao, mudar_pix.
// Com login do Painel: minha, cancelar (dono) e equipe_* (só kit_admins). Interno: rotina. Aviso do Mercado Pago: ?wh=1.
// - Preço, valor proporcional e texto do contrato saem sempre daqui; o navegador só confirma o que leu (SHA-256 do texto).
// - O número do cartão nunca passa por aqui: o navegador manda dois tokens de uso único (1º pagamento e cobrança mensal).
// - Aviso do Mercado Pago só diz o que mudou; quem decide é a consulta feita aqui com a credencial.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { assinaturaValida, cpfOk, iguais, lerOrdem, lerPix, metodoOk, motivo, tokenCartaoOk } from "../_shared/mp.ts";
import { brl, cnpjValido, corpoCartao, corpoPix, corpoRecorrente, faturaDaRef, fmtCnpj, fmtCpf, lerMensalidade, mesSeguinte, refFatura } from "../_shared/assinatura.ts";
import { montar } from "../_shared/contrato-texto.js";
import { nfceContrato } from "../_shared/nfce-estados.js";
import { CARTAS, diaDaSuspensao } from "../_shared/aviso-assinatura.ts";
import { enviar as enviarCarta } from "../_shared/smtp.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const MP = Deno.env.get("MP_API") ?? "https://api.mercadopago.com";
const PAGINA = "https://app.pagnow.com.br/assinar/";
const ORIGENS = ["https://app.pagnow.com.br", "https://pagnow.com.br", "https://www.pagnow.com.br"];
const cors = (req: Request) => {
  const o = req.headers.get("origin") ?? "";
  return { "Access-Control-Allow-Origin": ORIGENS.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) ? o : ORIGENS[0], "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
};
class Recusa extends Error { constructor(m: string, public s = 400) { super(m); } }
const falha = (m: string, s = 400): never => { throw new Recusa(m, s); };
const so = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const texto = (v: unknown, n: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, n);
const agora = () => new Date().toISOString();
const uuidOk = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
async function sha256(t: string) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function rpc(nome: string, args: Record<string, unknown> = {}) {
  const { data, error } = await db.rpc(nome, args);
  if (error) throw new Error(`${nome}: ${error.message}`);
  return data;
}
const FUSO: Record<string, string> = {
  AC: "America/Rio_Branco", AM: "America/Manaus", RR: "America/Boa_Vista", RO: "America/Porto_Velho", MT: "America/Cuiaba", MS: "America/Campo_Grande",
  PA: "America/Belem", AP: "America/Belem", TO: "America/Araguaina", MA: "America/Fortaleza", PI: "America/Fortaleza", CE: "America/Fortaleza",
  RN: "America/Fortaleza", PB: "America/Fortaleza", PE: "America/Recife", AL: "America/Maceio", SE: "America/Maceio", BA: "America/Bahia",
};

// ---------- avisos por e-mail ----------
// Cada carta sai uma vez (tabela assinatura_avisos). Se o e-mail falhar, a marca sai e a rotina do dia seguinte tenta de novo.
const linkDe = (a: any) => PAGINA + "?a=" + a.token;
async function avisar(a: any, chave: string, carta: { assunto: string; texto: string; html: string }): Promise<boolean> {
  const { error } = await db.from("assinatura_avisos").insert({ assinatura_id: a.id, chave });
  if (error) { // já foi, ou começou e parou no meio (aí vale tentar de novo depois de 1 hora)
    const { data: meio } = await db.from("assinatura_avisos").update({ em: agora() }).eq("assinatura_id", a.id).eq("chave", chave).is("enviado_em", null).lt("em", new Date(Date.now() - 3600_000).toISOString()).select("chave");
    if (!meio?.length) return false;
  }
  try {
    const { data } = await db.rpc("email_segredo");
    const c = Array.isArray(data) ? data[0] : data;
    if (!c?.usuario || !c?.senha) throw new Error("e-mail desligado");
    await enviarCarta({ host: "smtp.titan.email", porta: 465, usuario: String(c.usuario), senha: String(c.senha) }, { de: "PagNow", para: a.dados.cliente_email, ...carta });
    await db.from("assinatura_avisos").update({ enviado_em: agora() }).eq("assinatura_id", a.id).eq("chave", chave);
    return true;
  } catch (e) {
    console.error("aviso", chave, String((e as any)?.message ?? e));
    await db.from("assinatura_avisos").delete().eq("assinatura_id", a.id).eq("chave", chave);
    return false;
  }
}
async function avisarEquipe(a: any, f: any) {
  const { data: equipe } = await db.from("kit_admins").select("user_id");
  for (const { user_id } of equipe ?? []) {
    const { data: u } = await db.auth.admin.getUserById(user_id);
    if (u?.user?.email) await avisar({ ...a, dados: { cliente_email: u.user.email } }, `devolvida:${f.competencia}:${user_id}`, CARTAS.devolvida(a.dados.cliente_nome, f));
  }
}
async function avisarMensalidades(hoje: string) {
  const { data } = await db.from("assinaturas").select("*, assinatura_faturas(competencia, vencimento, valor, status)").in("status", ["ativa", "suspensa", "encerrada"]).order("criado_em").limit(1000);
  const fim = Date.now() + 40_000, antes = (n: number) => new Date(Date.parse(hoje + "T12:00:00Z") - n * 86_400_000).toISOString().slice(0, 10);
  for (const a of (data ?? []) as any[]) {
    if (Date.now() > fim) break; // o resto sai na próxima rodada
    const f = a.assinatura_faturas.filter((x: any) => x.status === "aberta").sort((x: any, y: any) => x.competencia < y.competencia ? -1 : 1)[0];
    if (a.status === "encerrada") { if (a.encerrada_em >= antes(7)) await avisar(a, "encerrada", CARTAS.encerrada(linkDe(a), a.assinatura_faturas.filter((x: any) => x.status === "aberta").reduce((s: number, x: any) => s + x.valor, 0))); continue; }
    if (!f) continue;
    if (a.status === "suspensa") { await avisar(a, "suspensa:" + f.competencia, CARTAS.suspensa(f, linkDe(a))); continue; }
    if (f.vencimento <= antes(3)) {
      if (!a.avisado_em && await avisar(a, "atraso:" + f.competencia, CARTAS.atraso(f, linkDe(a), diaDaSuspensao(f.vencimento, hoje)))) await db.from("assinaturas").update({ avisado_em: agora() }).eq("id", a.id).is("avisado_em", null);
    } else if (f.vencimento >= hoje && a.forma === "pix") await avisar(a, "fatura:" + f.competencia, CARTAS.fatura(f, linkDe(a)));
  }
}

// ---------- Mercado Pago ----------
async function credencial() {
  const d = await rpc("assinatura_segredos");
  const l = Array.isArray(d) ? d[0] : d;
  return { token: String(l?.access_token ?? ""), segredo: String(l?.webhook_secret ?? "") };
}
type Resp = { ok: boolean; status: number; corpo: any };
async function mp(tk: string, path: string, init: RequestInit = {}, idem?: string): Promise<Resp> {
  try {
    const r = await fetch(MP + path, { ...init, signal: AbortSignal.timeout(15_000), headers: { Authorization: `Bearer ${tk}`, "Content-Type": "application/json", ...(idem ? { "X-Idempotency-Key": idem } : {}) } });
    return { ok: r.ok, status: r.status, corpo: await r.json().catch(() => ({})) };
  } catch { return { ok: false, status: 0, corpo: {} }; } // sem resposta: não sabemos se chegou
}
const config = async () => (await db.from("assinatura_config").select("*").single()).data as any;
const pronta = (c: any) => !!(c?.token_cofre && c?.webhook_cofre && c?.public_key && c?.contratada_endereco && c?.contratada_rep && cpfOk(c?.contratada_rep_cpf) && c?.atualizado_por);

// ---------- assinatura e faturas ----------
async function porToken(t: unknown) {
  if (typeof t !== "string" || !/^[0-9a-f]{48}$/.test(t)) falha("Assinatura não encontrada. Confira se o link veio completo.", 404);
  const { data } = await db.from("assinaturas").select("*").eq("token", t).maybeSingle();
  return data ?? falha("Assinatura não encontrada. Confira se o link veio completo.", 404);
}
async function faturaAberta(id: string) {
  return (await db.from("assinatura_faturas").select("*").eq("assinatura_id", id).eq("status", "aberta").order("competencia").limit(1).maybeSingle()).data as any;
}
const pagador = (a: any) => ({ nome: a.dados.cliente_nome, email: a.dados.cliente_email, cnpj: so(a.dados.cliente_doc) });
const descricao = (f: any) => `PagNow mensalidade ${String(f.competencia).slice(5, 7)} ${String(f.competencia).slice(0, 4)}`;

// confere um pedido no Mercado Pago e registra o que aconteceu com a fatura dele
async function conferirOrdem(tk: string, ordemId: string) {
  const r = await mp(tk, `/v1/orders/${encodeURIComponent(ordemId)}`);
  if (!r.ok) return null;
  return await registrarOrdem(r.corpo);
}
async function registrarOrdem(corpo: any) {
  const o = lerOrdem(corpo), id = faturaDaRef(o.external_reference);
  if (!id) return null;
  const { data: f } = await db.from("assinatura_faturas").select("*").eq("id", id).maybeSingle();
  if (!f) return null;
  if (o.status === "aprovado") {
    if (o.valor_centavos !== f.valor) { await db.from("assinaturas").update({ erro: `pagamento de valor diferente na ordem ${corpo.id}` }).eq("id", f.assinatura_id); return { ...o, status: "verificar" }; }
    const forma = corpo?.transactions?.payments?.[0]?.payment_method?.type === "credit_card" ? "cartao" : "pix";
    await rpc("assinatura_pagar", { p_fatura: f.id, p_pagamento: String(corpo.id), p_forma: forma });
    // pediu cobrança automática, mas ela não nasceu junto (pagamento que ficou em análise, virada do mês):
    // segue no Pix e o cliente sabe o que fazer. Quando ela nasce logo depois, ligarRecorrente desfaz isto.
    await db.from("assinaturas").update({ forma: "pix", cartao_aviso: SEM_AUTOMATICO }).eq("id", f.assinatura_id).eq("forma", "cartao").is("mp_preapproval_id", null);
    await abrirConta(f.assinatura_id);
  } else if ((o.status === "estornado" || ["refunded", "charged_back"].includes(String(corpo?.status))) && f.mp_payment_id === String(corpo.id)) {
    await devolvida(f);
  }
  return o;
}
const SEM_AUTOMATICO = "A cobrança automática no cartão ainda não está ligada. As próximas mensalidades ficam no Pix até você tocar em Pagar no cartão automático.";
// dinheiro devolvido ou contestado: a conta não é cortada sozinha, a equipe decide
async function devolvida(f: any) {
  if (f.status === "paga") await db.from("assinatura_faturas").update({ status: "estornada" }).eq("id", f.id);
  await db.from("assinaturas").update({ erro: `Mensalidade ${String(f.competencia).slice(5, 7)}/${String(f.competencia).slice(0, 4)} devolvida ou contestada no Mercado Pago. Fale com o cliente.` }).eq("id", f.assinatura_id);
  const { data: a } = await db.from("assinaturas").select("*").eq("id", f.assinatura_id).maybeSingle();
  if (a) await avisarEquipe(a, f).catch((e) => console.error("devolvida", String(e?.message ?? e)));
}
// antes de abrir outra cobrança da mesma fatura: a anterior precisa estar morta
async function encerrarAnterior(tk: string, f: any) {
  if (f.bloqueada_ate && new Date(f.bloqueada_ate) > new Date()) falha("Seu pagamento ainda está sendo processado. Aguarde alguns minutos.", 409);
  if (!f.mp_order_id) return false;
  let o = await conferirOrdem(tk, f.mp_order_id);
  if (o && ["aguardando", "verificar"].includes(o.status)) {
    await mp(tk, `/v1/orders/${encodeURIComponent(f.mp_order_id)}/cancel`, { method: "POST" }, `pagnow-cancela-${f.mp_order_id}`);
    o = await conferirOrdem(tk, f.mp_order_id);
  }
  if (!o) falha("O Mercado Pago não respondeu. Tente de novo em instantes.", 502);
  if (o!.status === "aprovado") return true;
  if (["aguardando", "verificar"].includes(o!.status)) falha("Ainda há um pagamento em andamento. Aguarde um instante e tente de novo.", 409);
  return false;
}
// reserva a fatura para uma cobrança só (toque duplo, duas abas)
async function reservar(f: any, minutos: number) {
  const { data } = await db.from("assinatura_faturas").update({ tentativa: f.tentativa + 1, bloqueada_ate: new Date(Date.now() + minutos * 60_000).toISOString(), recusa: null })
    .eq("id", f.id).eq("status", "aberta").eq("tentativa", f.tentativa).select("*").maybeSingle();
  return data ?? falha("Seu pagamento ainda está sendo processado. Aguarde um instante.", 409);
}

async function gerarPix(a: any, f: any, tk: string) {
  if (f.pix_qr && f.mp_order_id && new Date(f.pix_expira).getTime() > Date.now() + 10 * 60_000) return;
  if (await encerrarAnterior(tk, f)) return;
  const g = await reservar(f, 1);
  const corpo = corpoPix(g, pagador(a), descricao(g)), idem = `pagnow-${g.id}-${g.tentativa}`;
  let r = await mp(tk, "/v1/orders", { method: "POST", body: corpo }, idem);
  if (r.status === 0 || r.status >= 500) r = await mp(tk, "/v1/orders", { method: "POST", body: corpo }, idem);
  const px = lerPix(r.corpo);
  await db.from("assinatura_faturas").update({ bloqueada_ate: null, ...(r.ok && r.corpo?.id ? { mp_order_id: String(r.corpo.id), pix_qr: px.qr, pix_img: px.img, pix_expira: new Date(Date.now() + 23 * 3600_000).toISOString() } : {}) }).eq("id", g.id);
  if (!r.ok || !px.qr) { console.error("pix", r.status, JSON.stringify(r.corpo).slice(0, 400)); falha("O Mercado Pago não gerou o Pix agora. Tente de novo em instantes.", 502); }
}

async function pagarCartao(a: any, f: any, tk: string, b: any) {
  if (!tokenCartaoOk(b.token) || !metodoOk(b.metodo)) falha("Confira os dados do cartão");
  if (await encerrarAnterior(tk, f)) return;
  const g = await reservar(f, 10);
  const corpo = corpoCartao(g, { ...pagador(a), cpf: cpfOk(b.cpf) }, descricao(g), b.token, b.metodo), idem = `pagnow-${g.id}-${g.tentativa}`;
  let r = await mp(tk, "/v1/orders", { method: "POST", body: corpo }, idem);
  if (r.status === 0 || r.status >= 500) r = await mp(tk, "/v1/orders", { method: "POST", body: corpo }, idem);
  const ordem = r.corpo?.id ? r.corpo : r.corpo?.data?.id ? r.corpo.data : null;
  await db.from("assinatura_faturas").update({ pix_qr: null, pix_img: null, ...(ordem ? { mp_order_id: String(ordem.id) } : {}) }).eq("id", g.id);
  // sem resposta: a reserva de 10 minutos segura outra cobrança e o aviso do Mercado Pago resolve
  if (r.status === 0 || r.status >= 500) falha("O Mercado Pago demorou para responder. Aguarde nesta página: se o pagamento passou, ela avança sozinha.", 504);
  const o = ordem ? lerOrdem(ordem) : null;
  if (o?.status === "aprovado") {
    await registrarOrdem({ ...ordem, external_reference: ordem.external_reference ?? refFatura(g.id) });
    // depois de registrar: o início da cobrança mensal conta com o mês que acabou de ser pago
    if (tokenCartaoOk(b.token_mensal) && await semAtraso(a.id)) await ligarRecorrente(a, tk, b.token_mensal);
    return;
  }
  if (o && ["aguardando", "verificar"].includes(o.status)) return; // em análise: a página acompanha
  const m = motivo(o?.status_detail ?? null, "recusado");
  await db.from("assinatura_faturas").update({ bloqueada_ate: null, recusa: m }).eq("id", g.id);
  if (!ordem) console.error("cartao", r.status, JSON.stringify(r.corpo).slice(0, 400));
  falha(m + (/\.$/.test(m) ? "" : ".") , 402);
}

// cobrança automática no cartão, sempre no dia 1º. Se o Mercado Pago não aceitar, a mensalidade segue por Pix e o cliente é avisado.
async function ligarRecorrente(a: any, tk: string, token: string) {
  const inicio = await proximaCobranca(a.id);
  const r = await mp(tk, "/preapproval", { method: "POST", body: corpoRecorrente({ id: a.id, valor: a.preco * a.caixas, caixas: a.caixas }, a.dados.cliente_email, token, inicio, PAGINA + "?a=" + a.token) }, `pagnow-mensal-${token.slice(0, 32)}`);
  const ok = r.ok && r.corpo?.id && r.corpo.status === "authorized";
  if (!ok) console.error("mensal", r.status, JSON.stringify(r.corpo).slice(0, 400));
  await db.from("assinaturas").update(ok ? { forma: "cartao", mp_preapproval_id: String(r.corpo.id), mp_preapproval_fim: null, cartao_aviso: null }
    : { forma: "pix", cartao_aviso: "O Mercado Pago não aceitou este cartão para a cobrança mensal. As próximas mensalidades ficam no Pix até você cadastrar outro." }).eq("id", a.id);
  return !!ok;
}
// 1º dia do mês seguinte ao último já faturado e pago (nunca antes do mês que vem)
async function proximaCobranca(id: string) {
  const doMes = mesSeguinte(await rpc("assinatura_hoje"));
  const { data } = await db.from("assinatura_faturas").select("competencia").eq("assinatura_id", id).eq("status", "paga").order("competencia", { ascending: false }).limit(1).maybeSingle();
  const depois = data ? mesSeguinte(data.competencia) : doMes;
  return depois > doMes ? depois : doMes;
}
// mensalidade em aberto que a cobrança automática não alcançaria (de antes do início dela)
async function semAtraso(id: string) {
  const { count } = await db.from("assinatura_faturas").select("id", { count: "exact", head: true }).eq("assinatura_id", id).eq("status", "aberta").lt("competencia", await proximaCobranca(id));
  return !count;
}
async function desligarRecorrente(a: any, tk: string) {
  if (!a.mp_preapproval_id || a.mp_preapproval_fim) return true;
  const r = await mp(tk, `/preapproval/${encodeURIComponent(a.mp_preapproval_id)}`, { method: "PUT", body: JSON.stringify({ status: "cancelled" }) });
  let fim = r.ok && r.corpo?.status === "cancelled";
  if (!fim) { const c = await mp(tk, `/preapproval/${encodeURIComponent(a.mp_preapproval_id)}`); fim = c.ok && c.corpo?.status === "cancelled"; }
  if (fim) await db.from("assinaturas").update({ mp_preapproval_fim: agora() }).eq("id", a.id);
  return fim;
}
// mensalidade cobrada pelo Mercado Pago no cartão
async function registrarMensalidade(o: any) {
  const m = lerMensalidade(o);
  if (!m.preapproval || !m.competencia) return;
  const { data: a } = await db.from("assinaturas").select("*").eq("mp_preapproval_id", m.preapproval).maybeSingle();
  if (!a) return;
  let { data: f } = await db.from("assinatura_faturas").select("*").eq("assinatura_id", a.id).eq("competencia", m.competencia).maybeSingle();
  if (!f) {
    await db.from("assinatura_faturas").insert({ assinatura_id: a.id, competencia: m.competencia, vencimento: m.competencia, valor: a.preco * a.caixas });
    f = (await db.from("assinatura_faturas").select("*").eq("assinatura_id", a.id).eq("competencia", m.competencia).single()).data;
  }
  if (m.situacao === "paga" && m.pagamento) {
    if (m.centavos !== f.valor) await db.from("assinaturas").update({ erro: `mensalidade ${m.competencia} cobrada com valor diferente (${m.centavos})` }).eq("id", a.id);
    await rpc("assinatura_pagar", { p_fatura: f.id, p_pagamento: m.pagamento, p_forma: "cartao" });
  } else if (m.situacao === "recusada" && f.status === "aberta") {
    await db.from("assinatura_faturas").update({ recusa: motivo(m.detalhe.replace(/^cc_rejected_/, ""), "recusado") }).eq("id", f.id);
  } else if (m.situacao === "estornada" && f.mp_payment_id === m.pagamento) {
    await devolvida(f);
  }
}
// true = sabemos o que aconteceu com todas as cobranças; false = o Mercado Pago não respondeu ou há uma em análise
async function sincronizarCartao(a: any, tk: string): Promise<boolean> {
  if (!a.mp_preapproval_id) return true;
  const r = await mp(tk, `/authorized_payments/search?preapproval_id=${encodeURIComponent(a.mp_preapproval_id)}`);
  const os = (r.ok ? r.corpo?.results ?? [] : []).slice(-24);
  for (const o of os) await registrarMensalidade(o);
  return r.ok && !os.map(lerMensalidade).some((m: any) => m.pagamento && m.situacao === "andamento");
}
const EM_ANALISE = "O Mercado Pago ainda está analisando a cobrança no cartão. Espere alguns minutos e tente de novo, para não pagar duas vezes.";

// ---------- pagamento confirmado: abre (ou libera) a conta ----------
async function abrirConta(id: string) {
  // só um pedido por vez abre a conta (aviso, página e rotina podem chegar juntos)
  if (!await rpc("assinatura_reservar_conta", { p_assinatura: id })) return;
  const { data: a } = await db.from("assinaturas").select("*").eq("id", id).single();
  if (!a) return;
  const d = a.dados;
  let nova: string | null = null;
  try {
    // já testava na loja de verdade: a mesma conta continua, com tudo o que foi cadastrado
    if (d.empresa_teste) {
      await rpc("licenca_ativar", { p_empresa: d.empresa_teste });
      const { error } = await db.from("assinaturas").update({ empresa_id: d.empresa_teste, erro: null }).eq("id", id);
      if (error) throw error;
      await avisar(a, "boas-vindas", CARTAS.boasVindas(linkDe(a)));
      return;
    }
    const fuso = FUSO[d.uf] ?? "America/Sao_Paulo";
    const { data: emp, error: e1 } = await db.from("empresas").insert({
      razao_social: d.cliente_nome, cnpj: so(d.cliente_doc), nome_exibicao: d.fantasia, uf: d.uf, fuso, plano: "gestao_financeiro", licenca: "ativa",
      agente: { onboarding: { responsavel: d.cliente_rep, telefone: so(d.cliente_whats), origem: "assinatura_site" } },
    }).select("id").single();
    if (e1) throw e1;
    nova = emp.id;
    for (const [tabela, linhas] of [
      ["membros", [{ empresa_id: nova, user_id: a.user_id, papel: "dono", ativo: !d.conta_extra }]],
      ["locais", [{ empresa_id: nova, tipo: "loja", nome: d.fantasia, endereco: d.lojas.slice(0, 200), fuso, sem_estoque: "so_estoque" }, { empresa_id: nova, tipo: "cd", nome: "Estoque central", fuso, sem_estoque: "so_estoque" }]],
      ["grupos_fiscais", [
        { empresa_id: nova, nome: "Com ST (CSOSN 500 · CFOP 5405) · PIS/COFINS 49", csosn: "500", cfop_saida: "5405", cst_pis_cofins: "49" },
        { empresa_id: nova, nome: "Com ST (CSOSN 500 · CFOP 5405) · PIS/COFINS 04 monofásico", csosn: "500", cfop_saida: "5405", cst_pis_cofins: "04" },
        { empresa_id: nova, nome: "Sem ST (CSOSN 102 · CFOP 5102) · PIS/COFINS 49", csosn: "102", cfop_saida: "5102", cst_pis_cofins: "49" },
      ]],
    ] as [string, any[]][]) {
      const { error } = await db.from(tabela).insert(linhas);
      if (error) throw error;
    }
    const { error: e2 } = await db.from("assinaturas").update({ empresa_id: nova, erro: null }).eq("id", id);
    if (e2) throw e2;
    nova = null;
    // a demonstração sai de cena (guardada, sem apagar nada): o login passa a abrir a conta de verdade
    if (a.substitui_empresa) {
      await db.from("membros").update({ ativo: false }).eq("empresa_id", a.substitui_empresa).eq("user_id", a.user_id);
      await rpc("licenca_suspender", { p_empresa: a.substitui_empresa });
    }
    await avisar(a, "boas-vindas", CARTAS.boasVindas(linkDe(a)));
  } catch (e) {
    console.error("abrir conta", id, String((e as any)?.message ?? e));
    if (nova) await db.from("empresas").delete().eq("id", nova); // só a que acabou de nascer, ainda vazia
    await db.from("assinaturas").update({ erro: "Pago, mas a conta não abriu: " + String((e as any)?.message ?? e).slice(0, 200), abrindo_em: null }).eq("id", id);
  }
}

// o que a página do cliente pode ver
async function visao(a: any) {
  const [{ data: fs }, { data: k }, cfg] = await Promise.all([
    db.from("assinatura_faturas").select("*").eq("assinatura_id", a.id).order("competencia", { ascending: false }).limit(24),
    db.from("contratos").select("token").eq("id", a.contrato_id).maybeSingle(), config(),
  ]);
  const ab = [...(fs ?? [])].reverse().find((f) => f.status === "aberta");
  return {
    status: a.status, cliente: a.dados.cliente_nome, email: a.dados.cliente_email, caixas: a.caixas, preco: a.preco, total: a.preco * a.caixas, forma: a.forma === "cartao" && (a.status === "aguardando" || (a.mp_preapproval_id && !a.mp_preapproval_fim)) ? "cartao" : "pix", cartao_aviso: a.cartao_aviso,
    conta_aberta: !!a.empresa_id, cancelado_em: a.cancelado_em, ultima_competencia: a.ultima_competencia, contrato: k?.token ?? null, public_key: cfg?.public_key ?? null,
    fatura: ab ? { competencia: ab.competencia, atrasada: ab.vencimento < (await rpc("assinatura_hoje") as string), vencimento: ab.vencimento, valor: ab.valor, recusa: ab.recusa, processando: !!ab.bloqueada_ate && new Date(ab.bloqueada_ate) > new Date(), pix: ab.pix_qr && new Date(ab.pix_expira) > new Date() ? { qr: ab.pix_qr, img: ab.pix_img } : null } : null,
    faturas: (fs ?? []).map((f) => ({ competencia: f.competencia, valor: f.valor, status: f.status, forma: f.forma, pago_em: f.pago_em })),
  };
}

// ---------- contratação ----------
async function dadosContrato(b: any, cfg: any) {
  const cnpj = so(b.cnpj), cpf = cpfOk(b.cpf), caixas = Number(b.caixas), email = texto(b.email, 120).toLowerCase(), whats = so(b.whats).slice(0, 13);
  const nome = texto(b.razao, 120), fantasia = texto(b.fantasia, 60) || nome.slice(0, 60), endereco = texto(b.endereco, 240), rep = texto(b.rep, 120), uf = texto(b.uf, 2).toUpperCase();
  const lojas = texto(b.lojas, 600) || endereco, forma = b.forma === "cartao" ? "cartao" : "pix";
  if (!Number.isInteger(caixas) || caixas < 1 || caixas > 50) falha("Escolha de 1 a 50 caixas");
  if (!cnpjValido(cnpj)) falha("CNPJ inválido. Confira os números.");
  if (nome.length < 3) falha("Informe a razão social");
  if (endereco.length < 8) falha("Informe o endereço completo");
  if (!/^[A-Z]{2}$/.test(uf)) falha("Escolha o estado");
  if (rep.length < 5 || !rep.includes(" ")) falha("Informe o nome completo de quem assina");
  if (!cpf) falha("CPF inválido. Confira os números.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) falha("E-mail inválido");
  if (whats.length < 10) falha("Informe um WhatsApp com DDD");
  const [hoje, preco] = [await rpc("assinatura_hoje") as string, await rpc("assinatura_preco") as number];
  const total = preco * caixas, primeiro = await rpc("assinatura_primeiro_valor", { p_total: total, p_dia: hoje }) as number;
  const d = {
    origem: "site", cliente_doc: fmtCnpj(cnpj), cliente_nome: nome, cliente_endereco: endereco, cliente_rep: rep, cliente_rep_cpf: fmtCpf(cpf!), cliente_email: email, cliente_whats: whats, lojas, uf, fantasia,
    contratada_endereco: cfg.contratada_endereco, contratada_rep: cfg.contratada_rep, contratada_rep_cpf: fmtCpf(so(cfg.contratada_rep_cpf)),
    caixas: String(caixas), preco: brl(preco), total: brl(total), pagamento: forma === "cartao" ? "Cartão de crédito, com cobrança automática" : "Pix",
    inicio: `${hoje.split("-").reverse().join("/")}. Primeiro pagamento proporcional: ${brl(primeiro)}`, nfce: nfceContrato(uf),
  };
  const t = montar(d) as string;
  return { d, texto: t, hash: await sha256(t), preco, total, primeiro, caixas, hoje, cnpj, cpf: cpf!, forma };
}

// quem está assinando: sessão do Painel, login novo ou login que já existe (confere a senha)
async function quemAssina(req: Request, b: any, email: string, nome: string, tel: string) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (tok && tok.split(".").length === 3) { const { data } = await db.auth.getUser(tok); if (data?.user) return data.user.id; }
  const senha = String(b.senha ?? "");
  if (senha.length < 8) falha("A senha precisa ter pelo menos 8 caracteres");
  const { data: novo, error } = await db.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { nome, telefone: tel, origem: "assinatura_site" } });
  if (novo?.user) return novo.user.id;
  if (!/already|registered|exists/i.test(error?.message ?? "")) falha("Não foi possível criar o login. Confira o e-mail e a senha.");
  const pub = createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
  const { data: s } = await pub.auth.signInWithPassword({ email, password: senha });
  return s?.user?.id ?? falha("Este e-mail já tem login no PagNow. Use a senha dele ou outro e-mail.", 409);
}

async function criar(req: Request, b: any, ipHash: string) {
  if (texto(b.site, 50)) return { ok: true }; // campo-isca: robô preencheu
  const cfg = await config();
  if (!cfg?.aberta || !pronta(cfg)) falha("A contratação pelo site está fechada no momento. Fale com a gente no WhatsApp.", 409);
  if (b.aceite !== true) falha("Para continuar, leia e aceite o contrato");
  const c = await dadosContrato(b, cfg);
  if (b.hash !== c.hash) falha("Os dados ou o valor mudaram. Leia o contrato de novo antes de aceitar.", 409);
  const { count } = await db.from("assinaturas").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("criado_em", new Date(Date.now() - 86_400_000).toISOString());
  if ((count ?? 0) >= 8) falha("Muitas tentativas a partir desta conexão hoje. Fale com a gente no WhatsApp.", 429);

  const uid = await quemAssina(req, b, c.d.cliente_email, c.d.cliente_rep, c.d.cliente_whats);
  const { data: ms } = await db.from("membros").select("papel, empresas(id, cnpj, licenca, teste_modo)").eq("user_id", uid).eq("ativo", true).limit(1);
  // a equipe PagNow pode comprar com o próprio login (compra de teste): nasce uma conta à parte e o Painel dela não muda
  const { data: equipe } = await db.from("kit_admins").select("user_id").eq("user_id", uid).maybeSingle();
  const contaExtra = !!equipe && !!ms?.length;
  const atual = contaExtra ? null : ms?.[0]?.empresas as any;
  let empresaTeste: string | null = null, substitui: string | null = null;
  if (atual) {
    if (ms![0].papel !== "dono") falha("Este login é de funcionário. Quem assina é o dono da conta.", 403);
    // assinatura que terminou: assina de novo e volta para a mesma conta, com tudo o que estava lá
    const { data: velhas } = atual.licenca === "bloqueada" ? await db.from("assinaturas").select("id, status").eq("empresa_id", atual.id) : { data: null };
    const voltou = !!velhas?.length && velhas.every((x) => x.status === "encerrada");
    for (const x of voltou ? velhas! : []) if (await faturaAberta(x.id)) falha("Falta pagar a mensalidade que venceu antes do encerramento. Abra o Painel, pague e volte aqui para assinar.", 409);
    if (!voltou && !["teste", "vencida"].includes(atual.licenca)) falha("Esta conta já tem assinatura. Entre no Painel para ver as mensalidades.", 409);
    if (atual.teste_modo === "simulado") substitui = atual.id;
    else if (atual.cnpj !== c.cnpj) falha(`Sua loja está no CNPJ ${fmtCnpj(atual.cnpj)}. Use o mesmo CNPJ para assinar.`, 409);
    else empresaTeste = atual.id;
  }
  const { data: dona } = await db.from("empresas").select("id").eq("cnpj", c.cnpj).maybeSingle();
  if (dona && dona.id !== empresaTeste) falha("Este CNPJ já tem conta no PagNow. Entre pelo Painel com o login do dono.", 409);

  // recomeçou o pedido: aproveita o que já foi pago e derruba a cobrança anterior
  const { data: antes } = await db.from("assinaturas").select("*").eq("user_id", uid).in("status", ["aguardando", "ativa", "suspensa"]);
  const { token: tk } = await credencial();
  for (const x of antes ?? []) {
    if (x.status !== "aguardando") return { ok: true, token: x.token };
    const f = await faturaAberta(x.id);
    if (f && await encerrarAnterior(tk, f)) return { ok: true, token: x.token };
    await db.from("assinaturas").update({ status: "abandonada" }).eq("id", x.id).eq("status", "aguardando");
  }

  const h = req.headers, aceite = agora();
  const { data: k, error: ek } = await db.from("contratos").insert({
    token: [...crypto.getRandomValues(new Uint8Array(24))].map((n) => n.toString(16).padStart(2, "0")).join(""), codigo: String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0"),
    cliente_nome: c.d.cliente_nome, cliente_rep_cpf: c.cpf, dados: c.d, texto: c.texto, texto_hash: c.hash, criado_por: cfg.atualizado_por, visto_em: aceite,
    aceite_em: aceite, aceite_nome: c.d.cliente_rep, aceite_cpf: c.cpf, aceite_ip: texto(h.get("cf-connecting-ip") ?? (h.get("x-forwarded-for") ?? "").split(",")[0], 60), aceite_navegador: texto(h.get("user-agent"), 300),
  }).select("id").single();
  if (ek) throw new Error("contrato: " + ek.message);
  const { data: a, error: ea } = await db.from("assinaturas").insert({
    user_id: uid, contrato_id: k.id, dados: { ...c.d, empresa_teste: empresaTeste, conta_extra: contaExtra }, substitui_empresa: substitui, caixas: c.caixas, preco: c.preco, forma: c.forma, ip_hash: ipHash,
  }).select("*").single();
  if (ea) throw new Error("assinatura: " + ea.message);
  const { error: ef } = await db.from("assinatura_faturas").insert({ assinatura_id: a.id, competencia: c.hoje.slice(0, 8) + "01", vencimento: c.hoje, valor: c.primeiro });
  if (ef) throw new Error("fatura: " + ef.message);
  return { ok: true, token: a.token };
}

// confirma o recebimento por e-mail (4.4) e diz até quando usa
async function confirmarCancelamento(id: string, ultima: string) {
  const { data: a } = await db.from("assinaturas").select("*").eq("id", id).maybeSingle();
  if (a) await avisar(a, "cancelada", CARTAS.cancelada(ultima, linkDe(a), await rpc("assinatura_hoje") as string));
}

// ---------- Painel ----------
const aal2 = (t: string) => { try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal === "aal2"; } catch { return false; } };
async function painel(req: Request, b: any) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = tok ? await db.auth.getUser(tok) : { data: { user: null } };
  const uid = u?.user?.id ?? falha("Entre no Painel de novo", 401);

  if (b.acao === "cancelar") {
    const { data: ms } = await db.from("membros").select("empresa_id").eq("user_id", uid).eq("ativo", true).eq("papel", "dono");
    const { data: a } = await db.from("assinaturas").select("id").in("empresa_id", (ms ?? []).map((m) => m.empresa_id)).in("status", ["ativa", "suspensa"]).limit(1).maybeSingle();
    if (!a) falha("Assinatura não encontrada", 404);
    const ultima = await rpc("assinatura_cancelar", { p_assinatura: a!.id }) as string;
    await confirmarCancelamento(a!.id, ultima);
    return { ok: true, ultima_competencia: ultima };
  }

  const { data: k } = await db.from("kit_admins").select("user_id").eq("user_id", uid).maybeSingle();
  if (!k) falha("Só a equipe PagNow", 403);
  const cfgPublica = async () => {
    const c = await config(), s = await credencial();
    return { aberta: c.aberta, pronta: pronta(c), preco: c.preco, preco_normal: c.preco_normal, vagas: c.vagas, conta: c.conta_nome, token_final: s.token ? "…" + s.token.slice(-4) : null, webhook: !!s.segredo, public_key: !!c.public_key,
      contratada_endereco: c.contratada_endereco, contratada_rep: c.contratada_rep, contratada_rep_cpf: c.contratada_rep_cpf, url_webhook: URL_SB.replace(/\/$/, "") + "/functions/v1/assinar?wh=1" };
  };
  if (b.acao === "equipe_lista") {
    const { data: todas } = await db.from("assinaturas").select("*, assinatura_faturas(competencia, vencimento, valor, status, recusa, pago_em_dobro)").order("criado_em", { ascending: false }).limit(300);
    const ids = (todas ?? []).map((a) => a.empresa_id).filter(Boolean);
    const { data: ds } = ids.length ? await db.from("dispositivos").select("empresa_id").in("empresa_id", ids).eq("ativo", true) : { data: [] };
    return { config: await cfgPublica(), hoje: await rpc("assinatura_hoje"), lista: (todas ?? []).map((a) => ({ id: a.id, token: a.token, status: a.status, cliente: a.dados.cliente_nome, rep: a.dados.cliente_rep, whats: a.dados.cliente_whats, email: a.dados.cliente_email, caixas: a.caixas, total: a.preco * a.caixas, forma: a.forma,
      criado_em: a.criado_em, cancelado_em: a.cancelado_em, ultima_competencia: a.ultima_competencia, avisado_em: a.avisado_em, erro: a.erro, caixas_ligados: (ds ?? []).filter((x) => x.empresa_id === a.empresa_id).length, faturas: a.assinatura_faturas })) };
  }
  if (b.acao === "equipe_avisado") {
    if (!uuidOk(b.id)) falha("Assinatura inválida");
    await db.from("assinaturas").update({ avisado_em: agora() }).eq("id", b.id).is("avisado_em", null);
    return { ok: true };
  }
  // cancelamento que o cliente pediu por WhatsApp ou e-mail (4.2): vale a data do aviso dele (4.4)
  if (b.acao === "equipe_cancelar") {
    if (!uuidOk(b.id)) falha("Assinatura inválida");
    const d = String(b.data ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) falha("Informe o dia em que o cliente pediu para cancelar");
    const { data: ultima, error } = await db.rpc("assinatura_cancelar_em", { p_assinatura: b.id, p_aviso: d });
    if (error) falha(/data do aviso/.test(error.message) ? "A data precisa ficar entre o início da assinatura e hoje." : "Não foi possível cancelar. Confira se a assinatura está ativa.");
    await confirmarCancelamento(b.id, ultima);
    return { ok: true, ultima_competencia: ultima };
  }
  if (b.acao === "equipe_config") {
    if (!aal2(tok)) falha("Por segurança, saia do Painel e entre de novo com o código do celular antes de mudar a cobrança.", 403);
    const c = await config(), upd: Record<string, unknown> = { atualizado_em: agora(), atualizado_por: uid };
    const token = texto(b.access_token, 200), segredo = texto(b.webhook_secret, 200), pk = texto(b.public_key, 100);
    if (token) {
      if (!/^APP_USR-[A-Za-z0-9-]{20,}$/.test(token)) falha("Use o Access Token de produção (começa com APP_USR-).");
      const me = await mp(token, "/users/me");
      if (!me.ok) falha("O Mercado Pago não aceitou esse Access Token. Copie de novo em Credenciais de produção.");
      upd.conta_nome = texto(me.corpo?.nickname ?? me.corpo?.email, 120); upd.conta_id = String(me.corpo?.id ?? "");
    }
    if (segredo && !/^[A-Za-z0-9]{16,128}$/.test(segredo)) falha("A assinatura secreta parece incompleta. Copie de novo na página de Webhooks.");
    if (pk) {
      if (!/^APP_USR-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(pk)) falha("Use a Public Key de produção (começa com APP_USR- e não é o Access Token).");
      upd.public_key = pk;
    }
    if (token || segredo) await rpc("assinatura_guardar", { p_token: token || null, p_segredo: segredo || null });
    for (const [q, n] of [["contratada_endereco", 240], ["contratada_rep", 120]] as [string, number][]) if (b[q] != null) upd[q] = texto(b[q], n) || null;
    if (b.contratada_rep_cpf != null && b.contratada_rep_cpf !== "") upd.contratada_rep_cpf = cpfOk(b.contratada_rep_cpf) ?? falha("CPF do representante inválido");
    for (const q of ["preco", "preco_normal"]) if (b[q] != null) { const n = Number(b[q]); if (!Number.isInteger(n) || n < 100 || n > 1_000_000) falha("Preço inválido"); upd[q] = n; }
    if (b.vagas != null) { const n = Number(b.vagas); if (!Number.isInteger(n) || n < 0) falha("Quantidade de vagas inválida"); upd.vagas = n; }
    if (typeof b.aberta === "boolean") upd.aberta = b.aberta;
    const { error } = await db.from("assinatura_config").update(upd).eq("id", true);
    if (error) throw new Error(error.message);
    const novo = await config();
    if (novo.aberta && !pronta(novo)) { await db.from("assinatura_config").update({ aberta: false }).eq("id", true); if (b.aberta === true || c.aberta) falha("Falta preencher a conta do Mercado Pago ou os dados da INOV 360 antes de abrir a venda."); }
    return { ok: true, config: await cfgPublica() };
  }
  return falha("Ação desconhecida");
}

// ---------- rotina diária ----------
async function rotina() {
  const { token: tk } = await credencial();
  if (tk) {
    // rede de segurança: pagamento cujo aviso não chegou
    const { data: abertas } = await db.from("assinatura_faturas").select("mp_order_id, assinaturas!inner(*)").eq("status", "aberta").in("assinaturas.status", ["aguardando", "ativa", "suspensa"]).limit(500);
    for (const f of (abertas ?? []) as any[]) { if (f.mp_order_id) await conferirOrdem(tk, f.mp_order_id); if (f.assinaturas.forma === "cartao") await sincronizarCartao(f.assinaturas, tk); }
  }
  // pedido não pago que virou o mês: o valor proporcional era do mês passado. A cobrança cai no Mercado Pago antes;
  // cartão em análise fica esperando a resposta
  const mesAtual = (await rpc("assinatura_hoje") as string).slice(0, 8) + "01";
  const { data: parados } = await db.from("assinaturas").select("*").eq("status", "aguardando").limit(500);
  for (const a of parados ?? []) {
    const f = await faturaAberta(a.id);
    if (!f || f.competencia >= mesAtual) continue;
    try { if (!f.mp_order_id || (tk && !await encerrarAnterior(tk, f))) await db.from("assinaturas").update({ status: "abandonada" }).eq("id", a.id).eq("status", "aguardando"); } catch { /* ainda em andamento: fica para amanhã */ }
  }
  const r = await rpc("assinaturas_rotina");
  const { data: semConta } = await db.from("assinaturas").select("id").eq("status", "ativa").is("empresa_id", null);
  for (const a of semConta ?? []) await abrirConta(a.id);
  await avisarMensalidades(await rpc("assinatura_hoje") as string).catch((e) => console.error("avisos", String(e?.message ?? e)));
  if (tk) {
    // cancelada com a última mensalidade paga (ou com o mês dela no fim) e encerrada: o Mercado Pago para de cobrar
    const { data: vivas } = await db.from("assinaturas").select("*, assinatura_faturas(competencia, status)").not("mp_preapproval_id", "is", null).is("mp_preapproval_fim", null).or("status.eq.encerrada,ultima_competencia.not.is.null");
    const hoje = await rpc("assinatura_hoje") as string;
    for (const a of (vivas ?? []) as any[]) {
      const paga = a.assinatura_faturas.some((f: any) => f.competencia === a.ultima_competencia && f.status !== "aberta");
      if (a.status === "encerrada" || paga || (a.ultima_competencia && hoje >= a.ultima_competencia.slice(0, 8) + "20")) await desligarRecorrente(a, tk);
    }
  }
  return r;
}

// ---------- aviso do Mercado Pago ----------
async function webhook(req: Request) {
  let b: any = {};
  try { b = await req.json(); } catch { /* corpo vazio */ }
  const url = new URL(req.url), id = String(url.searchParams.get("data.id") ?? b?.data?.id ?? "").slice(0, 80), tipo = String(b?.type ?? url.searchParams.get("type") ?? "").slice(0, 40);
  const { token: tk, segredo } = await credencial();
  const valido = await assinaturaValida({ segredo, cabecalho: req.headers.get("x-signature"), requestId: req.headers.get("x-request-id"), dataId: id });
  await db.from("mp_webhooks").insert({ tipo: "assinar:" + tipo, data_id: id || null, valido, corpo: valido ? b : null });
  if (!valido) return new Response("assinatura inválida", { status: 401 });
  if (tipo === "order") await conferirOrdem(tk, id);
  else if (tipo === "subscription_authorized_payment") {
    const r = await mp(tk, `/authorized_payments/${encodeURIComponent(id)}`);
    if (r.status === 0 || r.status >= 500) return new Response("tente de novo", { status: 503 });
    if (r.ok) await registrarMensalidade(r.corpo);
  }
  return new Response("ok");
}

Deno.serve(async (req) => {
  const C = cors(req);
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...C, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { headers: C });
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  try {
    if (new URL(req.url).searchParams.get("wh") === "1") return await webhook(req);
    let b: Record<string, any>;
    try { b = await req.json(); } catch { return json({ erro: "Pedido inválido" }, 400); }
    const interno = req.headers.get("x-beep-interno");
    if (interno) {
      if (b.acao !== "rotina" || !iguais(interno, String(await rpc("fiscal_chave_interna")))) return json({ erro: "Não autorizado" }, 401);
      return json(await rotina());
    }
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "sem-ip";

    if (b.acao === "info") {
      const c = await config(), preco = await rpc("assinatura_preco") as number, hoje = await rpc("assinatura_hoje") as string;
      const primeiro = await rpc("assinatura_primeiro_valor", { p_total: preco, p_dia: hoje });
      return json({ aberta: !!c?.aberta && pronta(c), preco, preco_normal: c?.preco_normal, hoje, proximo: mesSeguinte(hoje), primeiro });
    }
    if (b.acao === "contrato") {
      const cfg = await config();
      if (!cfg?.aberta || !pronta(cfg)) return json({ erro: "A contratação pelo site está fechada no momento. Fale com a gente no WhatsApp." }, 409);
      const c = await dadosContrato(b, cfg);
      return json({ texto: c.texto, hash: c.hash, preco: c.preco, total: c.total, primeiro: c.primeiro, proximo: mesSeguinte(c.hoje) });
    }
    if (b.acao === "criar") return json(await criar(req, b, await sha256("pagnow-assinar:" + ip)));

    if (["ver", "status", "pix", "cartao", "trocar_cartao", "mudar_pix"].includes(b.acao)) {
      let a: any = await porToken(b.token_assinatura);
      const f = await faturaAberta(a.id), { token: tk } = await credencial();
      if (b.acao === "status" && f?.mp_order_id) await conferirOrdem(tk, f.mp_order_id);
      if (b.acao === "status" && a.status === "ativa" && !a.empresa_id) await abrirConta(a.id);
      if (["pix", "cartao"].includes(b.acao)) {
        if (!f) return json(await visao(a));
        if (a.status === "abandonada") falha("Este pedido venceu. Comece de novo em " + PAGINA, 409);
        // mensalidade no cartão automático: quem cobra é o Mercado Pago; outra cobrança aqui poderia sair em dobro
        const hoje = await rpc("assinatura_hoje") as string;
        // o valor proporcional do contrato era do mês passado: o pedido recomeça com o valor certo
        if (a.status === "aguardando" && f.competencia < hoje.slice(0, 8) + "01" && !await encerrarAnterior(tk, f)) {
          await db.from("assinaturas").update({ status: "abandonada" }).eq("id", a.id).eq("status", "aguardando");
          return json(await visao(await porToken(b.token_assinatura)));
        }
        if (a.forma === "cartao" && a.mp_preapproval_id && !a.mp_preapproval_fim) {
          // só quem está com o cartão recusado ou em atraso paga aqui: antes, a cobrança automática velha é desligada
          if (b.acao !== "cartao" || !(f.recusa || f.vencimento < hoje)) falha("Esta mensalidade é cobrada no cartão. Troque o cartão ou mude para Pix.", 409);
          if (!tokenCartaoOk(b.token) || !tokenCartaoOk(b.token_mensal) || !metodoOk(b.metodo)) falha("Confira os dados do cartão");
          if (!await sincronizarCartao(a, tk)) falha(EM_ANALISE, 409);
          if (!await desligarRecorrente(a, tk)) falha("O Mercado Pago não respondeu. Tente de novo em instantes.", 502);
          if (!await sincronizarCartao(a, tk)) falha(EM_ANALISE, 409);
          await db.from("assinaturas").update({ forma: "pix", cartao_aviso: SEM_AUTOMATICO }).eq("id", a.id);
          a = await porToken(b.token_assinatura);
          const g = await faturaAberta(a.id);
          if (!g || g.id !== f.id) return json(await visao(a)); // o débito automático acabou de passar
        }
        if (b.acao === "pix") await gerarPix(a, f, tk); else await pagarCartao(a, f, tk, b);
      }
      if (b.acao === "trocar_cartao") {
        if (!["ativa", "suspensa"].includes(a.status)) falha("Esta assinatura não está ativa.", 409);
        if (!tokenCartaoOk(b.token)) falha("Confira os dados do cartão");
        if (a.mp_preapproval_id && !a.mp_preapproval_fim) {
          const r = await mp(tk, `/preapproval/${encodeURIComponent(a.mp_preapproval_id)}`, { method: "PUT", body: JSON.stringify({ card_token_id: b.token, status: "authorized" }) });
          if (!r.ok) falha(r.status === 0 ? "O Mercado Pago não respondeu. Tente de novo." : "O Mercado Pago não aceitou este cartão. Confira os dados ou use outro.", r.status === 0 ? 504 : 400);
          await db.from("assinaturas").update({ cartao_aviso: null }).eq("id", a.id);
        } else {
          if (!await semAtraso(a.id)) falha("Pague primeiro a mensalidade em aberto.", 409);
          if (a.cancelado_em) falha("A assinatura já foi cancelada.", 409);
          if (!await ligarRecorrente(a, tk, b.token)) falha("O Mercado Pago não aceitou este cartão para a cobrança mensal. Use outro cartão.", 400);
        }
      }
      if (b.acao === "mudar_pix" && a.forma === "cartao") {
        if (!await sincronizarCartao(a, tk)) falha(EM_ANALISE, 409); // cobrança que acabou de passar
        if (!await desligarRecorrente(a, tk)) falha("O Mercado Pago não respondeu. Tente de novo em instantes.", 502);
        if (!await sincronizarCartao(a, tk)) falha(EM_ANALISE, 409);
        await db.from("assinaturas").update({ forma: "pix", cartao_aviso: null }).eq("id", a.id);
      }
      a = await porToken(b.token_assinatura);
      return json(await visao(a));
    }
    if (b.acao === "cancelar" || String(b.acao).startsWith("equipe_")) return json(await painel(req, b));
    return json({ erro: "ação desconhecida" }, 400);
  } catch (e) {
    if (e instanceof Recusa) return json({ erro: e.message }, e.s);
    console.error("assinar", String((e as any)?.message ?? e));
    return json({ erro: "Algo falhou do nosso lado. Tente de novo em instantes." }, 500);
  }
});
