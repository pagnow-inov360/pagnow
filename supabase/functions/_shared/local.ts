// O cliente está na loja? Conta pura (sem banco nem rede), usada antes de mandar a cobrança do app para a maquininha.
// A posição vem do celular e só serve para esta conferência: não é gravada. É uma barreira a mais contra engano e brincadeira
// à distância, não uma prova: um celular adulterado consegue informar outra posição.
export type RegraLocal = { latitude: number; longitude: number; raio: number };
export type FalhaLocal = { local: "sem_local" | "impreciso" | "longe"; distancia?: number };

// GPS dentro de prédio erra dezenas de metros: soma a margem que o próprio celular informa, até este teto
export const MARGEM_MAX = 100;
// acima disto o celular só sabe a região (localização "aproximada"): não dá para dizer se está na loja
export const PRECISAO_MAX = 300;

export function distanciaM(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const r = Math.PI / 180, dLat = (b.latitude - a.latitude) * r, dLng = (b.longitude - a.longitude) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// null = pode cobrar
export function conferirLocal(regra: RegraLocal, pos: unknown): FalhaLocal | null {
  const p = (pos ?? {}) as Record<string, unknown>;
  const num = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  if (!num(p.latitude, -90, 90) || !num(p.longitude, -180, 180) || !num(p.precisao, 0, 1e7)) return { local: "sem_local" };
  const precisao = p.precisao as number;
  const d = distanciaM(regra, { latitude: p.latitude as number, longitude: p.longitude as number });
  if (precisao > PRECISAO_MAX) return d - precisao > regra.raio ? { local: "longe", distancia: Math.round(d) } : { local: "impreciso" };
  return d <= regra.raio + Math.min(precisao, MARGEM_MAX) ? null : { local: "longe", distancia: Math.round(d) };
}
