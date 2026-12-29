// Configurações › Backup: o dono baixa a cópia dos dados da empresa, escolhe uma pasta do computador (ou HD
// portátil) e conecta o Google Drive dele. No Drive a cópia vai toda madrugada; na pasta, quando o dono abre o
// Painel naquele computador. Nos dois ficam as 30 últimas. Os dados saem pela função "backup".

const ICO_DRIVE = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 3h7l6 10.5-3.5 6h-12L2.5 13.5z"/><path d="M8.5 3l6 10.5M15.5 3l-6 10.5M2.5 13.5h12l3.5 6"/></svg>';
const ICO_PASTA = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2.2 2.5h8.3A1.5 1.5 0 0 1 21 9v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>';
const ICO_BAIXAR = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';

const tam = (b) => !b ? '' : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1).replace('.', ',')} MB`;
let FUSO;
const quando = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

async function chamar(C, acao, extra = {}, bruto = false) {
  const { data: { session } } = await C.sb.auth.getSession();
  if (!session) throw new Error('Entre no Painel de novo');
  const r = await fetch(C.SB_URL + '/functions/v1/backup', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ acao, empresa_id: C.S.emp.id, ...extra }) });
  if (bruto && r.ok) return r;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || 'Não foi possível concluir');
  return j;
}

const nomeDoArquivo = (r) => (r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'pagnow-backup.json.gz';

// ---------- pasta do computador ou HD portátil (Chrome e Edge no computador) ----------
const GUARDAR = 30, temPasta = () => 'showDirectoryPicker' in window;
function banco() {
  return new Promise((ok, erro) => {
    const r = indexedDB.open('pagnow-backup', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pasta');
    r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
  });
}
async function pastaBanco(modo, fazer) {
  const b = await banco();
  try {
    return await new Promise((ok, erro) => { const t = b.transaction('pasta', modo), q = fazer(t.objectStore('pasta')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => erro(t.error); });
  } finally { b.close(); }
}
const lerPasta = (emp) => pastaBanco('readonly', (s) => s.get(emp));
const guardarPasta = (emp, v) => pastaBanco('readwrite', (s) => s.put(v, emp));
const esquecerPasta = (emp) => pastaBanco('readwrite', (s) => s.delete(emp));

async function gravarNaPasta(C, reg) {
  const emp = C.S.emp.id;
  try {
    const r = await chamar(C, 'baixar', {}, true), nome = nomeDoArquivo(r), blob = await r.blob();
    const arq = await reg.pasta.getFileHandle(nome, { create: true }), w = await arq.createWritable();
    await w.write(blob); await w.close();
    // guarda as últimas: só mexe nos arquivos que o próprio PagNow criou para esta empresa
    const inicio = nome.replace(/\d{4}-\d{2}-\d{2}\.json\.gz$/, ''), meus = [];
    for await (const n of reg.pasta.keys()) if (n.startsWith(inicio) && /^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(n.slice(inicio.length))) meus.push(n);
    for (const n of meus.sort().reverse().slice(GUARDAR)) await reg.pasta.removeEntry(n).catch(() => {});
    const novo = { ...reg, ultimo: Date.now(), tamanho: blob.size, erro: null };
    await guardarPasta(emp, novo); return novo;
  } catch (e) {
    const msg = e.name === 'NotFoundError' ? 'A pasta não foi encontrada. Se ela fica no HD portátil, conecte o HD e tente de novo.'
      : e.name === 'NotAllowedError' ? 'O navegador não liberou a pasta. Toque em "Salvar agora" e permita.'
      : e.name === 'QuotaExceededError' ? 'Não há espaço livre nessa pasta.' : e.message;
    await guardarPasta(emp, { ...reg, erro: msg }).catch(() => {});
    throw new Error(msg);
  }
}

// chamado quando o Painel abre: uma cópia por dia na pasta escolhida neste computador
export async function backupPasta(C) {
  if (C.S.papel !== 'dono' || !temPasta()) return;
  const reg = await lerPasta(C.S.emp.id).catch(() => null);
  if (!reg || Date.now() - (reg.ultimo || 0) < 20 * 3600e3) return;
  if (await reg.pasta.queryPermission({ mode: 'readwrite' }) === 'granted') { try { await gravarNaPasta(C, reg); return; } catch { /* o erro aparece em Configurações › Backup */ } }
  if (Date.now() - (reg.ultimo || 0) > 7 * 86400e3) C.toast('Backup na pasta parado há mais de 7 dias. Abra Configurações › Backup.');
}

async function desenharPasta(C, box) {
  const { esc, toast, S } = C, emp = S.emp.id;
  if (!temPasta()) { box.innerHTML = linhaBloco(ICO_PASTA, 'Pasta no computador ou HD portátil', '', '<p class="mu sm">Abra o Painel no Chrome ou no Edge de um computador para escolher a pasta. Neste aparelho, use "Baixar cópia".</p>'); return; }
  const reg = await lerPasta(emp).catch(() => null);
  const ok = reg && await reg.pasta.queryPermission({ mode: 'readwrite' }).catch(() => 'prompt') === 'granted';
  const pill = !reg ? '<span class="pill">Não escolhida</span>' : reg.erro ? '<span class="pill warn">Última cópia falhou</span>' : ok ? '<span class="pill ok">Ligada</span>' : '<span class="pill warn">Confirmar acesso</span>';
  const texto = reg ? `<div class="stack mu sm"><span>Pasta <b style="color:var(--ink)">${esc(reg.pasta.name)}</b> neste computador</span>
      <span>${reg.ultimo ? `Última cópia ${quando(reg.ultimo)} · ${tam(reg.tamanho)}` : 'Nenhuma cópia salva ainda'} · uma por dia, quando você abre o Painel aqui</span>
      ${reg.erro ? `<span style="color:var(--bad)">${esc(reg.erro)}</span>` : !ok ? '<span>O navegador pede para confirmar o acesso. Toque em "Salvar agora" e escolha permitir sempre.</span>' : ''}</div>`
    : '<p class="mu sm">Escolha uma pasta deste computador ou do HD portátil. O PagNow salva uma cópia por dia, quando você abre o Painel aqui, e guarda as 30 últimas.</p>';
  box.innerHTML = linhaBloco(ICO_PASTA, 'Pasta no computador ou HD portátil', pill, texto)
    + `<div class="row" style="justify-content:flex-end">${reg ? '<button class="btn sm" id="bkPSair">Parar</button><button class="btn sm" id="bkPasta">Trocar pasta</button><button class="btn sm pri" id="bkPSalvar">Salvar agora</button>' : '<button class="btn pri" id="bkPasta">Escolher pasta</button>'}</div>`;
  const salvar = async (r, b) => {
    b.disabled = true; b.textContent = 'Salvando…';
    try { const n = await gravarNaPasta(C, r); toast(`Cópia salva na pasta (${tam(n.tamanho)})`); } catch (e) { toast(e.message); }
    desenharPasta(C, box);
  };
  const esc1 = box.querySelector('#bkPasta');
  esc1.onclick = async () => {
    let pasta; try { pasta = await window.showDirectoryPicker({ id: 'pagnow-backup', mode: 'readwrite', startIn: 'documents' }); } catch (e) { if (e.name !== 'AbortError') toast('O navegador não abriu essa pasta. Escolha outra.'); return; }
    const novo = { pasta }; await guardarPasta(emp, novo); salvar(novo, esc1);
  };
  const s = box.querySelector('#bkPSalvar');
  if (s) s.onclick = async () => { if (await reg.pasta.requestPermission({ mode: 'readwrite' }).catch(() => 'denied') !== 'granted') { toast('Sem a permissão do navegador, a cópia não é salva.'); return; } salvar(reg, s); };
  const p = box.querySelector('#bkPSair');
  if (p) p.onclick = async () => { if (!window.confirm('Parar as cópias nesta pasta? As que já estão lá continuam.')) return; await esquecerPasta(emp); desenharPasta(C, box); };
}
const linhaBloco = (ico, titulo, pill, texto) => `<div class="row" style="gap:14px;align-items:flex-start">
      <div style="width:44px;height:44px;border-radius:12px;background:var(--p3);display:grid;place-items:center;flex:none;color:var(--ink)">${ico}</div>
      <div style="flex:1;min-width:220px;display:grid;gap:6px"><div class="row" style="gap:10px"><b>${titulo}</b>${pill}</div>${texto}</div>
    </div>`;

export async function cfgBackup(C, el) {
  const { esc, toast, S } = C, dono = S.papel === 'dono';
  FUSO = S.emp.fuso || undefined;
  el.innerHTML = `<div class="card" style="max-width:760px;margin-top:16px;display:grid;gap:18px">
    <div><h2 style="font-size:18px">Backup dos seus dados</h2><p class="mu sm" style="margin-top:4px">Cópia de tudo da ${esc(S.emp.nome_exibicao || 'empresa')}: produtos, preços, estoque, vendas, notas, financeiro e cadastros. Senhas, chaves de acesso, fotos e vídeos não entram na cópia. Você é responsável por manter o backup ligado.</p></div>
    <div class="row" style="gap:14px;align-items:flex-start;padding-top:16px;border-top:1px solid var(--line)">
      <div style="flex:1;min-width:220px"><b>Baixar uma cópia agora</b><p class="mu sm" style="margin-top:2px">Arquivo .json.gz para guardar no computador ou no HD.</p></div>
      <button class="btn" id="bkBaixar" ${dono ? '' : 'disabled'}>${ICO_BAIXAR}Baixar cópia</button>
    </div>
    ${dono ? '<div style="display:grid;gap:12px;padding-top:16px;border-top:1px solid var(--line)" id="bkPastaBox"></div>' : ''}
    <div style="display:grid;gap:12px;padding-top:16px;border-top:1px solid var(--line)" id="bkDrive">
      <p class="mu sm">Verificando o Google Drive…</p>
    </div>
    ${dono ? '' : '<p class="mu sm">Só o(a) dono(a) baixa a cópia, escolhe a pasta e conecta o Google Drive.</p>'}
  </div>`;

  const bx = el.querySelector('#bkBaixar');
  if (dono) bx.onclick = async () => {
    bx.disabled = true; const txt = bx.innerHTML; bx.textContent = 'Preparando…';
    try {
      const r = await chamar(C, 'baixar', {}, true);
      const nome = nomeDoArquivo(r);
      const url = URL.createObjectURL(await r.blob()), a = document.createElement('a');
      a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('Cópia baixada: ' + nome);
    } catch (e) { toast(e.message); }
    bx.disabled = false; bx.innerHTML = txt;
  };

  if (dono) desenharPasta(C, el.querySelector('#bkPastaBox')).catch(() => {});
  await desenharDrive(C, el.querySelector('#bkDrive'), dono);

  // volta do Google (o servidor devolve ?drive=ok|cancelado|erro…)
  const volta = new URLSearchParams(location.search).get('drive');
  if (volta) {
    toast({ ok: 'Google Drive conectado. A primeira cópia já foi para a pasta.', cancelado: 'Conexão com o Google Drive cancelada.', vencido: 'O link venceu. Toque em Conectar de novo.', 'sem-permissao': 'Marque a permissão do Google Drive na tela do Google e tente de novo.' }[volta] || 'Não foi possível conectar o Google Drive. Tente de novo.');
    history.replaceState(null, '', location.pathname + location.hash);
  }
}

async function desenharDrive(C, box, dono) {
  const { esc, toast } = C;
  let st;
  try { st = await chamar(C, 'estado'); } catch (e) { box.innerHTML = `<p class="mu sm">${esc(dono ? e.message : 'O estado do backup no Google Drive aparece só para o(a) dono(a).')}</p>`; return; }
  const d = st.drive, ligado = d && d.ativo;
  const pill = !st.liberado && !ligado ? '<span class="pill">Em liberação</span>'
    : !d ? '<span class="pill">Não conectado</span>'
    : !d.ativo ? '<span class="pill bad">Acesso retirado</span>'
    : d.ultimo_erro && (!d.ultimo_envio_em || d.ultimo_erro_em > d.ultimo_envio_em) ? '<span class="pill warn">Último envio falhou</span>'
    : '<span class="pill ok">Conectado</span>';
  const linhas = ligado ? `<div class="stack mu sm">
      <span>Conta <b style="color:var(--ink)">${esc(d.email || 'Google')}</b>${d.pasta_nome ? ` · pasta <b style="color:var(--ink)">${esc(d.pasta_nome)}</b>` : ''}</span>
      <span>${d.ultimo_envio_em ? `Última cópia ${quando(d.ultimo_envio_em)}${d.ultimo_tamanho ? ' · ' + tam(d.ultimo_tamanho) : ''}` : 'Nenhuma cópia enviada ainda'} · toda madrugada, guarda as ${st.guardar} últimas</span>
      ${d.ultimo_erro && (!d.ultimo_envio_em || d.ultimo_erro_em > d.ultimo_envio_em) ? `<span style="color:var(--bad)">${esc(d.ultimo_erro)}</span>` : ''}
    </div>` : `<p class="mu sm">${st.liberado ? 'Conecte uma conta Google e o PagNow grava a cópia toda madrugada numa pasta só dele no seu Drive. Ele só enxerga os arquivos que ele mesmo cria.' : 'A gravação automática no Google Drive está sendo liberada pela PagNow. Enquanto isso, use a pasta ou "Baixar cópia".'}</p>`;
  box.innerHTML = `${linhaBloco(ICO_DRIVE, 'Cópia automática no Google Drive', pill, linhas)}
    ${dono ? `<div class="row" style="justify-content:flex-end">${ligado
      ? '<button class="btn sm" id="bkSair">Desconectar</button><button class="btn sm pri" id="bkEnviar">Enviar cópia agora</button>'
      : `<button class="btn pri" id="bkConectar" ${st.liberado ? '' : 'disabled'}>${d && !d.ativo ? 'Conectar de novo' : 'Conectar Google Drive'}</button>`}</div>` : ''}`;
  if (!dono) return;
  const con = box.querySelector('#bkConectar');
  if (con) con.onclick = async () => { con.disabled = true; con.textContent = 'Abrindo o Google…'; try { const { url } = await chamar(C, 'drive_conectar'); location.href = url; } catch (e) { toast(e.message); con.disabled = false; con.textContent = 'Conectar Google Drive'; } };
  const env = box.querySelector('#bkEnviar');
  if (env) env.onclick = async () => { env.disabled = true; env.textContent = 'Enviando…'; try { const r = await chamar(C, 'drive_enviar'); toast(`Cópia enviada ao Drive (${tam(r.bytes)})`); } catch (e) { toast(e.message); } desenharDrive(C, box, dono); };
  const sair = box.querySelector('#bkSair');
  if (sair) sair.onclick = async () => { if (!window.confirm('Desconectar o Google Drive? As cópias que já estão lá continuam no seu Drive; só param as novas.')) return; sair.disabled = true; try { await chamar(C, 'drive_desconectar'); toast('Google Drive desconectado'); } catch (e) { toast(e.message); } desenharDrive(C, box, dono); };
}
