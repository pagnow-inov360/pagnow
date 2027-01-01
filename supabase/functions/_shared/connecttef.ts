// ConnectTEF (API Smart POS): o servidor pede a cobrança e o ConnectTEF abre o pagamento no app dele dentro
// da maquininha da adquirente (primeira: Moderninha Smart 2 do PagBank, modelo P2).
// Doc: https://connecttef.com.br/docs/smartpos-erp-web-api
// - A chave da API (x-api-key) é a do PagNow como revenda no portal ConnectTEF. Fica no cofre do banco
//   (integracoes_pagamento, provedor "connecttef"), na linha de cada empresa que usa ConnectTEF: access_token = chave,
//   webhook_secret = token que o portal manda no aviso. O cliente é identificado pelo CNPJ (documentoCliente)
//   e a maquininha pelo smartposId (número de série).
// - O resultado só chega pelo aviso (webhook): a API não tem consulta de pagamento. O aviso traz
//   "Authorization: Bearer <token>" com o token cadastrado no portal.
// - A referência de cada tentativa é o id da cobrança (UUID começando no 1º caractere, como pede a doc).
import type { Ordem } from "./mp.ts";

export const CONNECTTEF = "https://api.connecttef.com.br";

export const ctefLigada = () => Deno.env.get("CONNECTTEF_DESLIGADA") !== "true";

export async function ctef(chave: string, path: string, corpo: unknown) {
  try {
    const r = await fetch(CONNECTTEF + path, {
      method: "POST",
      headers: { "x-api-key": chave, "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(12_000),
    });
    const c = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, corpo: c };
  } catch (e) {
    return { ok: false, status: 0, corpo: { mensagem: "sem resposta do ConnectTEF: " + String((e as Error)?.message ?? e).slice(0, 120) } };
  }
}

export const msgCtef = (r: { status: number; corpo: any }) => {
  const c = r.corpo ?? {};
  const e = c.erro && typeof c.erro === "object" ? c.erro.mensagem || c.erro.codigo : c.erro;
  return String(c.mensagem || c.message || e || c.error || `erro ${r.status}`).slice(0, 300);
};

// Crédito sempre à vista (1x), como na Point. Sem comprovante impresso nem na tela (autoatendimento).
export function corpoCtef(c: { id: string; valor: number; forma: string; terminal_id: string }, cnpj: string) {
  return {
    referencia: c.id,
    documentoCliente: cnpj,
    smartposId: c.terminal_id,
    valorCentavos: c.valor,
    formaPagamento: c.forma === "debito" ? "debito" : "credito",
    parcelas: 1,
    modoExecucao: "imediato",
    comprovante: { imprimir: { cliente: false, loja: false }, visualizar: { cliente: false, loja: false } },
  };
}

export const codigoCtef = (r: { corpo: any }) => String(r.corpo?.erro?.codigo ?? r.corpo?.codigo ?? "");

// Cobrança que saiu da tela sem resposta da maquininha. O cartão pode ter sido aprovado: em 20/12/2026 uma Moderninha
// aprovou 12 compras e o aviso nunca chegou; o pedido de retirada foi aceito e elas ficaram como "cancelado".
export const SEM_CONFIRMACAO = "sem_confirmacao";
// a aprovação mais rápida em 574 vendas levou 10,4 s: retirada antes de 8 s é desistência de verdade
export const DESISTENCIA_MS = 8_000;
const AVISO_ATRASADO_MS = 75_000; // o ConnectTEF tenta entregar o aviso por até 60 s
const TETO_MS = 180_000; // depois disso não prende mais a maquininha

// O que fazer com a resposta do pedido de retirada (/v1/queue-removals).
// O código 202 só diz que o pedido foi aceito; quem diz se chegou na maquininha é "status" e "targets[].status".
export function decidirRemocao(r: { ok: boolean; status: number; corpo: any }, idadeMs: number): "cancelado" | "sem_confirmacao" | "esperar" {
  const c = r.corpo ?? {};
  if (r.ok) {
    const alvos = Array.isArray(c.targets) ? c.targets : [];
    const chegou = c.status !== "falha_remocao" && !alvos.some((t: any) => String(t?.status ?? "") === "falha");
    return chegou && idadeMs < DESISTENCIA_MS ? "cancelado" : SEM_CONFIRMACAO;
  }
  const cod = codigoCtef(r);
  // pedido que nem existe lá, ou chave recusada: esperar não muda nada
  if ([401, 403, 404].includes(r.status)) return SEM_CONFIRMACAO;
  // a maquininha já executou: o resultado vem pelo aviso, que pode atrasar
  return idadeMs < (cod === "OPERACAO_JA_EXECUTADA" ? AVISO_ATRASADO_MS : TETO_MS) ? "esperar" : SEM_CONFIRMACAO;
}

// Maquininha muda: 2 cobranças seguidas do caixa esperaram 30 s ou mais (quando o Pix é oferecido), ou o cliente viu
// APROVADO nela, e nenhum aviso chegou. O cartão para por 30 min
// (o caixa oferece o Pix), depois uma compra testa de novo. Nos dados de 16/12 a 01/01 isto evitaria 27 cobranças na
// maquininha com defeito e mandaria para o Pix 3 vendas que teriam dado certo.
export const MUDA_MS = 30 * 60_000;
export const VIU_APROVADO = "cliente viu APROVADO";
// ultimas: cobranças desta maquininha, da mais nova para a mais antiga
export function maquininhaMuda(ultimas: { criado_em: string; atualizado_em: string; status: string; status_detail: string | null; webhook_ok: boolean | null; erro?: string | null; cliente_app_id?: string | null }[], agoraMs: number): boolean {
  let n = 0, ult = 0;
  for (const c of ultimas) {
    const ini = Date.parse(c.criado_em), fim = Date.parse(c.atualizado_em);
    if (agoraMs - ini > 2 * 3600_000) break;
    if (c.webhook_ok) break; // ela respondeu depois disso: está viva
    if (c.status_detail !== SEM_CONFIRMACAO || c.cliente_app_id) continue; // compra pelo celular não para o cartão da loja
    if (fim - ini < 30_000 && !String(c.erro ?? "").includes(VIU_APROVADO)) continue;
    n++; ult = Math.max(ult, fim);
    if (n >= 2) return agoraMs - ult < MUDA_MS;
  }
  return false;
}

// traduz para o mesmo formato do Mercado Pago (lerOrdem), para usar a mesma regra de gravação.
// Serve para: resposta do pedido (status "processando"), aviso pagamento.aprovado / pagamento.recusado,
// e o cancelamento aceito (marca local "cancelado_api").
export function lerCtef(x: any): Ordem {
  const tipo = String(x?.tipo ?? "");
  const d = x?.dados ?? x ?? {};
  const a = d.autorizacao ?? {};
  let status = "na_maquininha";
  let det: string | null = null;
  if (tipo === "pagamento.aprovado" || (!tipo && d.status === "aprovado")) status = "aprovado";
  else if (tipo === "pagamento.recusado" || (!tipo && d.status === "recusado")) {
    status = "recusado";
    det = String(d.resultadoSmartPOS?.mensagemOperador ?? "recusado").slice(0, 80);
  } else if (x?.status === "cancelado_api") { status = "cancelado"; det = "canceled_by_api"; }
  // parou de esperar sem saber o resultado: nunca é "cancelado" (ver decidirRemocao)
  else if (x?.status === SEM_CONFIRMACAO) { status = "falhou"; det = SEM_CONFIRMACAO; }
  const valor = status === "aprovado" ? d.valorCentavos : null;
  return {
    status,
    mp_status: tipo || String(x?.status ?? ""),
    status_detail: det,
    mp_payment_id: a.numeroTransacao ? String(a.numeroTransacao).slice(0, 80) : null,
    bandeira: d.bandeiraCartao ? String(d.bandeiraCartao).toLowerCase().slice(0, 40) : null,
    autorizacao: a.codigo ? String(a.codigo).slice(0, 40) : null,
    nsu: a.numeroTransacao ? String(a.numeroTransacao).slice(0, 80) : null,
    valor_centavos: valor != null && Number.isFinite(Number(valor)) ? Math.round(Number(valor)) : null,
    external_reference: d.referencia ? String(d.referencia) : null,
  };
}

// comparação em tempo constante do token do aviso
export function tokenValido(recebido: string, esperado: string) {
  if (!esperado || recebido.length !== esperado.length) return false;
  let x = 0;
  for (let i = 0; i < esperado.length; i++) x |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i);
  return x === 0;
}
