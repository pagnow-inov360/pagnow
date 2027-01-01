// Painel do PagNow: administração e vendas do sistema, separado do Painel da loja (gestao/).
// Entra só quem está em kit_admins e confirmou o código do celular; o banco confere as duas coisas em cada consulta.
import { createClient } from '../vendor/supabase-2.120.0.js';
import { portao } from '../gestao/mfa.js?v=8';

const SB_URL = 'https://gdnvjpmpfgautrmtkjmx.supabase.co', SB_KEY = 'sb_publishable_z-GGao9BiSTEUgMi1xAHCQ_5Vh5e3FY';
const ls = (f, d) => { try { return f(); } catch { return d; } };
// o login é o mesmo do Painel da loja neste aparelho, com a mesma escolha de "Manter conectado"
const lembrar = () => ls(() => localStorage.getItem('pn-lembrar') !== '0', true);
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, storage: {
  getItem: k => ls(() => localStorage.getItem(k) ?? sessionStorage.getItem(k), null),
  setItem: (k, v) => ls(() => { (lembrar() ? localStorage : sessionStorage).setItem(k, v); }),
  removeItem: k => ls(() => { localStorage.removeItem(k); sessionStorage.removeItem(k); }),
} } });

const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 3200); };
let focoAntes = null;
const modal = h => { if (!$('#modal').classList.contains('on')) focoAntes = document.activeElement; $('#mbox').innerHTML = h; $('#modal').classList.add('on'); $('#mbox').querySelector('input,button,a')?.focus({ preventScroll: true }); $('#mbox').scrollTop = 0; };
const fechar = () => { $('#modal').classList.remove('on', 'wide'); if (focoAntes?.isConnected) focoAntes.focus(); };
$('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') fechar(); });
$('#modal').addEventListener('click', e => { if (e.target.closest('[data-close]')) fechar(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').classList.contains('on')) fechar(); });

// ---------- tema ----------
const tema = () => document.documentElement.dataset.tema || 'escuro';
const logoPN = () => tema() === 'claro' ? '../site/marca/logo-fundo-claro.svg' : '../logo-claro.png';
function aplicarTema(t) {
  if (t === 'escuro') delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = t;
  ls(() => localStorage.setItem('pn-tema', t));
  document.querySelectorAll('img.pnlogo').forEach(i => { i.src = logoPN(); });
  document.querySelectorAll('.temas button').forEach(b => { b.classList.toggle('on', b.dataset.tema === t); b.setAttribute('aria-pressed', b.dataset.tema === t); });
}

// ---------- entrada ----------
function telaLogin(msg = '') {
  $('#raiz').innerHTML = `<div class="login"><div class="card"><img class="pnlogo" src="${logoPN()}" alt="PagNow">
    <div><h1 style="font-size:24px">Administração do PagNow</h1><p class="mu sm" style="margin-top:4px">Vendas, clientes e contratos do sistema. Só para a equipe.</p></div>
    <form id="fLogin" style="display:grid;gap:12px">
      <label class="f">E-mail<input type="email" name="email" autocomplete="username" value="${esc(ls(() => localStorage.getItem('pn-email'), '') || '')}" required></label>
      <label class="f">Senha<input type="password" name="senha" autocomplete="current-password" required></label>
      <label class="lembrar"><input type="checkbox" name="lembrar" ${lembrar() ? 'checked' : ''}> Manter conectado neste aparelho</label>
      <p class="erro" id="lErro" role="alert">${esc(msg)}</p>
      <button class="btn pri" type="submit">Entrar</button>
      <p class="mu sm" style="text-align:center">Esqueceu a senha? Crie outra no <a href="../gestao/">Painel da loja</a>. O login é o mesmo.</p>
    </form></div></div>`;
  $('#fLogin').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), bt = e.target.querySelector('[type=submit]'), email = String(f.get('email')).trim();
    bt.disabled = true; $('#lErro').textContent = '';
    ls(() => { localStorage.setItem('pn-lembrar', f.get('lembrar') ? '1' : '0'); if (f.get('lembrar')) localStorage.setItem('pn-email', email); else localStorage.removeItem('pn-email'); });
    const { error } = await sb.auth.signInWithPassword({ email, password: String(f.get('senha')) });
    if (error) { $('#lErro').textContent = /invalid/i.test(error.message) ? 'E-mail ou senha incorretos' : error.message; bt.disabled = false; return; }
    iniciar();
  };
}
function aviso(titulo, texto, botoes) {
  $('#raiz').innerHTML = `<div class="login"><div class="card"><img class="pnlogo" src="${logoPN()}" alt="PagNow"><div><h1 style="font-size:24px">${titulo}</h1><p class="mu" style="margin-top:6px">${esc(texto)}</p></div>${botoes}</div></div>`;
}
const sair = () => sb.auth.signOut({ scope: 'local' }).then(() => telaLogin());

const semAbrir = () => { aviso('Não deu para abrir', 'Veja a internet e tente de novo.', '<button class="btn pri" id="deNovo">Tentar de novo</button>'); $('#deNovo').onclick = iniciar; };
const iniciar = () => abrir().catch(semAbrir);
async function abrir() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { telaLogin(); return; }
  const { data: adm, error } = await sb.from('kit_admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
  if (error) { semAbrir(); return; }
  if (!adm) {
    aviso('Área da equipe PagNow', `O login ${session.user.email} não tem acesso a esta área.`, '<a class="btn pri" href="../gestao/">Ir para o Painel da loja</a><button class="btn" id="outro">Entrar com outro login</button>');
    $('#outro').onclick = sair; return;
  }
  if (!await portao({ sb, $, esc, logoPN }, 'dono', iniciar)) return;
  casca(session.user.email);
}

// ---------- menu ----------
const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TELAS = {
  inicio: ['Início', ic('<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'), () => import('./inicio.js?v=7').then(m => m.telaInicio)],
  crm: ['CRM', ic('<path d="M3 4h18l-7 8.5V19l-4 2v-8.5z"/>'), () => import('./crm.js?v=3').then(m => m.telaCrm), 'Vender'],
  testes: ['Testes grátis', ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'), () => import('./testes.js?v=4').then(m => m.telaTestes)],
  contratos: ['Contratos', ic('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 14h8M8 18h5"/>'), () => import('./contratos.js?v=8').then(m => m.telaContratos)],
  assinaturas: ['Assinaturas', ic('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>'), () => import('./assinaturas.js?v=3').then(m => m.telaAssinaturas)],
  clientes: ['Clientes', ic('<path d="M4 10v10h16V10M2 10l2.5-6h15L22 10z"/><path d="M9 20v-5h6v5"/>'), () => import('./clientes.js?v=6').then(m => m.telaClientes), 'Atender'],
  suporte: ['Suporte', ic('<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z"/>'), () => import('./suporte.js?v=3').then(m => m.telaSuporte)],
  kits: ['Kits de fábrica', ic('<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>'), () => import('./kits.js?v=1').then(m => m.telaKits)],
  config: ['Cobrança e preço', ic('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'), () => import('./assinaturas.js?v=3').then(m => m.telaConfig), 'Ajustar'],
};
let vez = 0;
const atual = () => { const t = location.hash.slice(1); return TELAS[t] ? t : 'inicio'; };
const ir = t => { if (atual() === t) mostrar(); else location.hash = t; };
addEventListener('hashchange', () => { if ($('#main')) { fechar(); mostrar(); scrollTo(0, 0); } });

function casca(email) {
  $('#raiz').innerHTML = `<div class="app"><aside class="side">
    <div class="marca"><img class="pnlogo" src="${logoPN()}" alt="PagNow"><span>Administração</span></div>
    <nav class="navs" aria-label="Menu">${Object.entries(TELAS).map(([k, [n, i, , sec]]) => `${sec ? `<div class="navsec">${sec}</div>` : ''}<button class="nav" data-t="${k}">${i}${n}<em id="ct_${k}" hidden></em></button>`).join('')}</nav>
    <div class="quem"><b>${esc(email)}</b><div class="temas" role="group" aria-label="Tema">${[['claro', 'Claro'], ['medio', 'Médio'], ['escuro', 'Escuro']].map(([k, n]) => `<button data-tema="${k}">${n}</button>`).join('')}</div>
    <button class="btn sm" id="sair">Sair</button><a class="loja" href="../gestao/">Ir para o Painel da loja</a></div></aside><main id="main"></main></div>`;
  document.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => ir(b.dataset.t); });
  document.querySelectorAll('[data-tema]').forEach(b => { b.onclick = () => aplicarTema(b.dataset.tema); });
  aplicarTema(tema()); $('#sair').onclick = sair; mostrar();
}
async function mostrar() {
  const t = atual(), n = ++vez, M = $('#main'), el = document.createElement('div');
  document.title = TELAS[t][0] + ' · PagNow Administração';
  document.querySelectorAll('.nav').forEach(b => { const on = b.dataset.t === t; b.classList.toggle('on', on); if (on) { b.setAttribute('aria-current', 'page'); if (innerWidth <= 900) b.scrollIntoView({ block: 'nearest', inline: 'center' }); } else b.removeAttribute('aria-current'); });
  M.replaceChildren(el); el.innerHTML = '<p class="mu">Carregando…</p>';
  try { const tela = await TELAS[t][2](); if (n === vez) await tela(C, el); }
  catch (e) { if (n !== vez) return; el.innerHTML = `<div class="card"><h2 style="font-size:18px">Não deu para abrir</h2><p class="mu" style="margin:6px 0 14px">${esc(e.message)}</p><button class="btn" id="deNovo">Tentar de novo</button></div>`; el.querySelector('#deNovo').onclick = mostrar; }
}

// ---------- peças usadas pelas telas ----------
const cab = (h, p, botoes = '') => `<div class="head"><div><h1>${h}</h1><p>${p}</p></div>${botoes ? `<div class="row">${botoes}</div>` : ''}</div>`;
const rpc = async (nome, args) => { const { data, error } = await sb.rpc(nome, args); if (error) throw new Error(/fetch/i.test(error.message) ? 'Sem internet. Tente de novo.' : error.message); return data; };
async function funcao(nome, corpo) {
  const { data } = await sb.auth.getSession();
  const r = await fetch(`${SB_URL}/functions/v1/${nome}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session?.access_token }, body: JSON.stringify(corpo) }).catch(() => null);
  if (!r) throw new Error('Sem internet. Tente de novo.');
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || 'Não deu certo agora. Tente de novo.');
  return j;
}
const copiar = t => navigator.clipboard.writeText(t).then(() => toast('Copiado'), () => toast('Não deu para copiar'));
const contar = (t, n) => { const e = $('#ct_' + t); if (e) { e.hidden = !n; e.textContent = n > 99 ? '99+' : n; } };
const semAcento = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// lista com busca, filtro e ordem; o que a pessoa escolheu continua valendo ao voltar para a tela
const VISTA = {};
function tabela(el, { chave, dados, busca, filtros = [], ordens, colunas, linha, abrir, ligar, vazio, um, muitos }) {
  if (!dados.length) { el.innerHTML = `<p class="vazio">${vazio}</p>`; return; }
  const v = VISTA[chave] ||= { q: '', f: '', o: ordens[0][0] };
  v.o ||= ordens[0][0];
  el.innerHTML = `<div class="lbar"><input type="search" placeholder="Buscar" aria-label="Buscar" value="${esc(v.q)}">
    ${filtros.length ? `<select data-f aria-label="Mostrar"><option value="">Todos</option>${filtros.map(([k, n, fn]) => `<option value="${k}" ${v.f === k ? 'selected' : ''}>${n} (${dados.filter(fn).length})</option>`).join('')}</select>` : ''}
    <select data-o aria-label="Ordenar por">${ordens.map(([k, n]) => `<option value="${k}" ${v.o === k ? 'selected' : ''}>${n}</option>`).join('')}</select><span class="lcont"></span></div><div data-l></div>`;
  const L = el.querySelector('[data-l]');
  const pintar = () => {
    const q = semAcento(v.q).trim(), nums = q.replace(/\D/g, ''), fn = filtros.find(f => f[0] === v.f)?.[2] || (() => true);
    const casa = d => { const t = semAcento(busca(d)); return t.includes(q) || (nums.length > 3 && nums.length === q.replace(/[\s().\/+-]/g, '').length && t.replace(/\D/g, '').includes(nums)); };
    const r = dados.filter(d => fn(d) && (!q || casa(d))).sort(ordens.find(o => o[0] === v.o)[2]);
    el.querySelector('.lcont').textContent = `${r.length} ${r.length === 1 ? um : muitos}`;
    L.innerHTML = r.length ? `<div class="tblwrap"><table class="tbl"><thead><tr>${colunas.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${r.map(d => `<tr>${linha(d)}</tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nada encontrado com essa busca.</p>';
    L.querySelectorAll('tbody tr').forEach((tr, i) => { const b = tr.querySelector('[data-abre]'); if (b) b.onclick = () => abrir(r[i]); ligar?.(tr, r[i]); });
  };
  el.querySelector('[type=search]').oninput = e => { v.q = e.target.value; pintar(); };
  if (filtros.length) el.querySelector('[data-f]').onchange = e => { v.f = e.target.value; pintar(); };
  el.querySelector('[data-o]').onchange = e => { v.o = e.target.value; pintar(); };
  pintar();
}
const filtrar = (chave, f) => { VISTA[chave] = { ...VISTA[chave], q: '', f }; };

const C = { sb, SB_URL, $, esc, toast, modal, fechar, cab, rpc, funcao, copiar, contar, tabela, filtrar, ir };

sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') telaLogin(); });
iniciar();
