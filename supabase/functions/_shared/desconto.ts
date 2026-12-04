// Cupom de desconto: a conta é feita no banco (rpc cupom_calcular), com os preços que o servidor já calculou.
// O aparelho só manda o código. Sem código, nada muda.
export type Linha = { seq: number; produto_id: string; quantidade: number; preco_unit: number; custo_unit?: number; desconto?: number };
export type ComCupom = { cupom_id: string; codigo: string; nome: string; subtotal: number; desconto: number; total: number; linhas: Linha[] };

export const codigoCupom = (c: unknown) => String(c ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);

// erro: texto para mostrar ao cliente; null: sem código (segue sem desconto)
// deno-lint-ignore no-explicit-any
export async function aplicarCupom(db: any, empresa: string, local: string, codigo: unknown, linhas: Linha[], quem: string): Promise<{ erro: string } | ComCupom | null> {
  const cod = codigoCupom(codigo);
  if (!cod) return null;
  const { data, error } = await db.rpc("cupom_calcular", { p_empresa: empresa, p_local: local, p_codigo: cod, p_linhas: linhas, p_quem: quem });
  if (error || !data) return { erro: "Não foi possível conferir o cupom agora. Tente de novo." };
  if (data.erro) return { erro: String(data.erro) };
  return data as ComCupom;
}

// resumo que o caixa e o app mostram
export const resumoCupom = (c: ComCupom) => ({ codigo: c.codigo, nome: c.nome, subtotal: c.subtotal, desconto: c.desconto, total: c.total });
