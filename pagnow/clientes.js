// Clientes (todas as empresas que usam o PagNow) e quem se cadastrou no teste grátis.
import { so, reais, quando, data, tel, zap, vezes, faltam } from './util.js';
import { fmtCnpj, cnpjOk } from '../gestao/consulta-br.js';

export const venceu = c => c.licenca === 'vencida' || (c.licenca === 'teste' && faltam(c.teste_ate) <= 0);
export const emTeste = c => c.licenca === 'teste' && !venceu(c);
export function situacao(c) {
  if (c.licenca === 'bloqueada') return ['Suspenso', 'bad'];
  if (venceu(c)) return ['Teste terminou', 'warn'];
  if (c.licenca === 'teste') { const d = faltam(c.teste_ate); return [d === 1 ? 'Teste, último dia' : `Teste, faltam ${d} dias`, 'new']; }
  if (c.licenca === 'ativa') return ['Ativo', 'ok'];
  return ['Sem conta', ''];
}
const bonitoDoc = c => cnpjOk(c.cnpj) ? fmtCnpj(c.cnpj) : 'CNPJ não informado';
const sinal = c => c.online ? `${vezes(c.online, 'ligado agora', 'ligados agora')}` : c.ultimo_sinal ? 'Último sinal ' + quando(c.ultimo_sinal) : 'Nunca ligou um caixa';
const porNome = (a, b) => a.nome.localeCompare(b.nome);

export async function telaClientes(C, el) {
  const { esc } = C, lista = await C.rpc('equipe_clientes');
  el.innerHTML = C.cab('Clientes', 'Todas as empresas que usam o PagNow. O faturamento delas não aparece aqui: as vendas são do cliente.') + '<div class="card" id="cliLista"></div>';
  C.tabela(el.querySelector('#cliLista'), {
    chave: 'clientes', dados: lista, um: 'cliente', muitos: 'clientes', busca: c => [c.nome, c.razao_social, c.cnpj, c.contato, c.email, tel(c.whats)].join(' '),
    filtros: [['ativos', 'Ativos', c => c.licenca === 'ativa'], ['teste', 'Em teste', emTeste], ['fim', 'Teste terminou', venceu], ['susp', 'Suspensos', c => c.licenca === 'bloqueada']],
    ordens: [['nome', 'Nome', porNome], ['novo', 'Mais novos', (a, b) => b.criado_em.localeCompare(a.criado_em)], ['caixas', 'Mais caixas', (a, b) => b.caixas - a.caixas || porNome(a, b)]],
    colunas: ['Cliente', 'Situação', 'Caixas em uso', 'Mensalidade', ''],
    linha: c => { const [t, k] = situacao(c); return `<td><b>${esc(c.nome)}</b>${c.propria ? ' <span class="pill">Rede própria</span>' : ''}<br><small class="mu num">${bonitoDoc(c)}</small></td><td><span class="pill ${k}">${t}</span></td>
      <td class="num">${vezes(c.caixas, 'caixa', 'caixas')} em ${vezes(c.lojas, 'loja', 'lojas')}<br><small class="mu">${sinal(c)}</small></td>
      <td class="num">${c.mensalidade ? reais(c.mensalidade) : '<span class="mu">Sem assinatura</span>'}</td><td class="fim"><button class="btn sm" data-abre>Abrir</button></td>`; },
    abrir: c => ficha(C, c, () => { if (el.isConnected) telaClientes(C, el); }), vazio: 'Nenhum cliente ainda.',
  });
}

function ficha(C, c, depois) {
  const { esc, $ } = C, [t, k] = situacao(c), item = (r, v) => `<div><span>${r}</span><b>${v}</b></div>`;
  const assina = ['ativa', 'suspensa'].includes(c.assinatura), liberar = c.licenca !== 'ativa' && !assina, suspender = !c.propria && c.licenca !== 'bloqueada' && !assina;
  C.modal(`<div class="row"><h2 style="flex:1;min-width:200px">${esc(c.nome)}</h2><span class="pill ${k}">${t}</span></div>
    <div class="dados">${item('Razão social', esc(c.razao_social))}${item('CNPJ', bonitoDoc(c))}${item('Contato', esc(c.contato || 'Não informado'))}${item('E-mail', esc(c.email || 'Não informado'))}${item('WhatsApp', c.whats ? `<a target="_blank" rel="noopener" href="${esc(zap(c.whats))}">${esc(tel(c.whats))}</a>` : 'Não informado')}${item('Cliente desde', data(c.criado_em))}
      ${item('Caixas', `${vezes(c.caixas, 'em uso', 'em uso')}. ${sinal(c)}`)}${item('Contrato', c.contrato_em ? 'Assinado em ' + data(c.contrato_em) : 'Nenhum assinado')}${item('Assinatura', c.mensalidade ? reais(c.mensalidade) + ' por mês' : 'Não assinou pelo site')}</div>
    ${liberar ? `<div class="g3" style="border-top:1px solid var(--line);padding-top:16px"><label class="f">Dar mais dias de teste<select id="cDias">${[3, 7, 15, 30].map(d => `<option value="${d}">${d} dias</option>`).join('')}</select></label><button class="btn" id="cMais">Prorrogar o teste</button></div>` : ''}
    <p class="erro" id="cErro" role="alert"></p>
    <div class="row" style="justify-content:flex-end">${suspender ? '<button class="btn dang" id="cSusp">Suspender</button>' : ''}${c.propria ? '' : '<button class="btn" id="cCtr">Fazer contrato</button>'}${liberar ? '<button class="btn pri" id="cLib">Liberar o sistema</button>' : ''}<button class="btn" data-close>Fechar</button></div>`);
  const agir = async (b, acao, dias, msg) => {
    b.disabled = true; $('#cErro').textContent = '';
    try { await C.rpc('equipe_licenca', { p_empresa: c.id, p_acao: acao, p_dias: dias }); C.toast(msg); C.fechar(); depois(); } catch (e) { $('#cErro').textContent = e.message; b.disabled = false; }
  };
  if ($('#cLib')) $('#cLib').onclick = e => { if (confirm(`Liberar o PagNow para ${c.nome}?\n\nO teste acaba e os caixas pausados voltam a vender.`)) agir(e.target, 'ativar', null, 'Cliente liberado'); };
  if ($('#cMais')) $('#cMais').onclick = e => agir(e.target, 'prorrogar', +$('#cDias').value, 'Teste prorrogado');
  if ($('#cSusp')) $('#cSusp').onclick = e => { if (confirm(`Suspender ${c.nome}?\n\nOs caixas param de vender na hora e o Painel do cliente fecha. Nada é apagado, e Liberar o sistema devolve tudo.`)) agir(e.target, 'suspender', null, 'Cliente suspenso'); };
  if ($('#cCtr')) $('#cCtr').onclick = () => fazerContrato(C, { cliente_doc: cnpjOk(c.cnpj) ? fmtCnpj(c.cnpj) : '', cliente_nome: c.razao_social, cliente_rep: c.contato, cliente_email: c.email, cliente_whats: tel(c.whats), caixas: c.caixas || 1 });
}
const fazerContrato = (C, ini) => import('./contratos.js?v=4').then(m => m.contratoPara(C, ini)).catch(e => C.toast(e.message));

export async function telaTestes(C, el) {
  const { esc } = C, lista = await C.rpc('equipe_testes'), url = new URL('../teste/', location.href).href;
  el.innerHTML = C.cab('Testes grátis', 'Quem criou uma conta de teste pelo site. Fale com a pessoa enquanto o teste está valendo.', '<button class="btn" id="tLink">Copiar o link do teste</button>') + '<div class="card" id="tLista"></div>';
  el.querySelector('#tLink').onclick = () => C.copiar(url);
  const sit = t => t.licenca ? situacao(t) : ['Conta apagada', ''];
  C.tabela(el.querySelector('#tLista'), {
    chave: 'testes', dados: lista, um: 'cadastro', muitos: 'cadastros', busca: t => [t.nome, t.empresa, t.email, tel(t.telefone), t.segmento].join(' '),
    filtros: [['valendo', 'Teste valendo', emTeste], ['fim', 'Teste terminou', venceu], ['virou', 'Virou cliente', t => t.licenca === 'ativa']],
    ordens: [['novo', 'Mais novos', (a, b) => b.criado_em.localeCompare(a.criado_em)], ['fim', 'Termina antes', (a, b) => (a.teste_ate || '9').localeCompare(b.teste_ate || '9')], ['nome', 'Nome', (a, b) => (a.nome || '').localeCompare(b.nome || '')]],
    colunas: ['Pessoa', 'Situação', 'Tipo', 'Cadastro', ''],
    linha: t => { const [s, k] = sit(t); return `<td><b>${esc(t.nome || t.email)}</b><br><small class="mu">${esc([t.empresa, tel(t.telefone)].filter(Boolean).join(' · '))}</small></td><td><span class="pill ${k}">${t.licenca === 'ativa' ? 'Virou cliente' : s}</span></td>
      <td>${t.modo === 'simulado' ? 'Demonstração' : 'Loja real'}<br><small class="mu">${esc(t.segmento || '')}</small></td><td class="num"><small>${quando(t.criado_em)}</small></td>
      <td class="fim"><div class="row">${t.telefone ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(zap(t.telefone, `Olá, ${String(t.nome || '').split(' ')[0]}! Aqui é do PagNow. Vi que você começou o teste grátis. Posso ajudar em alguma coisa?`))}">WhatsApp</a>` : ''}<button class="btn sm" data-c>Fazer contrato</button></div></td>`; },
    ligar: (tr, t) => { tr.querySelector('[data-c]').onclick = () => fazerContrato(C, { cliente_nome: t.empresa, cliente_rep: t.nome, cliente_email: t.email, cliente_whats: tel(t.telefone) }); },
    vazio: 'Ninguém começou um teste ainda. O link do teste está no site e no botão acima.',
  });
}
