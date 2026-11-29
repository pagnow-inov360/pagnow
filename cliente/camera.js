// Câmera para leitura de códigos (código de barras no app do cliente, QR do cupom no Painel).
// Por que existe: em muitos celulares Android a câmera abria "borrada" e não lia. Três causas:
//  1) celulares com várias câmeras traseiras às vezes abriam a grande-angular, que não foca de perto;
//  2) ligar o foco/lanterna pedia ao navegador uma configuração nova sem a resolução, e ele voltava
//     para 640x480 (a imagem "perdia qualidade" logo depois de abrir);
//  3) sem zoom, a pessoa encosta o código na câmera, mais perto do que a lente consegue focar.
// Aqui: escolhe a câmera traseira principal (com foco automático) e lembra dela, mantém alta
// resolução em toda mudança, liga foco contínuo e abre com zoom 2x (de verdade quando o aparelho
// tem; senão ampliando a imagem e lendo só o centro, que dá o mesmo efeito).

const RES = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
const CHAVE = 'pagnow-camera-traseira';
const NAO_PRINCIPAL = /(ultra|wide|grande|tele|macro|depth|profund|infra|ir camera)/i;
const TRASEIRA = /(back|rear|traseir|environment)/i;

const ls = {
  get: () => { try { return localStorage.getItem(CHAVE) } catch (e) { return null } },
  set: v => { try { v ? localStorage.setItem(CHAVE, v) : localStorage.removeItem(CHAVE) } catch (e) { } },
};

const abrir = deviceId => navigator.mediaDevices.getUserMedia({
  audio: false,
  video: deviceId ? { ...RES, deviceId: { exact: deviceId } } : { ...RES, facingMode: { ideal: 'environment' } },
});
const parar = st => st?.getTracks().forEach(t => t.stop());
const capacidades = tr => { try { return tr.getCapabilities?.() || {} } catch (e) { return {} } };

// quanto melhor a câmera para ler código: foco automático pesa mais que tudo
function nota(st, ordem) {
  const tr = st.getVideoTracks()[0], c = capacidades(tr), s = tr.getSettings?.() || {};
  let n = 0;
  if (c.focusMode?.includes('continuous')) n += 100;
  if (c.torch) n += 15;
  if (c.zoom && c.zoom.max > 1) n += 10;
  n += Math.min(s.width || 0, 1920) / 200;
  if (NAO_PRINCIPAL.test(tr.label || '')) n -= 200;
  return n - ordem * 2; // empate: a primeira da lista costuma ser a principal
}

async function traseiras(atual) {
  let lista = [];
  try { lista = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput') } catch (e) { return [] }
  return lista.filter(d => {
    if (d.deviceId === atual) return true;
    let f = [];
    try { f = d.getCapabilities?.().facingMode || [] } catch (e) { }
    return f.includes('environment') || TRASEIRA.test(d.label || '');
  });
}

// abre a melhor câmera traseira; na primeira vez testa as traseiras e guarda a escolhida
async function escolher() {
  const salva = ls.get();
  if (salva) {
    try { return await abrir(salva) } catch (e) { ls.set(null) }
  }
  let st = await abrir();
  const tr = st.getVideoTracks()[0], idAtual = tr.getSettings?.().deviceId;
  const cand = await traseiras(idAtual);
  if (cand.length <= 1) { if (idAtual && cand.length) ls.set(idAtual); return st }
  const ordemAtual = Math.max(0, cand.findIndex(d => d.deviceId === idAtual));
  if (capacidades(tr).focusMode?.includes('continuous') && !NAO_PRINCIPAL.test(tr.label || '') && ordemAtual === 0) { ls.set(idAtual); return st }
  let melhor = { st, n: nota(st, ordemAtual), id: idAtual };
  for (const [i, d] of cand.slice(0, 5).entries()) {
    if (d.deviceId === idAtual) continue;
    // muitos aparelhos só deixam uma câmera aberta por vez
    if (melhor.st) { parar(melhor.st); melhor.st = null }
    let s2;
    try { s2 = await abrir(d.deviceId) } catch (e) { continue }
    const n = nota(s2, i);
    if (n > melhor.n) melhor = { st: s2, n, id: d.deviceId }; else parar(s2);
    if (!melhor.st) melhor.st = null;
  }
  if (!melhor.st) melhor.st = await abrir(melhor.id).catch(() => abrir());
  if (melhor.id) ls.set(melhor.id);
  return melhor.st;
}

// Liga a câmera no <video>. Devolve controles: zoom, lanterna, focar, parar e a área visível.
export async function ligarCamera(video, { zoom: zoomInicial = 2 } = {}) {
  const st = await escolher();
  const tr = st.getVideoTracks()[0];
  const cap = capacidades(tr);
  const extra = {}; // foco/zoom/lanterna: sempre reenviados junto com a resolução
  const aplicar = async mudanca => {
    const tentativa = { ...extra, ...mudanca };
    try { await tr.applyConstraints({ ...RES, advanced: [tentativa] }); Object.assign(extra, mudanca); return true } catch (e) { return false }
  };
  video.srcObject = st;
  video.setAttribute('playsinline', ''); video.muted = true;
  try { await video.play() } catch (e) { }
  if (cap.focusMode?.includes('continuous')) await aplicar({ focusMode: 'continuous' });
  // se o navegador abriu em baixa resolução, pede de novo
  if ((tr.getSettings?.().width || 1920) < 1280) await aplicar({});

  const zr = cap.zoom && cap.zoom.max > 1 ? cap.zoom : null; // zoom de verdade da câmera
  const ctl = {
    track: tr, stream: st,
    zoomReal: !!zr,
    zoom: 1, zoomSoft: 1,
    niveis: zr ? [1, 2, 3].filter(z => z <= zr.max + 0.01) : [1, 2, 3],
    temLuz: !!cap.torch,
    async setZoom(z) {
      if (zr) {
        const v = Math.min(zr.max, Math.max(zr.min || 1, z));
        if (await aplicar({ zoom: v })) { ctl.zoom = v; ctl.zoomSoft = 1 }
      } else {
        ctl.zoom = ctl.zoomSoft = z;
      }
      video.style.transform = ctl.zoomSoft > 1 ? `scale(${ctl.zoomSoft})` : '';
      return ctl.zoom;
    },
    async proximoZoom() {
      const i = ctl.niveis.findIndex(z => Math.abs(z - ctl.zoom) < 0.05);
      return ctl.setZoom(ctl.niveis[(i + 1) % ctl.niveis.length]);
    },
    async setLuz(on) { return aplicar({ torch: !!on }) },
    // toque na imagem: foca de novo
    async focar() {
      if (!cap.focusMode) return;
      if (cap.focusMode.includes('single-shot')) { await aplicar({ focusMode: 'single-shot' }); setTimeout(() => { if (cap.focusMode.includes('continuous')) aplicar({ focusMode: 'continuous' }) }, 1200) }
      else if (cap.focusMode.includes('continuous')) await aplicar({ focusMode: 'continuous' });
    },
    parar() { parar(st); video.srcObject = null; video.style.transform = '' },
    // parte do vídeo (em pixels da câmera) que aparece na tela, com object-fit:cover e o zoom de imagem
    areaVisivel() {
      const vw = video.videoWidth, vh = video.videoHeight, box = video.getBoundingClientRect();
      const bw = box.width / ctl.zoomSoft || vw, bh = box.height / ctl.zoomSoft || vh; // tamanho sem o scale
      const k = Math.max(bw / vw, bh / vh) || 1;
      const sw = bw / k / ctl.zoomSoft, sh = bh / k / ctl.zoomSoft;
      return { sx: (vw - sw) / 2, sy: (vh - sh) / 2, sw, sh };
    },
  };
  video.style.transformOrigin = 'center center';
  const ini = ctl.niveis.includes(zoomInicial) ? zoomInicial : ctl.niveis[ctl.niveis.length - 1];
  if (ini > 1) await ctl.setZoom(ini);
  return ctl;
}

// recorta uma parte da área visível (frações de 0 a 1) num canvas, no máximo `maxLado` px de largura
export function recortar(video, ctl, cv, { x = 0, y = 0, w = 1, h = 1, maxLado = 1280 } = {}) {
  const a = ctl.areaVisivel();
  const sx = a.sx + a.sw * x, sy = a.sy + a.sh * y, sw = a.sw * w, sh = a.sh * h;
  const k = Math.min(1, maxLado / sw) * (sw < 640 ? 640 / sw : 1); // amplia recortes pequenos
  cv.width = Math.round(sw * Math.min(k, 2)); cv.height = Math.round(sh * Math.min(k, 2));
  cv.getContext('2d', { willReadFrequently: true }).drawImage(video, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  return cv;
}

// Lê código de uma foto (tirada na hora ou da galeria). Tenta a foto inteira em vários tamanhos,
// depois pedaços do centro ampliados e, por fim, com contraste reforçado (cupom térmico apagado).
export async function lerFoto(file, det, aceitar) {
  let img;
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch (e) { img = await createImageBitmap(file) }
  const W = img.width, H = img.height, M = Math.max(W, H);
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  const desenhar = (x, y, w, h, lado, contraste) => {
    const k = Math.min(lado / Math.max(w, h), 2);
    cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    cx.filter = contraste ? 'grayscale(1) contrast(1.8)' : 'none';
    cx.drawImage(img, x, y, w, h, 0, 0, cv.width, cv.height);
    cx.filter = 'none';
    return cv;
  };
  const tentativas = [];
  for (const lado of [M, 2000, 1400, 1000]) if (lado <= M || lado === M) tentativas.push([0, 0, W, H, lado, false]);
  for (const f of [0.6, 0.4]) { const w = W * f, h = H * f; tentativas.push([(W - w) / 2, (H - h) / 2, w, h, 1400, false]) }
  // metades e quartos (o código pode estar fora do centro)
  for (const [x, y] of [[0, 0], [.5, 0], [0, .5], [.5, .5], [.25, .25]]) tentativas.push([W * x, H * y, W / 2, H / 2, 1400, false]);
  tentativas.push([0, 0, W, H, 1600, true]);
  for (const f of [0.6]) { const w = W * f, h = H * f; tentativas.push([(W - w) / 2, (H - h) / 2, w, h, 1400, true]) }
  const vistos = new Set();
  for (const t of tentativas) {
    const chave = t.map(n => typeof n === 'number' ? Math.round(n) : n).join(',');
    if (vistos.has(chave)) continue; vistos.add(chave);
    const r = await det.detect(desenhar(...t)).catch(() => []);
    for (const b of r) { const v = aceitar(b.rawValue); if (v) { img.close?.(); return v } }
  }
  img.close?.();
  return null;
}
