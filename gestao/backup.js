// Configurações › Backup: o dono baixa a cópia dos dados da empresa e conecta uma pasta do Google Drive
// dele, onde o PagNow grava a cópia toda madrugada (guarda as 30 últimas). Tudo passa pela função "backup".

const ICO_DRIVE = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 3h7l6 10.5-3.5 6h-12L2.5 13.5z"/><path d="M8.5 3l6 10.5M15.5 3l-6 10.5M2.5 13.5h12l3.5 6"/></svg>';
const ICO_BAIXAR = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';

const tam = (b) => !b ? '' : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1).replace('.', ',')} MB`;
const quando = (d) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

async function chamar(C, acao, extra = {}, bruto = false) {
  const { data: { session } } = await C.sb.auth.getSession();
  if (!session) throw new Error('Entre no Painel de novo');
  const r = await fetch(C.SB_URL + '/functions/v1/backup', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ acao, empresa_id: C.S.emp.id, ...extra }) });
  if (bruto && r.ok) return r;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || 'Não foi possível concluir');
  return j;
}

export async function cfgBackup(C, el) {
  const { esc, toast, S } = C, dono = S.papel === 'dono';
  el.innerHTML = `<div class="card" style="max-width:760px;margin-top:16px;display:grid;gap:18px">
    <div><h2 style="font-size:18px">Backup dos seus dados</h2><p class="mu sm" style="margin-top:4px">Cópia de tudo da ${esc(S.emp.nome_exibicao || 'empresa')}: produtos, preços, estoque, vendas, notas, financeiro e cadastros. Senhas e chaves de acesso não entram na cópia.</p></div>
    <div class="row" style="gap:14px;align-items:flex-start;padding-top:16px;border-top:1px solid var(--line)">
      <div style="flex:1;min-width:220px"><b>Baixar uma cópia agora</b><p class="mu sm" style="margin-top:2px">Arquivo .json.gz para guardar no computador ou no HD.</p></div>
      <button class="btn" id="bkBaixar" ${dono ? '' : 'disabled'}>${ICO_BAIXAR}Baixar cópia</button>
    </div>
    <div style="display:grid;gap:12px;padding-top:16px;border-top:1px solid var(--line)" id="bkDrive">
      <p class="mu sm">Verificando o Google Drive…</p>
    </div>
    ${dono ? '' : '<p class="mu sm">Só o dono baixa a cópia e conecta o Google Drive.</p>'}
  </div>`;

  const bx = el.querySelector('#bkBaixar');
  if (dono) bx.onclick = async () => {
    bx.disabled = true; const txt = bx.innerHTML; bx.textContent = 'Preparando…';
    try {
      const r = await chamar(C, 'baixar', {}, true);
      const nome = (r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'pagnow-backup.json.gz';
      const url = URL.createObjectURL(await r.blob()), a = document.createElement('a');
      a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('Cópia baixada: ' + nome);
    } catch (e) { toast(e.message); }
    bx.disabled = false; bx.innerHTML = txt;
  };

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
  try { st = await chamar(C, 'estado'); } catch (e) { box.innerHTML = `<p class="mu sm">${esc(dono ? e.message : 'O estado do backup no Google Drive aparece só para o dono.')}</p>`; return; }
  const d = st.drive, ligado = d && d.ativo;
  const pill = !st.liberado && !ligado ? '<span class="pill">Em liberação</span>'
    : !d ? '<span class="pill">Não conectado</span>'
    : !d.ativo ? '<span class="pill bad">Acesso retirado</span>'
    : d.ultimo_erro && (!d.ultimo_envio_em || d.ultimo_erro_em > d.ultimo_envio_em) ? '<span class="pill warn">Último envio falhou</span>'
    : '<span class="pill ok">Conectado</span>';
  const linhas = ligado ? `<div class="stack mu sm">
      <span>Conta <b style="color:var(--ink)">${esc(d.email || 'Google')}</b>${d.pasta_nome ? ` · pasta <b style="color:var(--ink)">${esc(d.pasta_nome)}</b>` : ''}</span>
      <span>${d.ultimo_envio_em ? `Última cópia ${quando(d.ultimo_envio_em)}${d.ultimo_tamanho ? ' · ' + tam(d.ultimo_tamanho) : ''}` : 'Nenhuma cópia enviada ainda'} · toda madrugada, guarda as ${st.guardar} últimas</span>
      ${d.ultimo_erro && (!d.ultimo_envio_em || d.ultimo_erro_em > d.ultimo_envio_em) ? `<span style="color:var(--badt)">${esc(d.ultimo_erro)}</span>` : ''}
    </div>` : `<p class="mu sm">${st.liberado ? 'Conecte uma conta Google e o PagNow grava a cópia toda madrugada numa pasta só dele no seu Drive. Ele só enxerga os arquivos que ele mesmo cria.' : 'A gravação automática no Google Drive está sendo liberada pela PagNow. Enquanto isso, use "Baixar cópia".'}</p>`;
  box.innerHTML = `<div class="row" style="gap:14px;align-items:flex-start">
      <div style="width:44px;height:44px;border-radius:12px;background:var(--p3);display:grid;place-items:center;flex:none;color:var(--ink)">${ICO_DRIVE}</div>
      <div style="flex:1;min-width:220px;display:grid;gap:6px"><div class="row" style="gap:10px"><b>Cópia automática no Google Drive</b>${pill}</div>${linhas}</div>
    </div>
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
