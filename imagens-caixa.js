// Vídeos do caixa das empresas que NÃO guardam imagens no servidor do PagNow (todas, menos a Beep).
// O vídeo fica no próprio tablet e sai direto para o lugar que o cliente escolheu no Painel › Configurações › Câmera:
// - pasta ou HD: o Painel aberto no computador do cliente se conecta ao tablet (WebRTC) e grava o arquivo na pasta;
// - Google Drive: o tablet envia direto ao Drive do cliente.
// Só depois de gravado lá o vídeo sai do tablet. Sem lugar escolhido, fica só aqui e vence no prazo do cliente.
(() => {
  const X = window.PagNowCaixa;
  const TETO = 1500 * 1048576, DIA = 86400000, PEDACO = 16384;
  let dbP = null, ultPend = -1, ocupado = false, atendendo = false;

  const destino = () => X.cat?.gravacao?.destino || 'servidor';
  const db = () => dbP || (dbP = new Promise((ok, falha) => {
    const r = indexedDB.open('pagnow-imagens', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('clips', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => { dbP = null; falha(r.error) };
  }));
  async function loja(modo, fazer) {
    const b = await db();
    return new Promise((ok, falha) => { const t = b.transaction('clips', modo), q = fazer(t.objectStore('clips')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => falha(t.error); });
  }
  const lista = async () => (await loja('readonly', s => s.getAll())).sort((a, b) => a.ini < b.ini ? -1 : 1);
  const apagar = id => loja('readwrite', s => s.delete(id));

  // tira os vencidos e, se passar do teto, os mais antigos (o tablet não pode encher)
  async function limpar(folga = 0) {
    const dias = X.cat?.gravacao?.dias || 3, l = await lista();
    let total = l.reduce((t, c) => t + c.blob.size, 0) + folga;
    for (const c of l) {
      const vence = Date.parse(c.fim) + (c.motivo === 'alarme' ? 30 : dias) * DIA;
      if (vence > Date.now() && total <= TETO) continue;
      await apagar(c.id); total -= c.blob.size;
    }
  }
  async function avisarPend() {
    const n = (await lista()).length;
    if (n !== ultPend && X.token) { try { await X.api('imagens_pend', { n }); ultPend = n } catch (e) { } }
    return n;
  }
  async function guardar(c) {
    const reg = { id: X.uuid(), blob: c.blob, motivo: c.motivo, ini: c.ini, fim: c.fim, venda: c.venda || null };
    try { await limpar(c.blob.size); await loja('readwrite', s => s.put(reg)) }
    catch (e) { // sem espaço: abre lugar com metade dos mais antigos e tenta uma vez
      const l = await lista(); for (const v of l.slice(0, Math.ceil(l.length / 2))) await apagar(v.id);
      await loja('readwrite', s => s.put(reg));
    }
    passar();
  }
  const entregue = (c, x) => X.api('video_entregue', { id: c.id, motivo: c.motivo, inicio: c.ini, fim: c.fim, venda_id: c.venda, bytes: c.blob.size, ...x }).then(() => apagar(c.id));

  // ---------- Google Drive ----------
  async function enviarDrive() {
    for (const c of await lista()) {
      await parado();
      const tipo = c.blob.type || 'video/webm', nome = `${c.ini.slice(0, 19).replace('T', ' ').replace(/:/g, '-')} ${c.motivo} ${c.id.slice(0, 8)}.${tipo.includes('mp4') ? 'mp4' : 'webm'}`;
      const r = await fetch(X.SB_URL + '/functions/v1/backup', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + X.token }, body: JSON.stringify({ acao: 'imagem_url', nome, tipo, bytes: c.blob.size }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) throw new Error(j.erro || 'Drive indisponível');
      const up = await fetch(j.url, { method: 'PUT', headers: { 'content-type': tipo }, body: c.blob });
      if (!up.ok) throw new Error('Drive ' + up.status);
      const a = await up.json();
      await entregue(c, { destino: 'drive', nome: j.nome, drive_id: a.id });
    }
  }

  // ---------- pasta ou HD: conexão direta com o computador do cliente ----------
  const parado = async () => { while (!X.livre) await new Promise(r => setTimeout(r, 3000)) }; // nunca disputa com uma compra
  async function atender() {
    if (atendendo) return; atendendo = true;
    let pc = null;
    try {
      const o = await X.api('imagens_oferta');
      if (!o.id) return;
      pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] });
      const canal = new Promise((ok, falha) => {
        pc.ondatachannel = e => { const ch = e.channel; ch.binaryType = 'arraybuffer'; ch.readyState === 'open' ? ok(ch) : ch.onopen = () => ok(ch) };
        setTimeout(() => falha(new Error('sem conexão')), 45000);
      });
      canal.catch(() => { });
      await pc.setRemoteDescription({ type: 'offer', sdp: o.oferta });
      await pc.setLocalDescription(await pc.createAnswer());
      await new Promise(ok => { if (pc.iceGatheringState === 'complete') return ok(); pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && ok(); setTimeout(ok, 4000) });
      await X.api('imagens_resposta', { id: o.id, resposta: pc.localDescription.sdp });
      await entregarTudo(await canal);
    } catch (e) { /* fica no tablet; o Painel tenta de novo */ } finally { try { pc?.close() } catch (e) { } atendendo = false; avisarPend().catch(() => { }) }
  }
  async function entregarTudo(ch) {
    let resolver = null, fechou = false;
    ch.onmessage = e => { try { resolver?.(JSON.parse(e.data)) } catch (x) { } };
    ch.onclose = () => { fechou = true; resolver?.({ erro: 'fechou' }) };
    ch.bufferedAmountLowThreshold = 262144;
    for (const c of await lista()) {
      await parado(); if (fechou) return;
      ch.send(JSON.stringify({ t: 'video', id: c.id, motivo: c.motivo, ini: c.ini, tipo: c.blob.type || 'video/webm', bytes: c.blob.size }));
      for (let i = 0; i < c.blob.size; i += PEDACO) {
        if (fechou) return;
        if (ch.bufferedAmount > 1048576) await new Promise(ok => { const f = () => { clearInterval(iv); ch.onbufferedamountlow = null; ok() }, iv = setInterval(() => (fechou || ch.bufferedAmount < 262144) && f(), 1000); ch.onbufferedamountlow = f });
        if (fechou) return;
        ch.send(await c.blob.slice(i, i + PEDACO).arrayBuffer());
      }
      const resp = new Promise(ok => { resolver = ok; setTimeout(() => ok({ erro: 'tempo' }), 90000) });
      ch.send(JSON.stringify({ t: 'fim', id: c.id }));
      const r = await resp; resolver = null;
      if (r.ok !== c.id) return;           // não gravou: o vídeo continua no tablet
      await entregue(c, { destino: r.destino, nome: r.nome });
    }
    if (!fechou) { ch.send(JSON.stringify({ t: 'acabou' })); await new Promise(ok => setTimeout(ok, 800)) }
  }

  async function passar() {
    if (ocupado || !X.token || !navigator.onLine || !('indexedDB' in window)) return;
    ocupado = true;
    try {
      await limpar();
      const n = await avisarPend(), d = destino();
      if (n && d === 'drive') await enviarDrive();
      else if (n && (d === 'pasta' || d === 'hd')) await atender();
      if (n) await avisarPend();
    } catch (e) { } finally { ocupado = false }
  }
  window.PagNowImagens = { destino, guardar, avisado: () => atender() };
  addEventListener('online', () => setTimeout(passar, 2000));
  setTimeout(passar, 12000); setInterval(passar, 60000);
})();
