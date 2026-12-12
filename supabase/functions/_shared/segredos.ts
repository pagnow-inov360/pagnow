// Credenciais de pagamento (Mercado Pago, Stone) guardadas no cofre criptografado do banco (Supabase Vault).
// A tabela integracoes_pagamento_dados guarda só o número da gaveta do cofre (token_cofre / webhook_cofre);
// o texto do token só é aberto aqui, no servidor, pela função integracao_segredos (somente service_role).
// deno-lint-ignore no-explicit-any
type Db = any;
export async function segredosPagamento(db: Db, empresa: string, provedor: string): Promise<{ access_token: string | null; webhook_secret: string | null }> {
  const { data, error } = await db.rpc("integracao_segredos", { p_empresa: empresa, p_provedor: provedor });
  if (!error) {
    const l = Array.isArray(data) ? data[0] : data;
    return { access_token: l?.access_token ?? null, webhook_secret: l?.webhook_secret ?? null };
  }
  // reserva: se a função do cofre não responder, lê pela visão integracoes_pagamento (que também abre o cofre)
  const { data: d } = await db.from("integracoes_pagamento").select("access_token, webhook_secret").eq("empresa_id", empresa).eq("provedor", provedor).maybeSingle();
  return { access_token: d?.access_token ?? null, webhook_secret: d?.webhook_secret ?? null };
}
