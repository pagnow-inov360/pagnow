// Leitor de planilha .xlsx sem biblioteca de fora (substitui o xlsx 0.18.5, que tem falha conhecida).
// Abre o arquivo (que é um .zip), lê a primeira aba e devolve as linhas como listas de células:
// números viram número, texto vira texto, célula vazia vira ''. Usa só o que o navegador já tem
// (DecompressionStream e DOMParser), então nada é baixado da internet.

const LIMITE = 40 * 1024 * 1024; // 40 MB descompactados por arquivo interno

async function inflar(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const out = new Uint8Array(await new Response(s).arrayBuffer());
  if (out.length > LIMITE) throw new Error('Planilha grande demais');
  return out;
}

// lê o índice do .zip (diretório central) e devolve { nome: () => Promise<texto> }
function abrirZip(buf) {
  const u = new Uint8Array(buf), v = new DataView(buf);
  let fim = -1;
  for (let i = u.length - 22; i >= Math.max(0, u.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw new Error('Arquivo não é uma planilha .xlsx válida');
  const total = v.getUint16(fim + 10, true);
  let p = v.getUint32(fim + 16, true);
  const arqs = {}, dec = new TextDecoder();
  for (let k = 0; k < total; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('Planilha danificada');
    const metodo = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true);
    const nLen = v.getUint16(p + 28, true), xLen = v.getUint16(p + 30, true), cLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const nome = dec.decode(u.subarray(p + 46, p + 46 + nLen));
    arqs[nome] = async () => {
      const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const dados = u.subarray(ini, ini + tam);
      if (metodo === 0) return dec.decode(dados);
      if (metodo === 8) return dec.decode(await inflar(dados));
      throw new Error('Formato de compressão não suportado');
    };
    p += 46 + nLen + xLen + cLen;
  }
  return arqs;
}

const xml = (t) => new DOMParser().parseFromString(t, 'application/xml');
const filhos = (el, nome) => [...el.getElementsByTagName(nome)];
function coluna(ref) { let n = 0; for (const c of String(ref).replace(/\d+$/, '')) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1; }

export async function lerXlsx(buf) {
  const z = abrirZip(buf);
  if (!z['xl/workbook.xml']) throw new Error('Arquivo não é uma planilha .xlsx. Salve como .xlsx ou .csv.');
  // primeira aba: workbook.xml → relação → caminho do arquivo da aba
  const wb = xml(await z['xl/workbook.xml']());
  const aba = filhos(wb, 'sheet')[0];
  let caminho = 'xl/worksheets/sheet1.xml';
  if (aba && z['xl/_rels/workbook.xml.rels']) {
    const rid = aba.getAttribute('r:id') || aba.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const rel = filhos(xml(await z['xl/_rels/workbook.xml.rels']()), 'Relationship').find((r) => r.getAttribute('Id') === rid);
    if (rel) { const alvo = rel.getAttribute('Target'); caminho = alvo.startsWith('/') ? alvo.slice(1) : 'xl/' + alvo.replace(/^\.\//, ''); }
  }
  if (!z[caminho]) throw new Error('Não achei a primeira aba da planilha');
  const comp = z['xl/sharedStrings.xml'] ? filhos(xml(await z['xl/sharedStrings.xml']()), 'si').map((si) => filhos(si, 't').map((t) => t.textContent).join('')) : [];
  const linhas = [];
  for (const row of filhos(xml(await z[caminho]()), 'row')) {
    const r = [];
    for (const c of filhos(row, 'c')) {
      const tipo = c.getAttribute('t'), vEl = filhos(c, 'v')[0], bruto = vEl ? vEl.textContent : '';
      let val = '';
      if (tipo === 's') val = comp[Number(bruto)] ?? '';
      else if (tipo === 'inlineStr') val = filhos(c, 't').map((t) => t.textContent).join('');
      else if (tipo === 'str' || tipo === 'e') val = bruto;
      else if (tipo === 'b') val = bruto === '1';
      else if (bruto !== '') { const n = Number(bruto); val = Number.isFinite(n) ? n : bruto; }
      const i = c.getAttribute('r') ? coluna(c.getAttribute('r')) : r.length;
      while (r.length < i) r.push('');
      r[i] = val;
    }
    linhas.push(r);
  }
  return linhas;
}
