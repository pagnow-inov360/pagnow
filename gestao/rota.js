// Ordem das paradas do carro (usada pela Logística e pela lista do abastecedor).
// Tempos de rua do OSRM público (OpenStreetMap); se ele não responder, distância em linha reta.
export const hav = (a, b) => { const R = 6371, r = x => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng); const s = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(s)); };
// matriz de tempo (s) e distância (m): OSRM público; sem resposta, linha reta × 1,35 a 28 km/h
export async function matriz(pts) {
  try {
    const coords = pts.map(p => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 7000);
    const r = await fetch(`https://router.project-osrm.org/table/v1/driving/${coords}?annotations=duration,distance`, { signal: ctl.signal });
    clearTimeout(t);
    const j = await r.json();
    if (j.code === 'Ok' && j.durations && j.distances) return { dur: j.durations, dist: j.distances, fonte: 'ruas' };
  } catch (e) { /* cai para a linha reta */ }
  const dist = pts.map(a => pts.map(b => hav(a, b) * 1350));
  return { dur: dist.map(l => l.map(d => d / (28000 / 3600))), dist, fonte: 'reta' };
}
// melhor ordem saindo e voltando ao CD (índice 0): testa todas as ordens até 8 paradas, senão vizinho mais próximo + 2-opt
export function melhorOrdem(M, n, volta) {
  const custo = o => { let c = 0, a = 0; for (const b of o) { c += M.dur[a][b] ?? 1e9; a = b; } if (volta) c += M.dur[a][0] ?? 1e9; return c; };
  const idx = Array.from({ length: n - 1 }, (_, i) => i + 1);
  if (idx.length <= 8) {
    let best = idx.slice(), bc = custo(best);
    const perm = (arr, k) => { if (k === arr.length) { const c = custo(arr); if (c < bc) { bc = c; best = arr.slice(); } return; } for (let i = k; i < arr.length; i++) { [arr[k], arr[i]] = [arr[i], arr[k]]; perm(arr, k + 1); [arr[k], arr[i]] = [arr[i], arr[k]]; } };
    perm(idx.slice(), 0); return best;
  }
  const o = [], resto = new Set(idx); let a = 0;
  while (resto.size) { let m = null, mc = Infinity; for (const b of resto) if (M.dur[a][b] < mc) { mc = M.dur[a][b]; m = b; } o.push(m); resto.delete(m); a = m; }
  let melhorou = true;
  while (melhorou) { melhorou = false; for (let i = 0; i < o.length - 1; i++) for (let k = i + 1; k < o.length; k++) { const t = [...o.slice(0, i), ...o.slice(i, k + 1).reverse(), ...o.slice(k + 1)]; if (custo(t) < custo(o) - 1) { o.splice(0, o.length, ...t); melhorou = true; } } }
  return o;
}

// lojas do dia na ordem da rota, saindo do CD: [{id, pt}] -> mesma lista ordenada (as sem ponto vão para o fim)
export async function ordenarPeloCD(paradas, cdPt) {
  const com = paradas.filter(p => p.pt), sem = paradas.filter(p => !p.pt);
  if (com.length < 2 && !cdPt) return [...com, ...sem];
  const pts = [...(cdPt ? [{ pt: cdPt }] : []), ...com];
  const M = await matriz(pts.map(p => p.pt));
  let ordem;
  if (cdPt) ordem = melhorOrdem(M, pts.length, true).map(i => pts[i]);
  else { // sem CD no mapa: começa na parada que dá o menor caminho
    let best = null, bc = Infinity;
    for (let s = 0; s < pts.length; s++) { const rot = [s, ...pts.map((_, i) => i).filter(i => i !== s)]; const sub = { dur: rot.map(a => rot.map(b => M.dur[a][b])) }; const o = melhorOrdem(sub, rot.length, false).map(i => rot[i]); const c = [s, ...o].reduce((t, b, i, a) => t + (i ? M.dur[a[i - 1]][b] : 0), 0); if (c < bc) { bc = c; best = [s, ...o]; } }
    ordem = best.map(i => pts[i]);
  }
  return [...ordem, ...sem];
}
