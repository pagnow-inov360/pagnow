// Configurações › Suporte: quem pode pedir suporte pelo WhatsApp (Caio e Téo, do INOV Chat) e o histórico do que eles consultaram.
// Para a equipe PagNow (kit_admins) aparecem também as chaves dos atendentes e os chamados abertos de todas as empresas.
const SB_URL = 'https://gdnvjpmpfgautrmtkjmx.supabase.co';
const URL_SUPORTE = SB_URL + '/functions/v1/suporte';
const H = { chaveNova: null, adm: null };
const ACAO = { quem: 'Identificou o contato', lojas: 'Lojas e caixas', vendas: 'Vendas', produto: 'Produto', notas: 'Notas fiscais', pagamentos: 'Pagamentos', chamado: 'Chamado para a equipe', ocorrencia: 'Aviso da Bia (cliente na loja)', ocorrencias: 'Viu ocorrências abertas', resolver_ocorrencia: 'Resolveu ocorrência', pedir_ajuda: 'Pediu ajuda à equipe', planejar: 'Montou um plano', executar: 'Fez o plano autorizado', desfazer: 'Desfez um plano', cancelar_plano: 'Cancelou um plano', planos: 'Viu os planos' };
const SIT = { aguardando: ['Esperando o SIM', 'warn'], executado: ['Feito', 'ok'], desfeito: ['Desfeito', ''], cancelado: ['Cancelado', ''], expirado: ['Venceu sem resposta', ''], falhou: ['Não foi feito', 'bad'] };
const TIPO = { erro_sistema: 'Erro do sistema', dinheiro: 'Dinheiro', loja_parada: 'Loja parada', pessoa: 'Pediu uma pessoa', comercial: 'Comercial', ocorrencia_loja: 'Ocorrência na loja', outro: 'Outro' };
const quando = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const telBonito = t => { const d = String(t || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : t; };
const faltaTabela = e => /does not exist|não existe|schema cache/i.test(e?.message || '');

export async function cfgSuporte(C, el) {
  const { S } = C;
  if (H.adm === null) { const { data: u } = await C.sb.auth.getUser(); const { data } = u?.user ? await C.sb.from('kit_admins').select('user_id').eq('user_id', u.user.id).maybeSingle() : { data: null }; H.adm = !!data; }
  el.innerHTML = `<div class="card" id="supContatos" style="display:grid;gap:14px;max-width:760px;margin-top:16px"><h2 style="font-size:18px">Contatos do suporte</h2><p class="mu sm">Carregando…</p></div>
    <div class="card" id="supPlanos" style="display:grid;gap:12px;max-width:760px;margin-top:16px"><h2 style="font-size:18px">Mudanças feitas pelo suporte</h2><p class="mu sm">Carregando…</p></div>
    <div class="card" id="supHist" style="display:grid;gap:12px;max-width:760px;margin-top:16px"><h2 style="font-size:18px">Atendimentos do suporte</h2><p class="mu sm">Carregando…</p></div>
    ${H.adm ? `<div class="card" id="supChaves" style="display:grid;gap:14px;max-width:760px;margin-top:16px"><h2 style="font-size:18px">Chaves do suporte · equipe PagNow</h2><p class="mu sm">Carregando…</p></div>
    <div class="card" id="supChamados" style="display:grid;gap:12px;max-width:760px;margin-top:16px"><h2 style="font-size:18px">Chamados do suporte · todas as empresas</h2><p class="mu sm">Carregando…</p></div>` : ''}`;
  await Promise.all([contatos(C), planosSup(C), historico(C), H.adm ? chaves(C) : null, H.adm ? chamados(C) : null]);
  C.mostrar?.();
}

async function contatos(C) {
  const { $, esc, S } = C, box = $('#supContatos'); if (!box) return;
  const dono = S.papel === 'dono';
  const { data, error } = await C.sb.from('suporte_contatos').select('id,nome,telefone,papel,criado_em').eq('empresa_id', S.emp.id).eq('ativo', true).order('nome');
  if (!$('#supContatos')) return;
  const topo = `<h2 style="font-size:18px">Contatos do suporte</h2><p class="mu sm">Caio e Téo, do suporte PagNow no WhatsApp, só consultam e ajudam quem estiver nesta lista. Outro número consegue tirar dúvidas gerais, mas não vê nada da sua empresa.</p>`;
  if (error) { box.innerHTML = topo + `<p class="mu sm">${faltaTabela(error) ? 'O suporte está sendo ligado no servidor. Volte em alguns minutos.' : esc(error.message)}</p>`; return; }
  box.innerHTML = topo + (data.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Nome</th><th>WhatsApp</th><th>Papel</th><th></th></tr></thead><tbody>${data.map(c => `<tr>
      <td><b>${esc(c.nome)}</b></td><td class="num">${esc(telBonito(c.telefone))}</td><td>${c.papel === 'dono' ? 'Dono' : 'Gerente'}</td>
      <td style="text-align:right">${dono ? `<button class="btn sm" data-tira="${c.id}">Tirar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="vazio">Ninguém cadastrado ainda. Sem contato na lista, o suporte não consegue ver os dados da empresa.</p>')
    + (dono ? `<details ${data.length ? '' : 'open'}><summary style="cursor:pointer;font-weight:600">Adicionar contato</summary>
      <div class="row" style="gap:12px;flex-wrap:wrap;align-items:end;margin-top:12px">
        <label class="f" style="flex:1;min-width:180px">Nome<input id="supNome" maxlength="60" placeholder="Ex.: Ana Paula"></label>
        <label class="f" style="width:190px">WhatsApp com DDD<input id="supTel" inputmode="tel" placeholder="(85) 99999-9999"></label>
        <label class="f" style="width:140px">Papel<select id="supPapel"><option value="gerente">Gerente</option><option value="dono">Dono</option></select></label>
        <button class="btn pri" id="supAdd">Adicionar</button></div></details>` : '<p class="mu sm">Só o dono adiciona e tira contatos.</p>');
  box.querySelectorAll('[data-tira]').forEach(b => b.onclick = async () => {
    if (!confirm('Tirar este contato? O suporte deixa de ver os dados da empresa quando ele chamar.')) return;
    const { error: e } = await C.sb.rpc('suporte_contato_tirar', { p_id: b.dataset.tira });
    C.toast(e ? e.message : 'Contato tirado'); contatos(C);
  });
  if ($('#supAdd')) $('#supAdd').onclick = async e => {
    const nome = $('#supNome').value.trim(), tel = $('#supTel').value.replace(/\D/g, '');
    if (!nome) { C.toast('Escreva o nome'); return; }
    if (tel.length < 10) { C.toast('WhatsApp com DDD, só números'); return; }
    e.target.disabled = true;
    const { error: er } = await C.sb.rpc('suporte_contato_salvar', { p_empresa: S.emp.id, p_nome: nome, p_telefone: tel, p_papel: $('#supPapel').value });
    if (er) { C.toast(er.message); e.target.disabled = false; return; }
    C.toast('Contato adicionado'); contatos(C);
  };
  C.mostrar?.();
}

// planos do suporte: o que foi pedido, quem autorizou, o que foi feito e o botão Desfazer (7 dias)
async function planosSup(C) {
  const { $, esc, S } = C, box = $('#supPlanos'); if (!box) return;
  const { data, error } = await C.sb.from('suporte_planos').select('id,atendente,contato_nome,telefone,resumo,status,autorizacao,criado_em,executado_em,desfeito_em,desfeito_por,expira_em,erro,resultado').eq('empresa_id', S.emp.id).order('criado_em', { ascending: false }).limit(30);
  if (!$('#supPlanos')) return;
  const topo = `<h2 style="font-size:18px">Mudanças feitas pelo suporte</h2><p class="mu sm">Caio e Téo só mudam algo depois de mandar o plano no WhatsApp e o dono ou gerente responder SIM com o código. Tudo é feito de uma vez e dá para desfazer por 7 dias.</p>`;
  if (error) { box.innerHTML = topo + `<p class="mu sm">${faltaTabela(error) ? 'Esta parte está sendo ligada no servidor.' : esc(error.message)}</p>`; return; }
  const passos = r => String(r.resumo || '').split('\n').filter(l => /^\d+\. /.test(l));
  const sit = r => r.status === 'aguardando' && new Date(r.expira_em) < new Date() ? 'expirado' : r.status;
  const pode = r => r.status === 'executado' && Date.now() - new Date(r.executado_em) < 7 * 864e5;
  box.innerHTML = topo + (data.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Quando</th><th>Pedido por</th><th>Plano</th><th></th></tr></thead><tbody>${data.map(r => { const [t, c] = SIT[sit(r)] || [sit(r), '']; return `<tr>
    <td class="num"><small>${quando(r.criado_em)}</small></td>
    <td>${esc(r.contato_nome || '')}<br><small class="mu">${esc(r.atendente || '')}</small></td>
    <td><span class="pill ${c}">${esc(t)}</span><ol style="margin:6px 0 0 18px;padding:0">${passos(r).map(l => `<li><small>${esc(l.replace(/^\d+\. /, ''))}</small></li>`).join('')}</ol>`
      + (r.autorizacao ? `<small class="mu">Autorização: “${esc(r.autorizacao)}”</small>` : '')
      + (r.desfeito_em ? `<br><small class="mu">Desfeito em ${quando(r.desfeito_em)} por ${esc(r.desfeito_por || '')}</small>` : '')
      + (r.erro && r.status !== 'desfeito' ? `<br><small class="mu">${esc(r.erro)}</small>` : '') + `</td>
    <td style="text-align:right">${pode(r) ? `<button class="btn sm" data-desfaz="${r.id}">Desfazer</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`
    : '<p class="vazio">Nenhuma mudança feita pelo suporte ainda.</p>');
  box.querySelectorAll('[data-desfaz]').forEach(b => b.onclick = async () => {
    if (!confirm('Desfazer este plano? Tudo o que ele mudou volta como era antes.')) return;
    b.disabled = true;
    const { data: r, error: e } = await C.sb.rpc('suporte_plano_desfazer', { p_id: b.dataset.desfaz });
    if (e) { C.toast(e.message); b.disabled = false; return; }
    C.toast((r?.avisos || []).length ? 'Desfeito, com avisos: ' + r.avisos.join(' ') : 'Desfeito: tudo voltou como era'); planosSup(C);
  });
  C.mostrar?.();
}

async function historico(C) {
  const { $, esc, S } = C, box = $('#supHist'); if (!box) return;
  const { data, error } = await C.sb.from('suporte_registros').select('id,atendente,telefone,acao,entrada,ok,chamado,tipo_chamado,resolvido_em,criado_em').eq('empresa_id', S.emp.id).order('criado_em', { ascending: false }).limit(60);
  if (!$('#supHist')) return;
  const topo = `<h2 style="font-size:18px">Atendimentos do suporte</h2><p class="mu sm">Tudo o que o suporte consultou ou registrou para a sua empresa, do mais novo para o mais antigo. Mudanças só acontecem com plano autorizado pelo WhatsApp (veja acima).</p>`;
  if (error) { box.innerHTML = topo + `<p class="mu sm">${faltaTabela(error) ? 'O suporte está sendo ligado no servidor.' : esc(error.message)}</p>`; return; }
  const ver = r => r.acao === 'chamado' ? esc(r.entrada?.resumo || '') : esc([r.entrada?.loja, r.entrada?.busca, r.entrada?.status].filter(Boolean).join(' · '));
  box.innerHTML = topo + (data.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Quando</th><th>Atendente</th><th>O quê</th><th>Detalhe</th></tr></thead><tbody>${data.map(r => `<tr>
    <td class="num"><small>${quando(r.criado_em)}</small></td><td>${esc(r.atendente || '')}<br><small class="mu num">${esc(r.telefone || '')}</small></td>
    <td>${esc(ACAO[r.acao] || r.acao)}${r.chamado ? ` <span class="pill ${r.resolvido_em ? 'ok' : 'warn'}">${r.resolvido_em ? 'resolvido' : esc(TIPO[r.tipo_chamado] || 'aberto')}</span>` : r.ok ? '' : ' <span class="pill bad">falhou</span>'}</td>
    <td><small>${ver(r)}</small></td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhum atendimento ainda.</p>');
  C.mostrar?.();
}

async function chaves(C) {
  const { $, esc } = C, box = $('#supChaves'); if (!box) return;
  const { data, error } = await C.sb.from('suporte_chaves').select('id,nome,fim,ativo,criado_em,ultimo_uso_em').eq('ativo', true).order('criado_em');
  if (!$('#supChaves')) return;
  const topo = `<h2 style="font-size:18px">Chaves do suporte · equipe PagNow</h2><p class="mu sm">Uma chave para cada atendente do INOV Chat. Ela vale para todas as empresas, mas cada conversa só enxerga a empresa do WhatsApp que está falando. Só a equipe PagNow vê este quadro.</p>`;
  if (error) { box.innerHTML = topo + `<p class="mu sm">${faltaTabela(error) ? 'O suporte está sendo ligado no servidor.' : esc(error.message)}</p>`; return; }
  const nova = H.chaveNova;
  box.innerHTML = topo + (nova ? `<div class="card" style="background:var(--p2);display:grid;gap:8px"><b>Chave criada. Copie agora: ela não aparece de novo.</b>
      <div class="row" style="gap:8px;flex-wrap:wrap"><code class="num" style="word-break:break-all;flex:1;min-width:240px">${esc(nova)}</code><button class="btn sm pri" id="supCopia">Copiar chave</button></div>
      <small class="mu">Endereço para o INOV Chat: <code>${esc(URL_SUPORTE)}</code> · método POST · cabeçalho <code>x-pagnow-chave</code> com a chave acima.</small></div>` : '')
    + (data.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Atendente</th><th>Último uso</th><th></th></tr></thead><tbody>${data.map(k => `<tr>
      <td><b>${esc(k.nome)}</b><br><small class="mu num">pns_…${esc(k.fim)}</small></td><td class="num"><small>${k.ultimo_uso_em ? quando(k.ultimo_uso_em) : 'ainda não usada'}</small></td>
      <td style="text-align:right"><button class="btn sm" data-off="${k.id}">Desligar</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhuma chave ativa.</p>')
    + `<div class="row" style="gap:12px;align-items:end;flex-wrap:wrap"><label class="f" style="width:220px">Atendente<input id="supKNome" maxlength="40" value="${data.some(k => k.nome === 'Caio') ? (data.some(k => k.nome === 'Téo') ? '' : 'Téo') : 'Caio'}"></label><button class="btn pri" id="supKCriar">Criar chave</button></div>`;
  if ($('#supCopia')) $('#supCopia').onclick = async () => { try { await navigator.clipboard.writeText(nova); C.toast('Chave copiada'); } catch { C.toast('Selecione a chave e copie'); } };
  box.querySelectorAll('[data-off]').forEach(b => b.onclick = async () => {
    if (!confirm('Desligar esta chave? O atendente para de consultar o PagNow na hora.')) return;
    const { error: e } = await C.sb.rpc('suporte_chave_desligar', { p_id: b.dataset.off });
    C.toast(e ? e.message : 'Chave desligada'); H.chaveNova = null; chaves(C);
  });
  $('#supKCriar').onclick = async e => {
    e.target.disabled = true;
    const { data: r, error: er } = await C.sb.rpc('suporte_chave_criar', { p_nome: $('#supKNome').value });
    if (er) { C.toast(er.message); e.target.disabled = false; return; }
    H.chaveNova = r.chave; chaves(C);
  };
  C.mostrar?.();
}

// ocorrência da Bia: loja, quantos clientes avisaram, resolução ou pedido de ajuda
function ocInfo(r, esc) {
  if (r.tipo_chamado !== 'ocorrencia_loja') return '';
  const e = r.entrada || {}, x = r.resultado || {}, n = (e.avisos || []).length;
  return `<br><small class="mu">${esc(e.loja || 'loja não informada')} · ${n} ${n === 1 ? 'aviso' : 'avisos'} de cliente</small>`
    + (x.resolucao ? `<br><small><b>Resolução (${esc(x.resolvido_por || '')}):</b> ${esc(x.resolucao)}</small>` : '')
    + (x.status === 'pediu_ajuda' ? `<br><small><span class="pill bad">Precisa de você</span> ${esc(x.pedido_por || '')}: ${esc(x.pedido_de_ajuda || '')}</small>` : '');
}

async function chamados(C) {
  const { $, esc } = C, box = $('#supChamados'); if (!box) return;
  const { data, error } = await C.sb.from('suporte_registros').select('id,atendente,telefone,entrada,resultado,tipo_chamado,criado_em,resolvido_em,empresas(nome_exibicao,razao_social)').eq('chamado', true).order('criado_em', { ascending: false }).limit(40);
  if (!$('#supChamados')) return;
  const topo = `<h2 style="font-size:18px">Chamados do suporte · todas as empresas</h2><p class="mu sm">O que Caio e Téo mandaram para a equipe e os avisos de clientes que a Bia passou ao suporte. Cada ocorrência mostra a resolução escrita por Caio ou Téo, ou o pedido de ajuda.</p>`;
  if (error) { box.innerHTML = topo + `<p class="mu sm">${esc(error.message)}</p>`; return; }
  box.innerHTML = topo + (data.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Quando</th><th>Empresa e contato</th><th>Chamado</th><th></th></tr></thead><tbody>${data.map(r => `<tr>
    <td class="num"><small>${quando(r.criado_em)}</small></td>
    <td>${esc(r.entrada?.empresa_nome || r.empresas?.nome_exibicao || r.empresas?.razao_social || r.entrada?.empresa_informada || 'Número não cadastrado')}<br><small class="mu num">${esc(r.entrada?.nome || '')} ${esc(telBonito(r.entrada?.telefone_completo || r.telefone))}</small></td>
    <td><span class="pill ${r.resolvido_em ? 'ok' : r.tipo_chamado === 'outro' || r.tipo_chamado === 'comercial' ? 'new' : 'warn'}">${esc(TIPO[r.tipo_chamado] || 'Outro')}</span><br><small>${esc(r.entrada?.resumo || '')}</small>${r.entrada?.detalhes ? `<br><small class="mu">${esc(r.entrada.detalhes)}</small>` : ''}${ocInfo(r, esc)}</td>
    <td style="text-align:right">${r.resolvido_em ? '<small class="mu">resolvido</small>' : `<button class="btn sm" data-res="${r.id}">Resolvido</button>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhum chamado.</p>');
  box.querySelectorAll('[data-res]').forEach(b => b.onclick = async () => {
    const { error: e } = await C.sb.rpc('suporte_chamado_resolver', { p_id: b.dataset.res });
    C.toast(e ? e.message : 'Chamado resolvido'); chamados(C);
  });
  C.mostrar?.();
}
