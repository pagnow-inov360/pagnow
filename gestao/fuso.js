// Fuso horário da empresa logada (Configurações › Empresa e marca). O Painel guarda em window.fusoEmpresa ao entrar.
// Brasil não tem horário de verão desde 2019, mas as contas abaixo valem mesmo se voltar.
export const fuso = () => window.fusoEmpresa || 'America/Fortaleza';

// "2026-12-12" de hoje no fuso da empresa
export const hojeNoFuso = (tz = fuso()) => new Date().toLocaleDateString('sv-SE', { timeZone: tz });

// instante em que começa (00:00) o dia "AAAA-MM-DD" no fuso da empresa
export function inicioDoDia(dia, tz = fuso()) {
  const g = new Date(dia + 'T00:00:00Z');
  const o = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(g).map((x) => [x.type, x.value]));
  const comoLocal = Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute, +o.second);
  return new Date(g.getTime() - (comoLocal - g.getTime()));
}
