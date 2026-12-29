// Acesso ao Painel (Cadastros › Equipe): o dono convida outro dono ou um gerente, vê quem entra, tira e devolve acesso.
// As regras ficam no banco (20261229001000_acesso_painel.sql): só o dono usa e a empresa nunca fica sem dono.
const F = { st: 'ativos', q: '', ord: 'nome' };
const PAPEL = { dono: 'Dono(a)', gerente: 'Gerente' };
const semAc = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const LINK = () => new URL('./', location.href.split('#')[0].split('?')[0]).href;
async function qr(txt) { try { const { default: Q } = await import('../vendor/qr-esm.js'); const q = Q(0, 'M'); q.addData(txt); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { return ''; } }

export async function telaAcessos(C) {
  const { $, esc, sb, S } = C, t0 = S.tela, dono = S.papel === 'dono';
  $('#main').innerHTML = `<div class="head"><div><h1>Equipe</h1><p>Quem entra neste Painel como dono(a) ou gerente.</p></div>
    ${dono ? '<div class="row"><button class="btn pri" id="acNovo">Convidar dono(a) ou gerente</button></div>' : ''}</div><div id="acCorpo"><p class="vazio">Carregando…</p></div>`;
  const el = $('#acCorpo');
  if (!dono) { el.innerHTML = '<p class="vazio">Só o(a) dono(a) convida pessoas e muda o acesso ao Painel.</p>'; return; }
  $('#acNovo').onclick = () => convidar(C);
  const r = await sb.rpc('acessos_painel', { p_empresa: S.emp.id });
  if (S.tela !== t0 || !el.isConnected) return;
  if (r.error) { el.innerHTML = `<p class="vazio">Não foi possível carregar: ${esc(r.error.message)}</p>`; return; }
  desenhar(C, el, r.data);
}

function desenhar(C, el, d) {
  const { esc, S } = C, tz = S.emp?.fuso || undefined;
  const dia = iso => new Date(iso).toLocaleDateString('pt-BR', { timeZone: tz }), hora = iso => new Date(iso).toLocaleString('pt-BR', { timeZone: tz, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const nome = p => p.nome || p.email.split('@')[0], q = semAc(F.q.trim());
  const L = d.pessoas.filter(p => (F.st === 'todos' || (F.st === 'ativos') === p.ativo) && (!q || semAc(nome(p) + ' ' + p.email).includes(q)))
    .sort({ nome: (a, b) => nome(a).localeCompare(nome(b)), ultimo: (a, b) => (b.ultimo || '').localeCompare(a.ultimo || ''), novo: (a, b) => b.criado_em.localeCompare(a.criado_em) }[F.ord]);
  const conta = k => d.pessoas.filter(p => k === 'todos' || (k === 'ativos') === p.ativo).length;
  el.innerHTML = `${d.convites.length ? `<h3 style="font-size:17px;margin-bottom:10px">Convites esperando</h3><div class="tblwrap" style="margin-bottom:24px"><table class="tbl"><thead><tr><th>Para</th><th>Acesso</th><th>Vale até</th><th></th></tr></thead><tbody>
    ${d.convites.map(c => `<tr><td><b>${esc(c.nome || 'Sem nome')}</b></td><td>${PAPEL[c.papel]}</td><td class="num">${hora(c.expira_em)}</td><td class="n"><button class="btn sm" data-canc="${c.id}">Cancelar convite</button></td></tr>`).join('')}</tbody></table></div>` : ''}
   <div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap">
    ${[['ativos', 'Com acesso'], ['inativos', 'Sem acesso'], ['todos', 'Todos']].map(([k, n]) => `<button class="prchip${F.st === k ? ' on' : ''}" data-st="${k}">${n}<span class="num">${conta(k)}</span></button>`).join('')}
    <span class="sp"></span><input type="search" id="acQ" placeholder="Buscar nome ou e-mail" value="${esc(F.q)}" style="max-width:220px">
    <select id="acOrd" aria-label="Ordenar" style="width:180px">${[['nome', 'Nome (A a Z)'], ['ultimo', 'Entrou por último'], ['novo', 'Mais recentes']].map(([k, n]) => `<option value="${k}" ${F.ord === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
   <div class="tblwrap"><table class="tbl"><thead><tr><th>Pessoa</th><th>Acesso</th><th>Desde</th><th>Última entrada</th><th></th></tr></thead><tbody>
    ${L.map(p => `<tr><td><b>${esc(nome(p))}</b>${p.eu ? ' <span class="pill new">Você</span>' : ''}<div class="mu sm">${esc(p.email)}</div></td><td>${PAPEL[p.papel]}</td><td class="num">${dia(p.criado_em)}</td><td class="num">${p.ultimo ? hora(p.ultimo) : '<span class="mu">Ainda não entrou</span>'}</td>
      <td class="n">${p.ativo ? `<button class="btn sm" data-tirar="${p.user_id}">Tirar acesso</button>` : `<button class="btn sm" data-dev="${p.user_id}">Devolver acesso</button>`}</td></tr>`).join('') || '<tr><td colspan="5" class="vazio">Ninguém com esses filtros.</td></tr>'}
   </tbody></table></div>
   <p class="mu sm" style="margin-top:12px">Dono(a) vê e muda tudo. Gerente cuida do dia a dia, sem mudar pagamento, nota fiscal e logo, e sem estornar. Trocou o responsável? Confira também quem fala com o suporte, em Configurações › Suporte.</p>`;
  el.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { F.st = b.dataset.st; desenhar(C, el, d); });
  const qi = el.querySelector('#acQ'); qi.oninput = () => { F.q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { desenhar(C, el, d); const n = el.querySelector('#acQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  el.querySelector('#acOrd').onchange = e => { F.ord = e.target.value; desenhar(C, el, d); };
  el.querySelectorAll('[data-canc]').forEach(b => b.onclick = async () => {
    b.disabled = true; const r = await C.sb.rpc('cancelar_convite_painel', { p_empresa: S.emp.id, p_id: b.dataset.canc });
    if (r.error) { b.disabled = false; C.toast(r.error.message); return; }
    C.toast(r.data ? 'Convite cancelado' : 'Este convite já foi usado ou venceu'); telaAcessos(C);
  });
  el.querySelectorAll('[data-tirar]').forEach(b => b.onclick = () => tirar(C, d, d.pessoas.find(p => p.user_id === b.dataset.tirar), nome));
  el.querySelectorAll('[data-dev]').forEach(b => b.onclick = async () => {
    b.disabled = true; const r = await C.sb.rpc('definir_acesso_painel', { p_empresa: S.emp.id, p_user: b.dataset.dev, p_ativo: true });
    if (r.error) { b.disabled = false; C.toast(r.error.message); return; }
    C.toast('Acesso devolvido'); F.st = 'ativos'; telaAcessos(C);
  });
}

function tirar(C, d, p, nome) {
  const { esc, modal, fechar, toast, sb, S } = C, $m = id => document.getElementById(id);
  const unico = p.papel === 'dono' && !d.pessoas.some(x => x.ativo && x.papel === 'dono' && x.user_id !== p.user_id && x.ultimo);
  $m('modal').classList.remove('wide');
  if (unico) {
    modal(`<h2>Este é o único acesso de dono(a)</h2><p class="mu">A empresa precisa de pelo menos um(a) dono(a). Convide outra pessoa como dono(a), espere ela entrar no Painel e depois tire este acesso.</p>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-close>Fechar</button><button class="btn pri" id="acConv">Convidar dono(a)</button></div>`);
    $m('acConv').onclick = () => convidar(C, 'dono'); return;
  }
  modal(`<h2>${p.eu ? 'Tirar o seu próprio acesso?' : `Tirar o acesso de ${esc(nome(p))}?`}</h2>
    <p class="mu">${p.eu ? 'Você sai do Painel agora e só volta se outro(a) dono(a) devolver o seu acesso.' : `${esc(p.email)} deixa de entrar no Painel. Você pode devolver o acesso depois.`} Nada do que foi feito é apagado.</p>
    <p class="erro" id="acErr" style="color:var(--badt);font-size:13px;min-height:18px"></p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="acOk">Tirar acesso</button></div>`);
  $m('acOk').onclick = async e => {
    e.target.disabled = true; const r = await sb.rpc('definir_acesso_painel', { p_empresa: S.emp.id, p_user: p.user_id, p_ativo: false });
    if (r.error) { e.target.disabled = false; $m('acErr').textContent = r.error.message; return; }
    fechar(); if (p.eu) { await sb.auth.signOut(); return; }
    toast('Acesso retirado'); telaAcessos(C);
  };
}

function convidar(C, papel = '') {
  const { esc, modal, toast, sb, S } = C, $m = id => document.getElementById(id);
  $m('modal').classList.remove('wide');
  modal(`<h2>Convidar para o Painel</h2><p class="mu sm">Gera um código de uso único, válido por 7 dias. A pessoa cria o próprio e-mail e senha.</p>
    <div style="display:grid;gap:14px;margin-top:14px">
     <label class="f">Nome da pessoa<input id="acNome" maxlength="80" autocomplete="off" placeholder="Ex.: Maria Souza"></label>
     <div role="group" aria-label="Tipo de acesso" style="display:grid;gap:8px;font-size:13px;font-weight:500;color:var(--mu)">Tipo de acesso<div class="row" style="gap:8px">${Object.entries(PAPEL).map(([k, n]) => `<button type="button" class="prchip${papel === k ? ' on' : ''}" data-pp="${k}" aria-pressed="${papel === k}">${n}</button>`).join('')}</div></div>
     <p class="mu sm" id="acExp" style="min-height:38px;margin:0"></p></div>
    <p class="erro" id="acErr" style="color:var(--badt);font-size:13px;min-height:18px"></p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="acOk">Gerar convite</button></div>`);
  const EXP = { dono: 'Vê e muda tudo, inclusive pagamento e nota fiscal, e pode tirar o acesso de outras pessoas. Convide só quem é responsável pela empresa.', gerente: 'Cuida do dia a dia. Não muda pagamento, nota fiscal e logo, e não estorna.' };
  const marca = () => { document.querySelectorAll('#mbox [data-pp]').forEach(b => { const on = b.dataset.pp === papel; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); $m('acExp').textContent = EXP[papel] || ''; };
  document.querySelectorAll('#mbox [data-pp]').forEach(b => b.onclick = () => { papel = b.dataset.pp; $m('acErr').textContent = ''; marca(); }); marca();
  $m('acNome').focus();
  $m('acOk').onclick = async e => {
    const nome = $m('acNome').value.trim();
    if (nome.length < 2) { $m('acErr').textContent = 'Digite o nome da pessoa.'; $m('acNome').focus(); return; }
    if (!papel) { $m('acErr').textContent = 'Escolha dono(a) ou gerente.'; return; }
    e.target.disabled = true; const r = await sb.rpc('criar_convite_painel', { p_empresa: S.emp.id, p_papel: papel, p_nome: nome });
    if (r.error) { e.target.disabled = false; $m('acErr').textContent = r.error.message; return; }
    const cod = r.data.codigo, link = `${LINK()}#convite=${cod.replace('-', '')}`;
    const ate = new Date(r.data.expira_em).toLocaleString('pt-BR', { timeZone: S.emp?.fuso || undefined, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const msg = `Seu acesso ao Painel do PagNow (${S.emp.nome_exibicao || S.emp.razao_social}), como ${PAPEL[papel].toLowerCase()}:\n${link}\nO código ${cod} já vem preenchido. Digite o seu e-mail e crie uma senha. Vale até ${ate} e serve uma vez só.`;
    modal(`<h2>Convite de ${esc(nome)}</h2><p class="mu sm">Acesso de ${PAPEL[papel].toLowerCase()}. Mande só para esta pessoa: quem usar o código entra no Painel. Ele não aparece de novo depois que você fechar.</p>
      <div style="display:grid;justify-items:center;gap:12px;margin:18px 0"><b class="num" id="acCod" style="font-size:30px;letter-spacing:.12em;padding-left:.12em">${esc(cod)}</b>
       <div id="acQr" style="width:168px;height:168px;background:#fff;border-radius:12px;padding:6px"></div><span class="mu sm">Vale até ${ate}</span></div>
      <div class="row" style="justify-content:flex-end;flex-wrap:wrap"><button class="btn" data-close>Fechar</button><button class="btn" id="acCop">Copiar mensagem</button><a class="btn pri" id="acZap" target="_blank" rel="noopener" style="text-decoration:none" href="https://wa.me/?text=${encodeURIComponent(msg)}">Enviar no WhatsApp</a></div>`);
    qr(link).then(s => { const x = $m('acQr'); if (x) x.innerHTML = s; });
    $m('acCop').onclick = async () => { try { await navigator.clipboard.writeText(msg); toast('Mensagem copiada'); } catch (er) { toast('Não foi possível copiar'); } };
    telaAcessos(C);
  };
}
