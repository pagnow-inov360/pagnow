// CNPJ informado na conversa: serve para achar o cliente, não prova quem está falando.
// O INOV Chat manda no campo empresa_id (ou cnpj) o que a pessoa escreveu.
export function cnpjDe(...valores: unknown[]): string | null {
  for (const v of valores) {
    if (typeof v !== "string" || !/^[\d.\/\-\s]+$/.test(v)) continue;
    const d = v.replace(/\D/g, "");
    if (d.length === 14) return d;
  }
  return null;
}
export function cnpjValido(c: string): boolean {
  if (!/^\d{14}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false;
  const dv = (n: number) => {
    let s = 0, p = n - 7;
    for (let i = 0; i < n; i++) { s += Number(c[i]) * p--; if (p < 2) p = 9; }
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}

// Só o estado técnico das lojas: nada de venda, dinheiro, nota, estoque, assinatura ou número de série.
export function lojasPeloCnpj(r: { lojas: any[] }) {
  return r.lojas.filter((l) => l.tipo === "loja" && !l.loja_de_teste).map((l) => ({
    nome: l.nome, em_contingencia_desde: l.em_contingencia_desde,
    caixas: l.caixas.map((c: any) => ({
      nome: c.nome, aparelho: c.aparelho, no_ar: c.no_ar, ultimo_sinal: c.ultimo_sinal, sem_sinal_ha_minutos: c.sem_sinal_ha_minutos,
      maquininha: c.maquininha, ...(c.pausado_pela_assinatura ? { pausado: true } : {}),
    })),
  }));
}
