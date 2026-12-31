// Ajuda do sistema SEM IA: o Pergunte responde "como faço…", "onde fica…", "não funciona…" lendo o manual
// (ajuda-base.md) que mora junto do Painel. Busca por palavras (sem acento, com sinônimos e radical),
// devolve a seção que mais combina e sugere as próximas. Nada sai do navegador.

const VERSAO = 16;
let SECOES = null, carregando = null;

const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PARADAS = new Set('a o as os um uma uns umas de da do das dos e em no na nos nas para pra pro por com sem que qual quais quem como onde quando eu meu minha meus minhas voce se ser esta esse essa isso isto ele ela eles elas ja nao sim mais menos muito pouco tem ter tenho faz fazer faco consigo posso pode preciso quero sobre ao aos la aqui ali agora entao tambem ou foi vai ver vejo dar deu ficar fica fica fico saber sei existe mim nele nela algum alguma todo toda todos todas cada sistema pagnow'.split(' '));
// palavras que querem dizer a mesma coisa no dia a dia da loja
const SINONIMOS = [
  ['maquininha', 'maquina', 'point', 'moderninha', 'connecttef', 'cartao', 'credito', 'debito', 'pos', 'smartpos', 'q92'],
  ['nota', 'nfce', 'fiscal', 'cupom fiscal', 'sefaz'],
  ['emitir', 'emissao', 'nfce', 'consumidor'],
  ['entrada', 'compra', 'nfe', 'xml', 'fornecedor'],
  ['cupom', 'desconto', 'codigo promocional'],
  ['estorno', 'estornar', 'devolver', 'devolucao', 'reembolso', 'cancelar venda'],
  ['tablet', 'caixa', 'totem', 'pdv', 'autoatendimento'],
  ['leitor', 'bipar', 'bipa', 'bipe', 'codigo de barras', 'scanner'],
  ['login', 'entrar', 'senha', 'acesso', 'acessar', 'verificacao', 'autenticador'],
  ['abastecer', 'abastecimento', 'repor', 'reposicao', 'abastecedor', 'levar'],
  ['promocao', 'oferta', 'desconto', 'leve', 'combo'],
  ['internet', 'offline', 'contingencia', 'sem sinal', 'wifi', 'rede'],
  ['vencimento', 'validade', 'vencer', 'vencido'],
  ['rosto', 'facial', 'bloqueio', 'bloquear', 'reconhecimento'],
  ['atualizar', 'atualizacao', 'versao', 'apk'],
  ['produto', 'produtos', 'item', 'itens', 'mercadoria'],
  ['preco', 'precos', 'valor', 'custo', 'margem'],
  ['camera', 'video', 'gravacao', 'filmagem'],
  ['licenca', 'assinatura', 'teste gratis', 'mensalidade', 'plano'],
];
const SIN = new Map(); for (const g of SINONIMOS) for (const w of g) SIN.set(w, g);
// radical simples: "emitir", "emitida" e "emite" viram "emit"; "cupons" vira "cupom"
function raiz(w) {
  let r = w.replace(/ns$/, 'm').replace(/(oes|aes|ais|eis)$/, 'ao').replace(/s$/, '');
  const t = r.replace(/(mento|cao|ndo|ada|ado|ida|ido|ar|er|ir|ou|am|em|a|e|o)$/, '');
  if (t.length >= 4) r = t;
  return r.slice(0, 5);
}
const termos = s => semAcento(s).replace(/\b(nfc|nf)-e\b/g, '$1e').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !PARADAS.has(w));

function limpar(l) {
  return l.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[(.+?)\]\((.+?)\)/g, '$1').replace(/`/g, '').replace(/^>\s*/, '').trim();
}
// tabela markdown vira frases "coluna 1: coluna 2 · coluna 3"
function linhasDoCorpo(corpo) {
  const out = []; let cab = null;
  for (const bruta of corpo) {
    const l = bruta.trim();
    if (!l) continue;
    if (/^\|?\s*:?-{2,}/.test(l)) continue;
    if (l.startsWith('|')) {
      const c = l.split('|').slice(1, -1).map(x => limpar(x.trim()));
      if (!cab) { cab = c; continue; }
      out.push(c.length > 1 ? `${c[0]}: ${c.slice(1).filter(Boolean).join(' · ')}` : c[0]);
      continue;
    }
    cab = null;
    out.push(limpar(l.replace(/^[-*]\s+|^\d+[.)]\s+/, '')).replace(/\b[Ee]scalar( para a equipe PagNow)?\b/g, 'fale com o suporte PagNow'));
  }
  return out.filter(t => t && !/^conferid[oa] no c[oó]digo/i.test(t));
}

function montar(md) {
  const L = md.split(/\r?\n/), S = [];
  let parte = '', atual = null;
  for (const l of L) {
    const h = l.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      if (h[1] === '#') { parte = limpar(h[2]).replace(/^Parte \d+\s*·\s*/, ''); atual = null; continue; }
      const titulo = limpar(h[2]).replace(/^\d+(\.\d+)*\s+/, '');
      atual = { titulo, parte, corpo: [] }; S.push(atual); continue;
    }
    if (atual) atual.corpo.push(l);
  }
  for (const s of S) {
    s.linhas = linhasDoCorpo(s.corpo);
    s.tt = new Set(termos(s.titulo + ' ' + s.parte).map(raiz));
    const tc = new Map(); for (const w of termos(s.linhas.join(' '))) { const r = raiz(w); tc.set(r, (tc.get(r) || 0) + 1); }
    s.tc = tc; s.txt = semAcento(s.titulo + ' ' + s.linhas.join(' '));
    delete s.corpo;
  }
  const sem = S.filter(s => s.linhas.length);
  // peso de cada palavra: as que aparecem em todo lugar valem menos
  const df = new Map(); for (const s of sem) for (const r of new Set([...s.tt, ...s.tc.keys()])) df.set(r, (df.get(r) || 0) + 1);
  for (const s of sem) s.idf = r => Math.log(1 + sem.length / (df.get(r) || 1));
  return sem;
}

export function carregarAjuda() {
  if (SECOES) return Promise.resolve(SECOES);
  if (!carregando) carregando = fetch(`./ajuda-base.md?v=${VERSAO}`).then(r => (r.ok ? r.text() : '')).then(t => (SECOES = t ? montar(t) : [])).catch(() => (SECOES = []));
  return carregando;
}
export const ajudaPronta = () => !!(SECOES && SECOES.length);

// perguntas de "como usar" (e não de números): o manual responde primeiro
export const PEDE_AJUDA = /^(ajuda\s*:|como (eu |que |se )?(fa[cz]o|faz|fazer|cadastr|configur|ativ|lig|deslig|mud|troc|cri|apag|exclu|inclu|emit|estorn|cancel|adicion|coloc|tir|vej|ach|encontr|imprim|ger[oa]|conect|instal|atualiz|cobr|devolv|bloque|liber|entr|recuper|pare|us[oa]|funciona|registr|lan[cç]|dou entrada|import|export|baix|cont|desarm|arm)|onde\b|o que (e|é|significa|quer dizer)\b|para que serve|pra que serve|qual (o |a )?(passo|caminho|menu)|esqueci|perdi)|\bn[aã]o (consigo|aparece|apareceu|funciona|liga|imprime|bipa|l[eê]|abre|entra|chega|chegou|sai|passa|conecta|atualiza|emite|emitiu|carrega|fala|ficou|deu|sobe|toca)\b|\b(deu|apareceu|aparece|mostra|mostrou) (um |o |a |uma )?(erro|aviso|mensagem)|\btela (vermelha|preta|branca|travad)|\btrav(ou|ado|ada)\b/;

export function buscarAjuda(pergunta, n = 3) {
  if (!ajudaPronta()) return [];
  const q = semAcento(pergunta).replace(/^ajuda\s*:\s*/, '');
  const base = termos(q), qs = new Map();
  const add = (w, p) => { const r = raiz(w); qs.set(r, Math.max(qs.get(r) || 0, p)); };
  for (const w of base) { add(w, 1); for (const s of SIN.get(w) || []) for (const x of termos(s)) add(x, 0.6); }
  // frases do grupo de sinônimos com mais de uma palavra ("codigo de barras")
  for (const g of SINONIMOS) for (const f of g) if (f.includes(' ') && q.includes(f)) for (const s of g) for (const x of termos(s)) add(x, 0.8);
  if (!qs.size) return [];
  const R = SECOES.map(s => {
    let pts = 0, achou = 0;
    for (const [r, p] of qs) {
      const t = s.tt.has(r) ? 3 : 0, c = Math.min(s.tc.get(r) || 0, 4);
      if (t || c) { achou++; pts += p * s.idf(r) * (t + (c ? 1 + Math.log(c) : 0)); }
    }
    if (achou >= 2 && s.txt.includes(base.slice(0, 3).join(' '))) pts *= 1.3;
    return { s, pts: pts * (achou / qs.size + 0.5) };
  }).filter(x => x.pts > 0).sort((a, b) => b.pts - a.pts);
  return R.slice(0, n);
}

// resposta no formato do Pergunte (titulo, analise, linhas, nota, seguir)
export function responderAjuda(pergunta, minimo = 2.2) {
  let R = buscarAjuda(pergunta, 4);
  // botão "Ajuda: <assunto>": abre exatamente aquela seção
  const pedido = semAcento(pergunta).match(/^ajuda\s*:\s*(.+)$/);
  const exata = pedido && ajudaPronta() && SECOES.find(s => semAcento(s.titulo) === pedido[1].trim());
  if (exata) R = [{ s: exata, pts: 99 }, ...R.filter(x => x.s !== exata)];
  if (!R.length) return null;
  const [m, ...outras] = R;
  if (m.pts < minimo) return null;
  const L = m.s.linhas, an = L.slice(0, 9);
  const parecidas = outras.filter(x => x.pts >= m.pts * 0.45 && x.s.titulo !== m.s.titulo).slice(0, 3);
  return {
    tipo: 'ajuda', titulo: m.s.titulo, analise: an, linhas: [],
    nota: `Do manual do PagNow${m.s.parte ? ' · ' + m.s.parte : ''}.${L.length > an.length ? ' Tem mais detalhes no manual completo.' : ''}`,
    seguir: parecidas.map(x => 'Ajuda: ' + x.s.titulo),
    ctx: null,
  };
}
