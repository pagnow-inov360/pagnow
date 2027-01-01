// Recuperar o acesso ao Painel de um cliente, a partir do chamado do suporte. Só nos três motivos abaixo, depois de confirmar
// quem é a pessoa. As regras ficam no banco (equipe_acesso_reservar) e a troca é feita pela função "acesso" do servidor.
import { quando, tel, zap } from './util.js';

const MOTIVOS = [
  ['email', 'E-mail esquecido ou trocado', 'O link da nova senha vai para o e-mail do login. O código do celular continua o mesmo.'],
  ['celular', 'Perdeu o celular do código', 'O código antigo é apagado. A pessoa entra com a mesma senha e lê um QR novo.'],
  ['senha', 'Não consegue usar o “Esqueci minha senha”', 'Você envia o link da nova senha no WhatsApp já cadastrado. O código do celular continua o mesmo.'],
];
const PROVAS = [['ligacao', 'Liguei para um telefone do cadastro e a pessoa confirmou'], ['video', 'Chamada de vídeo com documento com foto'], ['conhecido', 'Conheço a pessoa e falei com ela']];
const papel = p => p === 'dono' ? 'Dono(a)' : 'Gerente';
const NOME = { email: 'E-mail', celular: 'Celular', senha: 'Nova senha' };

export async function recuperarAcesso(C, chamado, depois, empresa = null) {
  const { esc, $ } = C;
  C.modal('<h2>Recuperar acesso</h2><p class="mu sm">Carregando…</p>');
  let d, clientes = [];
  try {
    d = await C.rpc('equipe_acesso_ver', { p_chamado: chamado.id, p_empresa: empresa });
    if (!d.empresa) clientes = await C.rpc('equipe_clientes');
  } catch (e) { C.modal(`<h2>Recuperar acesso</h2><p class="erro" role="alert">${esc(e.message)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Fechar</button></div>`); return; }

  if (!d.empresa) {
    C.modal(`<h2>Recuperar acesso</h2><p class="mu">Este chamado ainda não tem cliente. Escolha de quem é o Painel, só depois de conferir o CNPJ com a pessoa.</p>
      <label class="f">Cliente<select id="aCli"><option value="">Escolha</option>${clientes.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('')}</select></label>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="aSeg" disabled>Continuar</button></div>`);
    $('#aCli').onchange = e => { $('#aSeg').disabled = !e.target.value; };
    $('#aSeg').onclick = () => recuperarAcesso(C, chamado, depois, $('#aCli').value);
    return;
  }

  const podem = d.logins.filter(l => !l.equipe), fone = chamado.entrada?.telefone_completo || '', { contato } = d;
  C.modal(`<h2>Recuperar acesso</h2>
    <div class="dados"><div><span>Cliente</span><b>${esc(d.empresa.nome)}</b></div><div><span>Quem pediu</span><b>${esc(chamado.entrada?.nome || 'Não informado')}</b></div><div><span>WhatsApp do pedido</span><b class="num">${esc(tel(fone))}</b></div></div>
    <p>${contato ? `<span class="pill ok">Número do cadastro</span> <span class="mu sm">${esc(contato.nome)}, ${papel(contato.papel)}, desde ${quando(contato.desde)}</span>` : '<span class="pill bad">Número fora do cadastro</span> <span class="mu sm">Confirme por um telefone do cadastro, não por este.</span>'}</p>
    ${d.telefones.length ? `<p class="mu sm">Telefones do cadastro: <b class="num" style="color:var(--ink)">${[...new Set(d.telefones.map(tel))].map(esc).join(' · ')}</b></p>` : ''}
    ${podem.length ? `<form id="aForm" class="acesso">
      <label class="f">Login de quem perdeu o acesso<select name="user" required>${podem.length > 1 ? '<option value="">Escolha</option>' : ''}${podem.map(l => `<option value="${esc(l.user_id)}">${esc(l.nome ? `${l.nome} · ${l.email}` : l.email)} (${papel(l.papel)})</option>`).join('')}</select></label>
      <p class="mu sm" id="aInfo"></p>
      <fieldset><legend>O que aconteceu</legend>${MOTIVOS.map(([k, n, t]) => `<label class="op"><input type="radio" name="tipo" value="${k}" required><span><b>${n}</b><small>${t}</small></span></label>`).join('')}</fieldset>
      <label class="f" id="aNovo" hidden>E-mail novo (deixe vazio se a pessoa só esqueceu qual era)<input type="email" name="email_novo" autocomplete="off" maxlength="120"></label>
      <fieldset><legend>Como você confirmou quem é</legend>${PROVAS.map(([k, n]) => `<label class="op"><input type="radio" name="prova" value="${k}" required><span>${n}</span></label>`).join('')}<small class="mu" id="aVideo" hidden>Celular perdido: quem está com o aparelho atenderia a ligação. Confirme por vídeo.</small></fieldset>
      <p class="mu sm">As sessões abertas desse login caem, e os(as) outros(as) donos(as) recebem um aviso por e-mail.</p>
      <p class="erro" role="alert"></p>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-close>Cancelar</button><button class="btn pri">Liberar acesso</button></div></form>`
    : '<p class="mu">Este cliente não tem login que possa ser recuperado por aqui.</p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Fechar</button></div>'}
    ${d.historico.length ? `<details><summary class="sm">Liberações anteriores (${d.historico.length})</summary>${d.historico.map(h => `<p class="mu sm"><b class="num">${quando(h.em)}</b> ${NOME[h.tipo]}: ${esc(h.email)}${h.email_novo ? ' para ' + esc(h.email_novo) : ''}</p>`).join('')}</details>` : ''}`);
  const form = $('#aForm');
  if (!form) return;
  const f = form.elements, erro = form.querySelector('.erro');
  const pintar = () => {
    const l = podem.find(x => x.user_id === f.user.value), t = f.tipo.value;
    $('#aInfo').textContent = l ? `${l.ultimo ? 'Último acesso em ' + quando(l.ultimo) : 'Nunca entrou'}. ${l.codigo ? 'Código do celular ligado.' : 'Sem código do celular.'}` : '';
    $('#aNovo').hidden = t !== 'email'; $('#aVideo').hidden = t !== 'celular';
    const lig = [...f.prova].find(r => r.value === 'ligacao'); lig.disabled = t === 'celular'; if (lig.disabled) lig.checked = false;
  };
  form.onchange = pintar; pintar();
  form.onsubmit = async e => {
    e.preventDefault(); erro.textContent = '';
    const l = podem.find(x => x.user_id === f.user.value), b = form.querySelector('.btn.pri'), novo = f.tipo.value === 'email' ? f.email_novo.value.trim() : '';
    if (!confirm(`Liberar o acesso de ${l.email}?\n\n${MOTIVOS.find(m => m[0] === f.tipo.value)[1]}${novo ? '\nO login passa a ser ' + novo : ''}`)) return;
    b.disabled = true;
    try { pronto(C, await C.funcao('acesso', { acao: 'liberar', chamado: chamado.id, empresa: d.empresa.id, user: l.user_id, tipo: f.tipo.value, prova: f.prova.value, email_novo: novo || null })); depois(); }
    catch (x) { erro.textContent = x.message; b.disabled = false; }
  };
}

// recado pronto para a conversa: a pessoa recebe o próximo passo no WhatsApp
function pronto(C, r) {
  const { esc, $ } = C, PAINEL = 'https://app.pagnow.com.br/gestao/', dica = r.email.replace(/^(.{2}).*(@.+)$/, '$1•••$2');
  const esqueci = `Abra ${PAINEL}, toque em "Esqueci minha senha" e use o e-mail ${dica}.`;
  const msg = r.tipo === 'celular' ? `Seu acesso ao Painel do PagNow está liberado. Entre em ${PAINEL} com o mesmo e-mail e senha e leia o QR novo com o aplicativo autenticador.`
    : r.tipo === 'senha' ? (r.link ? `Este é o link para criar a nova senha do Painel do PagNow. Ele vale uma vez só e por pouco tempo: ${r.link}` : `Seu acesso ao Painel do PagNow está liberado. ${esqueci}`)
    : r.enviado && !r.sem_link ? `Enviamos para ${dica} o link para criar a nova senha do Painel do PagNow. Confira também o spam.` : `Seu acesso ao Painel do PagNow está liberado. ${esqueci}`;
  C.modal(`<h2>Acesso liberado</h2><p class="mu">${r.tipo === 'email' && !r.enviado ? 'A troca valeu, mas o e-mail não saiu. ' : ''}Agora avise a pessoa. O recado abaixo já diz o que ela faz.</p>
    <p class="recado">${esc(msg)}</p>
    ${r.sem_aviso?.length ? `<p class="sm"><span class="pill warn">Aviso não enviado</span> O e-mail do PagNow não saiu. Avise você mesmo(a): ${r.sem_aviso.map(esc).join(', ')}.</p>` : ''}
    <p class="mu sm">Quando ela disser que entrou, marque o chamado como resolvido.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Fechar</button><button class="btn" id="aCopia">Copiar recado</button>${r.telefone ? `<a class="btn pri" target="_blank" rel="noopener" href="${esc(zap(r.telefone, msg))}">Enviar no WhatsApp</a>` : ''}</div>`);
  $('#aCopia').onclick = () => C.copiar(msg);
}
