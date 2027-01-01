// Suporte: chamados de todas as empresas e as chaves dos atendentes (Caio e Téo, do INOV Chat).
import { quando, tel } from './util.js';

const TIPO = { atendimento: 'Em atendimento', erro_sistema: 'Erro do sistema', dinheiro: 'Dinheiro', loja_parada: 'Loja parada', pessoa: 'Pediu uma pessoa', acesso: 'Recuperar acesso', comercial: 'Comercial', ocorrencia_loja: 'Ocorrência na loja', outro: 'Outro' };
// número que o Caio e o Téo passam ao cliente (a mesma conta está em supabase/functions/suporte/index.ts)
const numeroDe = id => String(parseInt(id.slice(0, 8), 16) % 1000000).padStart(6, '0');
// tipos de chamado em que dá para abrir a recuperação de acesso do Painel (acesso.js)
const PODE_ACESSO = ['acesso', 'pessoa', 'outro', 'atendimento'];
let chaveNova = null;

export async function telaSuporte(C, el) {
  el.innerHTML = C.cab('Suporte', 'O que Caio e Téo mandaram para a equipe e os avisos de clientes que a Bia passou ao suporte.', '<a class="btn" href="../manual/" target="_blank" rel="noopener">Abrir o manual</a>') + '<div class="card"><div class="cab"><h2>Chamados</h2></div><div id="supChamados"><p class="mu sm">Carregando…</p></div></div><div class="card" id="supChaves"></div>';
  await Promise.all([chamados(C, el), chaves(C, el)]);
}

// ocorrência da Bia: loja, quantos clientes avisaram, resolução ou pedido de ajuda
function ocorrencia(r, esc) {
  if (r.tipo_chamado !== 'ocorrencia_loja') return '';
  const e = r.entrada || {}, x = r.resultado || {}, n = (e.avisos || []).length;
  return `<br><small class="mu">${esc(e.loja || 'loja não informada')} · ${n} ${n === 1 ? 'aviso' : 'avisos'} de cliente</small>`
    + (x.resolucao ? `<br><small><b>Resolução (${esc(x.resolvido_por || '')}):</b> ${esc(x.resolucao)}</small>` : '')
    + (x.status === 'pediu_ajuda' ? `<br><small><span class="pill bad">Precisa de você</span> ${esc(x.pedido_por || '')}: ${esc(x.pedido_de_ajuda || '')}</small>` : '');
}

// Caio ou Téo cuidando sozinhos não pede nada da equipe
const precisa = r => !r.resolvido_em && r.tipo_chamado !== 'atendimento';

async function chamados(C, el) {
  const { esc } = C, box = el.querySelector('#supChamados');
  const { data, error } = await C.sb.from('suporte_registros').select('id,atendente,telefone,entrada,resultado,tipo_chamado,criado_em,resolvido_em,empresas(nome_exibicao,razao_social)').eq('chamado', true).order('criado_em', { ascending: false }).limit(300);
  if (!box.isConnected) return;
  if (error) { box.innerHTML = `<p class="mu sm">Não deu para carregar: ${esc(error.message)}</p>`; return; }
  C.contar('suporte', data.filter(precisa).length);
  const emp = r => r.entrada?.empresa_nome || r.empresas?.nome_exibicao || r.empresas?.razao_social || r.entrada?.empresa_informada || 'Número não cadastrado', fone = r => tel(r.entrada?.telefone_completo || r.telefone);
  C.tabela(box, {
    chave: 'suporte', dados: data, um: 'chamado', muitos: 'chamados', busca: r => [numeroDe(r.id), emp(r), r.entrada?.nome, fone(r), r.entrada?.resumo, r.entrada?.detalhes].join(' '),
    filtros: [['abertos', 'Precisam da equipe', precisa], ['atend', 'Em atendimento', r => !r.resolvido_em && r.tipo_chamado === 'atendimento'], ['resolvidos', 'Resolvidos', r => r.resolvido_em]],
    ordens: [['novo', 'Mais novos', (a, b) => b.criado_em.localeCompare(a.criado_em)], ['velho', 'Mais antigos', (a, b) => a.criado_em.localeCompare(b.criado_em)], ['emp', 'Empresa', (a, b) => emp(a).localeCompare(emp(b))]],
    colunas: ['Chamado', 'Empresa e contato', 'O que houve', ''],
    linha: r => `<td class="num"><b>${numeroDe(r.id)}</b><br><small>${quando(r.criado_em)}</small></td><td><b>${esc(emp(r))}</b><br><small class="mu num">${esc(r.entrada?.nome || '')} ${esc(fone(r))}</small></td>
      <td><span class="pill ${r.resolvido_em ? 'ok' : ['outro', 'comercial', 'atendimento'].includes(r.tipo_chamado) ? 'new' : 'warn'}">${esc(TIPO[r.tipo_chamado] || 'Outro')}</span><br><small>${esc(r.entrada?.resumo || '')}</small>${r.entrada?.detalhes ? `<br><small class="mu">${esc(r.entrada.detalhes)}</small>` : ''}${andamento(r, esc)}${ocorrencia(r, esc)}</td>
      <td class="fim">${r.resolvido_em ? '<small class="mu">Resolvido</small>' : `<div class="row">${PODE_ACESSO.includes(r.tipo_chamado) ? `<button class="btn sm${r.tipo_chamado === 'acesso' ? ' pri' : ''}" data-acesso>Recuperar acesso</button>` : ''}<button class="btn sm" data-res>Marcar resolvido</button></div>`}</td>`,
    ligar: (tr, r) => { const a = tr.querySelector('[data-acesso]'); if (a) a.onclick = () => import('./acesso.js?v=1').then(m => m.recuperarAcesso(C, r, () => { if (el.isConnected) chamados(C, el); })).catch(e => C.toast(e.message)); const b = tr.querySelector('[data-res]'); if (b) b.onclick = async () => { b.disabled = true; const { error: e } = await C.sb.rpc('suporte_chamado_resolver', { p_id: r.id }); C.toast(e ? e.message : 'Chamado resolvido'); chamados(C, el); }; },
    vazio: 'Nenhum chamado.',
  });
}

function andamento(r, esc) {
  const l = r.entrada?.andamento || [];
  return l.length ? `<details><summary><small>${l.length === 1 ? '1 anotação' : l.length + ' anotações'}</small></summary>${l.map(a => `<small class="mu" style="display:block;margin-top:6px"><b class="num">${esc(a.quando)}</b> ${esc(a.texto)}</small>`).join('')}</details>` : '';
}

async function chaves(C, el) {
  const { esc } = C, box = el.querySelector('#supChaves'), q = s => box.querySelector(s);
  const { data, error } = await C.sb.from('suporte_chaves').select('id,nome,fim,ativo,criado_em,ultimo_uso_em').eq('ativo', true).order('criado_em');
  if (!box.isConnected) return;
  const topo = '<div class="cab"><h2>Chaves dos atendentes</h2><p class="mu sm">Uma chave para cada atendente do INOV Chat. Vale para todas as empresas, mas cada conversa só enxerga a empresa do WhatsApp que está falando.</p></div>';
  if (error) { box.innerHTML = topo + `<p class="mu sm">Não deu para carregar: ${esc(error.message)}</p>`; return; }
  const proximo = ['Caio', 'Téo'].find(n => !data.some(k => k.nome === n)) || '';
  box.innerHTML = topo + (chaveNova ? `<div class="card" style="background:var(--p2);display:grid;gap:8px;margin-bottom:14px"><b>Chave criada. Copie agora: ela não aparece de novo.</b><div class="row"><code class="num" style="overflow-wrap:anywhere;flex:1;min-width:220px">${esc(chaveNova)}</code><button class="btn sm pri" id="supCopia">Copiar chave</button></div>
      <small class="mu">Endereço para o INOV Chat: <code>${esc(C.SB_URL)}/functions/v1/suporte</code>, método POST, cabeçalho <code>x-pagnow-chave</code> com a chave acima.</small></div>` : '')
    + (data.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Atendente</th><th>Último uso</th><th></th></tr></thead><tbody>${data.map(k => `<tr><td><b>${esc(k.nome)}</b><br><small class="mu num">pns_…${esc(k.fim)}</small></td><td class="num"><small>${k.ultimo_uso_em ? quando(k.ultimo_uso_em) : 'Ainda não usada'}</small></td><td class="fim"><button class="btn sm" data-off="${k.id}">Desligar</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhuma chave ativa.</p>')
    + `<form class="row" style="align-items:end;margin-top:14px"><label class="f" style="width:220px">Atendente<input id="supNome" maxlength="40" required value="${proximo}"></label><button class="btn pri">Criar chave</button></form>`;
  if (q('#supCopia')) q('#supCopia').onclick = () => C.copiar(chaveNova);
  box.querySelectorAll('[data-off]').forEach(b => { b.onclick = async () => {
    if (!confirm('Desligar esta chave? O atendente para de consultar o PagNow na hora.')) return;
    const { error: e } = await C.sb.rpc('suporte_chave_desligar', { p_id: b.dataset.off });
    C.toast(e ? e.message : 'Chave desligada'); chaveNova = null; chaves(C, el);
  }; });
  q('form').onsubmit = async e => {
    e.preventDefault(); const b = q('form button'); b.disabled = true;
    const { data: r, error: er } = await C.sb.rpc('suporte_chave_criar', { p_nome: q('#supNome').value });
    if (er) { C.toast(er.message); b.disabled = false; return; }
    chaveNova = r.chave; chaves(C, el);
  };
}
