// Leitura de extrato bancário em arquivo (OFX ou CSV) para Financeiro › Extrato.
// Funciona com o OFX que quase todo banco gera e com o CSV do PagBank, da Stone e do Mercado Pago
// (acha sozinho as colunas de data, descrição e valor). Sem rede nem banco: testes em supabase/tests/extrato-arquivo.test.mjs.

// texto do arquivo: UTF-8, ou Windows-1252 (OFX de banco antigo) quando o UTF-8 não fecha
export function decodificar(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const utf = new TextDecoder('utf-8').decode(u8);
  if (!utf.includes('�')) return utf.replace(/^﻿/, '');
  return new TextDecoder('windows-1252').decode(u8);
}

// "1.234,56" · "-1234.56" · "R$ -10,00" · "(10,00)" · "10,00 D" -> centavos com sinal
export function valorBR(txt) {
  let s = String(txt ?? '').trim();
  if (!s) return null;
  let neg = /^\(.*\)$/.test(s) || /-/.test(s) || /\bD$/i.test(s);
  s = s.replace(/[R$\s()+\-]/g, '').replace(/[CD]$/i, '');
  if (!/\d/.test(s)) return null;
  const v = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (v > p) s = s.replace(/\./g, '').replace(',', '.');
  else if (p > v && v >= 0) s = s.replace(/,/g, '');
  else if (v < 0 && p >= 0 && s.length - p - 1 === 3 && s.split('.').length > 1 && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  const c = Math.round(n * 100);
  return neg ? -Math.abs(c) : c;
}

// "05/12/2026" · "05/12/26" · "2026-12-05" · "2026-12-05T10:20:00-03:00" · "20261205" -> "2026-12-05"
export function dataBR(txt) {
  const s = String(txt ?? '').trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s);
  if (m) { const a = m[3].length === 2 ? '20' + m[3] : m[3]; return valida(`${a}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`); }
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return valida(`${m[1]}-${m[2]}-${m[3]}`);
  m = /^(\d{4})(\d{2})(\d{2})/.exec(s); if (m) return valida(`${m[1]}-${m[2]}-${m[3]}`);
  return null;
}
const valida = iso => { const d = new Date(iso + 'T12:00:00Z'); return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null; };

const limpa = s => String(s ?? '').replace(/\s+/g, ' ').trim();

// chave para não importar o mesmo lançamento duas vezes (FITID do banco, ou data+valor+descrição+ordem no dia)
async function hash(txt) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
  return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
}

export function lerOfx(texto) {
  const out = [];
  const blocos = texto.split(/<STMTTRN>/i).slice(1);
  const tag = (b, t) => { const m = new RegExp('<' + t + '>([^<\\r\\n]*)', 'i').exec(b); return m ? m[1].trim() : ''; };
  for (const b0 of blocos) {
    const b = b0.split(/<\/STMTTRN>/i)[0];
    const data = dataBR(tag(b, 'DTPOSTED')), valor = valorBR(tag(b, 'TRNAMT').replace(',', '.').replace(/^\+/, ''));
    if (!data || valor == null) continue;
    const memo = limpa(tag(b, 'MEMO')), nome = limpa(tag(b, 'NAME'));
    out.push({ data, valor, descricao: limpa([nome, memo].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ')) || limpa(tag(b, 'TRNTYPE')), fitid: tag(b, 'FITID') || null });
  }
  const banco = /<ORG>([^<\r\n]+)/i.exec(texto)?.[1]?.trim() || null;
  const saldo = valorBR((/<LEDGERBAL>[\s\S]*?<BALAMT>([^<\r\n]+)/i.exec(texto)?.[1] || '').replace(',', '.'));
  return { lancamentos: out, banco, saldo };
}

// divide uma linha de CSV respeitando aspas
function celulas(linha, sep) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (q) { if (ch === '"' && linha[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out.map(limpa);
}
const sem = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function lerCsv(texto) {
  const linhas = texto.split(/\r?\n/).filter(l => l.trim());
  if (!linhas.length) return { lancamentos: [], erro: 'Arquivo vazio' };
  // acha a linha de cabeçalho (o PagBank e a Stone põem título e período antes)
  let hi = -1, sep = ';', cols = null;
  for (let i = 0; i < Math.min(linhas.length, 30); i++) {
    for (const s of [';', ',', '\t']) {
      const c = celulas(linhas[i], s).map(sem);
      const temData = c.some(x => /^(data|date|dt)\b|data (do )?lancamento|data da transacao|release_date/.test(x));
      const temValor = c.some(x => /valor|amount|credito|debito|entrada|saida|net_credit|net_debit/.test(x));
      if (temData && temValor && c.length >= 2) { hi = i; sep = s; cols = c; break; }
    }
    if (hi >= 0) break;
  }
  if (hi < 0) return { lancamentos: [], erro: 'Não achei as colunas de data e valor neste arquivo. Baixe o extrato em CSV ou OFX.' };
  const idx = re => cols.findIndex(x => re.test(x));
  const iData = idx(/^(data|date|dt)\b|data (do )?lancamento|data da transacao|release_date/);
  const iDesc = idx(/descri|historico|lancamento|detalhe|memo|transacao|tipo|description|record_type/);
  const iValor = idx(/^valor$|^valor \(r\$\)|valor liquido|^valor total|^amount$|^value$/);
  const iCred = idx(/credito|entrada|net_credit|^credit/), iDeb = idx(/debito|saida|net_debit|^debit/);
  const iId = idx(/^id\b|identificador|codigo da transacao|source_id|^fitid$/);
  const iSaldo = idx(/^saldo|balance/);
  if (iValor < 0 && iCred < 0 && iDeb < 0) return { lancamentos: [], erro: 'Não achei a coluna de valor neste arquivo.' };
  const out = [];
  for (const l of linhas.slice(hi + 1)) {
    const c = celulas(l, sep);
    const data = dataBR(c[iData]);
    if (!data) continue;
    let valor = null;
    if (iValor >= 0 && c[iValor]) valor = valorBR(c[iValor]);
    else {
      const cr = iCred >= 0 ? valorBR(c[iCred]) : null, db = iDeb >= 0 ? valorBR(c[iDeb]) : null;
      if (cr) valor = Math.abs(cr); else if (db) valor = -Math.abs(db);
    }
    if (valor == null || valor === 0) continue;
    // coluna "Tipo" com Débito/Saída e valor sem sinal
    const tipo = sem(c[idx(/^tipo/)] || '');
    if (valor > 0 && /debito|saida|pagamento|enviad/.test(tipo) && iValor >= 0 && !/-/.test(c[iValor])) valor = -valor;
    const descricao = limpa(iDesc >= 0 ? c[iDesc] : '') || (valor > 0 ? 'Entrada' : 'Saída');
    out.push({ data, valor, descricao, fitid: iId >= 0 && c[iId] ? c[iId] : null, saldo: iSaldo >= 0 ? valorBR(c[iSaldo]) : null });
  }
  return { lancamentos: out };
}

export function lerArquivo(texto, nome = '') {
  if (/<OFX>|<STMTTRN>/i.test(texto) || /\.ofx$/i.test(nome)) return { tipo: 'ofx', ...lerOfx(texto) };
  return { tipo: 'csv', ...lerCsv(texto) };
}

// dá a cada lançamento uma chave estável para não duplicar ao importar o mesmo período de novo
export async function comChaves(lancs) {
  const vezes = new Map(), out = [];
  for (const l of lancs) {
    const base = `${l.data}|${l.valor}|${sem(l.descricao)}`;
    const n = (vezes.get(base) || 0) + 1; vezes.set(base, n);
    out.push({ ...l, chave: l.fitid ? 'id:' + l.fitid : 'h:' + await hash(base + '|' + n) });
  }
  return out;
}
