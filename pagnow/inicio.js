// Início: como estão as vendas do PagNow e o que está esperando a equipe.
import { reais, vezes, faltam } from './util.js';
import { emTeste, venceu } from './clientes.js?v=5';
import { paraHoje, filtrarCrm } from './crm.js?v=2';
import { atrasada } from './assinaturas.js?v=2';

export async function telaInicio(C, el) {
  const { esc, sb } = C, mes = Date.now() - 30 * 864e5, novo = t => t && new Date(t) > mes;
  // uma parte fora do ar não esconde as outras
  const falhou = [], pega = (nome, p) => p.catch(() => { falhou.push(nome); return null; });
  const tab = async q => { const { data, error } = await q; if (error) throw error; return data; };
  const [cl, ass, tes, ctr, cha, crm] = await Promise.all([
    pega('clientes', C.rpc('equipe_clientes')), pega('assinaturas', C.funcao('assinar', { acao: 'equipe_lista' })), pega('testes grátis', C.rpc('equipe_testes')),
    pega('contratos', tab(sb.from('contratos').select('cliente_nome,criado_em,expira_em,aceite_em,cancelado_em,tentativas').order('criado_em', { ascending: false }).limit(500))),
    pega('suporte', tab(sb.from('suporte_registros').select('id').eq('chamado', true).neq('tipo_chamado', 'atendimento').is('resolvido_em', null).limit(100))),
    pega('CRM', C.rpc('equipe_crm')),
  ]);
  if (!el.isConnected) return;
  const fora = (cl || []).filter(c => !c.propria), ativos = fora.filter(c => c.licenca === 'ativa'), testes = fora.filter(emTeste);
  const L = ass?.lista || [], pagam = L.filter(a => a.status === 'ativa' && !a.cancelado_em), hoje = ass?.hoje;
  const n = (ok, v) => ok ? v : '–';
  const kpi = (t, r, v, d) => `<button class="kpi" data-ir="${t}"><span>${r}</span><b>${v}</b><small>${d}</small></button>`;

  const faz = [], add = (cor, t, d, tela, f) => faz.push([cor, t, d, tela, f]);
  const atraso = L.filter(a => atrasada(a, hoje));
  if (cha?.length) add('bad', vezes(cha.length, 'chamado aberto', 'chamados abertos'), 'Pedidos que o suporte passou para a equipe.', 'suporte');
  if (atraso.length) add('bad', vezes(atraso.length, 'mensalidade atrasada', 'mensalidades atrasadas'), 'Avise o cliente: sem o aviso o sistema não suspende.', 'assinaturas', 'atraso');
  const erro = L.filter(a => a.erro || (a.faturas || []).some(f => f.pago_em_dobro));
  if (erro.length) add('bad', vezes(erro.length, 'assinatura com problema', 'assinaturas com problema'), 'Conta que não abriu ou pagamento em dobro.', 'assinaturas', 'erro');
  const falar = (crm || []).filter(paraHoje);
  if (falar.length) add('new', vezes(falar.length, 'contato para fazer hoje', 'contatos para fazer hoje'), falar.slice(0, 3).map(n => n.nome).join(', ') + (falar.length > 3 ? ' e outros' : '') + '.', 'crm', 'hoje');
  const parou = (tes || []).filter(t => emTeste(t) && t.trilha?.parado);
  if (parou.length) add('', vezes(parou.length, 'teste parado', 'testes parados'), parou.slice(0, 3).map(t => t.nome || t.email).join(', ') + (parou.length > 3 ? ' e outros' : '') + ': vale oferecer ajuda.', 'testes', 'parou');
  const acaba = testes.filter(c => faltam(c.teste_ate) <= 3);
  if (acaba.length) add('', vezes(acaba.length, 'teste terminando', 'testes terminando'), acaba.slice(0, 3).map(c => c.nome).join(', ') + (acaba.length > 3 ? ' e outros' : '') + ': acaba em até 3 dias.', 'clientes', 'teste');
  const fim = fora.filter(venceu); if (fim.length) add('', vezes(fim.length, 'teste terminou sem assinatura', 'testes terminaram sem assinatura'), 'Vale uma conversa antes de o cliente desistir.', 'clientes', 'fim');
  const esp = (ctr || []).filter(c => !c.aceite_em && !c.cancelado_em);
  if (esp.length) add('new', vezes(esp.length, 'contrato esperando o cliente', 'contratos esperando o cliente'), esp.slice(0, 3).map(c => c.cliente_nome).join(', ') + (esp.length > 3 ? ' e outros' : '') + '.', 'contratos', 'abertos');
  if (ass && !ass.config.aberta) add(ass.config.pronta ? 'new' : '', 'A venda pelo site está fechada', ass.config.pronta ? 'A conta já está cadastrada. Falta abrir a venda.' : 'Falta cadastrar a conta do Mercado Pago ou os dados da INOV 360.', ass.config.pronta ? 'assinaturas' : 'config');

  C.contar('suporte', cha?.length || 0); C.contar('assinaturas', atraso.length + erro.filter(a => !atraso.includes(a)).length); C.contar('contratos', esp.length); C.contar('testes', parou.length); C.contar('crm', falar.length);
  const linha = (r, v) => `<div><span>${r}</span><b>${v}</b></div>`;
  el.innerHTML = C.cab('Início', 'As vendas do PagNow e o que está esperando você.')
    + (falhou.length ? `<div class="card" role="alert" style="margin-bottom:16px"><b>Não deu para carregar: ${falhou.join(', ')}.</b><p class="mu sm">O resto da tela está certo. Atualize a página para tentar de novo.</p></div>` : '')
    + `<div class="grid4">${kpi('clientes', 'Clientes ativos', n(cl, ativos.length), 'Sem contar a rede própria')}${kpi('testes', 'Em teste grátis', n(cl, testes.length), 'Com o teste valendo hoje')}${kpi('assinaturas', 'Mensalidades', n(ass, reais(pagam.reduce((s, a) => s + a.total, 0))), n(ass, vezes(pagam.length, 'assinatura ativa', 'assinaturas ativas')))}${kpi('clientes', 'Caixas dos clientes', n(cl, fora.reduce((s, c) => s + c.caixas, 0)), 'Em uso nos últimos 7 dias')}</div>
    <div class="g2c"><section class="card"><div class="cab"><h2>Esperando você</h2></div>${faz.length ? `<div class="faz">${faz.map(([cor, t, d], i) => `<button data-faz="${i}"><i class="${cor}"></i><span><b>${esc(t)}</b><small>${esc(d)}</small></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`).join('')}</div>` : `<p class="vazio">${falhou.length ? 'Nada no que foi carregado.' : 'Nada pendente agora.'}</p>`}</section>
    <section class="card"><div class="cab"><h2>Últimos 30 dias</h2></div><div class="mes">${linha('Testes grátis começados', n(tes, (tes || []).filter(t => novo(t.criado_em)).length))}${linha('Contratos enviados', n(ctr, (ctr || []).filter(c => novo(c.criado_em)).length))}${linha('Contratos assinados', n(ctr, (ctr || []).filter(c => novo(c.aceite_em)).length))}${linha('Assinaturas pelo site', n(ass, L.filter(a => novo(a.criado_em) && ['ativa', 'suspensa', 'encerrada'].includes(a.status)).length))}</div></section></div>`;
  el.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => C.ir(b.dataset.ir); });
  el.querySelectorAll('[data-faz]').forEach(b => { b.onclick = () => { const [, , , tela, f] = faz[+b.dataset.faz]; if (f) tela === 'crm' ? filtrarCrm(f) : C.filtrar(tela, f); C.ir(tela); }; });
}
