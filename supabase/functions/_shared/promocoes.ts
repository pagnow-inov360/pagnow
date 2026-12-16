// Promoções no servidor: a conta é a de promocoes-motor.js (o mesmo arquivo do caixa e do app, promocoes.js na raiz).
// O banco (rpc promocoes_loja) devolve as promoções da loja com categorias e "perto de vencer" já em lista de produtos.
// Cada linha volta com desconto (centavos) e promocao_id; desconto_promo guarda só a parte da promoção
// (o cupom soma no mesmo campo desconto depois, em cupom_calcular).
import "./promocoes-motor.js";
// deno-lint-ignore no-explicit-any
const P = (globalThis as any).PagNowPromo;

export type LinhaPromo = { seq: number; produto_id: string; quantidade: number; preco_unit: number; custo_unit?: number; desconto?: number; promocao_id?: string | null; desconto_promo?: number };
// deno-lint-ignore no-explicit-any
type Promo = any;

// cache curto por loja: o caixa pede o total várias vezes na mesma compra
const cache = new Map<string, { em: number; fuso: string | null; promocoes: Promo[] }>();

// deno-lint-ignore no-explicit-any
export async function promocoesDaLoja(db: any, local: string): Promise<{ fuso: string | null; promocoes: Promo[] }> {
  const c = cache.get(local);
  if (c && Date.now() - c.em < 30_000) return c;
  const { data, error } = await db.rpc("promocoes_loja", { p_local: local });
  if (error || !data) return { fuso: null, promocoes: [] };
  const r = { em: Date.now(), fuso: data.fuso ?? null, promocoes: Array.isArray(data.promocoes) ? data.promocoes : [] };
  cache.set(local, r);
  return r;
}

// deno-lint-ignore no-explicit-any
export async function aplicarPromocoes(db: any, local: string, linhas: LinhaPromo[]) {
  const { fuso, promocoes } = await promocoesDaLoja(db, local);
  if (!promocoes.length) return { linhas, desconto: 0, aplicadas: [] as { id: string; nome: string; tipo: string; desconto: number }[] };
  const r = P.calcular(linhas, promocoes, P.agoraEm(new Date(), fuso));
  const out: LinhaPromo[] = r.linhas.map((l: LinhaPromo) => {
    const o: LinhaPromo = { ...l };
    if (l.desconto && l.promocao_id) o.desconto_promo = l.desconto; else { delete o.promocao_id; delete o.desconto; }
    return o;
  });
  return { linhas: out, desconto: r.desconto as number, aplicadas: r.aplicadas as { id: string; nome: string; tipo: string; desconto: number }[] };
}

// resumo curto para o caixa e o app mostrarem
export const resumoPromocoes = (a: { id: string; nome: string; tipo: string; desconto: number }[]) => a.map((x) => ({ id: x.id, nome: x.nome, desconto: x.desconto }));
