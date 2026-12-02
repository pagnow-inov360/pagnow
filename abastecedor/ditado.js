// Ditado de estoque: a pessoa fala "pipoca bacon 5, fofura queijo 3" e o app monta a lista.
// Quem ouve: a OpenAI pelo servidor (função ouvir-estoque) quando a chave está ligada; senão, o reconhecedor do celular.
// Quem entende produto e quantidade: este arquivo, sem IA, com os produtos da empresa (e aprende com as correções).
// Blocos de 10 produtos: ao chegar em 10 a escuta para, a pessoa confere e sobe para a lista.

export const BLOCO = 10;
const sem = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---------- números falados ----------
const NUM = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezasseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100,
  duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300 };
const UNID = /^(ml|mls|g|gr|grs|gramas?|kg|kgs|quilos?|l|lt|lts|litros?|mililitros?)$/;
const NORM_UN = u => /^m/.test(u) ? 'ml' : /^(kg|quilo)/.test(u) ? 'kg' : /^(l|lt|litro)/.test(u) ? 'l' : 'g';
const ENCHE = /^(unidades?|und|un|itens?|pacotes?|pcts?|vezes|x|mais|quantidade|total|tem|sao|ficou)$/;
const PARA = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'sem', 'sabor', 'sabores', 'e', 'o', 'a', 'os', 'as', 'tipo', 'marca', 'no', 'na', 'em', 'pra', 'para']);

function tokens(texto) {
  // separa números grudados ("bacon5", "5x") e mantém vírgula / ponto final como fim de produto
  const t = sem(texto).replace(/(\d)[.,](\d)/g, '$1#$2').replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[;,.!?\n]+/g, ' , ').replace(/[^a-z0-9#, ]+/g, ' ');
  const raw = t.split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i];
    if (/^\d+(#\d+)?$/.test(w)) { out.push({ n: parseFloat(w.replace('#', '.')) }); continue; }
    if (w in NUM) {
      let n = NUM[w];
      // "vinte e dois", "cento e vinte e cinco"
      while (raw[i + 1] === 'e' && raw[i + 2] in NUM && NUM[raw[i + 2]] < n && n >= 20) { n += NUM[raw[i + 2]]; i += 2; }
      if (/^duzias?$/.test(raw[i + 1] || '')) { n *= 12; i++; }
      out.push({ n, w }); continue;
    }
    if (w === 'meia' && /^duzias?$/.test(raw[i + 1] || '')) { out.push({ n: 6 }); i++; continue; }
    if (/^duzias?$/.test(w)) { out.push({ n: 12 }); continue; }
    out.push({ w });
  }
  return out;
}

// "pipoca bacon 5, fofura 3 coca lata 6" → [{fala:'pipoca bacon', qtd:5}, ...]
export function entender(texto) {
  const T = tokens(texto), itens = [];
  let nome = [], pend = null;
  const fecha = qtd => {
    while (nome.length && PARA.has(nome[0])) nome.shift();
    while (nome.length && PARA.has(nome[nome.length - 1])) nome.pop();
    if (nome.length) itens.push({ fala: nome.join(' '), qtd: qtd ?? null });
    nome = []; pend = null;
  };
  for (let i = 0; i < T.length; i++) {
    const k = T[i];
    // "pipoca bacon, 5": a vírgula antes da quantidade não fecha o produto
    if (k.w === ',') { if (nome.length && (pend !== null || T[i + 1]?.n === undefined)) fecha(pend); continue; }
    if (k.n !== undefined) {
      const prox = T[i + 1]?.w || '';
      // número com unidade faz parte do nome: "coca 350 ml"
      if (UNID.test(prox) && nome.length) { nome.push(String(k.n).replace('.', ',') + NORM_UN(prox)); i++; continue; }
      if (nome.length) { fecha(k.n); while (ENCHE.test(T[i + 1]?.w || '')) i++; continue; }
      pend = k.n; while (ENCHE.test(T[i + 1]?.w || '')) i++; continue;
    }
    if (ENCHE.test(k.w) && !nome.length) continue;
    nome.push(k.w);
  }
  if (nome.length) fecha(pend);
  return itens.filter(x => x.fala.replace(/\s/g, '').length >= 2);
}

// ---------- achar o produto ----------
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
// sons parecidos que a fala troca: "rr"/"r", "ss"/"s"/"c", "ch"/"x", "qu"/"k", "h" mudo, "y"/"i", "w"/"v"
const fon = w => w.replace(/^h/, '').replace(/ch/g, 'x').replace(/qu/g, 'k').replace(/ss|ç/g, 's').replace(/c([ei])/g, 's$1').replace(/rr/g, 'r').replace(/y/g, 'i').replace(/w/g, 'v').replace(/(.)\1/g, '$1');
function nota(s, p) {
  if (s === p) return 1;
  if (s.length >= 3 && p.startsWith(s)) return .85;
  if (p.length >= 3 && s.startsWith(p)) return .8;
  const fs = fon(s), fp = fon(p);
  if (fs === fp) return .9;
  if (/^\d/.test(s) || /^\d/.test(p)) return 0;
  const m = Math.min(s.length, p.length);
  if (m >= 4 && lev(fs, fp) <= 1) return .72;
  if (m >= 6 && lev(fs, fp) <= 2) return .58;
  return 0;
}
let INDICE = null, INDICE_DE = null;
function indice(prod) {
  if (INDICE_DE === prod) return INDICE;
  INDICE_DE = prod;
  INDICE = prod.map(p => ({ p, t: [...new Set(sem(p.nome).replace(/(\d)\s*(litros?|lts?)\b/g, '$1l').replace(/(\d)\s*(gramas|grs?)\b/g, '$1g').replace(/(\d)\s+(ml|g|kg|l)\b/g, '$1$2').replace(/(\d),(\d)/g, '$1#$2').split(/[^a-z0-9#]+/).filter(w => w && !PARA.has(w)).map(w => w.replace('#', ',')))] }));
  return INDICE;
}
const APR_K = 'pn-abs-voz';
const aprendidos = () => { try { return JSON.parse(localStorage.getItem(APR_K) || '{}') } catch (e) { return {} } };
export function aprender(fala, produtoId) {
  try { const a = aprendidos(); a[sem(fala).trim()] = produtoId; const ks = Object.keys(a); if (ks.length > 800) delete a[ks[0]]; localStorage.setItem(APR_K, JSON.stringify(a)) } catch (e) {}
}
// devolve {p, alt:[outros], certo:bool}
export function achar(fala, prod, prefere) {
  const ap = aprendidos()[sem(fala).trim()];
  const S = sem(fala).split(/\s+/).filter(w => w && !PARA.has(w));
  if (!S.length) return { p: null, alt: [], certo: false };
  const L = [];
  for (const x of indice(prod)) {
    let soma = 0, usados = 0;
    for (const s of S) { let b = 0; for (const t of x.t) { const v = nota(s, t); if (v > b) b = v; if (b === 1) break } soma += b; if (b) usados++ }
    if (!usados) continue;
    let sc = soma / S.length * (.86 + .14 * Math.min(1, usados / Math.max(1, x.t.length)));
    if (prefere && prefere(x.p)) sc += .04;
    if (x.p.id === ap) sc += 2;
    L.push({ p: x.p, sc });
  }
  L.sort((a, b) => b.sc - a.sc);
  const [a, b] = L;
  if (!a || a.sc < .45) return { p: null, alt: L.slice(0, 4).map(x => x.p), certo: false };
  const certo = a.sc >= 2 || (a.sc >= .74 && (!b || a.sc - b.sc >= .1));
  return { p: a.p, alt: L.slice(1, 5).map(x => x.p), certo };
}

// ---------- ouvir ----------
// Grava pelo microfone e corta cada fala no silêncio (como o caixa). Cada pedaço vai para o servidor transcrever.
function wavB64(partes, sr) {
  const n = partes.reduce((s, p) => s + p.length, 0), todo = new Float32Array(n); let o = 0; for (const p of partes) { todo.set(p, o); o += p.length }
  const r = sr / 16000, m = Math.floor(n / r), buf = new ArrayBuffer(44 + m * 2), v = new DataView(buf); const tx = (k, t) => { for (let i = 0; i < t.length; i++) v.setUint8(k + i, t.charCodeAt(i)) };
  tx(0, 'RIFF'); v.setUint32(4, 36 + m * 2, true); tx(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); tx(36, 'data'); v.setUint32(40, m * 2, true);
  for (let i = 0; i < m; i++) { const a = Math.floor(i * r), b = Math.max(a + 1, Math.floor((i + 1) * r)); let s = 0; for (let k = a; k < b; k++) s += todo[k]; s /= (b - a); v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true) }
  const u = new Uint8Array(buf); let t = ''; for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(t);
}

// cria um ouvinte: on.texto(txt), on.estado('ouvindo'|'entendendo'|'parado'|'erro', msg), on.nivel(0..1)
export function criarOuvinte(sb, empresaId, on) {
  let ativo = false, mic = null, modo = 'nuvem', falhas = 0, rec = null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  async function abrir() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') await ctx.resume().catch(() => {});
    const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(2048, 1, 1), mudo = ctx.createGain(); mudo.gain.value = 0;
    src.connect(proc); proc.connect(mudo); mudo.connect(ctx.destination);
    return { stream, ctx, src, proc };
  }
  function fechar() { const m = mic; mic = null; if (!m) return; m.proc.onaudioprocess = null; try { m.stream.getTracks().forEach(t => t.stop()) } catch (e) {} try { m.proc.disconnect(); m.src.disconnect() } catch (e) {} try { m.ctx.close() } catch (e) {} }
  async function mandar(partes, sr) {
    on.estado('entendendo');
    try {
      const { data, error } = await sb.functions.invoke('ouvir-estoque', { body: { ouvir: wavB64(partes, sr), empresa_id: empresaId } });
      if (error) { let c = ''; try { c = (await error.context?.json?.())?.codigo || '' } catch (e) {} throw new Error(c || error.message) }
      falhas = 0;
      const t = String(data?.texto || '').trim();
      if (t && !/^(obrigad[oa]|tchau|legenda|hum+|ah+)\.?$/i.test(t) && !/contagem de estoque|produtos:/i.test(t)) on.texto(t);
    } catch (e) {
      const m = String(e.message || e);
      if (/sem_chave|acesso|login/.test(m) || ++falhas >= 2) { if (SR) { modo = 'celular'; fechar(); if (ativo) iniciarCelular(); on.estado('aviso', 'Usando o reconhecimento do celular'); return } }
      on.estado('erro', /Failed|fetch|network/i.test(m) ? 'Sem internet para entender a fala' : 'Não entendi, fale de novo');
    }
    if (ativo) on.estado('ouvindo');
  }
  async function iniciarNuvem() {
    try { mic = await abrir() } catch (e) { if (SR) { modo = 'celular'; return iniciarCelular() } on.estado('erro', 'Libere o microfone para o app'); ativo = false; return }
    const sr = mic.ctx.sampleRate; let fala = false, cal = 0, ruido = null, pre = [], preMs = 0, partes = [], falaMs = 0, sil = 0; const t0 = Date.now();
    on.estado('ouvindo');
    mic.proc.onaudioprocess = e => {
      if (!ativo) return;
      const d = e.inputBuffer.getChannelData(0); let q = 0; for (let i = 0; i < d.length; i++) q += d[i] * d[i];
      const rms = Math.sqrt(q / d.length), ms = d.length / sr * 1000;
      if (ruido === null) ruido = rms; if (!fala) ruido = ruido * .95 + rms * .05;
      const lim = Math.max(.012, ruido * 3); on.nivel(Math.min(1, rms / (lim * 2.5)));
      const c = new Float32Array(d);
      if (!fala) {
        pre.push(c); preMs += ms; while (preMs > 500 && pre.length > 1) preMs -= pre.shift().length / sr * 1000;
        if (Date.now() - t0 > 200 && rms > lim) { if (++cal >= 2) { fala = true; partes = pre.slice(); falaMs = 0; sil = 0 } } else cal = 0;
        return;
      }
      partes.push(c); falaMs += ms; if (rms > lim * .7) sil = 0; else sil += ms;
      // pausa de 1,2 s fecha o pedaço; a pessoa pode falar vários produtos de uma vez
      if (sil > 1200 || falaMs > 20000) {
        const p = partes; fala = false; cal = 0; pre = []; preMs = 0; partes = [];
        if (falaMs - sil < 350) return; // barulho curto
        mandar(p, sr);
      }
    };
  }
  function iniciarCelular() {
    if (!SR) { on.estado('erro', 'Este celular não reconhece voz'); ativo = false; return }
    rec = new SR(); rec.lang = 'pt-BR'; rec.continuous = true; rec.interimResults = false; rec.maxAlternatives = 1;
    rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) on.texto(e.results[i][0].transcript) };
    rec.onerror = e => { if (e.error === 'not-allowed') { ativo = false; on.estado('erro', 'Libere o microfone para o app') } };
    rec.onend = () => { if (ativo) try { rec.start() } catch (e) {} };
    try { rec.start(); on.estado('ouvindo') } catch (e) {}
  }
  return {
    get modo() { return modo },
    iniciar() { if (ativo) return; ativo = true; if (modo === 'nuvem' && navigator.mediaDevices?.getUserMedia && navigator.onLine) iniciarNuvem(); else { modo = SR ? 'celular' : 'nuvem'; modo === 'celular' ? iniciarCelular() : iniciarNuvem() } },
    parar() { ativo = false; fechar(); if (rec) { try { rec.onend = null; rec.stop() } catch (e) {} rec = null } on.nivel(0); on.estado('parado') },
    get ativo() { return ativo },
  };
}
