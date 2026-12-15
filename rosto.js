// Bloqueio facial do PagNow (caixa e Painel › Prevenção › Bloqueio facial).
// Tudo roda no aparelho: acha o rosto, tira o "descritor" (128 números) e compara com a lista.
// O rosto de quem não está na lista não é guardado nem enviado para lugar nenhum.
// Biblioteca: @vladmandic/face-api (MIT) em vendor/rosto/, sem CDN.
(function () {
  const BASE = new URL('vendor/rosto/', document.currentScript ? document.currentScript.src : location.href).href;
  let pronto = null, preciso = false;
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
      try { await fa.tf.setBackend('webgl') } catch (e) { }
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
    const det = opc && opc.preciso ? new fa.SsdMobilenetv1Options({ minConfidence: 0.5 }) : new fa.TinyFaceDetectorOptions({ inputSize: opc && opc.tamanho || 320, scoreThreshold: 0.5 });
    const todos = await fa.detectAllFaces(img, det).withFaceLandmarks().withFaceDescriptors();
    if (!todos || !todos.length) return null;
    todos.sort((a, b) => b.detection.box.area - a.detection.box.area);
    const r = todos[0], bx = r.detection.box;
    // rosto pequeno demais (longe da câmera) não serve para comparar
    const lado = Math.min(bx.width, bx.height);
    return { d: r.descriptor, caixa: { x: bx.x, y: bx.y, w: bx.width, h: bx.height }, nota: r.detection.score, pequeno: lado < (opc && opc.minimo || 70), quantos: todos.length };
  }
  // a 1ª leitura na placa de vídeo é lenta (monta os programas da GPU): faz uma em branco logo ao carregar,
  // para a leitura do cliente já sair rápida
  let aquecido = null;
  function aquecer() {
    return aquecido || (aquecido = (async () => { const c = document.createElement('canvas'); c.width = c.height = 224; c.getContext('2d').fillRect(0, 0, 224, 224); await ler(c, { tamanho: 224 }); const fa = window.faceapi; await fa.nets.faceLandmark68Net.detectLandmarks(c); await fa.nets.faceRecognitionNet.computeFaceDescriptor(c) })().catch(() => { aquecido = null }));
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
  window.PagNowRosto = { carregar, aquecer, ler, distancia, comparar, curto, LIMIAR: 0.42 };
})();
