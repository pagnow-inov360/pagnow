// Plano de contas do Financeiro: cada categoria de conta a pagar pertence a um grupo da DRE.
// O padrão vale para qualquer empresa; categorias novas e as escondidas ficam em empresas.financeiro.plano
// ({ extras: [{ nome, grupo }], ocultas: [nome] }). Usado por Contas a pagar e pela DRE (etapa 4).

// ordem = ordem em que aparecem na DRE. dre:false = não é despesa do resultado (vira estoque, investimento ou retirada)
export const GRUPOS_DRE = [
  { id: 'impostos', t: 'Impostos sobre vendas', dre: true, ajuda: 'Simples Nacional (DAS) e outros impostos sobre o faturamento.' },
  { id: 'ocupacao', t: 'Ocupação', dre: true, ajuda: 'Aluguel, condomínio, energia, água, internet.' },
  { id: 'pessoal', t: 'Pessoal', dre: true, ajuda: 'Salários, encargos, benefícios e pró-labore.' },
  { id: 'operacao', t: 'Operação das lojas', dre: true, ajuda: 'Manutenção, limpeza, frete, combustível, embalagens.' },
  { id: 'adm', t: 'Administrativas', dre: true, ajuda: 'Contador, sistemas, material de escritório.' },
  { id: 'vendas', t: 'Vendas e marketing', dre: true, ajuda: 'Anúncios, comissões, brindes.' },
  { id: 'financeiro', t: 'Despesas financeiras', dre: true, ajuda: 'Juros, multas, tarifas do banco.' },
  { id: 'outros', t: 'Outras despesas', dre: true, ajuda: 'O que não se encaixa nos outros grupos.' },
  { id: 'estoque', t: 'Compra de mercadoria', dre: false, ajuda: 'Não entra como despesa: vira estoque e só conta na DRE como custo quando o produto é vendido.' },
  { id: 'investimento', t: 'Investimentos', dre: false, ajuda: 'Equipamentos, reformas e instalação de loja. Fica fora do resultado do mês.' },
  { id: 'retirada', t: 'Retirada dos sócios', dre: false, ajuda: 'Distribuição de lucros. Fica fora do resultado do mês.' },
];
export const GRUPO = Object.fromEntries(GRUPOS_DRE.map(g => [g.id, g]));

export const PLANO_PADRAO = [
  ['Compra de mercadoria', 'estoque'],
  ['Impostos', 'impostos'], ['Simples Nacional (DAS)', 'impostos'],
  ['Aluguel', 'ocupacao'], ['Condomínio', 'ocupacao'], ['Energia', 'ocupacao'], ['Água', 'ocupacao'], ['Internet e telefone', 'ocupacao'],
  ['Salários e encargos', 'pessoal'], ['Pró-labore', 'pessoal'], ['Benefícios', 'pessoal'],
  ['Manutenção', 'operacao'], ['Material de limpeza', 'operacao'], ['Frete', 'operacao'], ['Combustível', 'operacao'], ['Embalagens', 'operacao'],
  ['Contador', 'adm'], ['Sistema e aplicativos', 'adm'], ['Material de escritório', 'adm'],
  ['Marketing', 'vendas'], ['Comissões', 'vendas'],
  ['Juros e multas', 'financeiro'], ['Tarifas bancárias', 'financeiro'],
  ['Equipamentos', 'investimento'], ['Reformas e instalação', 'investimento'],
  ['Distribuição de lucros', 'retirada'],
  ['Outros', 'outros'],
].map(([nome, grupo]) => ({ nome, grupo, padrao: true }));

const semAc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// sugere o grupo pelo nome (cadastro com "preencher com a Inteligência")
const PISTAS = [
  ['estoque', /mercadoria|revenda|fornecedor|compra de produto|ambev|bebida/],
  ['impostos', /imposto|simples|^das\b|\bdas$|icms|\biss\b|\bpis\b|cofins|tribut/],
  ['ocupacao', /aluguel|condominio|energia|luz|enel|agua|cagece|internet|telefone|iptu/],
  ['pessoal', /salario|folha|fgts|inss|ferias|13|vale|beneficio|pro-?labore|funcionario|colaborador|rescis/],
  ['operacao', /manutenc|limpeza|frete|combustivel|gasolina|embalag|conserto|peca|uniforme|seguranca|vigilan|camera/],
  ['adm', /seguro|contador|contabil|sistema|software|aplicativo|assinatura|escritorio|cartorio|advog|honorario/],
  ['vendas', /marketing|anuncio|instagram|google|panfleto|comiss|brinde|propaganda/],
  ['financeiro', /juro|multa|tarifa|banco|iof|emprestimo|financiamento/],
  ['investimento', /equipamento|reforma|instalac|geladeira|freezer|tablet|maquininha|obra|movel/],
  ['retirada', /distribuic|retirada|lucro/],
];
export function sugerirGrupo(nome) {
  const n = semAc(nome);
  for (const [g, re] of PISTAS) if (re.test(n)) return g;
  return 'outros';
}

// plano da empresa: padrão (menos as escondidas) + as que ela criou
export function planoDe(fin) {
  const p = fin?.plano || {}, ocultas = new Set((p.ocultas || []).map(semAc));
  const extras = (p.extras || []).filter(x => x?.nome && GRUPO[x.grupo]).map(x => ({ nome: String(x.nome).slice(0, 60), grupo: x.grupo, padrao: false }));
  const nomes = new Set(extras.map(x => semAc(x.nome)));
  return [...PLANO_PADRAO.filter(x => !ocultas.has(semAc(x.nome)) && !nomes.has(semAc(x.nome))), ...extras];
}

// grupo de uma categoria gravada na conta (texto livre de antes também funciona)
export function grupoDaCategoria(cat, plano) {
  const n = semAc(cat);
  if (!n) return 'outros';
  const x = plano.find(c => semAc(c.nome) === n) || PLANO_PADRAO.find(c => semAc(c.nome) === n);
  return x ? x.grupo : sugerirGrupo(cat);
}

export async function lerPlano(C) {
  const { data } = await C.sb.from('empresas').select('financeiro').eq('id', C.S.emp.id).maybeSingle();
  return { fin: data?.financeiro || {}, plano: planoDe(data?.financeiro) };
}

async function salvarPlano(C, mudar) {
  const { data: atual } = await C.sb.from('empresas').select('financeiro').eq('id', C.S.emp.id).maybeSingle();
  const fin = atual?.financeiro || {}, p = { extras: [], ocultas: [], ...(fin.plano || {}) };
  mudar(p);
  const r = await C.sb.from('empresas').update({ financeiro: { ...fin, plano: p } }).eq('id', C.S.emp.id).select('id');
  if (r.error || !r.data?.length) throw new Error(r.error?.message || 'Só o(a) dono(a) pode mudar o plano de contas');
}

// <select> da categoria, agrupado pela DRE
export function selectCategorias(esc, plano, atual) {
  const tem = atual && plano.some(c => semAc(c.nome) === semAc(atual));
  return GRUPOS_DRE.map(g => {
    const cs = plano.filter(c => c.grupo === g.id);
    return cs.length ? `<optgroup label="${esc(g.t)}">${cs.map(c => `<option value="${esc(c.nome)}" ${semAc(c.nome) === semAc(atual) ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</optgroup>` : '';
  }).join('') + (atual && !tem ? `<option value="${esc(atual)}" selected>${esc(atual)}</option>` : '');
}

// janela "Plano de contas": ver por grupo, criar categoria e esconder as que não usa
export async function telaPlano(C, aoMudar) {
  const { esc, modal, fechar, toast, $ } = C;
  const { fin, plano } = await lerPlano(C);
  const ocultas = (fin.plano?.ocultas || []);
  modal(`<h2>Plano de contas</h2>
    <p class="mu sm" style="margin-top:-4px">Cada categoria pertence a um grupo da DRE. Compra de mercadoria, investimentos e retiradas ficam fora das despesas do mês.</p>
    <div class="card" style="margin:12px 0;padding:14px"><b style="font-size:14px">Nova categoria</b>
      <div class="grid2" style="margin-top:8px"><label class="f">Nome<input id="pcN" maxlength="60" placeholder="Ex.: Vigilância das lojas"></label>
      <label class="f">Grupo da DRE<select id="pcG">${GRUPOS_DRE.map(g => `<option value="${g.id}">${esc(g.t)}</option>`).join('')}</select></label></div>
      <p class="mu sm" id="pcDica" style="margin:2px 0 8px">O grupo é preenchido pela Inteligência conforme o nome. Confira antes de salvar.</p>
      <div class="row"><span class="sp"></span><button class="btn pri" id="pcAdd">Adicionar</button></div></div>
    <div style="max-height:46vh;overflow:auto;display:grid;gap:12px">${GRUPOS_DRE.map(g => {
      const cs = plano.filter(c => c.grupo === g.id);
      return `<div><div class="row" style="gap:8px;align-items:baseline"><b style="font-size:14px">${esc(g.t)}</b>${g.dre ? '' : '<span class="pill">fora da DRE</span>'}</div><p class="mu sm" style="margin:2px 0 6px">${esc(g.ajuda)}</p>
        <div class="row" style="gap:6px;flex-wrap:wrap">${cs.map(c => `<span class="pill" style="padding:4px 6px 4px 10px">${esc(c.nome)}<button class="lnk" data-tira="${esc(c.nome)}" data-pad="${c.padrao ? 1 : 0}" title="${c.padrao ? 'Esconder' : 'Excluir'}" aria-label="${c.padrao ? 'Esconder' : 'Excluir'} ${esc(c.nome)}" style="margin-left:4px">✕</button></span>`).join('') || '<span class="mu sm">Nenhuma categoria</span>'}</div></div>`;
    }).join('')}</div>
    ${ocultas.length ? `<p class="mu sm" style="margin-top:12px">Escondidas: ${ocultas.map(esc).join(', ')}. <button class="lnk" id="pcVolta">Mostrar de novo</button></p>` : ''}
    <div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" data-close>Fechar</button></div>`);
  const n = $('#pcN'), g = $('#pcG'); let mexeu = false;
  g.onchange = () => { mexeu = true; };
  n.oninput = () => { if (!mexeu) g.value = sugerirGrupo(n.value); };
  const refazer = async () => { aoMudar?.(); await telaPlano(C, aoMudar); };
  $('#pcAdd').onclick = async () => {
    const nome = n.value.trim().replace(/\s+/g, ' ');
    if (nome.length < 2) { toast('Dê um nome para a categoria'); return; }
    if (plano.some(c => semAc(c.nome) === semAc(nome))) { toast('Essa categoria já existe'); return; }
    try { await salvarPlano(C, p => { p.extras = [...(p.extras || []), { nome: nome.slice(0, 60), grupo: g.value }]; p.ocultas = (p.ocultas || []).filter(o => semAc(o) !== semAc(nome)); }); toast('Categoria criada'); await refazer(); }
    catch (e) { toast(e.message); }
  };
  document.querySelectorAll('[data-tira]').forEach(b => b.onclick = async () => {
    const nome = b.dataset.tira, pad = b.dataset.pad === '1';
    try {
      await salvarPlano(C, p => {
        if (pad) p.ocultas = [...new Set([...(p.ocultas || []), nome])];
        else p.extras = (p.extras || []).filter(x => semAc(x.nome) !== semAc(nome));
      });
      toast(pad ? 'Categoria escondida. As contas antigas continuam com ela.' : 'Categoria excluída. As contas antigas continuam com ela.');
      await refazer();
    } catch (e) { toast(e.message); }
  });
  const v = $('#pcVolta'); if (v) v.onclick = async () => { try { await salvarPlano(C, p => { p.ocultas = []; }); await refazer(); } catch (e) { toast(e.message); } };
  void fechar;
}
