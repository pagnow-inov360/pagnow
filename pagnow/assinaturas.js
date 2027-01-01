// Assinaturas vendidas pelo site e a conta que recebe. Os dados vêm da função "assinar"; as tabelas não abrem para o navegador.
import { so, reais, vezes } from './util.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mes = d => MESES[+d.slice(5, 7) - 1] + ' de ' + d.slice(0, 4), dia = d => d.split('-').reverse().join('/');
const link = t => new URL('../assinar/?a=' + t, location.href).href;
const SIT = { aguardando: ['Não pagou ainda', 'warn'], ativa: ['Ativa', 'ok'], suspensa: ['Suspensa', 'bad'], encerrada: ['Encerrada', ''], abandonada: ['Desistiu', ''] };
const aberta = a => (a.faturas || []).filter(f => f.status === 'aberta').sort((x, y) => x.competencia < y.competencia ? -1 : 1)[0];
const dobro = a => (a.faturas || []).some(f => f.pago_em_dobro);
export const atrasada = (a, hoje) => { const f = aberta(a); return !!f && ['ativa', 'suspensa'].includes(a.status) && f.vencimento < hoje; };
const cobrar = (a, f) => { const w = so(a.whats); return 'https://wa.me/' + (w.length <= 11 ? '55' : '') + w + '?text=' + encodeURIComponent(`Olá, ${String(a.rep).split(' ')[0]}! A mensalidade do PagNow de ${mes(f.competencia)} (${reais(f.valor)}) venceu em ${dia(f.vencimento)} e ainda não foi paga. Para o sistema não ser suspenso, regularize pelo link: ${link(a.token)}`); };

export async function telaAssinaturas(C, el) {
  const { esc, toast } = C, r = await C.funcao('assinar', { acao: 'equipe_lista' }), c = r.config, site = new URL('../assinar/', location.href).href;
  const pagam = r.lista.filter(a => a.status === 'ativa' && !a.cancelado_em);
  el.innerHTML = C.cab('Assinaturas', `${vezes(pagam.length, 'assinatura ativa', 'assinaturas ativas')}, ${reais(pagam.reduce((s, a) => s + a.total, 0))} por mês.`)
    + `<div class="card"><div class="row"><div style="flex:1;min-width:240px"><h2 style="font-size:18px">Venda pelo site <span class="pill ${c.aberta ? 'ok' : 'warn'}">${c.aberta ? 'Aberta' : 'Fechada'}</span></h2><p class="mu sm" style="margin-top:4px">O cliente assina e paga em <a href="${site}" target="_blank" rel="noopener">${esc(site.replace(/^https?:\/\/|\/$/g, ''))}</a> e a conta abre sozinha.</p></div><button class="btn ${c.aberta ? '' : 'pri'}" id="asAbre">${c.aberta ? 'Fechar a venda' : 'Abrir a venda'}</button></div><p class="erro" id="asErro" role="alert" hidden></p></div>
    <div class="card" id="asLista"></div>${r.lista.length ? '<p class="mu sm" style="margin-top:12px">O cliente em atraso recebe o aviso por e-mail no 3º dia. A conta só é suspensa depois do 5º dia e pelo menos 2 dias depois do aviso, como diz o contrato.</p>' : ''}`;
  const recarregar = () => { if (el.isConnected) telaAssinaturas(C, el); };
  el.querySelector('#asAbre').onclick = async e => {
    if (!confirm(c.aberta ? 'Fechar a venda pelo site? Quem já assinou continua normal.' : 'Abrir a venda pelo site? A partir de agora qualquer pessoa pode assinar e pagar.')) return;
    const b = e.target, er = el.querySelector('#asErro'); b.disabled = true; er.hidden = true;
    try { await C.funcao('assinar', { acao: 'equipe_config', aberta: !c.aberta }); toast(c.aberta ? 'Venda fechada' : 'Venda aberta'); recarregar(); } catch (x) { er.textContent = x.message; er.hidden = false; b.disabled = false; }
  };
  C.tabela(el.querySelector('#asLista'), {
    chave: 'assinaturas', dados: r.lista, um: 'assinatura', muitos: 'assinaturas', busca: a => [a.cliente, a.rep, a.email, so(a.whats)].join(' '),
    filtros: [['ativas', 'Ativas', a => a.status === 'ativa' && !a.cancelado_em], ['atraso', 'Em atraso', a => atrasada(a, r.hoje)], ['erro', 'Com problema', a => a.erro || dobro(a)], ['esperando', 'Não pagaram ainda', a => a.status === 'aguardando'], ['saiu', 'Canceladas e encerradas', a => a.cancelado_em || ['encerrada', 'abandonada'].includes(a.status)]],
    ordens: [['novo', 'Mais novas', (a, b) => b.criado_em.localeCompare(a.criado_em)], ['valor', 'Maior mensalidade', (a, b) => b.total - a.total], ['nome', 'Nome do cliente', (a, b) => a.cliente.localeCompare(b.cliente)]],
    colunas: ['Cliente', 'Situação', 'Mensalidade', ''],
    linha: a => { const f = aberta(a), atraso = atrasada(a, r.hoje), [t, k] = SIT[a.status], ruim = m => `<br><small style="color:var(--badt)">${m}</small>`; return `<td><b>${esc(a.cliente)}</b><br><small class="mu">${a.caixas_ligados} de ${vezes(a.caixas, 'caixa ligado', 'caixas ligados')}</small></td>
      <td><span class="pill ${a.cancelado_em ? 'warn' : k}">${a.cancelado_em && a.status !== 'encerrada' ? 'Cancelada, até ' + mes(a.ultima_competencia) : t}</span>${atraso ? ruim(`Venceu em ${dia(f.vencimento)}${f.recusa ? ': ' + esc(f.recusa) : ''}`) : ''}${a.erro ? ruim(esc(a.erro)) : ''}${dobro(a) ? ruim('Pagou em dobro: devolver no Mercado Pago') : ''}</td>
      <td class="num">${reais(a.total)}<br><small class="mu">${a.forma === 'cartao' ? 'Cartão' : 'Pix'}</small></td>
      <td class="fim"><div class="row">${atraso ? `<a class="btn sm" target="_blank" rel="noopener" data-av href="${esc(cobrar(a, f))}">${a.avisado_em ? 'Avisar de novo' : 'Avisar atraso'}</a>` : ''}<button class="btn sm" data-cp>Copiar link</button>${['ativa', 'suspensa'].includes(a.status) && !a.cancelado_em ? '<button class="btn sm" data-can>Cancelar</button>' : ''}</div></td>`; },
    ligar: (tr, a) => {
      tr.querySelector('[data-cp]').onclick = () => C.copiar(link(a.token));
      // o cliente pediu por WhatsApp ou e-mail: o contrato conta a data do pedido dele
      const can = tr.querySelector('[data-can]'); if (can) can.onclick = async () => {
        const d = prompt(`Cancelar a assinatura de ${a.cliente}.\nEm que dia o cliente pediu? (dia/mês/ano)`, dia(r.hoje)); if (d === null) return;
        const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d.trim()); if (!m) return toast('Use o formato 05/02/2027');
        can.disabled = true;
        try { const x = await C.funcao('assinar', { acao: 'equipe_cancelar', id: a.id, data: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` }); toast(`Cancelada. Última mensalidade: ${mes(x.ultima_competencia)}`); recarregar(); } catch (e) { can.disabled = false; toast(e.message); }
      };
      const av = tr.querySelector('[data-av]'); if (av) av.onclick = () => { C.funcao('assinar', { acao: 'equipe_avisado', id: a.id }).then(() => toast('Aviso registrado'), e => toast(e.message)); };
    },
    vazio: 'Nenhuma assinatura pelo site ainda.',
  });
}

export async function telaConfig(C, el) {
  const { esc } = C, [{ config: c }, m] = await Promise.all([C.funcao('assinar', { acao: 'equipe_lista' }), C.funcao('email', { acao: 'ver' }).catch(() => null)]);
  const campo = (id, rot, val = '', extra = '') => `<label class="f">${rot}<input id="as_${id}" value="${esc(val ?? '')}" ${extra}></label>`;
  const dias = m?.ligado && m.vence ? Math.ceil((Date.parse(m.vence + 'T12:00:00') - Date.now()) / 864e5) : null, diaBr = m?.vence?.split('-').reverse().join('/');
  const vence = dias == null ? null : { perto: dias <= 30, texto: dias < 0 ? `A chave venceu em ${diaBr}. Os e-mails pararam: crie outra na Microsoft e cole aqui.` : dias <= 30 ? `A chave vence em ${diaBr}. Crie outra na Microsoft e cole aqui antes disso.` : `A chave vale até ${diaBr}.` };
  const dinheiro = v => (v / 100).toFixed(2).replace('.', ',');
  el.innerHTML = C.cab('Cobrança e preço', 'Conta que recebe as mensalidades, quem assina o contrato e o preço da venda pelo site.')
    + `<form id="asForm"><div class="card"><div class="cab"><h2>Conta que recebe: Mercado Pago da INOV 360</h2><p class="mu sm">${c.token_final ? `Conta ${esc(c.conta || '')}, chave ${esc(c.token_final)}.` : 'Ainda não cadastrada.'} As chaves ficam no cofre e não voltam para a tela.</p></div>
      <div class="g3">${campo('access_token', 'Access Token de produção', '', `type="password" autocomplete="off" placeholder="${c.token_final ? 'Cadastrado. Cole outro para trocar' : 'APP_USR-…'}"`)}${campo('public_key', 'Public Key de produção', '', `autocomplete="off" placeholder="${c.public_key ? 'Cadastrada. Cole outra para trocar' : 'APP_USR-…'}"`)}${campo('webhook_secret', 'Assinatura secreta do webhook', '', `type="password" autocomplete="off" placeholder="${c.webhook ? 'Cadastrada. Cole outra para trocar' : 'Página de Webhooks'}"`)}</div>
      <p class="sm" style="margin:16px 0 6px"><b>Endereço do webhook</b>, com os eventos Order (Mercado Pago) e Planos e assinaturas:</p><div class="row"><code style="flex:1;min-width:220px;overflow-wrap:anywhere;font-size:13px">${esc(c.url_webhook)}</code><button type="button" class="btn sm" id="asUrl">Copiar</button></div></div>
    <div class="card"><div class="cab"><h2>Quem assina o contrato pela INOV 360</h2></div><div class="g3">${campo('contratada_rep', 'Representante legal', c.contratada_rep, 'maxlength="120"')}${campo('contratada_rep_cpf', 'CPF do representante', c.contratada_rep_cpf, 'inputmode="numeric" maxlength="14"')}${campo('contratada_endereco', 'Endereço com complemento e CEP', c.contratada_endereco, 'maxlength="240"')}</div></div>
    <div class="card"><div class="cab"><h2>Preço por caixa</h2><p class="mu sm">Vale para quem assinar a partir de agora. Quem já assinou continua com o preço dele.</p></div><div class="g3">${campo('preco', 'Campanha (R$)', dinheiro(c.preco), 'inputmode="decimal"')}${campo('preco_normal', 'Preço normal (R$)', dinheiro(c.preco_normal), 'inputmode="decimal"')}${campo('vagas', 'Assinaturas no preço de campanha', c.vagas, 'inputmode="numeric"')}</div></div>
    <p class="erro" id="asErro" role="alert" style="margin:12px 0"></p><div class="row" style="justify-content:flex-end"><button class="btn pri" type="submit">Salvar</button></div></form>`
    + (m ? `<form id="emForm" class="card" style="margin-top:16px"><div class="cab"><h2>E-mail que o PagNow envia</h2><p class="mu sm">${m.ligado ? `Ligado: códigos de contrato, senhas e avisos saem de ${esc(m.usuario)}.` : `Falta a chave da Microsoft para os e-mails saírem de ${esc(m.usuario)}.`} A chave fica no cofre e não volta para a tela.</p>${vence ? `<p class="${vence.perto ? 'erro' : 'mu'} sm">${vence.texto}</p>` : ''}</div>
      <div class="g3"><label class="f">Chave da Microsoft (coluna Valor)<input id="em_chave" type="password" maxlength="200" autocomplete="off" placeholder="${m.ligado ? 'Cadastrada. Cole outra para trocar' : 'Cole aqui'}"></label><label class="f">A chave vale até<input id="em_vence" type="date"></label></div>
      <p class="erro" id="emErro" role="alert" style="margin:12px 0"></p><div class="row" style="justify-content:flex-end">${m.ligado ? '<button class="btn" type="button" id="emTeste">Enviar um teste para mim</button>' : ''}<button class="btn pri" type="submit">${m.ligado ? 'Trocar a chave' : 'Ligar o e-mail'}</button></div></form>` : '');
  const q = s => el.querySelector(s), cent = v => { const s = String(v).replace(/[^\d,.]/g, ''); return Math.round(Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) * 100); };
  q('#asUrl').onclick = () => C.copiar(c.url_webhook);
  if (m) q('#emForm').onsubmit = async e => {
    e.preventDefault(); const b = q('#emForm [type=submit]'), t = b.textContent; b.disabled = true; b.textContent = 'Conferindo…'; q('#emErro').textContent = '';
    try { await C.funcao('email', { acao: 'guardar', chave: q('#em_chave').value.trim(), vence: q('#em_vence').value }); C.toast('E-mail ligado'); if (el.isConnected) telaConfig(C, el); }
    catch (x) { q('#emErro').textContent = x.message; b.disabled = false; b.textContent = t; }
  };
  if (q('#emTeste')) q('#emTeste').onclick = async () => {
    const b = q('#emTeste'); b.disabled = true; q('#emErro').textContent = '';
    try { const x = await C.funcao('email', { acao: 'testar' }); C.toast(`Teste enviado para ${x.para}`); } catch (x) { q('#emErro').textContent = x.message; }
    b.disabled = false;
  };
  q('#asForm').onsubmit = async e => {
    e.preventDefault(); const b = q('#asForm [type=submit]'); b.disabled = true; q('#asErro').textContent = '';
    try {
      await C.funcao('assinar', { acao: 'equipe_config', ...Object.fromEntries(['access_token', 'public_key', 'webhook_secret', 'contratada_rep', 'contratada_rep_cpf', 'contratada_endereco'].map(i => [i, q('#as_' + i).value.trim()])), preco: cent(q('#as_preco').value), preco_normal: cent(q('#as_preco_normal').value), vagas: Number(q('#as_vagas').value) });
      C.toast('Salvo'); if (el.isConnected) telaConfig(C, el);
    } catch (x) { q('#asErro').textContent = x.message; b.disabled = false; }
  };
}
