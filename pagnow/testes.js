// Testes grátis: quem se cadastrou pelo site, o que já fez no sistema, quando mexeu pela última vez e em que etapa parou.
// A regra da trilha fica no banco (teste_trilha), a mesma que o suporte usa. Ela já deixa de fora os produtos e as vendas que o cadastro cria sozinho.
import { quando, tel, zap, vezes } from './util.js';
import { situacao, emTeste, venceu } from './clientes.js?v=4';

const dia = t => new Date(t).setHours(0, 0, 0, 0);
export const ha = t => { const d = Math.max(0, Math.round((dia(Date.now()) - dia(t)) / 864e5)); return d === 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`; };
export const SEG = { condominio: 'Condomínio', conveniencia: 'Conveniência', hotel: 'Hotel ou pousada', empresa: 'Empresa' };

export function selo(x) {
  if (!x) return ['Conta apagada', ''];
  if (x.parado) return [`Parado há ${x.dias} dias`, 'bad'];
  if (x.so_conta) return ['Só criou a conta', 'warn'];
  return x.dias >= 3 ? [`Sem mexer há ${x.dias} dias`, 'warn'] : ['Usando', 'ok'];
}
// a quantidade que aparece embaixo de cada etapa feita
function detalhe(e, t, u) {
  const n = (q, um, muitos) => q ? vezes(q, um, muitos) : '';
  return { conta: () => t.modo === 'simulado' ? 'Demonstração' : 'Loja real',
    caixa: () => n(u.caixas, 'aparelho ligado', 'aparelhos ligados'), venda_simulada: () => n(u.simuladas, 'venda simulada', 'vendas simuladas'),
    produtos: () => [n(u.produtos, 'cadastrado', 'cadastrados'), n(u.editados, 'ajustado', 'ajustados')].filter(Boolean).join(' e '),
    estoque: () => n(u.estoque, 'produto', 'produtos'), venda_real: () => n(u.reais, 'venda real', 'vendas reais') }[e.chave]?.() || '';
}

export const recado = (t, x) => {
  const oi = `Olá, ${String(t.nome || '').trim().split(' ')[0]}! Aqui é do PagNow. `.replace('Olá, !', 'Olá!');
  if (!x) return oi + 'Você testou o nosso sistema. O que achou? Posso ajudar em alguma coisa?';
  if (t.licenca === 'ativa') return oi + 'Está tudo certo com o sistema? Posso ajudar em alguma coisa?';
  if (venceu(t)) return oi + 'Seu teste grátis terminou. O que achou do sistema? Posso ajudar a continuar?';
  if (x.parado && x.atual) return oi + `Vi que você começou o teste grátis. Quer uma ajuda para ${x.atual.ajuda}?`;
  return oi + 'Vi que você está no teste grátis. Posso ajudar em alguma coisa?';
};
const btZap = (C, t, x, cls = 'btn sm') => t.telefone ? `<a class="${cls}" target="_blank" rel="noopener" href="${C.esc(zap(t.telefone, recado(t, x)))}">WhatsApp</a>` : '';
const pill = ([n, k]) => `<span class="pill ${k}">${n}</span>`;
export const licenca = t => t.licenca === 'ativa' ? ['Virou cliente', 'ok'] : t.licenca ? situacao(t) : ['Conta apagada', ''];

export async function telaTestes(C, el) {
  const { esc } = C, lista = await C.rpc('equipe_testes'), url = new URL('../teste/', location.href).href;
  const x = t => t.trilha || {};
  C.contar('testes', lista.filter(t => emTeste(t) && x(t).parado).length);
  el.innerHTML = C.cab('Testes grátis', 'O que cada pessoa já fez no teste e onde parou. Os produtos e as vendas de exemplo que vêm prontos não contam.', '<button class="btn" id="tLink">Copiar o link do teste</button>') + '<div class="card" id="tLista"></div>';
  el.querySelector('#tLink').onclick = () => C.copiar(url);
  const T = (a, b) => (a || '').localeCompare(b || '');
  C.tabela(el.querySelector('#tLista'), {
    chave: 'testes', dados: lista, um: 'cadastro', muitos: 'cadastros', busca: t => [t.nome, t.empresa, t.email, tel(t.telefone), SEG[t.segmento] || t.segmento].join(' '),
    filtros: [['usando', 'Usando', t => emTeste(t) && !x(t).parado && !x(t).so_conta], ['parou', 'Parados', t => emTeste(t) && x(t).parado], ['conta', 'Só criaram a conta', t => x(t).so_conta], ['valendo', 'Teste valendo', emTeste], ['fim', 'Teste terminou', venceu], ['virou', 'Virou cliente', t => t.licenca === 'ativa']],
    ordens: [['novo', 'Mais novos', (a, b) => T(b.criado_em, a.criado_em)], ['mexeu', 'Mexeu por último', (a, b) => new Date(x(b).ultima?.em || 0) - new Date(x(a).ultima?.em || 0)], ['parado', 'Parados há mais tempo', (a, b) => (x(b).dias ?? -1) - (x(a).dias ?? -1)], ['fim', 'Termina antes', (a, b) => T(a.teste_ate || '9', b.teste_ate || '9')], ['nome', 'Nome', (a, b) => T(a.nome, b.nome)]],
    colunas: ['Pessoa', 'Uso', 'Última atualização', 'Onde está na trilha', ''],
    linha: t => { const u = t.trilha, n = u?.etapas.filter(e => e.feita).length; return `<td><b>${esc(t.nome || t.email)}</b><br><small class="mu">${esc(t.empresa || '')}${t.empresa && t.telefone ? ' · ' : ''}<span class="nq">${esc(tel(t.telefone))}</span></small></td>
      <td>${pill(selo(u))}${u ? `<br><small class="mu">${licenca(t)[0]}</small>` : ''}</td>
      <td class="num">${u ? `<small class="mu soc">Última atualização</small><b>${quando(u.ultima.em)}</b><br><small class="mu">${u.ultima.oque}, ${ha(u.ultima.em)}</small>` : '<span class="mu">Sem registro</span>'}</td>
      <td>${u ? `<div class="passos" role="img" aria-label="${n} de ${u.etapas.length} etapas feitas">${u.etapas.map(e => `<i class="${e.feita ? 'on' : ''}"></i>`).join('')}</div><small>${u.atual ? `<span class="mu">Falta:</span> ${u.atual.falta}` : 'Chegou ao fim da trilha'}</small>` : '<span class="mu">Sem registro</span>'}</td>
      <td class="fim"><div class="row">${btZap(C, t, u)}<button class="btn sm" data-abre>Ver trilha</button></div></td>`; },
    abrir: t => import('./crm.js?v=1').then(m => m.abrirDoTeste(C, t, () => { if (el.isConnected) telaTestes(C, el); })).catch(e => C.toast(e.message)),
    vazio: 'Ninguém começou um teste ainda. O link do teste está no site e no botão acima.',
  });
}

// a lista de etapas do teste, usada na ficha do CRM
export function trilhaHtml(C, t) {
  const x = t.trilha, u = x.uso, { esc } = C, nomes = u.produtos_nomes || [];
  const certo = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  return `<ol class="trilha">${x.etapas.map(e => { const agora = e.chave === x.atual?.chave, det = e.feita ? detalhe(e, t, u) : agora ? (x.parado ? 'Parou aqui' : 'Próxima etapa') : e.pulada ? 'Ainda não fez' : '';
      return `<li class="${e.feita ? 'ok' : agora ? 'agora' : ''}"><i>${e.feita ? certo : ''}</i><div><b>${e.feita ? e.nome : e.falta[0].toUpperCase() + e.falta.slice(1)}</b>${det ? `<small>${det}</small>` : ''}</div><time>${e.em ? quando(e.em) : ''}</time></li>`; }).join('')}</ol>${nomes.length ? `<p class="sm"><span class="mu">Produtos que cadastrou:</span> ${nomes.map(esc).join(', ')}${u.produtos > nomes.length ? ` e mais ${u.produtos - nomes.length}` : ''}</p>` : ''}`;
}
