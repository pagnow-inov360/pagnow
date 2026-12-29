// Configurações › Câmera e LGPD › Onde guardar os vídeos do caixa.
// Só a Beep guarda imagens no servidor do PagNow. As outras empresas escolhem o lugar aqui:
// - pasta do computador ou HD portátil: este computador recebe os vídeos direto do tablet (WebRTC), com o Painel aberto;
// - Google Drive: o tablet envia direto ao Drive conectado em Configurações › Backup.
// Também abre os vídeos em todas as telas do Painel, venham do servidor (Beep), da pasta ou do Drive.

const ESPERA = 60000, NOME = { pasta: 'Pasta no computador', hd: 'HD portátil', drive: 'Google Drive' };
const MOTIVOS = ['paga', 'cancelada', 'abandonada', 'recusada', 'alarme'];
export const noServidor = (S) => S.emp?.imagens_servidor === true;
const local = (S) => S.emp?.imagens_destino === 'pasta' || S.emp?.imagens_destino === 'hd';
const temPasta = () => 'showDirectoryPicker' in window;

// ---------- a pasta escolhida fica guardada neste navegador ----------
function banco() {
  return new Promise((ok, falha) => {
    const r = indexedDB.open('pagnow-imagens-painel', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pasta');
    r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error);
  });
}
async function noBanco(modo, fazer) {
  const b = await banco();
  try { return await new Promise((ok, falha) => { const t = b.transaction('pasta', modo), q = fazer(t.objectStore('pasta')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => falha(t.error); }); } finally { b.close(); }
}
const ler = (emp) => noBanco('readonly', (s) => s.get(emp)).catch(() => null);
const guardar = (emp, v) => noBanco('readwrite', (s) => s.put(v, emp));
const liberada = async (reg) => !!reg && await reg.pasta.queryPermission({ mode: 'readwrite' }).catch(() => 'prompt') === 'granted';

const limpo = (t) => String(t || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^[. ]+|[. ]+$/g, '').slice(0, 60) || 'Loja';
async function dentro(raiz, partes, create) { let d = raiz; for (const p of partes) d = await d.getDirectoryHandle(p, { create }); return d; }

// ---------- abrir um vídeo ----------
// devolve um endereço para o <video>; no Drive abre a página do Google e devolve null
export async function abrir(C, v, segundos = 600) {
  const { sb, S } = C, destino = v.destino || 'servidor';
  if (destino === 'servidor') {
    const { data, error } = await sb.storage.from('seguranca').createSignedUrl(v.path, segundos);
    if (error) throw new Error('Não foi possível abrir o vídeo: ' + error.message);
    return data.signedUrl;
  }
  if (destino === 'drive') { if (!v.drive_id) throw new Error('Procure o vídeo na pasta do PagNow no seu Google Drive'); window.open(`https://drive.google.com/file/d/${encodeURIComponent(v.drive_id)}/view`, '_blank', 'noopener'); return null; }
  return URL.createObjectURL(await arquivo(C, v));
}
export async function arquivo(C, v) {
  const onde = v.path.slice(v.path.indexOf('/') + 1), reg = await ler(C.S.emp.id);
  if (!reg) throw new Error(`Este vídeo está no computador que recebe os vídeos, em ${onde}`);
  if (!await liberada(reg) && await reg.pasta.requestPermission({ mode: 'readwrite' }).catch(() => 'denied') !== 'granted') throw new Error('O navegador não liberou a pasta dos vídeos');
  try { const p = onde.split('/'), nome = p.pop(); return await (await (await dentro(reg.pasta, p, false)).getFileHandle(nome)).getFile(); }
  catch { throw new Error(`Não achei o vídeo em ${reg.pasta.name}/${onde}. Se a pasta fica no HD, conecte o HD.`); }
}

// ---------- receber os vídeos do tablet ----------
async function receberDe(C, disp, reg) {
  const { sb, S } = C, destino = S.emp.imagens_destino, loja = limpo(S.locais.find((l) => l.id === disp.local_id)?.nome);
  const pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] });
  let n = 0, w = null;
  try {
    const ch = pc.createDataChannel('imagens'); ch.binaryType = 'arraybuffer';
    await pc.setLocalDescription(await pc.createOffer());
    await new Promise((ok) => { if (pc.iceGatheringState === 'complete') return ok(); pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && ok(); setTimeout(ok, 4000); });
    const fim = new Promise((ok, falha) => {
      let atual = null, fila = Promise.resolve(), vivo = setTimeout(() => falha(new Error('o caixa não respondeu')), 110000);
      const renovar = (ms) => { clearTimeout(vivo); vivo = setTimeout(() => falha(new Error('a conexão com o caixa parou')), ms); };
      ch.onclose = () => { clearTimeout(vivo); fila.finally(() => falha(new Error('a conexão com o caixa caiu'))); };
      ch.onmessage = (e) => { renovar(120000); fila = fila.then(() => tratar(e.data)).catch((x) => { try { ch.send(JSON.stringify({ erro: 'gravar' })); } catch { /* fechado */ } falha(x); }); };
      async function tratar(d) {
        if (typeof d !== 'string') { if (!w) return; atual.lidos += d.byteLength; if (atual.lidos > atual.bytes) throw new Error('arquivo maior que o combinado'); await w.write(d); return; }
        const m = JSON.parse(d);
        if (m.t === 'video') {
          const ini = new Date(m.ini);
          if (!/^[0-9a-f-]{36}$/i.test(m.id) || !MOTIVOS.includes(m.motivo) || isNaN(+ini) || !(m.bytes > 0 && m.bytes < 500 * 1048576)) throw new Error('vídeo inválido');
          const z = (x) => String(x).padStart(2, '0'), dia = `${ini.getFullYear()}-${z(ini.getMonth() + 1)}-${z(ini.getDate())}`;
          const nome = `${z(ini.getHours())}-${z(ini.getMinutes())}-${z(ini.getSeconds())} ${m.motivo} ${m.id.slice(0, 8)}.${/mp4/.test(m.tipo) ? 'mp4' : 'webm'}`;
          const pasta = await dentro(reg.pasta, [loja, dia], true);
          w = await (await pasta.getFileHandle(nome, { create: true })).createWritable();
          atual = { id: m.id, bytes: m.bytes, lidos: 0, nome: `${loja}/${dia}/${nome}` };
        } else if (m.t === 'fim') {
          if (!w || m.id !== atual.id || atual.lidos !== atual.bytes) throw new Error('vídeo incompleto');
          await w.close(); w = null; n++; // só depois de gravado no disco o tablet pode apagar
          ch.send(JSON.stringify({ ok: atual.id, nome: atual.nome, destino }));
        } else if (m.t === 'acabou') { clearTimeout(vivo); ok(); }
      }
    });
    fim.catch(() => {});
    const { data: id, error } = await sb.rpc('imagens_ligar', { p_disp: disp.id, p_oferta: pc.localDescription.sdp });
    if (error) throw new Error(error.message);
    let resp = null;
    for (let i = 0; i < 45 && !resp; i++) { await new Promise((ok) => setTimeout(ok, 2000)); resp = (await sb.rpc('imagens_resposta', { p_id: id })).data; }
    if (!resp) throw new Error('o caixa não respondeu');
    await pc.setRemoteDescription({ type: 'answer', sdp: resp });
    await fim;
    return n;
  } catch (e) { if (w) await w.abort().catch(() => {}); e.recebidos = n; throw e; } finally { pc.close(); }
}

let rodando = false, avisou = false;
async function rodada(C) {
  const { sb, S, toast } = C, emp = S.emp?.id;
  if (rodando || !emp || noServidor(S) || !local(S) || !['dono', 'gerente'].includes(S.papel) || !temPasta()) return;
  const reg = await ler(emp);
  if (!reg || reg.destino !== S.emp.imagens_destino) return;
  if (!await liberada(reg)) { if (!avisou) { avisou = true; toast('Os vídeos do caixa estão esperando. Abra Configurações › Câmera e libere a pasta.'); } return; }
  rodando = true;
  try {
    // só uma aba por vez neste navegador
    await navigator.locks.request('pagnow-imagens', { ifAvailable: true }, async (trava) => {
      if (!trava) return;
      const { data } = await sb.from('dispositivos').select('id, nome, local_id, imagens_pend').eq('empresa_id', emp).eq('ativo', true).gt('imagens_pend', 0).gt('ultimo_sinal', new Date(Date.now() - 5 * 60000).toISOString());
      for (const d of data || []) {
        let n = 0, erro = null;
        try { n = await receberDe(C, d, reg); } catch (e) { n = e.recebidos || 0; erro = e.name === 'NotFoundError' ? 'a pasta não foi encontrada; se ela fica no HD, conecte o HD' : e.name === 'QuotaExceededError' ? 'não há espaço livre na pasta' : e.message; }
        const antes = await ler(emp); if (!antes) return;
        await guardar(emp, { ...antes, ...(n ? { ultimo: Date.now(), total: (antes.total || 0) + n } : {}), erro: erro && `${d.nome}: ${erro}`, erro_em: erro ? Date.now() : null });
      }
    });
  } catch { /* tenta de novo na próxima rodada */ } finally { rodando = false; }
}
let relogio = null;
export function receber(C) { if (relogio) return; relogio = setInterval(() => rodada(C), ESPERA); rodada(C); }

// ---------- tela ----------
export async function cfgImagens(C, el) {
  const { sb, S, esc, toast } = C;
  if (noServidor(S)) return;
  const dono = S.papel === 'dono', emp = S.emp.id, quando = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: S.emp.fuso || undefined, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  let drive = { liberado: false, ok: false };
  if (dono) try {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch(C.SB_URL + '/functions/v1/backup', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ acao: 'estado', empresa_id: emp }) });
    if (r.ok) { const j = await r.json(); drive = { liberado: j.liberado, ok: !!j.drive?.ativo }; }
  } catch { /* sem resposta: o Drive fica desligado na tela */ }

  async function desenhar() {
    const d = S.emp.imagens_destino, reg = local(S) ? await ler(emp) : null, meu = reg && reg.destino === d, ok = meu && await liberada(reg);
    const { data: cx } = await sb.from('dispositivos').select('imagens_pend').eq('empresa_id', emp).eq('ativo', true);
    const pend = (cx || []).reduce((t, x) => t + (x.imagens_pend || 0), 0);
    const op = (k, t, x, bloq) => `<label class="opt" ${bloq ? 'style="opacity:.55;cursor:default"' : ''}><input type="radio" name="imgDest" value="${k}" ${d === k ? 'checked' : ''} ${dono && !bloq ? '' : 'disabled'}><span><b>${t}</b><small>${x}</small></span></label>`;
    const pill = !d ? '<span class="pill warn">Escolha um lugar</span>' : d === 'drive' ? `<span class="pill ${drive.ok ? 'ok' : 'warn'}">${drive.ok ? 'Ligado' : 'Drive desconectado'}</span>` : !meu ? '<span class="pill warn">Falta a pasta</span>' : !ok ? '<span class="pill warn">Liberar a pasta</span>' : reg.erro ? '<span class="pill warn">Última entrega falhou</span>' : '<span class="pill ok">Recebendo</span>';
    const estado = local(S) ? `<div style="display:grid;gap:10px;padding-top:14px;border-top:1px solid var(--line)">
        <p class="mu sm">${meu ? `Pasta <b style="color:var(--ink)">${esc(reg.pasta.name)}</b> neste computador. ${reg.ultimo ? `Último vídeo recebido ${quando(reg.ultimo)}.` : 'Nenhum vídeo recebido ainda.'} Deixe o Painel aberto aqui para receber.` : 'A pasta ainda não foi escolhida neste computador. Se outro computador já recebe os vídeos, não precisa fazer nada aqui.'}</p>
        ${meu && reg.erro ? `<p class="sm" style="color:var(--bad)">${esc(reg.erro)}. O vídeo continua no tablet e o Painel tenta de novo.</p>` : ''}
        ${temPasta() ? `<div class="row" style="justify-content:flex-end">${meu ? '<button class="btn" id="imgPasta">Trocar pasta</button>' : ''}<button class="btn pri" id="${!meu ? 'imgPasta' : ok ? 'imgAgora' : 'imgLiberar'}">${!meu ? 'Escolher pasta' : ok ? 'Receber agora' : 'Liberar a pasta'}</button></div>` : '<p class="mu sm">Para escolher a pasta, abra o Painel no Chrome ou no Edge de um computador.</p>'}</div>` : '';
    el.innerHTML = `<div class="card" style="max-width:760px;margin-top:16px;display:grid;gap:14px">
      <div class="row" style="gap:12px;align-items:flex-start"><div style="flex:1;min-width:220px"><h2 style="font-size:18px">Onde guardar os vídeos da câmera</h2><p class="mu sm" style="margin-top:4px">Os vídeos são da sua empresa e o PagNow não guarda cópia. Eles ficam no tablet até serem entregues no lugar escolhido.</p></div>${pill}</div>
      ${op('hd', 'HD portátil', 'O computador com o HD conectado e o Painel aberto recebe os vídeos.')}
      ${op('pasta', 'Pasta no computador', 'O computador com o Painel aberto recebe os vídeos.')}
      ${op('drive', 'Google Drive', drive.ok ? 'O tablet envia direto para o seu Drive. Não precisa de computador ligado.' : drive.liberado ? 'Conecte primeiro a sua conta em Configurações › Backup.' : 'Em liberação. Por enquanto, use o HD ou a pasta.', !drive.ok)}
      ${estado}
      <p class="mu sm">${pend ? `<b style="color:var(--ink)">${pend} ${pend === 1 ? 'vídeo' : 'vídeos'}</b> no tablet esperando a entrega.` : 'Nenhum vídeo esperando no tablet.'} O que não for entregue em ${S.emp.dias_video || 3} ${(S.emp.dias_video || 3) === 1 ? 'dia' : 'dias'} é apagado do tablet (30 dias para o alarme antifurto).${dono ? '' : ' Só o(a) dono(a) muda o lugar.'}</p></div>`;
    C.mostrar?.();
    el.querySelectorAll('[name=imgDest]').forEach((r) => r.onchange = async () => {
      const { error } = await sb.from('empresas').update({ imagens_destino: r.value }).eq('id', emp);
      if (error) { toast('Não foi possível salvar: ' + error.message); return desenhar(); }
      S.emp.imagens_destino = r.value; toast(`Lugar salvo: ${NOME[r.value]}. Os caixas aplicam em até 10 minutos.`); desenhar();
    });
    const b1 = el.querySelector('#imgPasta'), b2 = el.querySelector('#imgLiberar'), b3 = el.querySelector('#imgAgora');
    if (b1) b1.onclick = async () => {
      let pasta; try { pasta = await window.showDirectoryPicker({ id: 'pagnow-videos', mode: 'readwrite', startIn: 'videos' }); } catch (e) { if (e.name !== 'AbortError') toast('O navegador não abriu essa pasta. Escolha outra.'); return; }
      await guardar(emp, { pasta, destino: S.emp.imagens_destino }); toast('Pasta escolhida'); rodada(C); desenhar();
    };
    if (b2) b2.onclick = async () => { if (await reg.pasta.requestPermission({ mode: 'readwrite' }).catch(() => 'denied') !== 'granted') toast('Sem a permissão do navegador, os vídeos ficam no tablet.'); else rodada(C); desenhar(); };
    if (b3) b3.onclick = async () => { b3.disabled = true; b3.textContent = 'Recebendo…'; await rodada(C); desenhar(); };
  }
  await desenhar();
}
