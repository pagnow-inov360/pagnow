// Bloqueio facial do PagNow (caixa e Painel › Prevenção › Bloqueio facial).
// Tudo roda no aparelho: acha o rosto, tira o "descritor" (128 números) e compara com a lista.
// O rosto de quem não está na lista não é guardado nem enviado para lugar nenhum.
// Biblioteca: @vladmandic/face-api (MIT) em vendor/rosto/, sem CDN.
(function () {
  const BASE = new URL('vendor/rosto/', document.currentScript ? document.currentScript.src : location.href).href;
  let pronto = null, preciso = false;
  let modo = 'webgl'; // 'webgl' = placa de vídeo; 'wasm' = reserva, só o processador (ver preparar)
  function script(src) {
    return new Promise((ok, falha) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => falha(new Error('não carregou ' + src)); document.head.appendChild(s) });
  }
  // modo "preciso" (Painel): detector SSD, mais lento e mais certeiro, para o cadastro da foto
  function carregar(opc) {
    const quer = !!(opc && opc.preciso);
    if (pronto && (!quer || preciso)) return pronto;
    const antes = pronto;
    pronto = (async () => {
      if (antes) await antes.catch(() => {});
      if (!window.faceapi) await script(BASE + 'face-api.js');
      const fa = window.faceapi;
      if (modo === 'wasm') {
        fa.tf.wasm && fa.tf.wasm.setWasmPaths ? fa.tf.wasm.setWasmPaths(BASE) : fa.tf.setWasmPaths(BASE);
        if (!await fa.tf.setBackend('wasm')) throw new Error('modo reserva não abriu');
      } else try { await fa.tf.setBackend('webgl') } catch (e) { }
      await fa.tf.ready();
      const n = fa.nets;
      const pend = [];
      if (!n.tinyFaceDetector.isLoaded) pend.push(n.tinyFaceDetector.loadFromUri(BASE));
      if (!n.faceLandmark68Net.isLoaded) pend.push(n.faceLandmark68Net.loadFromUri(BASE));
      if (!n.faceRecognitionNet.isLoaded) pend.push(n.faceRecognitionNet.loadFromUri(BASE));
      if (quer && !n.ssdMobilenetv1.isLoaded) pend.push(n.ssdMobilenetv1.loadFromUri(BASE));
      await Promise.all(pend);
      if (quer) preciso = true;
      return fa;
    })();
    pronto.catch(() => { pronto = null });
    return pronto;
  }
  // maior rosto da imagem (vídeo, canvas ou <img>): {d: Float32Array(128), caixa:{x,y,w,h}, nota} ou null
  async function ler(img, opc) {
    const fa = await carregar(opc);
    const det = opc && opc.preciso ? new fa.SsdMobilenetv1Options({ minConfidence: 0.5 }) : new fa.TinyFaceDetectorOptions({ inputSize: opc && opc.tamanho || 320, scoreThreshold: opc && opc.nota || 0.5 });
    // soAchar: só quer saber se há alguém na frente (loja sem ninguém na lista). Bem mais leve para o tablet
    if (opc && opc.soAchar) { const q = await fa.detectAllFaces(img, det); return q && q.length ? { quantos: q.length, todos: [] } : null }
    const todos = await fa.detectAllFaces(img, det).withFaceLandmarks().withFaceDescriptors();
    if (!todos || !todos.length) return null;
    todos.sort((a, b) => b.detection.box.area - a.detection.box.area);
    const r = todos[0], bx = r.detection.box;
    // rosto pequeno demais (longe da câmera) não serve para comparar
    const lado = Math.min(bx.width, bx.height);
    const min = opc && opc.minimo || 70;
    // todos: cada rosto da imagem (o caixa compara todos, não só o mais perto)
    const lista = todos.map(x => ({ d: x.descriptor, nota: x.detection.score, lado: Math.min(x.detection.box.width, x.detection.box.height) }));
    return { d: r.descriptor, caixa: { x: bx.x, y: bx.y, w: bx.width, h: bx.height }, nota: r.detection.score, lado, pequeno: lado < min, quantos: todos.length, todos: lista };
  }
  // a 1ª leitura na placa de vídeo é lenta (monta os programas da GPU): faz uma em branco logo ao carregar,
  // para a leitura do cliente já sair rápida
  let aquecido = null;
  function aquecer() {
    return aquecido || (aquecido = (async () => { const c = document.createElement('canvas'); c.width = c.height = 224; c.getContext('2d').fillRect(0, 0, 224, 224); await ler(c, { tamanho: 224 }); const fa = window.faceapi; await fa.nets.faceLandmark68Net.detectLandmarks(c); await fa.nets.faceRecognitionNet.computeFaceDescriptor(c) })().catch(() => { aquecido = null }));
  }
  // ---------- caixa: liga o leitor e confere se ele lê de verdade ----------
  // Em alguns tablets (Vision Tab 10, 01/01/2027) a leitura pela placa de vídeo nunca responde: o caixa ficava sem o aviso
  // "posicione-se à frente" e sem o bloqueio facial, calado. Agora faz uma leitura de teste com prazo; se ela falhar ou não
  // responder, passa para o modo reserva (wasm, só o processador) e lembra disso por 7 dias neste aparelho.
  const GUARDA = 'bp-rosto-modo', SETE_DIAS = 7 * 864e5;
  const prazo = (p, ms, oque) => { let t; return Promise.race([p, new Promise((_, f) => { t = setTimeout(() => f(new Error(oque + ' não respondeu em ' + Math.round(ms / 1000) + ' s')), ms) })]).finally(() => clearTimeout(t)) };
  let motivo = null;
  function reserva(porque) {
    motivo = String(porque && porque.message || porque || '').slice(0, 160);
    modo = 'wasm'; aquecido = null;
    try { localStorage.setItem(GUARDA, JSON.stringify({ em: Date.now(), motivo })) } catch (e) { }
    // os modelos foram para a memória da placa de vídeo: solta e carrega de novo
    try { const n = window.faceapi.nets; for (const k of ['tinyFaceDetector', 'faceLandmark68Net', 'faceRecognitionNet', 'ssdMobilenetv1']) if (n[k].isLoaded) n[k].dispose(false) } catch (e) { }
    pronto = null; preciso = false;
  }
  async function testar() {
    const fa = window.faceapi;
    // sem placa de vídeo o TensorFlow cai calado no modo 'cpu', que trava a tela: melhor a reserva
    if (fa.tf.getBackend() !== modo) throw new Error('sem placa de vídeo para a leitura');
    const c = document.createElement('canvas'); c.width = c.height = 224; c.getContext('2d').fillRect(0, 0, 224, 224);
    await ler(c, { tamanho: 224 }); await fa.nets.faceLandmark68Net.detectLandmarks(c);
    const d = await fa.nets.faceRecognitionNet.computeFaceDescriptor(c);
    if (!d || d.length !== 128 || !d.every(Number.isFinite) || !d.some(x => x)) throw new Error('leitura de teste veio vazia');
  }
  // {modo, motivo}: motivo = por que saiu da placa de vídeo. Erro = não ligou (ex.: sem internet): tente de novo depois.
  async function preparar(opc) {
    const o = Object.assign({ baixar: 120000, teste: 25000 }, opc || {});
    if (modo === 'webgl') try { const g = JSON.parse(localStorage.getItem(GUARDA) || 'null'); if (g && Date.now() - g.em < SETE_DIAS) { modo = 'wasm'; motivo = g.motivo || null; pronto = null } } catch (e) { }
    try { await prazo(carregar(), o.baixar, 'o download') } catch (e) { pronto = null; throw e }
    if (modo === 'webgl') {
      try { await prazo(testar(), o.teste, 'a placa de vídeo'); return { modo, motivo } } catch (e) { reserva(e) }
      try { await prazo(carregar(), o.baixar, 'o download') } catch (e) { pronto = null; throw e }
    }
    await prazo(testar(), o.teste * 2, 'o modo reserva');
    return { modo, motivo };
  }
  function distancia(a, b) { let s = 0; for (let i = 0; i < 128; i++) { const x = a[i] - b[i]; s += x * x } return Math.sqrt(s) }
  // lista = [{id, nome, d:[[128 números], ...]}] → {id, nome, dist} do mais parecido, ou null
  function comparar(d, lista) {
    let melhor = null;
    for (const p of lista || []) for (const x of p.d || []) {
      const dist = distancia(d, x);
      if (!melhor || dist < melhor.dist) melhor = { id: p.id, nome: p.nome, dist };
    }
    return melhor;
  }
  // descritor com 4 casas (cabe em JSON pequeno; a perda de precisão não muda a comparação)
  const curto = d => Array.from(d, v => Math.round(v * 10000) / 10000);

  // ---------- cadastro (Painel): rosto no MESMO formato que o caixa lê ----------
  // O caixa lê o rosto num vídeo de 320 px com o detector rápido. O vídeo do tablet guardado é outro (tela do caixa
  // + câmera num quadro só, câmera pequena e comprimida) e a foto do celular é bem maior. Para o descritor do
  // cadastro bater com o do caixa, recorta o rosto com folga, põe num quadro de 320 px e lê com o mesmo detector.
  async function noFormatoDoCaixa(fonte, bx) {
    const lado = Math.max(bx.w, bx.h) * 2.6, cx = bx.x + bx.w / 2, cy = bx.y + bx.h / 2;
    const cv = document.createElement('canvas'); cv.width = cv.height = 320;
    const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 320, 320);
    g.drawImage(fonte, cx - lado / 2, cy - lado / 2, lado, lado, 0, 0, 320, 320);
    const r = await ler(cv, { tamanho: 224, nota: 0.4, minimo: 1 });
    return r ? { d: r.d, nota: r.nota, quadro: cv } : null;
  }
  // nitidez do rosto (variância do Laplaciano num recorte de 64 px): foto borrada fica com número baixo
  function nitidez(fonte, bx) {
    const n = 64, cv = document.createElement('canvas'); cv.width = cv.height = n;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(fonte, bx.x, bx.y, bx.w, bx.h, 0, 0, n, n);
    const px = g.getImageData(0, 0, n, n).data, y = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) y[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
    let s = 0, s2 = 0, k = 0;
    for (let r = 1; r < n - 1; r++) for (let c = 1; c < n - 1; c++) { const i = r * n + c, l = 4 * y[i] - y[i - 1] - y[i + 1] - y[i - n] - y[i + n]; s += l; s2 += l * l; k++ }
    const m = s / k; return s2 / k - m * m;
  }
  // rostos achados numa imagem (detector preciso, acha rosto pequeno): [{caixa, nota}]
  async function achar(fonte) {
    const fa = await carregar({ preciso: true });
    const det = await fa.detectAllFaces(fonte, new fa.SsdMobilenetv1Options({ minConfidence: 0.6 }));
    return det.map(x => ({ caixa: { x: x.box.x, y: x.box.y, w: x.box.width, h: x.box.height }, nota: x.score }));
  }
  // uma foto: o maior rosto, no formato do caixa
  async function daFoto(img) {
    const fs = await achar(img); if (!fs.length) return null;
    fs.sort((a, b) => b.caixa.w * b.caixa.h - a.caixa.w * a.caixa.h);
    const r = await noFormatoDoCaixa(img, fs[0].caixa);
    return r && { ...r, caixa: fs[0].caixa, quantos: fs.length };
  }
  const esperar = (el, ev, ms) => new Promise(ok => { const t = setTimeout(ok, ms); el.addEventListener(ev, () => { clearTimeout(t); ok() }, { once: true }) });
  // vídeo inteiro: percorre os quadros, guarda os rostos bons da MESMA pessoa (a do momento escolhido, ou a que
  // mais aparece) e escolhe os mais diferentes entre si (ângulo, luz, expressão), até "max".
  async function doVideo(v, opc) {
    const o = Object.assign({ max: 24, ancora: null, progresso: () => {}, parar: () => false }, opc || {});
    await carregar({ preciso: true });
    if (v.readyState < 1) await esperar(v, 'loadedmetadata', 8000);
    // vídeo gravado no navegador (webm) às vezes não informa a duração: pula para o fim para ela aparecer
    if (!isFinite(v.duration)) { v.currentTime = 1e7; await esperar(v, 'seeked', 5000); v.currentTime = 0; await esperar(v, 'seeked', 3000) }
    const dur = isFinite(v.duration) ? v.duration : 0; if (!dur) throw new Error('não consegui ler a duração do vídeo');
    const n = Math.max(12, Math.min(160, Math.round(dur / 0.25))), cands = [];
    const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight; const g = cv.getContext('2d');
    v.pause();
    for (let i = 0; i < n; i++) {
      if (o.parar()) break;
      v.currentTime = Math.min(dur - 0.05, (i + 0.5) * dur / n); await esperar(v, 'seeked', 3000);
      g.drawImage(v, 0, 0, cv.width, cv.height);
      for (const f of await achar(cv)) {
        if (Math.min(f.caixa.w, f.caixa.h) < 24) continue;                 // longe demais
        const r = await noFormatoDoCaixa(cv, f.caixa); if (!r) continue;   // nem o detector do caixa achou
        cands.push({ d: r.d, quadro: r.quadro, nota: f.nota * r.nota, nit: nitidez(cv, f.caixa), lado: f.caixa.w, t: v.currentTime });
      }
      o.progresso((i + 1) / n, cands.length);
    }
    if (!cands.length) return { rostos: [], vistos: 0, quadros: n };
    // a pessoa: a do momento escolhido; sem ele, a que mais aparece
    let centro = o.ancora;
    if (!centro) { let melhor = -1; for (const a of cands) { let k = 0; for (const b of cands) if (distancia(a.d, b.d) < 0.5) k++; if (k > melhor) { melhor = k; centro = a.d } } }
    const dela = cands.filter(c => distancia(c.d, centro) < 0.55);
    // tira os borrados (abaixo de 40% da nitidez mediana) e os muito repetidos
    const nits = dela.map(c => c.nit).sort((a, b) => a - b), med = nits[Math.floor(nits.length / 2)] || 0;
    const bons = dela.filter(c => c.nit >= med * 0.4).sort((a, b) => b.nota * Math.sqrt(b.lado) - a.nota * Math.sqrt(a.lado));
    const esc = [];
    for (const c of bons) { if (esc.length >= o.max) break; if (esc.every(e => distancia(e.d, c.d) >= 0.06)) esc.push(c) }
    return { rostos: esc, vistos: dela.length, outros: cands.length - dela.length, quadros: n };
  }

  window.PagNowRosto = { carregar, aquecer, preparar, reserva, modo: () => modo, ler, distancia, comparar, curto, achar, daFoto, doVideo, noFormatoDoCaixa, LIMIAR: 0.45 };
})();
