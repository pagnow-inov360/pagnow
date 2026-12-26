// CRM: cada cliente do primeiro contato até o contrato fechado, com anotações e o próximo contato marcado.
// A etapa vem do banco (equipe_crm): teste, contrato e assinatura andam sozinhos; à mão ficam só a proposta e o perdido.
import { reais, quando, data, tel, zap, vezes, faltam } from './util.js';
import { emTeste, venceu, fazerContrato } from './clientes.js?v=5';
import { selo, recado, trilhaHtml, licenca, ha, SEG } from './testes.js?v=3';
import { buscarCnpj, cnpjOk, fmtCnpj, fmtTel } from '../gestao/consulta-br.js';

const ETAPAS = [['contato', 'Contato'], ['teste', 'Em teste'], ['proposta', 'Proposta'], ['contrato', 'Contrato'], ['fechado', 'Fechado']];
const NOME = { ...Object.fromEntries(ETAPAS), perdido: 'Perdido' };
const TIPO = { whatsapp: 'WhatsApp', ligacao: 'Ligação', visita: 'Visita', email: 'E-mail', nota: 'Anotação', etapa: 'Etapa' };
const ORIGENS = ['Indicação', 'WhatsApp', 'Instagram', 'Google', 'Visita', 'Teste pelo site', 'Contrato', 'Outro'];
const MOTIVOS = ['Achou caro', 'Escolheu outro sistema', 'Não respondeu mais', 'Desistiu de abrir a loja', 'Faltou um recurso', 'Cadastro errado'];
const POR_COLUNA = 20;

const hoje = () => new Date().toLocaleDateString('sv');
const somaDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
const dm = d => d.split('-').reverse().slice(0, 2).join('/');
export const paraHoje = n => !!n.proximo_em && n.proximo_em <= hoje() && n.etapa !== 'perdido';
const comoTeste = n => ({ nome: n.nome, telefone: n.telefone, trilha: n.teste?.trilha, modo: n.teste?.modo, licenca: n.teste?.licenca, teste_ate: n.teste?.teste_ate });

function situacao(n) {
  const c = n.contrato, a = n.assinatura;
  if (n.etapa === 'perdido') return [n.perdido_motivo || 'Perdido', ''];
  if (n.etapa === 'fechado') return a?.status === 'encerrada' ? ['Encerrou', ''] : a?.status === 'suspensa' ? ['Suspenso', 'bad'] : ['Cliente', 'ok'];
  if (n.etapa === 'contrato') return c?.aceite_em ? ['Assinou, falta pagar', 'warn'] : !c ? ['Falta pagar', 'warn'] : new Date(c.expira_em) < new Date() ? ['Prazo vencido', 'bad'] : c.travado ? ['Código travado', 'bad'] : c.visto_em ? ['Abriu o contrato', 'new'] : ['Esperando assinar', 'warn'];
  if (n.etapa === 'proposta') return ['Enviada ' + ha(n.proposta_em), 'new'];
  if (n.etapa === 'teste') return venceu(n.teste) ? ['Teste terminou', 'warn'] : n.teste.licenca === 'bloqueada' ? ['Suspenso', 'bad'] : selo(n.teste.trilha);
  return n.contato_em ? ['Falou ' + ha(n.contato_em), ''] : ['Sem contato ainda', 'warn'];
}
function mensagem(n) {
  const oi = `Olá, ${String(n.nome).trim().split(' ')[0]}! Aqui é do PagNow. `;
  if (n.etapa === 'contrato' && !n.contrato?.aceite_em) return oi + 'Conseguiu ver o contrato? Posso tirar alguma dúvida?';
  if (n.etapa === 'proposta') return oi + 'Conseguiu olhar a proposta? Posso tirar alguma dúvida?';
  if (n.etapa === 'teste') return recado(comoTeste(n), n.teste.trilha);
  return oi + (n.etapa === 'fechado' ? 'Está tudo certo com o sistema? Posso ajudar em alguma coisa?' : 'Posso mostrar como o sistema funciona na sua loja?');
}
const pill = ([t, k], esc) => `<span class="pill ${k}">${esc(t)}</span>`;
const mensal = n => `${reais(n.valor)}${n.previsto ? '' : ' por mês'}`;

const V = { q: '', f: '', o: 'contato' }, abertas = new Set();
const FILTROS = [['hoje', 'Falar hoje', paraHoje], ['sem', 'Sem próximo contato', n => !n.proximo_em && !['fechado', 'perdido'].includes(n.etapa)], ['parou', 'Parados no teste', n => n.etapa === 'teste' && emTeste(n.teste) && n.teste.trilha?.parado], ['fim', 'Teste acabando ou terminado', n => n.etapa === 'teste' && (venceu(n.teste) || faltam(n.teste.teste_ate) <= 3)], ['perdido', 'Perdidos', n => n.etapa === 'perdido']];
const ORDENS = [['contato', 'Próximo contato', (a, b) => (a.proximo_em || '9').localeCompare(b.proximo_em || '9') || b.criado_em.localeCompare(a.criado_em)], ['novo', 'Mais novos', (a, b) => b.criado_em.localeCompare(a.criado_em)], ['valor', 'Maior mensalidade', (a, b) => b.valor - a.valor], ['nome', 'Nome', (a, b) => a.nome.localeCompare(b.nome)]];
const semAcento = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export async function telaCrm(C, el) {
  const { esc } = C, lista = await C.rpc('equipe_crm');
  if (!el.isConnected) return;
  const recarregar = () => { if (el.isConnected) telaCrm(C, el); };
  C.contar('crm', lista.filter(paraHoje).length);
  const opc = (L, v, extra = () => '') => L.map(([k, t, f]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${t}${extra(f)}</option>`).join('');
  el.innerHTML = C.cab('CRM', 'Cada cliente, do primeiro contato até o contrato fechado. Testes e contratos entram e mudam de etapa sozinhos.', '<button class="btn pri" id="cNovo">Novo contato</button>')
    + `<div class="lbar"><input type="search" placeholder="Buscar por nome, negócio, WhatsApp ou e-mail" aria-label="Buscar" value="${esc(V.q)}"><select data-f aria-label="Mostrar"><option value="">Todos em andamento</option>${opc(FILTROS, V.f, f => ` (${lista.filter(f).length})`)}</select><select data-o aria-label="Ordenar por">${opc(ORDENS, V.o)}</select></div><div id="cFunil"></div>`;
  el.querySelector('#cNovo').onclick = () => formulario(C, null, id => { recarregar(); abrir(C, id, recarregar); });

  const cartao = n => { const t = n.etapa === 'teste' && n.teste.trilha, at = paraHoje(n); return `<button class="neg" data-id="${n.id}"><b>${esc(n.nome)}</b>${n.negocio ? `<small class="mu corta">${esc(n.negocio)}</small>` : ''}
    <span class="linha">${pill(situacao(n), esc)}</span>${t ? `<span class="passos" aria-hidden="true">${t.etapas.map(e => `<i class="${e.feita ? 'on' : ''}"></i>`).join('')}</span>${t.atual ? `<small><span class="mu">Falta:</span> ${t.atual.falta}</small>` : ''}` : ''}
    <span class="pe"><small class="num">${reais(n.valor)}</small>${n.proximo_em && n.etapa !== 'perdido' ? `<small class="num ${at ? 'hoje' : 'mu'}">${n.proximo_em === hoje() ? 'Falar hoje' : n.proximo_em < hoje() ? 'Atrasado, ' + dm(n.proximo_em) : 'Falar em ' + dm(n.proximo_em)}</small>` : ''}</span></button>`; };
  const pintar = () => {
    const q = semAcento(V.q).trim(), num = q.replace(/\D/g, ''), fn = FILTROS.find(f => f[0] === V.f)?.[2] || (n => n.etapa !== 'perdido');
    const r = lista.filter(n => fn(n) && (!q || semAcento([n.nome, n.negocio, n.email, tel(n.telefone)].join(' ')).includes(q) || (num.length > 3 && !/[a-z]/.test(q) && `${n.telefone} ${n.cnpj}`.includes(num)))).sort(ORDENS.find(o => o[0] === V.o)[2]);
    const F = el.querySelector('#cFunil'), cols = V.f === 'perdido' ? [['perdido', 'Perdidos']] : ETAPAS;
    F.innerHTML = `<div class="funil ${cols.length === 1 ? 'so' : ''}">${cols.map(([k, t]) => { const L = r.filter(n => n.etapa === k), vis = abertas.has(k) ? L : L.slice(0, POR_COLUNA); return `<section class="col" aria-label="${t}"><header><h2>${t}</h2><em>${L.length}</em><small class="num">${L.length ? reais(L.reduce((s, n) => s + Number(n.valor), 0)) : ''}</small></header>
      <div class="negs">${vis.map(cartao).join('') || '<p class="nada">Ninguém aqui</p>'}${L.length > vis.length ? `<button class="btn sm" data-mais="${k}">Mostrar mais ${L.length - vis.length}</button>` : ''}</div></section>`; }).join('')}</div>`;
    F.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => ficha(C, lista.find(n => n.id === b.dataset.id), recarregar); });
    F.querySelectorAll('[data-mais]').forEach(b => { b.onclick = () => { abertas.add(b.dataset.mais); pintar(); }; });
  };
  el.querySelector('[type=search]').oninput = e => { V.q = e.target.value; pintar(); };
  el.querySelector('[data-f]').onchange = e => { V.f = e.target.value; pintar(); };
  el.querySelector('[data-o]').onchange = e => { V.o = e.target.value; pintar(); };
  pintar();
}
export const filtrarCrm = f => { V.q = ''; V.f = f; };

async function abrir(C, id, depois) {
  const n = (await C.rpc('equipe_crm')).find(x => x.id === id);
  if (n) await ficha(C, n, depois); else C.fechar();
}
// a tela de testes abre a mesma ficha
export async function abrirDoTeste(C, t, depois) {
  const L = await C.rpc('equipe_crm'), n = L.find(x => x.teste_id === t.id) || L.find(x => (t.email && x.email === t.email) || (t.telefone && x.telefone === t.telefone));
  if (n) await ficha(C, n, depois); else C.toast('Não achei este cadastro no CRM');
}

// o que o sistema já sabe entra no histórico junto com as anotações
function eventos(n, notas) {
  const t = n.teste, c = n.contrato, a = n.assinatura, auto = (em, texto) => em && { criado_em: em, tipo: 'auto', texto };
  return [...notas, auto(n.criado_em, `Entrou no CRM${n.origem ? ': ' + n.origem.toLowerCase().replace('whatsapp', 'WhatsApp').replace('instagram', 'Instagram').replace('google', 'Google') : ''}`), t && t.criado_em !== n.criado_em && auto(t.criado_em, 'Começou o teste grátis'),
    c && auto(c.criado_em, 'Contrato enviado'), c && auto(c.visto_em, 'Abriu o contrato'), c && auto(c.aceite_em, 'Assinou o contrato'), c && auto(c.cancelado_em, 'Contrato cancelado'),
    a && auto(a.ativada_em, 'Primeira mensalidade paga'), a && auto(a.cancelado_em, 'Pediu o cancelamento'), a && auto(a.encerrada_em, 'Assinatura encerrada')].filter(Boolean).sort((x, y) => new Date(y.criado_em) - new Date(x.criado_em));
}
const RASC = id => 'pn-crm-' + id, guarda = (id, v) => { try { v ? localStorage.setItem(RASC(id), v) : localStorage.removeItem(RASC(id)); } catch { /* sem espaço: segue */ } };
const rascunho = id => { try { return localStorage.getItem(RASC(id)) || ''; } catch { return ''; } };

async function ficha(C, n, depois) {
  const { esc, $ } = C, notas = await C.rpc('equipe_crm_historico', { p_id: n.id }).catch(e => { C.toast(e.message); return []; });
  const item = (r, v) => `<div><span>${r}</span><b>${v}</b></div>`, t = n.teste, fora = n.etapa === 'perdido', fim = n.etapa === 'fechado';
  const datas = { contato: n.criado_em, teste: t?.criado_em, proposta: n.proposta_em, contrato: n.contrato?.criado_em || n.assinatura?.criado_em, fechado: fim ? n.fechado_em || true : null };
  const abre = n.contrato && !n.contrato.cancelado_em;
  $('#modal').classList.add('wide');
  C.modal(`<div class="row"><div style="flex:1;min-width:200px"><h2>${esc(n.nome)}</h2>${n.negocio ? `<p class="mu sm">${esc(n.negocio)}</p>` : ''}</div>${pill(situacao(n), esc)}</div>
    <ol class="fases">${ETAPAS.map(([k, nome]) => `<li class="${datas[k] ? 'ok' : ''} ${k === n.etapa ? 'agora' : ''}" ${k === n.etapa ? 'aria-current="step"' : ''}><b>${nome}</b><small>${datas[k] && datas[k] !== true ? data(datas[k]).slice(0, 5) : datas[k] ? 'Sim' : '–'}</small></li>`).join('')}</ol>
    <div class="duas"><div class="lado">
      ${fora ? '' : `<form id="nProx" class="bloco"><h3>Próximo contato</h3><div class="prox"><label class="f">Quando<input type="date" name="em" value="${n.proximo_em || ''}"></label><label class="f">O que fazer<input name="texto" maxlength="160" placeholder="Ex.: ligar para mostrar o Pix" value="${esc(n.proximo_oque || '')}"></label></div>
        <div class="row"><button type="button" class="btn sm" data-dia="1">Amanhã</button><button type="button" class="btn sm" data-dia="3">Em 3 dias</button><button type="button" class="btn sm" data-dia="7">Em 7 dias</button></div><div class="row" style="justify-content:flex-end">${n.proximo_em ? '<button type="button" class="btn sm" id="nFeito">Já falei</button>' : ''}<button class="btn sm pri">Marcar</button></div></form>`}
      <form id="nNota" class="bloco"><h3>Anotar</h3><textarea name="texto" maxlength="2000" rows="3" placeholder="O que foi conversado" aria-label="O que foi conversado">${esc(rascunho(n.id))}</textarea>
        <div class="row"><select name="tipo" aria-label="Tipo de contato" style="width:auto">${['whatsapp', 'ligacao', 'visita', 'email', 'nota'].map(k => `<option value="${k}">${TIPO[k]}</option>`).join('')}</select><span class="sp"></span><button class="btn sm pri">Guardar</button></div></form>
      <p class="erro" id="nErro" role="alert" hidden></p>
      <div class="bloco"><h3>Histórico</h3><ul class="hist">${eventos(n, notas).map(h => `<li><i class="${h.tipo === 'auto' || h.tipo === 'etapa' ? '' : 'on'}"></i><div><p>${esc(h.texto)}</p><small class="mu num">${h.tipo === 'auto' || h.tipo === 'etapa' ? '' : TIPO[h.tipo] + ', '}${quando(h.criado_em)}</small></div>${h.id && h.tipo !== 'etapa' ? `<button class="lnk" data-apaga="${h.id}">Apagar</button>` : ''}</li>`).join('')}</ul></div>
    </div><div class="lado">
      <div class="bloco"><div class="row"><h3 class="sp">Dados</h3><button class="lnk" id="nEdita">Editar</button></div><div class="dados">${item('WhatsApp', n.telefone ? esc(tel(n.telefone)) : 'Não informado')}${item('E-mail', esc(n.email || 'Não informado'))}${item('CNPJ', cnpjOk(n.cnpj) ? fmtCnpj(n.cnpj) : 'Não informado')}${item('Tipo', SEG[n.segmento] || 'Não informado')}${item('Origem', esc(n.origem || 'Não informada'))}${item(n.previsto ? 'Mensalidade prevista' : 'Mensalidade', mensal(n))}</div></div>
      ${t ? `<div class="bloco"><div class="row"><h3 class="sp">Teste grátis</h3><small class="mu">${licenca({ ...t })[0]}</small></div>${t.trilha ? `<div class="dados">${item('Última atualização', `${quando(t.trilha.ultima.em)}, ${t.trilha.ultima.oque.toLowerCase()}`)}${item('Último acesso ao Painel', t.trilha.acesso_em ? quando(t.trilha.acesso_em) : 'Nunca entrou')}</div>${trilhaHtml(C, comoTeste(n))}` : '<p class="mu sm">A conta deste teste foi apagada.</p>'}</div>` : ''}
    </div></div>
    <div class="row acoes">${fora ? '<button class="btn" id="nReabre">Reabrir</button>' : fim ? '' : '<button class="btn dang" id="nPerde">Perdido</button>'}${!t && !n.contrato && !n.assinatura ? '<button class="btn dang" id="nApaga">Apagar</button>' : ''}<span class="sp"></span><button class="btn" data-close>Fechar</button>
      ${fora || fim ? '' : ['contato', 'teste'].includes(n.etapa) ? '<button class="btn" id="nProp">Enviei a proposta</button>' : n.etapa === 'proposta' ? '<button class="btn" id="nSemProp">Desfazer proposta</button>' : ''}
      ${abre ? '<button class="btn" id="nVer">Ver em Contratos</button>' : fim ? '' : '<button class="btn" id="nCtr">Fazer contrato</button>'}${n.telefone ? `<a class="btn pri" id="nZap" target="_blank" rel="noopener" href="${esc(zap(n.telefone, mensagem(n)))}">WhatsApp</a>` : ''}</div>`);
  const erro = m => { const e = $('#nErro'); if (e) { e.textContent = m; e.hidden = !m; } };
  // grava, avisa e abre a ficha já atualizada
  const agir = async (acao, p, msg, b) => {
    if (b) b.disabled = true; erro('');
    try { await C.rpc('equipe_crm_acao', { p_id: n.id, p_acao: acao, p: p || {} }); if (acao === 'anotar' && p?.nota !== false) guarda(n.id, ''); if (msg) C.toast(msg); depois?.(); if (p?.nota === false || !$('#modal').classList.contains('on')) return;
      const pend = acao === 'anotar' && P ? [P.em.value, P.texto.value] : null; // o que estava sendo marcado continua na tela
      await abrir(C, n.id, depois); if (pend && $('#nProx')) [$('#nProx').em.value, $('#nProx').texto.value] = pend; }
    catch (e) { erro(e.message); C.toast(e.message); if (b) b.disabled = false; }
  };
  const P = $('#nProx'), N = $('#nNota');
  const caixa = $('#mbox'); caixa.tabIndex = -1; caixa.focus({ preventScroll: true }); // a ficha abre para ler, sem abrir o teclado nem o calendário
  N.texto.oninput = () => guarda(n.id, N.texto.value);
  N.onsubmit = e => { e.preventDefault(); agir('anotar', { tipo: N.tipo.value, texto: N.texto.value }, 'Anotado', e.submitter); };
  if (P) {
    P.querySelectorAll('[data-dia]').forEach(b => { b.onclick = () => { P.em.value = somaDias(+b.dataset.dia); P.texto.focus(); }; });
    P.onsubmit = e => { e.preventDefault(); if (!P.em.value) { erro('Escolha o dia do próximo contato.'); return; } agir('proximo', { em: P.em.value, texto: P.texto.value }, 'Contato marcado', e.submitter); };
    if ($('#nFeito')) $('#nFeito').onclick = e => agir('proximo', {}, 'Feito. Anote o que foi conversado.', e.target);
  }
  $('#mbox').querySelectorAll('[data-apaga]').forEach(b => { b.onclick = () => { if (confirm('Apagar esta anotação? Não dá para desfazer.')) agir('apagar_nota', { nota: b.dataset.apaga }, 'Anotação apagada', b); }; });
  $('#nEdita').onclick = () => formulario(C, n, () => { depois?.(); abrir(C, n.id, depois); });
  const clique = (id, f) => { if ($(id)) $(id).onclick = f; };
  clique('#nProp', e => agir('proposta', {}, 'Passou para Proposta', e.target));
  clique('#nSemProp', e => agir('sem_proposta', {}, 'Proposta desfeita', e.target));
  clique('#nReabre', e => agir('reabrir', {}, 'Negociação reaberta', e.target));
  clique('#nVer', () => { C.fechar(); C.ir('contratos'); });
  clique('#nZap', () => { agir('anotar', { tipo: 'whatsapp', texto: 'Abriu a conversa no WhatsApp', nota: false }); });
  clique('#nCtr', () => fazerContrato(C, { cliente_doc: cnpjOk(n.cnpj) ? fmtCnpj(n.cnpj) : '', cliente_nome: n.negocio, cliente_rep: n.nome, cliente_email: n.email, cliente_whats: tel(n.telefone), caixas: n.caixas }, n.id));
  clique('#nPerde', () => perder(C, n, depois));
  clique('#nApaga', async e => { if (!confirm(`Apagar ${n.nome} do CRM?\n\nAs anotações também são apagadas. Não dá para desfazer.`)) return; e.target.disabled = true; try { await C.rpc('equipe_crm_acao', { p_id: n.id, p_acao: 'apagar', p: {} }); guarda(n.id, ''); C.toast('Apagado'); C.fechar(); depois?.(); } catch (x) { erro(x.message); e.target.disabled = false; } });
}

function perder(C, n, depois) {
  const { esc, $ } = C;
  $('#modal').classList.remove('wide');
  C.modal(`<h2>Por que não fechou?</h2><p class="mu sm">${esc(n.nome)} sai do funil e fica em Perdidos. Um novo teste ou contrato traz de volta.</p><div class="motivos">${MOTIVOS.map(m => `<button class="btn" data-m="${m}">${m}</button>`).join('')}</div>
    <form id="mForm" class="row"><input name="m" maxlength="150" placeholder="Outro motivo" aria-label="Outro motivo" style="flex:1;width:auto;min-width:180px"><button class="btn">Guardar</button></form><p class="erro" id="mErro" role="alert"></p>
    <div class="row" style="justify-content:flex-end"><button class="btn" id="mVolta">Voltar</button></div>`);
  const vai = async m => { try { await C.rpc('equipe_crm_acao', { p_id: n.id, p_acao: 'perder', p: { texto: m } }); C.toast('Marcado como perdido'); C.fechar(); depois?.(); } catch (e) { $('#mErro').textContent = e.message; } };
  $('#mbox').querySelectorAll('[data-m]').forEach(b => { b.onclick = () => vai(b.dataset.m); });
  $('#mForm').onsubmit = e => { e.preventDefault(); vai(e.target.m.value); };
  $('#mVolta').onclick = () => abrir(C, n.id, depois);
}

function formulario(C, n, depois) {
  const { esc, $ } = C, f = (id, rot, val = '', extra = '') => `<label class="f">${rot}<input name="${id}" value="${esc(val ?? '')}" ${extra}></label>`;
  const op = (L, v) => L.map(([k, t]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${t}</option>`).join('');
  $('#modal').classList.remove('wide');
  C.modal(`<h2>${n ? 'Editar dados' : 'Novo contato'}</h2><form id="nForm" style="display:grid;gap:14px">
    ${f('nome', 'Nome da pessoa', n?.nome, 'maxlength="120" required')}<div class="g3">${f('telefone', 'WhatsApp com DDD', n ? tel(n.telefone) : '', 'inputmode="tel" maxlength="20"')}${f('email', 'E-mail', n?.email, 'type="email" maxlength="120"')}</div>
    <div class="cnpj">${f('cnpj', 'CNPJ (se tiver)', cnpjOk(n?.cnpj) ? fmtCnpj(n.cnpj) : '', 'inputmode="numeric" maxlength="18"')}<button type="button" class="btn" id="nBusca">Preencher pela Receita</button></div>
    ${f('negocio', 'Nome do negócio', n?.negocio, 'maxlength="160"')}
    <div class="g3 tres"><label class="f">Tipo<select name="segmento"><option value="">Não sei ainda</option>${op(Object.entries(SEG), n?.segmento)}</select></label><label class="f">De onde veio<select name="origem">${op([...new Set([n?.origem, ...ORIGENS].filter(Boolean))].map(o => [o, o]), n?.origem)}</select></label>${f('caixas', 'Caixas previstos', n?.caixas || 1, 'inputmode="numeric" maxlength="3"')}</div>
    <p class="erro" id="fErro" role="alert"></p><div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-close>Cancelar</button><button class="btn pri" type="submit">${n ? 'Salvar' : 'Guardar contato'}</button></div></form>`);
  const F = $('#nForm'), erro = m => { $('#fErro').textContent = m || ''; };
  $('#nBusca').onclick = async e => {
    erro(); e.target.disabled = true;
    try { const j = await buscarCnpj(F.cnpj.value); F.cnpj.value = fmtCnpj(F.cnpj.value); F.negocio.value = j.nome_fantasia || j.razao_social; if (!F.email.value) F.email.value = j.email || ''; if (!F.telefone.value) F.telefone.value = fmtTel(j.telefone); }
    catch (x) { erro('Não preenchi pela Receita: ' + x.message + '. Preencha à mão.'); }
    e.target.disabled = false;
  };
  F.onsubmit = async e => {
    e.preventDefault(); erro(); const b = e.submitter; b.disabled = true;
    if (F.cnpj.value.trim() && !cnpjOk(F.cnpj.value)) { erro('CNPJ inválido. Confira os números.'); b.disabled = false; return; }
    try { const id = await C.rpc('equipe_crm_salvar', { p_id: n?.id || null, p: Object.fromEntries(new FormData(F)) }); C.toast(n ? 'Dados salvos' : 'Contato guardado'); C.fechar(); depois(id); }
    catch (x) { erro(x.message); b.disabled = false; }
  };
}
