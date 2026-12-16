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
  return String(c.mensagem || c.message || c.erro || c.error || `erro ${r.status}`).slice(0, 300);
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
