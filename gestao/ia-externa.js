// Inteligência › IA externa: conecta o ChatGPT (OpenAI) ou o Claude (Anthropic) da própria empresa e usa essa conta
// para perguntas e tarefas de cadastro. A Inteligência do sistema continua igual; a IA só lê os números que ela já
// calculou. A chave vai direto para o cofre do banco (rpc ia_conexao_salvar) e nunca volta para o Painel.
// Tarefas (NCM, categorias, fotos) chegam como PROPOSTA: o Painel mostra antes e depois, o dono ou gerente marca o que
// aceita e só então grava (rpc ia_aplicar_cadastro / ia_aplicar_fotos). Tudo fica no Histórico com Desfazer.
const SB_URL = 'https://gdnvjpmpfgautrmtkjmx.supabase.co';
const PROV = {
  openai: { nome: 'ChatGPT', emp: 'OpenAI', cor: '#10a37f', letra: 'G', pre: 'sk-', site: 'https://platform.openai.com/api-keys', passos: 'Entre em platform.openai.com, abra API keys, clique em "Create new secret key" e copie. Coloque crédito em Billing.' },
  anthropic: { nome: 'Claude', emp: 'Anthropic', cor: '#d97757', letra: 'C', pre: 'sk-ant-', site: 'https://console.anthropic.com/settings/keys', passos: 'Entre em console.anthropic.com, abra API keys, clique em "Create key" e copie. Coloque crédito em Billing.' },
};
const TAREFAS = [
  ['ncm', 'Preencher NCM que falta', 'Pelas notas de compra e, se não houver, pela descrição'],
  ['categoria', 'Organizar categorias', 'Coloca cada produto sem categoria na categoria certa'],
  ['fotos', 'Colocar fotos nos produtos', 'Envie fotos e a IA reconhece de qual produto é cada uma'],
  ['novo', 'Cadastrar produto pela foto', 'Foto da embalagem vira cadastro: nome, código, NCM e categoria'],
  ['nota', 'Conferir nota de compra', 'Casa os itens com o cadastro e aponta custo que subiu e embalagem trocada'],
  ['revisao', 'Revisão fiscal', 'Confere o NCM e o CEST do cadastro e monta a lista para o contador'],
  ['prateleira', 'Loja nova pela foto', 'Fotos das prateleiras viram a lista de produtos e um portfólio novo'],
];
// análises prontas: a mesma IA, com um pedido feito sob medida para cada assunto
const ANALISES = [
  ['resumo', 'Resumo do dia', 'Para ler ou ouvir: vendas, faltas, compras e o que fazer hoje', 'Faça o resumo do dia para o dono. Na ordem: quanto vendeu ontem e quanto vendeu hoje até agora contra a meta (por loja, curto); o que está em falta ou vai faltar antes do abastecimento; o que comprar; caixas parados e lojas vendendo sem internet; contas vencendo; qualquer coisa fora do normal. Termine com as 3 ações mais importantes de hoje, numeradas. Escreva para ser ouvido em voz alta: frases curtas.', false],
  ['furto', 'Alerta de furto e erro', 'Cruza compras não finalizadas, itens tirados, pagamentos negados e estoque', 'Procure sinais de furto ou de erro de operação nos dados, principalmente em ocorrencias_7d e ocorrencias por loja: horários e dias que concentram compras não finalizadas, itens tirados do carrinho ou pagamentos negados; lojas com taxa de cancelamento acima das outras; produtos que pararam de vender tendo saldo (podem ter sumido da prateleira). Para cada sinal, diga a loja, o dia e o horário para conferir no vídeo (Vendas › Conferir com vídeo) e o grau de suspeita (baixo, médio, alto). Nunca acuse pessoas; fale em "conferir". Se não houver nada fora do normal, diga isso claramente. Termine com um gráfico das ocorrências por loja se ajudar.', true],
  ['comparar', 'Comparar lojas', 'Por que uma loja vende mais que a outra e o que copiar', 'Compare as lojas entre si: venda média por dia, tendência das últimas semanas, margem, faltas, dinheiro parado e ocorrências. Explique em linguagem simples por que as melhores vendem mais e o que cada uma das outras pode copiar (mix, abastecimento, preço, produtos que faltam). Termine com um gráfico da venda média por dia de cada loja.', false],
  ['preco', 'Preço e promoção', 'Preço pela margem, produtos abaixo do custo e promoção para os parados', 'Revise os preços: produtos abaixo do custo ou com margem bem abaixo da margem alvo (diga o preço atual, o custo e o preço sugerido para bater a margem alvo, terminando em ,90 ou ,99); produtos com margem muito alta que vendem pouco; e monte promoções para os produtos parados (leve 2 pague menos, desconto de X%, combo com um produto que vende muito), dizendo quanto dinheiro parado cada uma libera. Não mude nada: é só a sugestão para o dono aplicar em Produtos.', false, null, ['copiar']],
  ['vencer', 'Vencimento com promoção', 'O que vence logo e a promoção para vender antes', 'Olhe vencimentos_45d (produto, loja, validade, quantidade). Liste o que vence primeiro e sugira, para cada um, uma promoção para vender antes de vencer (preço sugerido e texto curto para colocar no app ou na loja). Se vencimentos_45d estiver vazio, diga que a loja ainda não registra validade na entrada e explique em 2 frases como começar (na entrada da nota ou no app do abastecedor); use os produtos parados como os de maior risco.', false, 'vencimentos', ['copiar']],
  ['demanda', 'Previsão de demanda', 'Feriado, fim de semana e começo de mês: quanto vai vender', 'Faça a previsão de vendas dos próximos 14 dias por loja usando vendas_por_dia (padrão de cada dia da semana) e o calendario_14d (feriados, fins de semana, dias de pagamento). Diga em que dias a venda deve subir ou cair e quanto, e quais produtos reforçar no abastecimento e na compra antes desses dias (por produto, com quantidade). Termine com um gráfico da venda prevista por dia somando as lojas.', false, 'calendario'],
  ['pedido', 'Pedido ao fornecedor', 'Mensagem pronta por fornecedor, na embalagem certa e sem preço', 'Monte os pedidos de compra a partir de pedido_de_compra, separados por fornecedor. Para cada fornecedor escreva uma mensagem curta e educada de WhatsApp, pronta para copiar, com os produtos na embalagem de compra (caixas/fardos) e a quantidade. NÃO coloque preço nem valor nas mensagens. Produto sem fornecedor vai num grupo "Comprar no atacado". Separe cada mensagem com uma linha em branco e comece cada uma com o nome do fornecedor.', false, null, ['copiar', 'whats']],
  ['mes', 'Relatório do mês', 'Para o(a) dono(a) ou o(a) síndico(a): vendas, lucro, destaques e o que melhorar', 'Escreva o relatório do mês para o dono (e que pode ser mostrado a um síndico): vendas do mês por loja e total, comparação com o mês anterior quando houver dados, lucro bruto e margem, produtos campeões e os que menos venderam, faltas e perdas, ocorrências de segurança e os 3 pontos para melhorar no próximo mês. Linguagem simples e positiva, parágrafos curtos. Termine com um gráfico das vendas do mês por loja.', false, null, ['copiar', 'imprimir']],
  ['abastecedor', 'Roteiro do abastecedor', 'Mensagem para quem abastece: o que levar a cada loja hoje', 'Monte a mensagem de hoje para o abastecedor, para mandar no WhatsApp: para cada loja (na ordem que fizer sentido), os produtos que deve levar do CD com a quantidade de cada um (use a sugestão de levar), começando pelos que estão em falta e pelos "não pode faltar", e um lembrete para conferir validade e organizar a frente da prateleira. Linguagem simples e direta, sem preço.', false, null, ['copiar', 'whats']],
  ['planograma', 'Planograma da loja', 'Onde cada produto fica na prateleira para vender mais', 'Sugira o planograma de cada loja: quais produtos ficam na altura dos olhos (os que mais vendem e dão mais lucro), quais vão perto do caixa (compra por impulso), o que agrupar junto (combinações que vendem juntas), o que pode ir para cima ou para baixo e o que tirar para abrir espaço (parados). Seja prático: por loja, no máximo 8 tópicos, citando produtos pelo nome.', false, null, ['copiar']],
  ['alerta', 'Alerta no WhatsApp', 'A mensagem do que é urgente agora, pronta para mandar', 'Escreva UM alerta curto para mandar agora no WhatsApp do dono ou do gerente com só o que é urgente hoje: caixas parados, lojas sem internet, ocorrências fora do normal, produtos "não pode faltar" em falta, contas vencendo hoje. No máximo 6 linhas, cada uma começando com a loja. Se não houver nada urgente, escreva "Tudo certo nas lojas agora" e uma linha com a venda de hoje. Sem gráfico.', false, null, ['copiar', 'whats']],
];
const SUG = ['Quais lojas tiveram mais vendas canceladas esta semana e o que isso pode indicar?', 'Compare as lojas: qual vende mais por dia e por quê?', 'Quais produtos dão mais lucro e quais estão abaixo do custo?', 'O que eu preciso comprar esta semana para não faltar nada?'];
const H = { aba: null, chat: [], prop: null, ocupado: false };

const estilo = () => {
  if (document.getElementById('iaeCss')) return;
  const s = document.createElement('style'); s.id = 'iaeCss';
  s.textContent = `
.iae-back{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--mu);font-weight:600;margin-bottom:6px}.iae-back:hover{color:var(--ink)}
.iae-st{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.iae-dot{width:9px;height:9px;border-radius:50%;background:var(--mu3);flex:none}.iae-dot.ok{background:var(--ok);box-shadow:0 0 0 4px rgba(34,197,94,.15)}
.iae-prov{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.iae-pv{text-align:left;display:grid;gap:8px;padding:16px;border-radius:14px;border:1px solid var(--line);background:var(--p2);cursor:pointer}
.iae-pv:hover{border-color:var(--hl)}.iae-pv.on{border-color:var(--y);box-shadow:inset 0 0 0 1px var(--y)}.iae-pv:disabled{cursor:default}
.iae-pv .r{display:flex;align-items:center;gap:12px}.iae-pv b{font-size:16px}.iae-pv small{color:var(--mu);font-size:12.5px;line-height:1.4}
.iae-mk{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;font:800 16px Manrope,Inter,sans-serif;color:#fff;flex:none}
.iae-in{width:100%;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid var(--line);background:var(--p2);color:var(--ink);font-size:15px}
.iae-meter{height:8px;border-radius:99px;background:var(--p3);overflow:hidden;margin-top:10px}.iae-meter span{display:block;height:100%;background:var(--y);border-radius:99px}
.iae-sw{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
.iae-sw b{font-size:14px}.iae-sw small{display:block;color:var(--mu);font-size:12.5px}
.iae-sw input{width:42px;height:24px;accent-color:var(--y)}
.iae-2{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;align-items:start}
.iae-tk{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.iae-t{display:grid;gap:4px;text-align:left;padding:14px 16px;border-radius:14px;border:1px solid var(--line);background:var(--p1);cursor:pointer}
.iae-t:hover{border-color:var(--y)}.iae-t b{font-size:14px}.iae-t small{color:var(--mu);font-size:12.5px;line-height:1.4}.iae-t:disabled{opacity:.5;cursor:wait}
.iae-ask{display:flex;gap:8px;align-items:center;background:var(--p1);border:1px solid var(--line);border-radius:14px;padding:6px 6px 6px 14px}
.iae-ask input{flex:1;min-width:0;border:0;background:transparent;color:var(--ink);font-size:15px;min-height:40px;outline:0}
.iae-chips{display:flex;gap:8px;flex-wrap:wrap}.iae-chips button{font-size:12.5px;padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:var(--p2);color:var(--mu)}.iae-chips button:hover{color:var(--ink);border-color:var(--hl)}
.iae-chat{display:grid;gap:12px}
.iae-m{max-width:min(760px,92%);padding:12px 15px;border-radius:14px;font-size:14.5px;line-height:1.55}
.iae-me{justify-self:end;background:var(--p3)}
.iae-ai{background:var(--p1);border:1px solid var(--line)}.iae-ai p{margin:0 0 6px}.iae-ai ul{margin:4px 0 0;padding-left:18px;display:grid;gap:4px}
.iae-who{font-size:11.5px;color:var(--mu);font-weight:700;margin-bottom:4px}
.iae-err{border-color:rgba(239,68,68,.4);color:var(--badt)}
.iae-bars{display:grid;gap:6px;margin-top:10px}.iae-bars h4{font-size:13px;margin:0 0 2px}
.iae-bar{display:grid;grid-template-columns:minmax(0,9em) minmax(0,1fr) auto;gap:10px;align-items:center;font-size:12.5px}
.iae-bar i{display:block;height:10px;border-radius:5px;background:var(--y)}.iae-bar span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mu)}.iae-bar b{font-variant-numeric:tabular-nums;white-space:nowrap}
.iae-prop{border:1px solid rgba(255,214,10,.45);border-radius:14px;overflow:hidden;background:var(--p1)}
.iae-prop .hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 16px;background:rgba(255,214,10,.07);border-bottom:1px solid var(--line)}
.iae-prop .ft{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:12px 16px}
.iae-prop td,.iae-prop th{vertical-align:top}.iae-prop input[type=checkbox]{width:18px;height:18px;accent-color:var(--y)}
.iae-old{color:var(--mu);text-decoration:line-through}.iae-new{color:var(--okt);font-weight:700}
.iae-ph{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;padding:14px 16px}
.iae-pc{display:grid;gap:6px;font-size:12.5px}.iae-pc img{width:100%;aspect-ratio:1;object-fit:contain;background:#fff;border-radius:10px;border:1px solid var(--line)}
.iae-pc label{display:flex;gap:8px;align-items:flex-start}
.iae-pen{display:flex;align-items:center;gap:8px;color:var(--mu);font-size:13.5px}.iae-pen i{width:6px;height:6px;border-radius:50%;background:var(--y);animation:iaeP 1s infinite alternate}.iae-pen i:nth-child(2){animation-delay:.2s}.iae-pen i:nth-child(3){animation-delay:.4s}
@keyframes iaeP{from{opacity:.25}to{opacity:1}}
.iae-hist td{font-size:13.5px}
.iae-sec{font-size:12px;font-weight:700;color:var(--mu);margin:0 0 8px}
@media(max-width:900px){.iae-2,.iae-prov,.iae-tk{grid-template-columns:minmax(0,1fr)}.iae-nv{grid-template-columns:minmax(0,1fr)!important}.iae-nv img{max-width:200px}}
`;
  document.head.appendChild(s);
};

async function chamar(C, corpo) {
  const { data: { session } } = await C.sb.auth.getSession();
  if (!session) throw new Error('Entre no Painel de novo');
  const r = await fetch(SB_URL + '/functions/v1/pergunte', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ empresa: C.S.emp.id, ...corpo }) });
  const j = await r.json().catch(() => ({ erro: 'Resposta inválida do servidor' }));
  if (!r.ok || j.erro) throw new Error(j.erro || 'Não foi possível falar com a IA');
  return j;
}
async function lerIntel(C) {
  const { data } = await C.sb.from('empresas').select('inteligencia').eq('id', C.S.emp.id).maybeSingle();
  return data?.inteligencia || {};
}
async function salvarCfg(C, cfg) {
  const intel = await lerIntel(C);
  const r = await C.sb.from('empresas').update({ inteligencia: { ...intel, ia_cfg: { ...(intel.ia_cfg || {}), ...cfg } } }).eq('id', C.S.emp.id).select('id');
  if (r.error || !r.data?.length) throw new Error(r.error?.message || 'sem permissão');
}
const dataHora = iso => { const d = new Date(iso); return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };

// ---------------- tela ----------------
export async function telaIAExterna(C) {
  estilo();
  const { $, S } = C;
  $('#main').innerHTML = `<button class="iae-back" id="iaeVolta"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 18l-6-6 6-6"/></svg>Inteligência</button>
  <div class="head"><div><h1>Inteligência artificial externa</h1><p>Conecte o ChatGPT ou o Claude da sua empresa para perguntar qualquer coisa sobre as lojas e pedir tarefas de cadastro. A Inteligência do sistema continua funcionando igual, com ou sem IA.</p></div></div>
  <div class="fnseg" id="iaeAbas" style="margin-bottom:16px"></div><div id="iaeCorpo"><p class="vazio">Carregando…</p></div>`;
  $('#iaeVolta').onclick = () => C.ir('int');
  const intel = await lerIntel(C);
  if (S.tela !== 'iae') return;
  H.intel = intel;
  const ativo = !!intel.ia?.ativo && ['openai', 'anthropic'].includes(intel.ia.provedor);
  if (!H.aba || H.aba === 'ate') H.aba = ativo ? 'ass' : 'cfg';
  abas(C);
}

// a mesma IA aberta dentro de outro menu: 'cad' = Produtos › Organizar com IA; 'ate' = App do cliente › Atendente
export async function telaIAEm(C, foco) {
  estilo();
  const { $, S } = C, tela = S.tela;
  const [t, d] = foco === 'ate' ? ['Atendente com IA', 'Um atendente com o nome e o jeito da loja, que responde clientes sobre preços, pagamento e problemas no caixa. Teste aqui antes de ligar.'] : ['Organizar com IA', 'A IA prepara as mudanças de cadastro e você confere antes de gravar. Tudo fica no histórico com desfazer.'];
  $('#main').innerHTML = `<div class="head"><div><h1>${t}</h1><p>${d}</p></div><div class="row"><button class="btn sm" id="iaeCfgL">Conexão com a IA</button></div></div><div id="iaeCorpo"><p class="vazio">Carregando…</p></div>`;
  $('#iaeCfgL').onclick = () => { H.aba = 'cfg'; C.ir('iae'); };
  const intel = await lerIntel(C);
  if (S.tela !== tela) return;
  H.intel = intel;
  if (foco === 'ate') abaAtendente(C); else abaAssistente(C, 'cad');
}
// análise pronta da IA desenhada dentro de outra tela (Inteligência, Compras, Abastecimento, Segurança)
export async function analiseEm(C, el, chave) {
  estilo();
  const a = ANALISES.find(x => x[0] === chave); if (!a || !el) return;
  if (!H.intel) H.intel = await lerIntel(C);
  if (!H.intel.ia?.ativo || !PROV[H.intel.ia.provedor]) { el.innerHTML = '<p class="mu sm">Conecte o ChatGPT ou o Claude em Inteligência › IA externa para usar esta análise.</p>'; return; }
  if (H.ocupado) return;
  el.innerHTML = '<div class="iae-chat" id="iaeChat"></div>';
  H.chat = [];
  await perguntar(C, a[3], { rotulo: a[1], eventos: a[4], extra: a[5], acoes: a[6] });
}
export const analisesIA = () => ANALISES.map(([k, t, d]) => ({ k, t, d }));
export async function iaLigada(C) { if (!H.intel) H.intel = await lerIntel(C).catch(() => ({})); return !!H.intel?.ia?.ativo && !!PROV[H.intel.ia?.provedor]; }
function abas(C) {
  const { $ } = C;
  $('#iaeAbas').innerHTML = [['ass', 'Assistente'], ['cfg', 'Configurar'], ['hist', 'Histórico e gasto']].map(([k, t]) => `<button data-a="${k}" class="${H.aba === k ? 'on' : ''}">${t}</button>`).join('');
  $('#iaeAbas').querySelectorAll('button').forEach(b => b.onclick = () => { H.aba = b.dataset.a; abas(C); });
  ({ ass: abaAssistente, ate: abaAtendente, cfg: abaConfig, hist: abaHist })[H.aba](C);
}

// ---------------- Configurar ----------------
async function abaConfig(C) {
  const { $, esc, S, brl, toast } = C, el = $('#iaeCorpo'), dono = S.papel === 'dono';
  const ia = H.intel.ia || {}, cfg = H.intel.ia_cfg || {}, ativo = !!ia.ativo && !!PROV[ia.provedor];
  let prov = H.provSel || (PROV[ia.provedor] ? ia.provedor : 'anthropic');
  const { data: gasto } = await C.sb.rpc('ia_gasto_mes', { p_empresa: S.emp.id });
  const lim = +cfg.limite_mes || 0, g = (gasto || 0) / 100, usos = cfg.usos || {};
  const P = PROV[prov];
  el.innerHTML = `<div class="iae-2">
  <div class="card" style="display:grid;gap:16px">
    <div class="iae-st"><span class="iae-dot${ativo && ia.ok !== false ? ' ok' : ''}"></span><h2 style="font-size:18px">${ativo ? `Conectado ao ${PROV[ia.provedor].nome}` : 'Nenhuma IA conectada'}</h2>
      ${ativo ? `<span class="pill">${esc(ia.modelo || 'modelo padrão')}</span><span class="pill">chave …${esc(ia.fim || '')}</span>${ia.testado_em ? `<span class="pill ok">testado ${dataHora(ia.testado_em)}</span>` : ''}` : ''}</div>
    ${dono ? '' : '<p class="mu sm">Só o(a) dono(a) muda a conexão. Você pode usar o Assistente normalmente.</p>'}
    <div class="iae-prov">${Object.entries(PROV).map(([k, p]) => `<button type="button" class="iae-pv${k === prov ? ' on' : ''}" data-p="${k}" ${dono ? '' : 'disabled'}><span class="r"><span class="iae-mk" style="background:${p.cor}">${p.letra}</span><span><b>${p.nome}</b><br><small>${p.emp} · a chave começa com ${p.pre}</small></span></span></button>`).join('')}</div>
    ${dono ? `<label class="f">Chave da API do ${P.nome}<input class="iae-in" id="iaeChave" type="password" autocomplete="new-password" data-lpignore="true" spellcheck="false" placeholder="${ativo && ia.provedor === prov ? 'deixe em branco para manter a chave atual' : 'cole a chave aqui'}"></label>
    <p class="mu sm" style="margin-top:-8px">${esc(P.passos)} <a href="${P.site}" target="_blank" rel="noopener" style="color:var(--yt);font-weight:600">Abrir ${P.emp}</a></p>
    <label class="f">Modelo<select class="iae-in" id="iaeNivel"><option value="melhor" ${cfg.nivel !== 'rapido' ? 'selected' : ''}>Mais inteligente (recomendado)</option><option value="rapido" ${cfg.nivel === 'rapido' ? 'selected' : ''}>Mais rápido e mais barato</option></select></label>
    <div class="row" style="gap:10px;flex-wrap:wrap"><button class="btn pri" id="iaeSalvar">Testar e salvar</button>${ativo ? '<button class="btn dang" id="iaeOff">Desconectar</button>' : ''}<span class="sm" id="iaeMsg"></span></div>` : ''}
    <p class="mu sm">A chave fica guardada só no servidor, num cofre, e nunca mais aparece na tela. O uso é cobrado pela ${P.emp} direto na conta da sua empresa.</p>
  </div>
  <div style="display:grid;gap:16px">
    <div class="card"><h3 style="font-size:15px">Gasto estimado deste mês</h3>
      <p style="font:800 26px Manrope,Inter,sans-serif;margin-top:8px">${brl(gasto || 0)} <span class="mu" style="font:500 14px Inter,sans-serif">${lim ? 'de ' + brl(lim * 100) : 'sem limite'}</span></p>
      ${lim ? `<div class="iae-meter"><span style="width:${Math.min(100, Math.round(g / lim * 100))}%"></span></div>` : ''}
      ${dono ? `<label class="f" style="margin-top:14px">Limite por mês (R$)<input class="iae-in" id="iaeLim" inputmode="decimal" value="${lim ? String(lim).replace('.', ',') : ''}" placeholder="ex.: 50"></label>` : ''}
      <p class="mu sm" style="margin-top:8px">Ao chegar no limite, a IA pausa até o mês seguinte e o sistema segue normal. É uma estimativa: o valor exato fica na conta da ${P.emp}.</p></div>
    <div class="card"><h3 style="font-size:15px">Onde a IA pode atuar</h3>
      <label class="iae-sw"><span><b>Perguntas e análises</b><small>Assistente e botão IA do Pergunte</small></span><input type="checkbox" data-u="perguntas" ${usos.perguntas !== false ? 'checked' : ''} ${dono ? '' : 'disabled'}></label>
      <label class="iae-sw"><span><b>Tarefas de cadastro</b><small>NCM, categorias e fotos, sempre com confirmação</small></span><input type="checkbox" data-u="tarefas" ${usos.tarefas !== false ? 'checked' : ''} ${dono ? '' : 'disabled'}></label>
      <p class="mu sm" style="margin-top:10px">A IA nunca mexe em vendas, pagamentos, estornos ou notas fiscais emitidas, e só vê os dados da sua empresa.</p>
      ${dono ? '<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn sm" id="iaeCfgS">Salvar limite e opções</button></div>' : ''}</div>
  </div></div>`;
  if (!dono) return;
  el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { H.provSel = b.dataset.p; abaConfig(C); });
  const msg = (t, cor) => { const m = $('#iaeMsg'); m.textContent = t; m.style.color = cor || 'var(--mu)'; };
  $('#iaeSalvar').onclick = async e => {
    const ch = $('#iaeChave').value.trim(), nivel = $('#iaeNivel').value, mesmo = ativo && ia.provedor === prov;
    if (!ch && !mesmo) { msg('Cole a chave da API.', 'var(--badt)'); return; }
    if (ch && !ch.startsWith(P.pre)) { msg(`Esta chave não parece do ${P.nome}: ela começa com ${P.pre}`, 'var(--badt)'); return; }
    e.target.disabled = true; msg('Testando a conexão…');
    try {
      await salvarCfg(C, { nivel });
      if (ch) { const { error } = await C.sb.rpc('ia_conexao_salvar', { p_empresa: S.emp.id, p_provedor: prov, p_modelo: '', p_chave: ch }); if (error) throw new Error(error.message); }
      const r = await chamar(C, { acao: 'testar' });
      H.intel = await lerIntel(C); H.provSel = null;
      toast(`Conectado: ${P.nome} respondeu em ${(r.ms / 1000).toFixed(1).replace('.', ',')} s`);
      abaConfig(C);
    } catch (er) { msg(er.message, 'var(--badt)'); e.target.disabled = false; H.intel = await lerIntel(C); }
  };
  if ($('#iaeOff')) $('#iaeOff').onclick = async () => {
    if (!confirm('Desconectar a IA? A chave é apagada do cofre. A Inteligência continua funcionando normalmente.')) return;
    const { error } = await C.sb.rpc('ia_conexao_salvar', { p_empresa: S.emp.id, p_provedor: ia.provedor, p_modelo: '', p_chave: '' });
    if (error) { toast(error.message); return; }
    H.intel = await lerIntel(C); toast('IA desconectada'); abaConfig(C);
  };
  $('#iaeCfgS').onclick = async () => {
    const v = parseFloat(($('#iaeLim').value || '0').replace(/\./g, '').replace(',', '.')) || 0;
    const u = {}; el.querySelectorAll('[data-u]').forEach(i => { u[i.dataset.u] = i.checked; });
    try { await salvarCfg(C, { limite_mes: Math.max(0, Math.round(v * 100) / 100), usos: u }); H.intel = await lerIntel(C); toast('Limite e opções salvos'); abaConfig(C); } catch (er) { toast('Não foi possível salvar: ' + er.message); }
  };
}

// ---------------- Assistente ----------------
function abaAssistente(C, modo) {
  const { $, esc } = C, el = $('#iaeCorpo'), ia = H.intel.ia || {}, cad = modo === 'cad';
  if (!ia.ativo || !PROV[ia.provedor]) {
    el.innerHTML = `<div class="card" style="display:grid;gap:12px;max-width:640px"><h2 style="font-size:18px">Conecte uma IA para usar o Assistente</h2><p class="mu">Com o ChatGPT ou o Claude conectado, você pergunta qualquer coisa sobre vendas, faltas, margem e furtos, e pede tarefas como preencher NCM, organizar categorias e colocar fotos nos produtos.</p><div><button class="btn pri" id="iaeIrCfg">Conectar agora</button></div></div>`;
    $('#iaeIrCfg').onclick = () => { H.aba = 'cfg'; if (cad) C.ir('iae'); else abas(C); };
    return;
  }
  const P = PROV[ia.provedor];
  el.innerHTML = `<div style="display:grid;gap:16px">
    ${cad ? `<div><p class="iae-sec">Tarefas de cadastro</p><div class="iae-tk">${TAREFAS.map(([k, t, d]) => `<button class="iae-t" data-t="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div></div>`
    : `<div><p class="iae-sec">Análises prontas</p><div class="iae-tk">${ANALISES.map(([k, t, d]) => `<button class="iae-t" data-an="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div></div>
    <p class="mu sm">Tarefas de cadastro (NCM, categorias, fotos) ficam em <button class="lnk" id="iaeIrCad">Produtos › Organizar com IA</button>. O atendente fica em <button class="lnk" id="iaeIrAte">App do cliente › Atendente</button>.</p>`}
    <input type="file" id="iaeFotos" accept="image/jpeg,image/png,image/webp" multiple hidden>
    <input type="file" id="iaeNovo" accept="image/*" capture="environment" multiple hidden>
    <input type="file" id="iaePrat" accept="image/jpeg,image/png,image/webp" multiple hidden>
    <div class="iae-chat" id="iaeChat"></div>
    <div id="iaeProp"></div>
    ${cad ? `<form class="iae-ask" id="iaeAsk" autocomplete="off"><input id="iaeQ" placeholder="Ex.: preencha o NCM que falta, organize as categorias" enterkeyhint="send" maxlength="800"><button class="btn pri sm" type="submit">Pedir</button></form>`
    : `<div class="fnseg" style="justify-self:start">${[['lojas', 'Sobre as lojas'], ['ajuda', 'Como usar o sistema']].map(([k, t]) => `<button data-modo="${k}" class="${(H.modo || 'lojas') === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    <form class="iae-ask" id="iaeAsk" autocomplete="off"><input id="iaeQ" placeholder="${H.modo === 'ajuda' ? 'Ex.: como faço o pedido ao fornecedor pelo WhatsApp?' : `Pergunte ao ${P.nome} sobre as suas lojas`}" enterkeyhint="send" maxlength="800"><button class="btn pri sm" type="submit">Perguntar</button></form>
    <div class="iae-chips">${SUG.map(t => `<button type="button">${esc(t)}</button>`).join('')}</div>`}
  </div>`;
  pintarChat(C); pintarProp(C);
  if ($('#iaeIrCad')) $('#iaeIrCad').onclick = () => C.ir('iac');
  if ($('#iaeIrAte')) $('#iaeIrAte').onclick = () => C.ir('iat');
  $('#iaeAsk').onsubmit = ev => { ev.preventDefault(); const q = $('#iaeQ').value.trim(); if (q) { $('#iaeQ').value = ''; rotear(C, q); } };
  el.querySelectorAll('.iae-chips button').forEach(b => b.onclick = () => rotear(C, b.textContent));
  el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => tarefa(C, b.dataset.t));
  el.querySelectorAll('[data-an]').forEach(b => b.onclick = () => { const a = ANALISES.find(x => x[0] === b.dataset.an); perguntar(C, a[3], { rotulo: a[1], eventos: a[4], extra: a[5], acoes: a[6], ouvir: a[0] === 'resumo' }); });
  el.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { H.modo = b.dataset.modo; abaAssistente(C, modo); });
  $('#iaePrat').onchange = e => { const fs = [...e.target.files].slice(0, 6); e.target.value = ''; if (fs.length) tarefaPrateleira(C, fs); };
  $('#iaeNovo').onchange = e => { const fs = [...e.target.files].slice(0, 3); e.target.value = ''; if (fs.length) tarefaNovo(C, fs); };
  $('#iaeFotos').onchange = e => { const fs = [...e.target.files].slice(0, 8); e.target.value = ''; if (fs.length) tarefaFotos(C, fs); };
}
// pergunta sobre como usar o sistema ou o que ele faz: vai com o manual, sem o dono precisar trocar de modo
const sobreOSistema = q => /\b(como (eu )?(faço|fazer|uso|usar|configuro|configurar|cadastro|cadastrar|ativo|ativar|emito|emitir|corrijo|corrigir|instalo|instalar)|onde (fica|vejo|acho|encontro|clico)|como funciona|para que serve|pra que serve|tem como|dá para|da pra|dá pra|consegue|passo a passo|tutorial|manual)\b/i.test(q);
// pedidos de tarefa escritos na pergunta vão direto para a tarefa certa
function rotear(C, q) {
  const t = q.toLowerCase();
  if (/\bncm\b/.test(t) && /(preench|complet|coloc|sugir|falt|sem)/.test(t)) return tarefa(C, 'ncm');
  if (/categori/.test(t) && /(organiz|preench|coloc|sem|arrum)/.test(t)) return tarefa(C, 'categoria');
  if (/foto/.test(t) && /(coloc|subi|envi|carreg|produto)/.test(t)) return tarefa(C, 'fotos');
  if (H.modo === 'ajuda' || sobreOSistema(q)) return perguntar(C, q, { modo: 'ajuda', acoes: ['copiar'] });
  return perguntar(C, q, { acoes: ['copiar'] });
}
function pintarChat(C) {
  const el = C.$('#iaeChat'); if (!el) return;
  const { esc } = C, P = PROV[H.intel.ia?.provedor] || { nome: 'IA' };
  el.innerHTML = H.chat.map(m => m.eu ? `<div class="iae-m iae-me">${esc(m.t)}</div>`
    : m.pensando ? `<div class="iae-m iae-ai"><div class="iae-pen"><i></i><i></i><i></i>${esc(m.t || 'Pensando…')}</div></div>`
    : `<div class="iae-m iae-ai${m.erro ? ' iae-err' : ''}"><div class="iae-who">${m.erro ? 'Não deu certo' : esc(P.nome)}</div>${m.erro ? esc(m.t) : formatar(C, m.t)}${m.ouvir ? `<div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap">${'speechSynthesis' in window ? `<button class="btn sm" data-ouvir="${H.chat.indexOf(m)}">Ouvir</button>` : ''}${(m.acoes || []).includes('copiar') ? `<button class="btn sm" data-copiar="${H.chat.indexOf(m)}">Copiar</button>` : ''}${(m.acoes || []).includes('whats') ? `<a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(limpo(m.t).slice(0, 2500))}">Mandar no WhatsApp</a>` : ''}${(m.acoes || []).includes('imprimir') ? `<button class="btn sm" data-imprimir="${H.chat.indexOf(m)}">Imprimir ou salvar PDF</button>` : ''}</div>` : ''}${m.desfazer || m.abrir ? `<div class="row" style="margin-top:8px;gap:8px">${m.abrir ? `<button class="btn sm pri" data-abrir="${esc(m.abrir)}">Definir preço agora</button>` : ''}${m.desfazer ? `<button class="btn sm" data-undo="${esc(m.desfazer)}">Desfazer</button>` : ''}</div>` : ''}</div>`).join('');
  el.querySelectorAll('[data-undo]').forEach(b => b.onclick = () => desfazer(C, b.dataset.undo, b));
  el.querySelectorAll('[data-abrir]').forEach(b => b.onclick = () => C.editarProduto(b.dataset.abrir));
  el.querySelectorAll('[data-copiar]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(limpo(H.chat[+b.dataset.copiar].t)); C.toast('Texto copiado'); } catch (e) { C.toast('Não consegui copiar'); } });
  el.querySelectorAll('[data-imprimir]').forEach(b => b.onclick = () => imprimir(C, H.chat[+b.dataset.imprimir]));
  el.querySelectorAll('[data-ouvir]').forEach(b => b.onclick = () => { if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; } falar(H.chat[+b.dataset.ouvir]?.t || ''); });
}
// lê a resposta em voz alta (sem a linha do gráfico e sem marcações)
function falar(t) {
  try {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const txt = String(t).split('\n').filter(l => !/^\s*GRAFICO:/.test(l)).map(l => l.replace(/^\s*[-•]\s*/, '')).join('. ').replace(/\*\*/g, '').replace(/R\$\s?([\d.,]+)/g, '$1 reais').replace(/^[-•]\s*/gm, '');
    const u = new SpeechSynthesisUtterance(txt); u.lang = 'pt-BR'; u.rate = 1.05;
    const v = speechSynthesis.getVoices().find(x => /pt(-|_)BR/i.test(x.lang)); if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (e) { /* sem voz neste aparelho */ }
}
function formatar(C, t) {
  const { esc, brl } = C;
  let graf = null;
  const linhas = String(t || '').split('\n').filter(l => { const m = l.match(/^\s*GRAFICO:\s*(\{.*\})\s*$/); if (m) { try { graf = JSON.parse(m[1]); } catch (e) { /* ignora */ } return false; } return true; });
  let h = '', lista = false;
  for (const l of linhas) {
    const x = l.trim(); if (!x) continue;
    const neg = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    if (/^[-•]\s+/.test(x)) { if (!lista) { h += '<ul>'; lista = true; } h += `<li>${neg(x.replace(/^[-•]\s+/, ''))}</li>`; }
    else { if (lista) { h += '</ul>'; lista = false; } h += `<p>${neg(x)}</p>`; }
  }
  if (lista) h += '</ul>';
  const it = Array.isArray(graf?.itens) ? graf.itens.filter(i => Array.isArray(i) && isFinite(+i[1])).slice(0, 12) : [];
  if (it.length) {
    const max = Math.max(...it.map(i => Math.abs(+i[1]))) || 1;
    const fmt = v => Math.abs(v) >= 1000 || String(graf.titulo || '').match(/R\$|venda|lucro|valor|fatur/i) ? brl(Math.round(v * 100)) : String(Math.round(v * 10) / 10).replace('.', ',');
    h += `<div class="iae-bars">${graf.titulo ? `<h4>${esc(graf.titulo)}</h4>` : ''}${it.map(i => `<div class="iae-bar"><span title="${esc(i[0])}">${esc(i[0])}</span><i style="width:${Math.max(2, Math.round(Math.abs(+i[1]) / max * 100))}%"></i><b>${fmt(+i[1])}</b></div>`).join('')}</div>`;
  }
  return h;
}
async function perguntar(C, q, o = {}) {
  if (H.ocupado) return;
  H.ocupado = true; botoes(C, true);
  const hist = H.chat.filter(m => m.par).slice(-10).map(m => m.par);
  H.chat.push({ eu: true, t: o.rotulo || q }, { pensando: true, t: 'Lendo os números da Inteligência…' }); pintarChat(C);
  try {
    const m = await import('./inteligencia.js?v=41');
    let dados = await m.pacoteIA(C, { eventos: !!o.eventos });
    if (o.extra === 'calendario') dados.calendario_14d = calendario();
    if (o.extra === 'vencimentos') dados.vencimentos_45d = await vencimentos(C);
    if (o.modo === 'ajuda') {
      H.manual = H.manual || await fetch('./ajuda-base.md?v=15').then(r => r.text()).catch(() => '');
      dados = { manual: H.manual, dados_da_empresa: dados };
    }
    H.chat[H.chat.length - 1].t = 'Pensando…'; pintarChat(C);
    const r = await chamar(C, { acao: 'perguntar', pergunta: q, historico: hist, dados, modo: o.modo || null });
    H.chat[H.chat.length - 1] = { t: r.texto, par: { q: o.rotulo || q, r: r.texto.slice(0, 6000) }, ouvir: true, acoes: o.acoes || ['copiar'], titulo: o.rotulo || null };
    if (o.ouvir) falar(r.texto);
  } catch (e) { H.chat[H.chat.length - 1] = { erro: true, t: e.message }; }
  botoes(C, false);
  H.ocupado = false; pintarChat(C);
  C.$('#iaeChat')?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// texto sem a linha do gráfico e sem negrito, para copiar e mandar
const limpo = t => String(t || '').split('\n').filter(l => !/^\s*GRAFICO:/.test(l)).join('\n').replace(/\*\*/g, '').trim();
function imprimir(C, m) {
  const w = window.open('', '_blank'); if (!w) { C.toast('Libere as janelas pop-up para imprimir'); return; }
  const emp = C.esc(C.S.emp.nome_exibicao || C.S.emp.razao_social || '');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${C.esc(m.titulo || 'Relatório')}</title><style>body{font:15px/1.6 Inter,system-ui,sans-serif;color:#111;max-width:760px;margin:40px auto;padding:0 24px}h1{font-size:24px;margin:0 0 4px}.mu{color:#666;font-size:13px;margin-bottom:24px}ul{padding-left:20px}.iae-bars{display:grid;gap:6px;margin-top:16px}.iae-bar{display:grid;grid-template-columns:10em 1fr auto;gap:10px;align-items:center;font-size:13px}.iae-bar i{display:block;height:10px;border-radius:5px;background:#e0b400}.iae-bars h4{margin:0 0 4px}</style></head><body><h1>${C.esc(m.titulo || 'Relatório')}</h1><div class="mu">${emp} · ${new Date().toLocaleDateString('pt-BR')}</div>${formatar(C, m.t)}<script>setTimeout(()=>print(),300)<\/script></body></html>`);
  w.document.close();
}
// próximos 14 dias: dia da semana, feriado nacional e dias de pagamento (5º dia útil, 15 e 30)
function calendario() {
  const pascoa = a => { const b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4, g = Math.floor((c + 8) / 25), h = Math.floor((c - g + 1) / 3), i = (19 * b + c - e - h + 15) % 30, k = Math.floor(d / 4), l = d % 4, m = (32 + 2 * f + 2 * k - i - l) % 7, n = Math.floor((b + 11 * i + 22 * m) / 451), mes = Math.floor((i + m - 7 * n + 114) / 31), dia = ((i + m - 7 * n + 114) % 31) + 1; return new Date(Date.UTC(a, mes - 1, dia)); };
  const iso = d => d.toISOString().slice(0, 10), mais = (d, n) => new Date(d.getTime() + n * 864e5);
  const fer = {}, hoje = new Date(); hoje.setUTCHours(12, 0, 0, 0);
  for (const a of [hoje.getUTCFullYear(), hoje.getUTCFullYear() + 1]) {
    [['01-01', 'Confraternização'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'], ['09-07', 'Independência'], ['10-12', 'N. Sra. Aparecida'], ['11-02', 'Finados'], ['11-15', 'Proclamação da República'], ['11-20', 'Consciência Negra'], ['12-24', 'Véspera de Natal'], ['12-25', 'Natal'], ['12-31', 'Véspera de Ano Novo']].forEach(([md, n]) => { fer[`${a}-${md}`] = n; });
    const p = pascoa(a); fer[iso(mais(p, -48))] = 'Carnaval'; fer[iso(mais(p, -47))] = 'Carnaval'; fer[iso(mais(p, -2))] = 'Sexta-feira Santa'; fer[iso(mais(p, 60))] = 'Corpus Christi';
  }
  const DS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const quintoUtil = (a, m) => { let n = 0; for (let d = 1; d <= 10; d++) { const x = new Date(Date.UTC(a, m, d, 12)); if (x.getUTCDay() % 6 && !fer[iso(x)]) { n++; if (n === 5) return d; } } return 7; };
  return [...Array(14)].map((_, k) => { const d = mais(hoje, k), dia = d.getUTCDate(), obs = []; if (fer[iso(d)]) obs.push('feriado: ' + fer[iso(d)]); if (dia === quintoUtil(d.getUTCFullYear(), d.getUTCMonth())) obs.push('5º dia útil (salário)'); if (dia === 15 || dia === 30) obs.push('dia comum de pagamento'); return [iso(d).slice(8, 10) + '/' + iso(d).slice(5, 7), DS[d.getUTCDay()], obs.join(', ')]; });
}
async function vencimentos(C) {
  const hoje = new Date().toISOString().slice(0, 10), ate = new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10);
  const { data } = await C.sb.from('estoque_mov').select('produto_id,local_id,validade,quantidade').eq('empresa_id', C.S.emp.id).not('validade', 'is', null).gte('validade', hoje).lte('validade', ate).gt('quantidade', 0).order('validade').limit(300);
  const pn = id => (C.S.produtos || []).find(p => p.id === id)?.nome || 'produto', ln = id => (C.S.locais || []).find(l => l.id === id)?.nome || 'local';
  return (data || []).map(x => [pn(x.produto_id), ln(x.local_id), x.validade.split('-').reverse().slice(0, 2).join('/'), +x.quantidade]);
}

// ---------------- tarefas ----------------
const NOME_T = { portfolio: 'Portfólio pela foto',  ncm: 'Preencher NCM que falta', categoria: 'Organizar categorias', fotos: 'Colocar fotos nos produtos', novo: 'Cadastrar produto pela foto', nota: 'Conferir nota de compra', revisao: 'Revisão fiscal', prateleira: 'Loja nova pela foto' };
async function tarefa(C, tipo) {
  if (tipo === 'fotos') { C.$('#iaeFotos').click(); return; }
  if (tipo === 'novo') { C.$('#iaeNovo').click(); return; }
  if (tipo === 'prateleira') { C.$('#iaePrat').click(); return; }
  if (tipo === 'nota') return escolherNota(C);
  if (H.ocupado) return;
  if (tipo === 'revisao') return revisao(C, H.loteRev || 0);
  H.ocupado = true; botoes(C, true);
  H.chat.push({ eu: true, t: NOME_T[tipo] }, { pensando: true, t: tipo === 'ncm' ? 'Procurando NCM nas notas de compra e classificando o resto…' : 'Lendo as categorias e os produtos…' }); pintarChat(C);
  try {
    const r = await chamar(C, { acao: tipo });
    if (!r.itens?.length) H.chat[H.chat.length - 1] = { t: r.vazio || 'Nada a fazer.' };
    else {
      H.chat[H.chat.length - 1] = { t: `Preparei ${r.itens.length} ${r.itens.length === 1 ? 'mudança' : 'mudanças'}. Confira abaixo: nada foi gravado ainda.${r.restantes ? ' ' + r.restantes : ''}` };
      H.prop = { tipo, itens: r.itens.map(x => ({ ...x, marcado: x.certeza !== 'baixa' })) };
    }
  } catch (e) { H.chat[H.chat.length - 1] = { erro: true, t: e.message }; }
  H.ocupado = false; botoes(C, false); pintarChat(C); pintarProp(C);
}
const botoes = (C, d) => document.querySelectorAll('.iae-t').forEach(b => { b.disabled = d; });
const CERT = { alta: ['ok', 'certeza alta'], media: ['warn', 'conferir'], baixa: ['bad', 'incerto'] };

function pintarProp(C) {
  const el = C.$('#iaeProp'); if (!el) return;
  const { esc } = C, P = H.prop;
  if (!P) { el.innerHTML = ''; return; }
  if (P.tipo === 'novo') return pintarNovo(C, el);
  if (P.tipo === 'nota') return pintarNota(C, el);
  if (P.tipo === 'notas') return pintarNotas(C, el);
  if (P.tipo === 'prateleira') return pintarPrateleira(C, el);
  const n = P.itens.filter(x => x.marcado && (P.tipo !== 'fotos' || x.produto_id)).length;
  const pill = c => c ? `<span class="pill ${CERT[c][0]}">${CERT[c][1]}</span>` : '';
  let corpo;
  if (P.tipo === 'fotos') {
    corpo = `<div class="iae-ph">${P.itens.map((x, i) => `<div class="iae-pc"><img src="${x.url}" alt=""><label><input type="checkbox" data-i="${i}" ${x.marcado && x.produto_id ? 'checked' : ''} ${x.produto_id ? '' : 'disabled'}><span>${x.produto_id ? `<b>${esc(x.nome)}</b> ${pill(x.certeza)}` : '<span class="mu">Não reconheci este produto</span>'}${x.motivo ? `<br><span class="mu">${esc(x.motivo)}</span>` : ''}</span></label></div>`).join('')}</div>`;
  } else {
    const fis = P.tipo === 'ncm' || P.tipo === 'revisao';
    const cab = fis ? '<th>NCM</th><th>CEST</th><th>De onde veio</th>' : '<th>Categoria</th><th>Subcategoria</th><th></th>';
    corpo = `<div class="tblwrap"><table class="tbl"><thead><tr><th style="width:36px"><input type="checkbox" id="iaeTodos" ${P.itens.every(x => x.marcado) ? 'checked' : ''}></th><th>Produto</th>${cab}</tr></thead><tbody>${P.itens.map((x, i) => {
      const mud = (a, d) => d && d !== a ? `${a ? `<span class="iae-old">${esc(a)}</span> → ` : ''}<span class="iae-new">${esc(d)}</span>` : `<span class="mu">${esc(a || '—')}</span>`;
      const fN = v => v && /^\d{8}$/.test(v) ? v.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3') : v;
      const cols = fis ? `<td>${mud(fN(x.antes.ncm), fN(x.depois.ncm))}</td><td>${mud(x.antes.cest, x.depois.cest)}</td><td>${pill(x.certeza)} <span class="mu sm">${esc(x.fonte)}${x.motivo ? ': ' + esc(x.motivo) : ''}</span></td>`
        : `<td>${mud(x.antes.categoria, x.depois.categoria)}</td><td>${mud(x.antes.subcategoria, x.depois.subcategoria)}</td><td>${pill(x.certeza)}</td>`;
      return `<tr><td><input type="checkbox" data-i="${i}" ${x.marcado ? 'checked' : ''}></td><td>${esc(x.nome)}</td>${cols}</tr>`;
    }).join('')}</tbody></table></div>`;
  }
  el.innerHTML = `<div class="iae-prop"><div class="hd"><b>${NOME_T[P.tipo]} · ${P.itens.length} ${P.tipo === 'fotos' ? 'fotos' : 'produtos'}</b><span class="pill warn">Nada foi gravado ainda</span>${P.tipo === 'ncm' || P.tipo === 'revisao' ? '<span class="mu sm">Os marcados "conferir" e "incerto" valem uma olhada do contador.</span>' : ''}</div>${corpo}
    <div class="ft"><button class="btn pri" id="iaeOk" ${n ? '' : 'disabled'}>Gravar ${n} ${n === 1 ? 'marcado' : 'marcados'}</button><button class="btn" id="iaeNo">Cancelar</button>${P.tipo === 'revisao' ? `<button class="btn" id="iaeCsv">Baixar lista para o contador</button>${P.fim ? '' : `<button class="btn" id="iaeMais">Revisar os próximos</button>`}` : ''}<span class="mu sm">Depois de gravar, dá para desfazer.</span></div></div>`;
  if (C.$('#iaeCsv')) C.$('#iaeCsv').onclick = () => baixarCsv(P);
  if (C.$('#iaeMais')) C.$('#iaeMais').onclick = () => { H.prop = null; pintarProp(C); revisao(C, (P.lote || 0) + 1); };
  el.querySelectorAll('[data-i]').forEach(c => c.onchange = () => { P.itens[+c.dataset.i].marcado = c.checked; pintarProp(C); });
  if (C.$('#iaeTodos')) C.$('#iaeTodos').onchange = e => { P.itens.forEach(x => { x.marcado = e.target.checked; }); pintarProp(C); };
  C.$('#iaeNo').onclick = () => { H.prop = null; H.chat.push({ t: 'Cancelado. Nada foi gravado.' }); pintarProp(C); pintarChat(C); };
  C.$('#iaeOk').onclick = e => gravar(C, e.target);
}

async function gravar(C, btn) {
  const P = H.prop, { sb, S, toast } = C, emp = S.emp.id;
  btn.disabled = true; btn.textContent = 'Gravando…';
  try {
    let r;
    if (P.tipo === 'fotos') {
      const itens = [];
      for (const [i, x] of P.itens.entries()) {
        if (!x.marcado || !x.produto_id) continue;
        const path = `${emp}/${x.produto_id}/ia-${Date.now()}-${i}.jpg`;
        const up = await sb.storage.from('produtos').upload(path, x.blob, { contentType: 'image/jpeg' });
        if (up.error) throw new Error('Uma foto não subiu: ' + up.error.message);
        itens.push({ produto_id: x.produto_id, path });
      }
      r = await sb.rpc('ia_aplicar_fotos', { p_empresa: emp, p_itens: itens });
    } else {
      const fis = P.tipo === 'ncm' || P.tipo === 'revisao';
      const itens = P.itens.filter(x => x.marcado).map(x => fis ? { produto_id: x.produto_id, ncm: x.depois.ncm, cest: x.depois.cest } : { produto_id: x.produto_id, categoria_id: x.categoria_id, subcategoria_id: x.subcategoria_id });
      r = await sb.rpc('ia_aplicar_cadastro', { p_empresa: emp, p_tipo: fis ? 'ncm' : P.tipo, p_itens: itens });
    }
    if (r.error) throw new Error(r.error.message);
    const g = r.data?.gravados || 0;
    P.itens.forEach(x => x.url && URL.revokeObjectURL(x.url));
    H.prop = null;
    H.chat.push({ t: `Pronto: ${g} ${g === 1 ? 'produto atualizado' : 'produtos atualizados'} no cadastro.`, desfazer: r.data?.acao || null });
    toast('Cadastro atualizado');
  } catch (e) { toast(e.message); btn.disabled = false; btn.textContent = 'Tentar de novo'; return; }
  pintarProp(C); pintarChat(C);
}
async function desfazer(C, id, btn) {
  btn.disabled = true;
  const { data, error } = await C.sb.rpc('ia_desfazer', { p_acao: id });
  if (error) { C.toast(error.message); btn.disabled = false; return; }
  H.chat.forEach(m => { if (m.desfazer === id) { m.desfazer = null; m.abrir = null; } });
  H.chat.push({ t: `Desfeito: ${data?.desfeitos || 0} ${data?.desfeitos === 1 ? 'produto voltou' : 'produtos voltaram'} como estavam.` });
  C.toast('Mudança desfeita'); pintarChat(C);
  if (H.aba === 'hist') abaHist(C);
}

// ---------------- revisão fiscal ----------------
async function revisao(C, lote) {
  H.ocupado = true; botoes(C, true);
  H.chat.push({ eu: true, t: lote ? `Revisão fiscal: próximos produtos` : NOME_T.revisao }, { pensando: true, t: 'Conferindo NCM e CEST do cadastro…' }); pintarChat(C);
  try {
    const r = await chamar(C, { acao: 'revisao', lote });
    if (!r.itens?.length) H.chat[H.chat.length - 1] = { t: (r.vazio || 'Nada a corrigir.') + (r.fim ? '' : ' Toque em Revisão fiscal de novo para seguir.') };
    else {
      H.chat[H.chat.length - 1] = { t: `Revisei ${r.revisados} de ${r.total} produtos e achei ${r.itens.length} com NCM ou CEST para conferir. Nada foi gravado ainda.` };
      H.prop = { tipo: 'revisao', lote, fim: r.fim, itens: r.itens.map(x => ({ ...x, marcado: x.certeza === 'alta' })) };
    }
    H.loteRev = r.fim ? 0 : lote + 1;
  } catch (e) { H.chat[H.chat.length - 1] = { erro: true, t: e.message }; }
  H.ocupado = false; botoes(C, false); pintarChat(C); pintarProp(C);
}
function baixarCsv(P) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const linhas = [['Produto', 'NCM atual', 'NCM sugerido', 'CEST atual', 'CEST sugerido', 'Grupo fiscal', 'Certeza', 'Motivo'].map(q).join(';'),
    ...P.itens.map(x => [x.nome, x.antes.ncm, x.depois.ncm, x.antes.cest, x.depois.cest, x.grupo, x.certeza, x.motivo].map(q).join(';'))];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = `revisao-fiscal-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
}

// ---------------- cadastro por foto ----------------
async function tarefaNovo(C, files) {
  if (H.ocupado) return;
  H.ocupado = true; botoes(C, true);
  H.chat.push({ eu: true, t: `${NOME_T.novo} (${files.length} ${files.length === 1 ? 'foto' : 'fotos'})` }, { pensando: true, t: 'Lendo a embalagem…' }); pintarChat(C);
  try {
    const blobs = await Promise.all(files.map(reduzir));
    const fotos = await Promise.all(blobs.map(async b => ({ mime: 'image/jpeg', b64: await b64(b) })));
    const r = await chamar(C, { acao: 'produto_foto', fotos });
    H.chat[H.chat.length - 1] = { t: r.existe ? `Este produto já parece estar cadastrado como "${r.existe.nome}". Confira abaixo.` : 'Preparei o cadastro. Confira e corrija o que precisar: nada foi gravado ainda.' };
    H.prop = { tipo: 'novo', d: r.produto, cats: r.categorias || [], existe: r.existe, blob: blobs[0], url: URL.createObjectURL(blobs[0]) };
  } catch (e) { H.chat[H.chat.length - 1] = { erro: true, t: e.message }; }
  H.ocupado = false; botoes(C, false); pintarChat(C); pintarProp(C);
}
function pintarNovo(C, el) {
  const { esc } = C, P = H.prop, d = P.d, pais = P.cats.filter(c => !c.pai_id), filhos = P.cats.filter(c => c.pai_id && c.pai_id === d.categoria_id);
  const pill = CERT[d.certeza] ? `<span class="pill ${CERT[d.certeza][0]}">${CERT[d.certeza][1]}</span>` : '';
  el.innerHTML = `<div class="iae-prop"><div class="hd"><b>Cadastro novo pela foto</b>${pill}<span class="pill warn">Nada foi gravado ainda</span></div>
    <div style="display:grid;grid-template-columns:minmax(0,180px) minmax(0,1fr);gap:16px;padding:16px" class="iae-nv">
      <img src="${P.url}" alt="" style="width:100%;aspect-ratio:1;object-fit:contain;background:#fff;border-radius:12px;border:1px solid var(--line)">
      <div style="display:grid;gap:10px">
        ${P.existe ? `<div class="pill bad" style="white-space:normal">Já existe: ${esc(P.existe.nome)}</div>` : ''}
        <label class="f">Nome<input class="iae-in" id="nvNome" value="${esc(d.nome)}" maxlength="120"></label>
        <div class="grid2" style="gap:10px"><label class="f">Código de barras<input class="iae-in" id="nvEan" value="${esc(d.ean)}" inputmode="numeric" maxlength="14"></label>
          <label class="f">Unidade<select class="iae-in" id="nvUn"><option ${d.unidade !== 'KG' ? 'selected' : ''}>UN</option><option ${d.unidade === 'KG' ? 'selected' : ''}>KG</option></select></label></div>
        <div class="grid2" style="gap:10px"><label class="f">NCM<input class="iae-in" id="nvNcm" value="${esc(d.ncm)}" inputmode="numeric" maxlength="10"></label>
          <label class="f">CEST<input class="iae-in" id="nvCest" value="${esc(d.cest)}" inputmode="numeric" maxlength="9"></label></div>
        <div class="grid2" style="gap:10px"><label class="f">Categoria<select class="iae-in" id="nvCat"><option value="">Sem categoria</option>${pais.map(c => `<option value="${c.id}" ${c.id === d.categoria_id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>
          <label class="f">Subcategoria<select class="iae-in" id="nvSub"><option value="">Nenhuma</option>${filhos.map(c => `<option value="${c.id}" ${c.id === d.subcategoria_id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label></div>
        <label class="row" style="gap:8px;font-size:14px"><input type="checkbox" id="nvM18" ${d.maior18 ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--y)">Só para maiores de 18 anos</label>
        ${d.obs ? `<p class="mu sm">Conferir: ${esc(d.obs)}</p>` : ''}
      </div></div>
    <div class="ft"><button class="btn pri" id="nvOk">Criar cadastro</button>${P.existe ? '<button class="btn" id="nvAbrir">Abrir o que já existe</button>' : ''}<button class="btn" id="iaeNo">Cancelar</button><span class="mu sm">Depois você define o preço de cada loja.</span></div></div>`;
  const ler = () => { d.nome = C.$('#nvNome').value.trim(); d.ean = C.$('#nvEan').value.trim(); d.unidade = C.$('#nvUn').value; d.ncm = C.$('#nvNcm').value.trim(); d.cest = C.$('#nvCest').value.trim(); d.categoria_id = C.$('#nvCat').value || null; d.subcategoria_id = C.$('#nvSub').value || null; d.maior18 = C.$('#nvM18').checked; };
  C.$('#nvCat').onchange = () => { ler(); d.subcategoria_id = null; pintarNovo(C, el); };
  C.$('#iaeNo').onclick = () => { URL.revokeObjectURL(P.url); H.prop = null; H.chat.push({ t: 'Cancelado. Nada foi gravado.' }); pintarProp(C); pintarChat(C); };
  if (C.$('#nvAbrir')) C.$('#nvAbrir').onclick = () => C.editarProduto(P.existe.id);
  C.$('#nvOk').onclick = async e => {
    ler(); const b = e.target; b.disabled = true; b.textContent = 'Criando…';
    try {
      const { data, error } = await C.sb.rpc('ia_criar_produto', { p_empresa: C.S.emp.id, p_dados: d });
      if (error) throw new Error(error.message);
      const path = `${C.S.emp.id}/${data.produto_id}/ia-${Date.now()}.jpg`;
      const up = await C.sb.storage.from('produtos').upload(path, P.blob, { contentType: 'image/jpeg' });
      if (!up.error) await C.sb.rpc('ia_aplicar_fotos', { p_empresa: C.S.emp.id, p_itens: [{ produto_id: data.produto_id, path }] });
      URL.revokeObjectURL(P.url); H.prop = null;
      H.chat.push({ t: `Pronto: "${d.nome}" cadastrado${up.error ? ' (a foto não subiu, envie pelo cadastro)' : ' com foto'}. Falta definir o preço de cada loja.`, desfazer: data.acao, abrir: data.produto_id });
      try { await C.carregar(); } catch (er) { /* recarrega depois */ }
      C.toast('Produto cadastrado');
    } catch (er) { C.toast(er.message); b.disabled = false; b.textContent = 'Criar cadastro'; return; }
    pintarProp(C); pintarChat(C);
  };
}

// ---------------- conferir nota de compra (só leitura) ----------------
async function escolherNota(C) {
  const { data, error } = await C.sb.from('nfe_recebidas').select('id,chave,emitente_nome,emitente_cnpj,emissao,valor,xml_path').eq('empresa_id', C.S.emp.id).eq('status', 'xml').order('emissao', { ascending: false }).limit(15);
  if (error) { C.toast(error.message); return; }
  if (!data?.length) { H.chat.push({ eu: true, t: NOME_T.nota }, { t: 'Não achei notas de compra com XML baixado. Use "Atualizar notas" em Entrada de notas e tente de novo.' }); pintarChat(C); return; }
  H.prop = { tipo: 'notas', lista: data }; pintarProp(C);
  C.$('#iaeProp')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function pintarNotas(C, el) {
  const { esc, brl } = C, P = H.prop;
  el.innerHTML = `<div class="iae-prop"><div class="hd"><b>Qual nota conferir?</b><span class="mu sm">As 15 mais recentes com XML</span></div>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Emissão</th><th>Fornecedor</th><th style="text-align:right">Valor</th><th></th></tr></thead><tbody>${P.lista.map((n, i) => `<tr><td style="white-space:nowrap">${n.emissao ? new Date(n.emissao).toLocaleDateString('pt-BR') : '—'}</td><td>${esc(n.emitente_nome || n.emitente_cnpj)}</td><td style="text-align:right;white-space:nowrap">${brl(n.valor)}</td><td style="text-align:right"><button class="btn sm" data-n="${i}">Conferir</button></td></tr>`).join('')}</tbody></table></div>
    <div class="ft"><button class="btn" id="iaeNo">Fechar</button></div></div>`;
  C.$('#iaeNo').onclick = () => { H.prop = null; pintarProp(C); };
  el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => conferirNota(C, P.lista[+b.dataset.n]));
}
async function conferirNota(C, n) {
  if (H.ocupado) return;
  H.ocupado = true; botoes(C, true); H.prop = null; pintarProp(C);
  H.chat.push({ eu: true, t: `${NOME_T.nota}: ${n.emitente_nome || n.emitente_cnpj}` }, { pensando: true, t: 'Lendo a nota e casando com o cadastro…' }); pintarChat(C);
  try {
    const { data: f, error } = await C.sb.storage.from('notas').download(n.xml_path || `${C.S.emp.id}/${n.chave}.xml`);
    if (error) throw new Error('Não achei o XML desta nota');
    const nf = C.lerNFe(await f.text());
    const r = await chamar(C, { acao: 'nota', nota: { forn: nf.fornCnpj, fornNome: nf.fornNome, itens: nf.itens.map(x => ({ n: x.nItem, codigo: x.codigo, ean: x.ean || x.eanUn, desc: x.desc, uCom: x.uCom, qCom: x.qCom, fator: x.fator, custoUn: x.custoUn })) } });
    const it = r.itens || [], novos = it.filter(x => !x.produto_id).length, altas = it.filter(x => x.alta > 0.05).length, emb = it.filter(x => x.embalagem).length;
    H.chat[H.chat.length - 1] = { t: `Nota de ${nf.fornNome}, ${it.length} itens: ${it.length - novos} casados com o cadastro${novos ? `, ${novos} sem cadastro` : ''}${altas ? `, ${altas} com custo mais alto` : ''}${emb ? `, ${emb} com embalagem diferente` : ''}. Nada foi gravado: para dar entrada, use Lançar esta nota.` };
    H.prop = { tipo: 'nota', nf: { forn: nf.fornNome, numero: nf.numero }, itens: it };
  } catch (e) { H.chat[H.chat.length - 1] = { erro: true, t: e.message }; }
  H.ocupado = false; botoes(C, false); pintarChat(C); pintarProp(C);
}
function pintarNota(C, el) {
  const { esc, brl } = C, P = H.prop;
  const ord = [...P.itens].sort((a, b) => (!a.produto_id) - (!b.produto_id) || (b.alta || 0) - (a.alta || 0));
  const pct = v => (v > 0 ? '+' : '') + Math.round(v * 100) + '%';
  el.innerHTML = `<div class="iae-prop"><div class="hd"><b>Nota ${esc(P.nf.numero)} · ${esc(P.nf.forn)}</b><span class="pill">só conferência</span></div>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Item da nota</th><th>No cadastro</th><th style="text-align:right">Custo un.</th><th>Atenção</th></tr></thead><tbody>${ord.map(x => `<tr>
      <td>${esc(x.desc)}<br><span class="mu sm">${esc(x.uCom || '')}${x.fator > 1 ? ' · ' + x.fator + ' un' : ''}</span></td>
      <td>${x.produto_id ? `${esc(x.nome)}<br><span class="mu sm">por ${esc(x.como)}</span>` : '<span class="pill warn">sem cadastro</span>'}</td>
      <td style="text-align:right;white-space:nowrap">${x.custo_antes && x.custo_nota && x.custo_antes !== x.custo_nota ? `<span class="iae-old">${brl(x.custo_antes)}</span> ` : ''}${x.custo_nota ? brl(x.custo_nota) : '—'}</td>
      <td>${x.alta > 0.05 ? `<span class="pill ${x.alta > 0.15 ? 'bad' : 'warn'}">custo ${pct(x.alta)}</span> ` : x.alta < -0.05 ? `<span class="pill ok">custo ${pct(x.alta)}</span> ` : ''}${x.embalagem ? `<span class="pill new" style="white-space:normal">embalagem: ${esc(x.embalagem)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <div class="ft"><button class="btn pri" id="ntIr">Lançar esta nota</button><button class="btn" id="iaeNo">Fechar</button><span class="mu sm">A entrada continua em Mercadoria › Entrada de notas.</span></div></div>`;
  C.$('#iaeNo').onclick = () => { H.prop = null; pintarProp(C); };
  C.$('#ntIr').onclick = () => C.ir('nf');
}

// ---------------- loja nova pela foto da prateleira ----------------
async function tarefaPrateleira(C, files) {
  if (H.ocupado) return;
  H.ocupado = true; botoes(C, true);
  H.chat.push({ eu: true, t: `${NOME_T.prateleira} (${files.length} ${files.length === 1 ? 'foto' : 'fotos'})` }, { pensando: true, t: 'Olhando as prateleiras…' }); pintarChat(C);
  try {
    const blobs = await Promise.all(files.map(reduzir));
    const fotos = await Promise.all(blobs.map(async b => ({ mime: 'image/jpeg', b64: await b64(b) })));
    const r = await chamar(C, { acao: 'prateleira', fotos });
    const it = r.itens || [], tem = it.filter(x => x.produto_id).length;
    H.chat[H.chat.length - 1] = { t: `Vi ${it.length} produtos diferentes: ${tem} já estão no cadastro e ${it.length - tem} não. Dá para montar um portfólio novo com os que já existem (nenhuma loja passa a usar até você escolher).` };
    H.prop = { tipo: 'prateleira', itens: it.map(x => ({ ...x, marcado: !!x.produto_id })), nome: 'Loja nova ' + new Date().toLocaleDateString('pt-BR') };
  } catch (e) { H.chat[H.chat.length - 1] = { erro: true, t: e.message }; }
  H.ocupado = false; botoes(C, false); pintarChat(C); pintarProp(C);
}
function pintarPrateleira(C, el) {
  const { esc } = C, P = H.prop, n = P.itens.filter(x => x.marcado && x.produto_id).length;
  el.innerHTML = `<div class="iae-prop"><div class="hd"><b>Produtos vistos nas prateleiras · ${P.itens.length}</b><span class="pill warn">Nada foi gravado ainda</span></div>
    <div class="tblwrap"><table class="tbl"><thead><tr><th style="width:36px"></th><th>Visto na foto</th><th>No cadastro</th><th style="text-align:right">Frentes</th></tr></thead><tbody>${P.itens.map((x, i) => `<tr><td><input type="checkbox" data-i="${i}" ${x.marcado ? 'checked' : ''} ${x.produto_id ? '' : 'disabled'}></td><td>${esc(x.nome)}</td><td>${x.produto_id ? esc(x.cadastro) : '<span class="pill warn">não cadastrado</span>'}</td><td style="text-align:right">${x.frentes}</td></tr>`).join('')}</tbody></table></div>
    <div class="ft"><label class="f" style="min-width:220px">Nome do portfólio<input class="iae-in" id="ptNome" value="${esc(P.nome)}" maxlength="60"></label><button class="btn pri" id="ptOk" ${n ? '' : 'disabled'}>Criar portfólio com ${n}</button><button class="btn" id="ptCsv">Baixar lista</button><button class="btn" id="iaeNo">Cancelar</button>
    <span class="mu sm">Os não cadastrados você cadastra com "Cadastrar produto pela foto".</span></div></div>`;
  el.querySelectorAll('[data-i]').forEach(c => c.onchange = () => { P.itens[+c.dataset.i].marcado = c.checked; P.nome = C.$('#ptNome').value; pintarPrateleira(C, el); });
  C.$('#iaeNo').onclick = () => { H.prop = null; H.chat.push({ t: 'Cancelado. Nada foi gravado.' }); pintarProp(C); pintarChat(C); };
  C.$('#ptCsv').onclick = () => {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + [['Visto na foto', 'No cadastro', 'Frentes'].map(q).join(';'), ...P.itens.map(x => [x.nome, x.cadastro || 'não cadastrado', x.frentes].map(q).join(';'))].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'produtos-da-prateleira.csv'; document.body.appendChild(a); a.click(); a.remove();
  };
  C.$('#ptOk').onclick = async e => {
    const b = e.target; b.disabled = true; b.textContent = 'Criando…';
    const { data, error } = await C.sb.rpc('ia_criar_portfolio', { p_empresa: C.S.emp.id, p_nome: C.$('#ptNome').value, p_produtos: P.itens.filter(x => x.marcado && x.produto_id).map(x => x.produto_id) });
    if (error) { C.toast(/function|não existe|does not exist/i.test(error.message) ? 'Esta função ainda está sendo ligada no servidor. Tente mais tarde.' : error.message); b.disabled = false; b.textContent = 'Tentar de novo'; return; }
    H.prop = null;
    H.chat.push({ t: `Portfólio criado com ${data.itens} produtos. Para usar, escolha ele na loja em Cadastros › Portfólios.`, desfazer: data.acao });
    try { await C.carregar(); } catch (er) { /* depois */ }
    C.toast('Portfólio criado'); pintarProp(C); pintarChat(C);
  };
}

// ---------------- Atendente por assinatura ----------------
const MODELOS_AT = [['cliente', 'Atendimento ao cliente da loja'], ['suporte', 'Suporte do sistema (para donos(as))'], ['vendas', 'Vendas do sistema']];
function abaAtendente(C) {
  const { $, esc, S } = C, el = $('#iaeCorpo'), ia = H.intel.ia || {}, dono = S.papel === 'dono';
  if (!ia.ativo || !PROV[ia.provedor]) { el.innerHTML = `<div class="card" style="max-width:640px"><h2 style="font-size:18px">Conecte uma IA primeiro</h2><p class="mu" style="margin-top:6px">O atendente de teste usa a mesma conexão do ChatGPT ou do Claude. A atendente do WhatsApp (abaixo) usa a IA do INOV Chat e funciona sem ela.</p></div><div id="atWhats" style="margin-top:16px"></div>`; cardWhats(C); return; }
  const at = { nome: 'Bia', tom: 'próximo, simpático e direto', modelo: 'cliente', regras: '', ...(H.intel.ia_atendente || {}) };
  const lojas = (S.locais || []).filter(l => l.tipo === 'loja' && l.ativo);
  H.atChat = H.atChat || [];
  el.innerHTML = `<div class="iae-2">
    <div class="card" style="display:grid;gap:14px">
      <div class="iae-st"><h2 style="font-size:18px">Atendente da loja</h2><span class="pill warn">em teste</span></div>
      <p class="mu sm">Um atendente com o nome e o jeito da sua loja, que responde clientes sobre preços, produtos, pagamento, caixa fora do ar e reclamações. Ele só informa: estorno e qualquer mudança ficam com a equipe. Teste aqui antes de ligar.</p>
      <div class="grid2" style="gap:10px"><label class="f">Nome<input class="iae-in" id="atNome" value="${esc(at.nome)}" maxlength="30" ${dono ? '' : 'disabled'}></label>
        <label class="f">Modelo<select class="iae-in" id="atMod" ${dono ? '' : 'disabled'}>${MODELOS_AT.map(([k, t]) => `<option value="${k}" ${at.modelo === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <label class="f">Jeito de falar<input class="iae-in" id="atTom" value="${esc(at.tom)}" maxlength="80" ${dono ? '' : 'disabled'}></label>
      <label class="f">Regras da sua loja (opcional)<textarea class="iae-in" id="atRegras" rows="4" maxlength="1200" style="padding:10px 12px;min-height:96px" placeholder="Ex.: horário de reposição, como pedir um produto, contato da equipe" ${dono ? '' : 'disabled'}>${esc(at.regras)}</textarea></label>
      <div class="uses"><div class="iae-sw"><span><b>App do cliente</b><small>Botão "Ajuda" na tela da loja. Liga na próxima etapa, depois dos testes.</small></span><span class="pill">em breve</span></div>
        <div class="iae-sw"><span><b>WhatsApp</b><small>Pelo INOV Chat: consulta produtos e cobra por Pix. Configure no quadro abaixo.</small></span><span class="pill ok">disponível</span></div></div>
      ${dono ? '<div class="row" style="justify-content:flex-end"><button class="btn pri" id="atSalvar">Salvar atendente</button></div>' : ''}
    </div>
    <div class="card" style="display:grid;gap:12px;align-content:start">
      <div class="iae-st"><h3 style="font-size:15px">Teste como se fosse um cliente</h3><span class="sp"></span>${lojas.length > 1 ? `<select class="iae-in" id="atLoja" style="width:auto;min-height:36px">${lojas.map(l => `<option value="${l.id}" ${H.atLoja === l.id ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select>` : ''}</div>
      <div class="iae-chat" id="atChat">${H.atChat.map(m => m.eu ? `<div class="iae-m iae-me">${esc(m.t)}</div>` : m.pensando ? `<div class="iae-m iae-ai"><div class="iae-pen"><i></i><i></i><i></i>digitando…</div></div>` : `<div class="iae-m iae-ai${m.erro ? ' iae-err' : ''}"><div class="iae-who">${esc(m.erro ? 'Não deu certo' : at.nome)}</div>${formatar(C, m.t)}</div>`).join('') || '<p class="mu sm">Ex.: "Paguei no Pix e a tela ficou vermelha", "Quanto custa a Coca lata?", "Comprei um iogurte vencido".</p>'}</div>
      <form class="iae-ask" id="atAsk" autocomplete="off"><input id="atQ" placeholder="Escreva como cliente" maxlength="600"><button class="btn pri sm" type="submit">Enviar</button></form>
      ${H.atChat.length ? '<button class="btn sm" id="atLimpa" style="justify-self:start">Começar de novo</button>' : ''}
    </div></div><div id="atWhats" style="margin-top:16px"></div>`;
  cardWhats(C);
  const ler = () => ({ nome: $('#atNome').value.trim() || 'Bia', tom: $('#atTom').value.trim(), modelo: $('#atMod').value, regras: $('#atRegras').value.trim() });
  if ($('#atSalvar')) $('#atSalvar').onclick = async () => {
    try { const intel = await lerIntel(C); const r = await C.sb.from('empresas').update({ inteligencia: { ...intel, ia_atendente: ler() } }).eq('id', S.emp.id).select('id'); if (r.error || !r.data?.length) throw new Error(r.error?.message || 'sem permissão'); H.intel = await lerIntel(C); C.toast('Atendente salvo'); } catch (e) { C.toast(e.message); }
  };
  if ($('#atLoja')) $('#atLoja').onchange = e => { H.atLoja = e.target.value; };
  if ($('#atLimpa')) $('#atLimpa').onclick = () => { H.atChat = []; abaAtendente(C); };
  $('#atAsk').onsubmit = async ev => {
    ev.preventDefault(); const q = $('#atQ').value.trim(); if (!q || H.ocupado) return;
    H.ocupado = true;
    const hist = H.atChat.filter(m => m.par).slice(-8).map(m => m.par), perfil = ler();
    H.atChat.push({ eu: true, t: q }, { pensando: true }); abaAtendente(C);
    try { const r = await chamar(C, { acao: 'atendente', mensagem: q, historico: hist, perfil, loja: H.atLoja || lojas[0]?.id }); H.atChat[H.atChat.length - 1] = { t: r.texto, par: { q, r: r.texto } }; }
    catch (e) { H.atChat[H.atChat.length - 1] = { erro: true, t: e.message }; }
    H.ocupado = false; abaAtendente(C); C.$('#atQ')?.focus();
  };
}

// ---------------- Atendente no WhatsApp (INOV Chat) ----------------
// A atendente do INOV Chat chama a função cartao com uma chave própria da empresa (só o hash fica no banco).
// Ela consulta preço e estoque das lojas liberadas e, com "Cobrar por Pix" ligado, manda o Pix dos itens que o
// cliente consumiu. Pago o Pix, a venda entra como venda normal da loja (origem "atendente"), com nota e baixa no estoque.
const URL_ATENDENTE = SB_URL + '/functions/v1/cartao';
async function cardWhats(C) {
  const { $, esc, S } = C, box = $('#atWhats'); if (!box) return;
  const dono = S.papel === 'dono', lojas = (S.locais || []).filter(l => l.tipo === 'loja' && l.ativo);
  const nomeLoja = id => lojas.find(l => l.id === id)?.nome || 'loja desativada';
  const { data: ks, error } = await C.sb.from('atendente_chaves').select('id,nome,fim,cobrar,lojas,ativo,criado_em,ultimo_uso_em').eq('empresa_id', S.emp.id).order('criado_em', { ascending: false });
  if (!$('#atWhats')) return;
  if (error) { box.innerHTML = `<div class="card"><h2 style="font-size:18px">Atendente no WhatsApp</h2><p class="mu sm" style="margin-top:6px">${/does not exist|não existe/i.test(error.message) ? 'Esta função está sendo ligada no servidor. Volte em alguns minutos.' : esc(error.message)}</p></div>`; return; }
  const ativas = (ks || []).filter(k => k.ativo), nova = H.chaveNova;
  box.innerHTML = `<div class="card" style="display:grid;gap:14px">
    <div class="iae-st"><h2 style="font-size:18px">Atendente no WhatsApp (INOV Chat)</h2><span class="pill ok">Pix real</span></div>
    <p class="mu sm">A atendente do INOV Chat consulta preço e estoque das lojas abaixo e, se você deixar, manda o Pix dos itens que o cliente diz que consumiu. Quando o Pix cai, a venda entra como venda normal da loja, com nota fiscal e baixa no estoque. O preço sai sempre do PagNow, nunca da conversa.</p>
    ${nova ? `<div class="card" style="background:var(--p2);display:grid;gap:8px"><b>Chave criada. Copie agora: ela não aparece de novo.</b>
      <div class="row" style="gap:8px;flex-wrap:wrap"><code class="num" id="atKey" style="word-break:break-all;flex:1;min-width:240px">${esc(nova)}</code><button class="btn sm pri" id="atCopia">Copiar chave</button></div>
      <small class="mu">Endereço para o INOV Chat: <code>${esc(URL_ATENDENTE)}</code> · método POST · cabeçalho <code>x-pagnow-chave</code> com a chave acima.</small></div>` : ''}
    ${ativas.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Chave</th><th>Lojas</th><th>Cobrar por Pix</th><th>Último uso</th><th></th></tr></thead><tbody>${ativas.map(k => `<tr>
      <td><b>${esc(k.nome)}</b><br><small class="mu num">pna_…${esc(k.fim)}</small></td>
      <td><small>${k.lojas?.length ? k.lojas.map(nomeLoja).map(esc).join(', ') : 'Todas as lojas ativas'}</small></td>
      <td>${dono ? `<label class="chk"><input type="checkbox" data-cob="${k.id}" ${k.cobrar ? 'checked' : ''}> ${k.cobrar ? 'Ligado' : 'Só consulta'}</label>` : k.cobrar ? 'Ligado' : 'Só consulta'}</td>
      <td class="num"><small>${k.ultimo_uso_em ? dataHora(k.ultimo_uso_em) : 'ainda não usada'}</small></td>
      <td style="text-align:right">${dono ? `<button class="btn sm" data-off="${k.id}">Desligar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhuma chave ativa. Crie uma para ligar a atendente do INOV Chat.</p>'}
    ${dono ? `<details ${ativas.length ? '' : 'open'}><summary style="cursor:pointer;font-weight:600">Criar chave para o INOV Chat</summary>
      <div style="display:grid;gap:12px;margin-top:12px">
        <label class="f">Nome da chave<input class="iae-in" id="atKNome" value="INOV Chat" maxlength="60"></label>
        <div class="f">Lojas que a atendente atende<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">${lojas.map(l => `<label class="chk"><input type="checkbox" data-kl="${l.id}" checked> ${esc(l.nome)}</label>`).join('')}</div></div>
        <label class="chk" style="justify-self:start"><input type="checkbox" id="atKCob" checked> Pode cobrar por Pix</label>
        <div class="row" style="justify-content:flex-end"><button class="btn pri" id="atKCriar">Criar chave</button></div>
      </div></details>` : '<p class="mu sm">Só o(a) dono(a) cria e desliga chaves.</p>'}
  </div>`;
  if ($('#atCopia')) $('#atCopia').onclick = async () => { try { await navigator.clipboard.writeText(nova); C.toast('Chave copiada'); } catch { C.toast('Selecione a chave e copie'); } };
  box.querySelectorAll('[data-cob]').forEach(i => i.onchange = async () => {
    const { error: e } = await C.sb.rpc('atendente_chave_mudar', { p_id: i.dataset.cob, p_cobrar: i.checked });
    C.toast(e ? e.message : i.checked ? 'Cobrança por Pix ligada' : 'Agora a atendente só consulta produtos'); cardWhats(C);
  });
  box.querySelectorAll('[data-off]').forEach(b => b.onclick = async () => {
    if (!confirm('Desligar esta chave? A atendente do INOV Chat para de consultar e de cobrar na hora.')) return;
    const { error: e } = await C.sb.rpc('atendente_chave_mudar', { p_id: b.dataset.off, p_desligar: true });
    C.toast(e ? e.message : 'Chave desligada'); H.chaveNova = null; cardWhats(C);
  });
  if ($('#atKCriar')) $('#atKCriar').onclick = async e => {
    const marcadas = [...box.querySelectorAll('[data-kl]')].filter(i => i.checked).map(i => i.dataset.kl);
    if (!marcadas.length) { C.toast('Marque pelo menos uma loja'); return; }
    e.target.disabled = true;
    const { data, error: er } = await C.sb.rpc('atendente_chave_criar', { p_empresa: S.emp.id, p_nome: $('#atKNome').value, p_cobrar: $('#atKCob').checked, p_lojas: marcadas.length === lojas.length ? null : marcadas });
    if (er) { C.toast(er.message); e.target.disabled = false; return; }
    H.chaveNova = data.chave; cardWhats(C);
  };
}

// fotos: reduz no aparelho (lado maior 1024 px, JPEG) antes de mandar
function reduzir(f) {
  return new Promise((ok, no) => {
    const img = new Image(), u = URL.createObjectURL(f);
    img.onload = () => {
      const k = Math.min(1, 1024 / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(u);
      c.toBlob(b => b ? ok(b) : no(new Error('Não consegui ler a foto')), 'image/jpeg', 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(u); no(new Error('Não consegui ler a foto ' + f.name)); };
    img.src = u;
  });
}
const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
async function tarefaFotos(C, files) {
  if (H.ocupado) return;
  H.ocupado = true; botoes(C, true);
  H.chat.push({ eu: true, t: `${NOME_T.fotos} (${files.length} ${files.length === 1 ? 'foto' : 'fotos'})` }, { pensando: true, t: 'Olhando as fotos e procurando no cadastro…' }); pintarChat(C);
  try {
    const blobs = await Promise.all(files.map(reduzir));
    const fotos = await Promise.all(blobs.map(async (b, i) => ({ mime: 'image/jpeg', b64: await b64(b), nome: files[i].name })));
    const r = await chamar(C, { acao: 'fotos', fotos });
    const achou = r.itens.filter(x => x.produto_id).length;
    H.chat[H.chat.length - 1] = { t: `Reconheci ${achou} de ${files.length} ${files.length === 1 ? 'foto' : 'fotos'}. Confira abaixo: nada foi gravado ainda.` };
    H.prop = { tipo: 'fotos', itens: r.itens.map(x => ({ ...x, blob: blobs[x.foto], url: URL.createObjectURL(blobs[x.foto]), marcado: !!x.produto_id && x.certeza !== 'baixa' })) };
  } catch (e) { H.chat[H.chat.length - 1] = { erro: true, t: e.message }; }
  H.ocupado = false; botoes(C, false); pintarChat(C); pintarProp(C);
}

// ---------------- Histórico e gasto ----------------
async function abaHist(C) {
  const { $, esc, brl, S } = C, el = $('#iaeCorpo');
  el.innerHTML = '<p class="vazio">Carregando…</p>';
  const ini = new Date(); ini.setDate(1); ini.setHours(0, 0, 0, 0);
  const [a, u, g] = await Promise.all([
    C.sb.from('ia_acoes').select('id,tipo,itens,criado_em,desfeito_em').eq('empresa_id', S.emp.id).order('criado_em', { ascending: false }).limit(30),
    C.sb.from('ia_uso').select('acao,custo_centavos').eq('empresa_id', S.emp.id).gte('criado_em', ini.toISOString()).limit(5000),
    C.sb.rpc('ia_gasto_mes', { p_empresa: S.emp.id }),
  ]);
  if (S.tela !== 'iae' || H.aba !== 'hist') return;
  const por = {}; for (const x of u.data || []) { const k = x.acao; por[k] = por[k] || { n: 0, c: 0 }; por[k].n++; por[k].c += x.custo_centavos; }
  const NOME = { perguntar: 'Perguntas', ncm: 'NCM', categoria: 'Categorias', fotos: 'Fotos', testar: 'Testes de conexão', revisao: 'Revisão fiscal', produto_foto: 'Cadastro por foto', nota: 'Conferência de notas', atendente: 'Atendente (testes)', prateleira: 'Loja nova pela foto' };
  el.innerHTML = `<div class="grid4" style="margin-bottom:16px"><div class="kpi"><span>Gasto estimado no mês</span><b class="num">${brl(g.data || 0)}</b><small>na conta da sua IA</small></div>${Object.entries(por).sort((x, y) => y[1].c - x[1].c).slice(0, 3).map(([k, v]) => `<div class="kpi"><span>${esc(NOME[k] || k)}</span><b class="num">${v.n}</b><small>${brl(v.c)} no mês</small></div>`).join('')}</div>
  <div class="card"><h2 style="font-size:17px;margin-bottom:10px">Mudanças feitas pelo Assistente</h2>
  ${(a.data || []).length ? `<div class="tblwrap"><table class="tbl iae-hist"><thead><tr><th>Quando</th><th>Tarefa</th><th>Produtos</th><th></th></tr></thead><tbody>${a.data.map(x => `<tr><td style="white-space:nowrap">${dataHora(x.criado_em)}</td><td>${esc(NOME_T[x.tipo] || x.tipo)}</td><td>${(x.itens || []).length}</td><td style="text-align:right">${x.desfeito_em ? `<span class="pill">desfeito ${dataHora(x.desfeito_em)}</span>` : `<button class="btn sm" data-undo="${x.id}">Desfazer</button>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhuma mudança ainda. As tarefas do Assistente aparecem aqui, com o botão Desfazer.</p>'}</div>`;
  el.querySelectorAll('[data-undo]').forEach(b => b.onclick = () => { if (confirm('Desfazer esta mudança? Os produtos voltam como estavam antes.')) desfazer(C, b.dataset.undo, b); });
}
