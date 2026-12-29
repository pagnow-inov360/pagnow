// Nova loja (Caixas e segurança › + Nova loja), 09/12/2026.
// Cria a loja já com o mix, os preços e a configuração do caixa de uma loja modelo (rpc criar_loja, só o dono).
// "Preencher com a Inteligência" escolhe como modelo a loja que mais vendeu nos últimos 30 dias e completa o endereço pelo CEP.
import { buscarCep, cepOk } from './consulta-br.js?v=1';

export async function abrirNovaLoja(C) {
  const { sb, S, $, esc, toast, modal, fechar, carregar, depois } = C;
  if (S.papel !== 'dono') return toast('Só o(a) dono(a) da empresa cria lojas');
  const lojas = S.locais.filter(l => l.tipo === 'loja' && l.ativo);
  const nPrecos = id => S.precos.filter(p => p.local_id === id && p.ativo_no_mix).length;
  const port = id => S.portfolios.find(p => p.id === id)?.nome;

  modal(`<h2>Nova loja</h2>
  <p class="mu">A loja nasce pronta para vender: mesmo mix, mesmos preços e mesma configuração do caixa da loja modelo. Depois é só ajustar o que for diferente e ativar o tablet.</p>
  <button class="btn" id="nlIa" type="button">Preencher com a Inteligência</button>
  <p class="mu sm" id="nlIaMsg" hidden></p>
  <form id="nlForm" style="display:grid;gap:12px">
    <label class="f">Nome da loja<input name="nome" maxlength="60" placeholder="Ex.: Condomínio Jardins" autocomplete="off" required></label>
    <div class="row" style="align-items:end;flex-wrap:nowrap">
      <label class="f" style="flex:0 0 150px">CEP<input name="cep" inputmode="numeric" maxlength="9" placeholder="00000-000" autocomplete="off"></label>
      <label class="f" style="flex:1">Endereço<input name="end" maxlength="200" placeholder="Rua, número, bairro, cidade"></label>
    </div>
    <label class="f">Loja modelo<select name="modelo"><option value="">Nenhuma (começar do zero)</option>${lojas.map(l => `<option value="${l.id}">${esc(l.nome)}</option>`).join('')}</select></label>
    <label class="opt" style="padding:12px"><input type="checkbox" name="precos" checked><span><b>Copiar o mix e os preços</b><small>Produtos à venda, preço de cada um e mínimo e máximo da prateleira.</small></span></label>
    <div class="fcbox" id="nlResumo"></div>
    <p class="mu sm" id="nlErro" style="color:var(--badt)"></p>
    <div class="row"><span class="sp"></span><button class="btn" type="button" data-close>Cancelar</button><button class="btn pri" id="nlOk">Criar loja</button></div>
  </form>`);
  const f = $('#nlForm');

  const resumo = () => {
    const m = lojas.find(l => l.id === f.modelo.value), box = $('#nlResumo');
    if (!m) { box.innerHTML = '<p><b>Começar do zero</b></p><p class="mu sm">A loja nasce sem produtos à venda e com o caixa no padrão. Coloque os produtos em Cadastros › Portfólios ou Produtos.</p>'; f.precos.closest('label').style.display = 'none'; return; }
    f.precos.closest('label').style.display = '';
    const n = nPrecos(m.id), p = port(m.portfolio_id);
    box.innerHTML = `<p><b>Vai copiar de ${esc(m.nome)}</b></p>
      <p class="mu sm">${f.precos.checked ? `${n} produtos à venda com os preços desta loja${p ? `, portfólio ${esc(p)}` : ''}.` : 'Preços não serão copiados: a loja nasce sem produtos à venda.'}<br>
      Tela do caixa, voz, produtos sem estoque, pagamento (Pix e cartão ou só Pix), app do cliente e contingência.<br>
      Não copia: estoque, caixas, maquininha e vendas.</p>`;
  };
  f.modelo.onchange = resumo; f.precos.onchange = resumo; f.nome.oninput = () => { $('#nlErro').textContent = ''; }; resumo();

  const preencherCep = async () => {
    if (!cepOk(f.cep.value)) return false;
    try { const e = await buscarCep(f.cep.value); f.cep.value = e.cep; if (!f.end.value.trim()) f.end.value = [e.rua, e.bairro, e.cidade && e.uf ? `${e.cidade}/${e.uf}` : e.cidade].filter(Boolean).join(', '); return true; }
    catch (e) { $('#nlErro').textContent = e.message; return false; }
  };
  f.cep.onchange = preencherCep;

  $('#nlIa').onclick = async () => {
    const b = $('#nlIa'), msg = $('#nlIaMsg'); b.disabled = true; msg.hidden = false; msg.textContent = 'Olhando as vendas dos últimos 30 dias…';
    const desde = new Date(Date.now() - 30 * 864e5).toISOString();
    const { data, error } = await sb.from('vendas').select('local_id').eq('empresa_id', S.emp.id).eq('status', 'paga').eq('teste', false).gte('finalizada_em', desde).limit(20000);
    b.disabled = false;
    if (error) { msg.textContent = 'Não foi possível ler as vendas: ' + error.message; return; }
    const cont = new Map(); (data || []).forEach(v => cont.set(v.local_id, (cont.get(v.local_id) || 0) + 1));
    const cand = lojas.filter(l => nPrecos(l.id) > 0).map(l => ({ l, v: cont.get(l.id) || 0, n: nPrecos(l.id) })).sort((a, b) => b.v - a.v || b.n - a.n);
    if (!cand.length) { msg.textContent = 'Ainda não há loja com produtos à venda para servir de modelo. Comece do zero.'; return; }
    const top = cand[0]; f.modelo.value = top.l.id; f.precos.checked = true; resumo();
    const cep = await preencherCep();
    msg.innerHTML = `Modelo escolhido: <b>${esc(top.l.nome)}</b>, a loja que mais vendeu nos últimos 30 dias (${top.v} vendas, ${top.n} produtos à venda).${cep ? ' Endereço completado pelo CEP.' : ' Digite o CEP para completar o endereço.'} Se a loja nova tem preço diferente, troque o modelo por uma loja com a mesma tabela.`;
    if (!f.nome.value.trim()) f.nome.focus();
  };

  f.onsubmit = async ev => {
    ev.preventDefault(); const err = $('#nlErro'), b = $('#nlOk'); err.textContent = '';
    const nome = f.nome.value.trim().replace(/\s+/g, ' ');
    if (nome.length < 2) { err.textContent = 'Dê um nome para a loja.'; return; }
    if (S.locais.some(l => l.nome.toLowerCase() === nome.toLowerCase())) { err.textContent = 'Já existe uma loja com esse nome.'; return; }
    b.disabled = true; b.textContent = 'Criando…';
    const { data: id, error } = await sb.rpc('criar_loja', { p_empresa: S.emp.id, p_nome: nome, p_endereco: f.end.value.trim() || null, p_modelo: f.modelo.value || null, p_copiar_precos: !!f.modelo.value && f.precos.checked });
    if (error) { b.disabled = false; b.textContent = 'Criar loja'; err.textContent = error.message; return; }
    try { await carregar(); } catch (e) { }
    const n = S.precos.filter(p => p.local_id === id && p.ativo_no_mix).length;
    modal(`<h2>${esc(nome)} criada</h2>
      <p class="mu">${n ? `${n} produtos à venda, com os preços e a configuração do caixa da loja modelo.` : 'A loja ainda não tem produtos à venda.'}</p>
      <div class="fcbox"><p><b>Próximos passos</b></p><p class="mu sm">1. Conte o estoque pelo app do abastecedor (Movimentação › Gerência › Contagem de estoque).<br>2. Se a maquininha ainda não chegou, deixe a loja em Só Pix aqui em Caixas e segurança.<br>3. Marque o endereço no mapa em Agenda e rota › Endereços.<br>4. Gere o código e ative o tablet.</p></div>
      <div class="row"><span class="sp"></span><button class="btn" data-close>Fechar</button><button class="btn pri" id="nlCod">Gerar código de ativação</button></div>`);
    $('#nlCod').onclick = () => { fechar(); C.gerarCodigo(); };
    toast('Loja criada: ' + nome); if (depois) depois();
  };
}
