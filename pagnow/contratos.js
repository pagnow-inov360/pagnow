// Contratos: monta o contrato do cliente, gera o link de "Li e aceito" e acompanha.
// O link vai pelo WhatsApp e o código de 6 números pelo e-mail (sai sozinho de suporte@inov360.com.br, função `email`): quem assina precisa ter os dois.
import { montar, desenhar, PAPEL, CARTAO, CONNECTTEF_MES, cpfOk, fmtCpf } from '../contrato/texto.js?v=3';
import { buscarCnpj, cnpjOk, fmtCnpj, fmtTel } from '../gestao/consulta-br.js';

const so = v => String(v || '').replace(/\D/g, '');
const quando = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const reais = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const valor = v => { const s = String(v || '').replace(/[^\d,.]/g, ''); return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0; };
const link = c => new URL('../contrato/?c=' + c.token, location.href).href;
const situacao = c => c.aceite_em ? ['Assinado', 'ok'] : c.cancelado_em ? ['Cancelado', ''] : new Date(c.expira_em) < new Date() ? ['Prazo vencido', 'warn'] : c.tentativas >= 5 ? ['Travado: gere novo código', 'bad'] : c.visto_em ? ['Aberto pelo cliente', 'new'] : ['Aguardando', 'warn'];

const papel = () => { if (!document.getElementById('papelCss')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'papelCss', textContent: PAPEL })); };

export async function telaContratos(C, el) {
  const { esc } = C;
  papel();
  el.innerHTML = C.cab('Contratos', 'Preencha, confira e envie o link para o cliente assinar com “Li e aceito”.', '<button class="btn pri" id="ctrNovo">Novo contrato</button>') + '<div class="card" id="ctrLista"><p class="mu sm">Carregando…</p></div>';
  const { data, error } = await C.sb.from('contratos').select('id,token,codigo,cliente_nome,dados,criado_em,expira_em,visto_em,tentativas,cancelado_em,aceite_em,aceite_nome,codigo_enviado_em').order('criado_em', { ascending: false }).limit(500);
  const L = el.querySelector('#ctrLista'); if (!L) return;
  if (error) { L.innerHTML = `<p class="mu sm">Não deu para carregar: ${esc(error.message)}</p>`; return; }
  const recarregar = () => { if (L.isConnected) telaContratos(C, el); };
  el.querySelector('#ctrNovo').onclick = () => formulario(C, data[0]?.dados || {}, recarregar);
  const aberto = c => !c.aceite_em && !c.cancelado_em;
  C.tabela(L, {
    chave: 'contratos', dados: data, um: 'contrato', muitos: 'contratos', busca: c => `${c.cliente_nome} ${c.dados.cliente_rep} ${so(c.dados.cliente_doc)} ${c.dados.cliente_email}`,
    filtros: [['abertos', 'Esperando o cliente', aberto], ['assinados', 'Assinados', c => c.aceite_em], ['cancelados', 'Cancelados', c => c.cancelado_em]],
    ordens: [['novo', 'Mais novos', (a, b) => b.criado_em.localeCompare(a.criado_em)], ['nome', 'Nome do cliente', (a, b) => a.cliente_nome.localeCompare(b.cliente_nome)]],
    colunas: ['Cliente', 'Situação', 'Mensalidade', 'Enviado', ''],
    linha: c => { const [t, k] = situacao(c); return `<td><b>${esc(c.cliente_nome)}</b><br><small class="mu">${esc(c.dados.cliente_rep || '')}</small></td>
      <td><span class="pill ${k}">${t}</span>${c.aceite_em ? `<br><small class="mu">${quando(c.aceite_em)} por ${esc(c.aceite_nome)}</small>` : ''}</td>
      <td class="num">${esc(c.dados.total || '')}<br><small class="mu">${esc(c.dados.caixas || '')} ${c.dados.caixas === '1' ? 'caixa' : 'caixas'}</small></td>
      <td class="num"><small>${quando(c.criado_em)}</small></td><td class="fim"><button class="btn sm" data-abre>Abrir</button></td>`; },
    abrir: c => detalhe(C, c, recarregar), vazio: 'Nenhum contrato ainda. Toque em Novo contrato para começar.',
  });
}

// contrato começado a partir de um cliente ou de um teste grátis: os dados que já temos vão preenchidos
export async function contratoPara(C, ini, negocio) {
  papel();
  const { data } = await C.sb.from('contratos').select('dados').order('criado_em', { ascending: false }).limit(1);
  formulario(C, data?.[0]?.dados || {}, () => C.ir('contratos'), ini, negocio);
}

function detalhe(C, c, depois, enviar = false) {
  const { $, esc } = C, d = c.dados, url = link(c), [t, k] = situacao(c), aberto = !c.aceite_em && !c.cancelado_em, vale = aberto && new Date(c.expira_em) > new Date() && c.tentativas < 5;
  const zap = 'https://wa.me/' + (so(d.cliente_whats).length <= 11 ? '55' : '') + so(d.cliente_whats) + '?text=' + encodeURIComponent(`Olá, ${String(d.cliente_rep || '').split(' ')[0]}! Este é o contrato do PagNow para ${c.cliente_nome}. Leia e assine pelo link: ${url}\n\nO código de confirmação vai para o e-mail ${d.cliente_email}.`);
  C.modal(`<div style="display:grid;gap:16px"><div><h2>${esc(c.cliente_nome)}</h2><p style="margin-top:8px"><span class="pill ${k}">${t}</span></p></div>
    ${vale ? `<div style="display:grid;gap:10px"><b>1. Envie o link pelo WhatsApp</b><div class="row" style="gap:10px;flex-wrap:wrap"><a class="btn pri" target="_blank" rel="noopener" href="${esc(zap)}">Abrir o WhatsApp</a><button class="btn" id="ctrCopia">Copiar o link</button></div></div>
    <div style="display:grid;gap:10px"><b>2. Código por e-mail</b><p class="mu sm" id="ctrCod" role="status"></p><p class="mu sm">Código <b class="num" style="color:var(--ink);font-size:18px;letter-spacing:.12em">${c.codigo}</b>. Vai separado do link: é o que prova que foi o cliente.</p><div class="row"><button class="btn" id="ctrMail"></button></div></div>
    <p class="mu sm">O link vale até ${quando(c.expira_em)}.</p>` : ''}
    <p class="erro" id="ctrErro"></p>
    <div class="row" style="gap:10px;flex-wrap:wrap;justify-content:flex-end">${aberto ? `<button class="btn dang" id="ctrCanc">Cancelar contrato</button><button class="btn" id="ctrRenova">Gerar novo código</button>` : ''}<a class="btn" target="_blank" rel="noopener" href="${esc(url)}">${c.aceite_em ? 'Ver assinado e salvar PDF' : 'Ver a página'}</a></div></div>`);
  if ($('#ctrCopia')) $('#ctrCopia').onclick = () => navigator.clipboard.writeText(url).then(() => C.toast('Link copiado'), () => C.toast('Não deu para copiar'));
  const mostrarEnvio = (indo) => {
    if (!$('#ctrMail')) return;
    $('#ctrCod').textContent = indo ? `Enviando para ${d.cliente_email}…` : c.codigo_enviado_em ? `Enviado para ${d.cliente_email} em ${quando(c.codigo_enviado_em)}.` : `Ainda não enviado para ${d.cliente_email}.`;
    $('#ctrMail').textContent = c.codigo_enviado_em ? 'Enviar de novo' : 'Enviar o código'; $('#ctrMail').disabled = indo;
  };
  const mandar = async () => {
    mostrarEnvio(true); $('#ctrErro').textContent = '';
    let falhou = '';
    try { c.codigo_enviado_em = (await C.funcao('email', { acao: 'contrato_codigo', id: c.id })).em; C.toast('Código enviado'); } catch (x) { falhou = x.message; }
    if (!$('#ctrMail') || $('#ctrMail').dataset.id !== c.id) return; // a janela já é outra
    mostrarEnvio(false); $('#ctrErro').textContent = falhou;
  };
  if ($('#ctrMail')) { $('#ctrMail').dataset.id = c.id; $('#ctrMail').onclick = mandar; mostrarEnvio(false); if (enviar) mandar(); }
  const acao = async (nome, msg) => { const { error } = await C.sb.rpc(nome, { p_id: c.id }); if (error) { $('#ctrErro').textContent = error.message; return; } C.toast(msg); C.fechar(); depois(); };
  if ($('#ctrCanc')) $('#ctrCanc').onclick = () => { if (confirm('Cancelar este contrato? O link para de funcionar.')) acao('contrato_cancelar', 'Contrato cancelado'); };
  if ($('#ctrRenova')) $('#ctrRenova').onclick = async () => {
    if (!confirm(`Gerar um código novo e enviar para ${d.cliente_email}? O anterior deixa de valer e o prazo volta para 30 dias.`)) return;
    const { error } = await C.sb.rpc('contrato_renovar', { p_id: c.id }); if (error) { $('#ctrErro').textContent = error.message; return; }
    const { data: n } = await C.sb.from('contratos').select('*').eq('id', c.id).single(); depois(); if (n) detalhe(C, n, depois, true); else C.fechar();
  };
}

function formulario(C, ult, depois, ini = {}, negocio = null) {
  const { $, esc } = C;
  const f = (id, rot, extra = '', val = '') => `<label class="f">${rot}<input id="k_${id}" value="${esc(val)}" ${extra}></label>`;
  const G = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:14px';
  $('#modal').classList.add('wide');
  C.modal(`<div style="display:grid;gap:18px"><h2>Novo contrato</h2>
    <div id="ctrForm" style="display:grid;gap:18px">
    <div style="display:grid;gap:12px"><h3 style="font-size:15px">Cliente</h3>
      <div class="row" style="align-items:end;gap:10px"><div style="flex:1">${f('cliente_doc', 'CNPJ ou CPF', 'inputmode="numeric" maxlength="18"')}</div><button class="btn" id="ctrBusca">Preencher pela Receita</button></div>
      <div style="${G}">${f('cliente_nome', 'Razão social ou nome', 'maxlength="160"')}${f('cliente_endereco', 'Endereço completo', 'maxlength="240"')}${f('cliente_rep', 'Quem assina (nome completo)', 'maxlength="120"')}${f('cliente_rep_cpf', 'CPF de quem assina', 'inputmode="numeric" maxlength="14" data-cpf')}${f('cliente_email', 'E-mail (recebe o código)', 'type="email" maxlength="120"')}${f('cliente_whats', 'WhatsApp com DDD (recebe o link)', 'inputmode="tel" maxlength="20"')}</div></div>
    <div style="display:grid;gap:12px"><h3 style="font-size:15px">Venda</h3>
      <div style="${G}">${f('caixas', 'Quantidade de caixas', 'inputmode="numeric" maxlength="3"', '1')}${f('preco', 'Mensalidade por caixa (R$)', 'inputmode="decimal" maxlength="10" placeholder="0,00"', '169,00')}<label class="f">Forma de pagamento<select id="k_pagamento"><option>Pix</option><option>Boleto</option><option>Cartão</option></select></label>${f('inicio', 'Início da cobrança', 'type="date"')}<label class="f">Emissão de NFC-e<select id="k_nfce"><option>Não incluída</option><option>Incluída</option></select></label><label class="f">Pagamento com cartão na loja<select id="k_cartao"><option value="">Escolha</option><option value="connecttef">ConnectTEF (R$ 30,00 por caixa)</option><option value="mercadopago">Mercado Pago Point Smart 2 (sem mensalidade)</option><option value="pix">Só Pix, sem cartão</option></select></label><div id="ctrTef" hidden>${f('tef', 'Caixas com ConnectTEF', 'inputmode="numeric" maxlength="3"')}</div></div>
      <label class="f">Endereço de cada loja (uma por linha)<textarea id="k_lojas" rows="3" maxlength="1200"></textarea></label>
      <p class="sm mu" id="ctrLojas" role="status"></p>
      <p class="sm">Mensalidade total: <b id="ctrTotal">R$ 0,00</b></p></div>
    <div style="display:grid;gap:12px"><h3 style="font-size:15px">INOV 360</h3>
      <div style="${G}">${f('contratada_endereco', 'Endereço com complemento e CEP', 'maxlength="240"', ult.contratada_endereco || 'Avenida Paulista, 1636, Sala 103, Bela Vista, São Paulo/SP, CEP 01310-200')}${f('contratada_rep', 'Representante legal', 'maxlength="120"', ult.contratada_rep || '')}${f('contratada_rep_cpf', 'CPF do representante', 'inputmode="numeric" maxlength="14" data-cpf', ult.contratada_rep_cpf || '')}</div></div></div>
    <div id="ctrPrev" class="papel" hidden style="border-radius:12px;padding:28px;max-height:60vh;overflow:auto;border:1px solid var(--line)" tabindex="0" aria-label="Prévia do contrato"></div>
    <p class="erro" id="ctrErro" role="alert"></p>
    <div class="row" style="gap:10px;justify-content:flex-end;flex-wrap:wrap"><button class="btn" id="ctrVolta" style="display:none">Voltar e corrigir</button><button class="btn pri" id="ctrVai">Conferir o contrato</button></div></div>`);
  for (const [id, val] of Object.entries(ini)) if (val) $('#k_' + id).value = val;
  const v = id => $('#k_' + id).value.trim(), erro = m => { $('#ctrErro').textContent = m || ''; };
  const nCaixas = () => Math.max(0, parseInt(v('caixas'), 10) || 0);
  // caixas com ConnectTEF: vazio vale para todos
  const nTef = () => v('cartao') !== 'connecttef' ? 0 : v('tef') === '' ? nCaixas() : parseInt(v('tef'), 10) || 0;
  const total = () => nCaixas() * valor(v('preco')) + nTef() * CONNECTTEF_MES;
  const mostraTotal = () => { $('#ctrTef').hidden = v('cartao') !== 'connecttef'; $('#k_tef').placeholder = `Todos (${nCaixas()})`; $('#ctrTotal').textContent = reais(total()); };
  ['caixas', 'preco', 'tef', 'cartao'].forEach(i => $('#k_' + i).oninput = mostraTotal); mostraTotal();
  // a licença só vale para as lojas escritas no contrato: avisa quando há menos lojas do que caixas
  const lojas = () => v('lojas').split('\n').map(l => l.trim()).filter(Boolean);
  const contaLojas = () => { const n = lojas().length, cx = parseInt(v('caixas'), 10) || 0; $('#ctrLojas').textContent = n && n < cx ? `São ${cx} caixas e ${n} ${n === 1 ? 'loja' : 'lojas'}. O contrato só vale para as lojas escritas aqui: confira se falta alguma.` : ''; };
  $('#k_lojas').addEventListener('input', contaLojas); $('#k_caixas').addEventListener('input', contaLojas); contaLojas();
  document.querySelectorAll('#ctrForm [data-cpf]').forEach(i => i.oninput = () => { i.value = fmtCpf(i.value); });
  $('#k_cliente_doc').oninput = e => { const n = so(e.target.value).slice(0, 14); e.target.value = n.length <= 11 ? fmtCpf(n) : n.length === 14 ? fmtCnpj(n) : n; };
  $('#ctrBusca').onclick = async e => {
    erro(); e.target.disabled = true;
    try { const j = await buscarCnpj(v('cliente_doc')); $('#k_cliente_nome').value = j.razao_social; $('#k_cliente_endereco').value = j.endereco; if (!v('lojas')) { $('#k_lojas').value = j.endereco; contaLojas(); } if (!v('cliente_email')) $('#k_cliente_email').value = j.email; if (!v('cliente_whats')) $('#k_cliente_whats').value = fmtTel(j.telefone); }
    catch (x) { erro('Não preenchi pela Receita: ' + x.message + '. Preencha à mão.'); }
    e.target.disabled = false;
  };
  let pronto = null;
  const ver = on => { $('#ctrForm').hidden = on; $('#ctrForm').style.display = on ? 'none' : 'grid'; $('#ctrPrev').hidden = !on; $('#ctrVolta').style.display = on ? '' : 'none'; $('#ctrVai').textContent = on ? 'Gerar o link de assinatura' : 'Conferir o contrato'; };
  $('#ctrVolta').onclick = () => { pronto = null; erro(); ver(false); };
  $('#ctrVai').onclick = async () => {
    erro();
    if (!pronto) {
      const nomes = { cliente_nome: 'a razão social ou nome', cliente_endereco: 'o endereço do cliente', cliente_rep: 'quem assina pelo cliente', lojas: 'o endereço de cada loja', inicio: 'o início da cobrança', contratada_endereco: 'o endereço da INOV 360', contratada_rep: 'o representante da INOV 360' };
      for (const [id, n] of Object.entries(nomes)) if (v(id).length < 3) { erro('Falta ' + n + '.'); $('#k_' + id).focus(); return; }
      for (const [id, n] of [['cliente_endereco', 'do cliente'], ['contratada_endereco', 'da INOV 360']]) if (!/\d{5}-?\d{3}/.test(v(id))) { erro(`Complete o endereço ${n}: rua, número, bairro, cidade, estado e CEP.`); $('#k_' + id).focus(); return; }
      if (!cnpjOk(v('cliente_doc')) && !cpfOk(v('cliente_doc'))) { erro('CNPJ ou CPF do cliente inválido.'); return; }
      if (!cpfOk(v('cliente_rep_cpf'))) { erro('CPF de quem assina pelo cliente inválido.'); return; }
      if (!cpfOk(v('contratada_rep_cpf'))) { erro('CPF do representante da INOV 360 inválido.'); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('cliente_email'))) { erro('E-mail do cliente inválido.'); return; }
      if (![10, 11, 12, 13].includes(so(v('cliente_whats')).length)) { erro('WhatsApp do cliente inválido: use DDD e número.'); return; }
      const zapLocal = so(v('cliente_whats')).replace(/^55(?=\d{10,11}$)/, '');
      if (zapLocal.length === 10 && /[6-9]/.test(zapLocal[2])) { erro('Falta um número no WhatsApp do cliente: celular tem o 9 depois do DDD.'); $('#k_cliente_whats').focus(); return; }
      if (!v('cartao')) { erro('Escolha como a loja vai receber cartão.'); $('#k_cartao').focus(); return; }
      if (v('cartao') === 'connecttef' && (nTef() < 1 || nTef() > nCaixas())) { erro(`Caixas com ConnectTEF: de 1 a ${nCaixas()}.`); $('#k_tef').focus(); return; }
      if (!(nCaixas() * valor(v('preco')))) { erro('Preencha a quantidade de caixas e a mensalidade.'); return; }
      const d = Object.fromEntries(['cliente_doc', 'cliente_nome', 'cliente_endereco', 'cliente_rep', 'cliente_rep_cpf', 'cliente_email', 'cliente_whats', 'lojas', 'pagamento', 'contratada_endereco', 'contratada_rep', 'contratada_rep_cpf'].map(i => [i, v(i)]));
      Object.assign(d, { lojas: lojas().join('; '), cliente_whats: fmtTel(zapLocal), caixas: String(nCaixas()), cartao: v('cartao') === 'connecttef' ? CARTAO.connecttef(nTef()) : CARTAO[v('cartao')], preco: reais(valor(v('preco'))), total: reais(total()), inicio: v('inicio').split('-').reverse().join('/'), nfce: v('nfce') + ', conforme o estado da loja' });
      if (v('nfce') === 'Não incluída') d.nfce = 'Não incluída';
      pronto = { d, texto: montar(d) };
      $('#ctrPrev').innerHTML = desenhar(pronto.texto); ver(true); $('#ctrPrev').scrollTop = 0; return;
    }
    const b = $('#ctrVai'); b.disabled = true;
    const { data: id, error } = await C.sb.rpc('contrato_criar', { p_dados: pronto.d, p_texto: pronto.texto });
    if (error) { erro(error.message); b.disabled = false; return; }
    if (negocio) await C.rpc('equipe_crm_acao', { p_id: negocio, p_acao: 'contrato', p: { contrato: id } }).catch(() => {}); // sem isto o CRM ainda junta pelo WhatsApp ou e-mail
    const { data: c } = await C.sb.from('contratos').select('*').eq('id', id).single();
    depois(); $('#modal').classList.remove('wide'); if (c) detalhe(C, c, depois, true); else C.fechar();
  };
}
