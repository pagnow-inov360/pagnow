// Configurações › Assinatura: para o dono que assinou pelo site (pagar, trocar cartão, cancelar) e, para a equipe PagNow (kit_admins), a venda pelo site.
// Os dados vêm da função "assinar"; as tabelas não abrem para o navegador.
import { souEquipe } from './contratos.js?v=2';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mes = d => MESES[+d.slice(5, 7) - 1] + ' de ' + d.slice(0, 4), dia = d => d.split('-').reverse().join('/');
const reais = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const link = t => new URL('../assinar/?a=' + t, location.href).href;
const so = v => String(v || '').replace(/\D/g, '');
const SIT = { aguardando: ['Não pagou ainda', 'warn'], ativa: ['Ativa', 'ok'], suspensa: ['Suspensa', 'bad'], encerrada: ['Encerrada', ''], abandonada: ['Desistiu', ''] };

async function api(C, acao, corpo = {}) {
  const { data } = await C.sb.auth.getSession();
  const r = await fetch(C.SB_URL + '/functions/v1/assinar', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session?.access_token }, body: JSON.stringify({ acao, ...corpo }) }).catch(() => null);
  if (!r) throw new Error('Sem internet. Tente de novo.');
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || 'Não deu certo agora. Tente de novo.');
  return j;
}

// devolve a função que desenha a aba, ou null se esta pessoa não tem o que ver aqui
export async function abaAssinatura(C) {
  if (await souEquipe(C)) return el => equipe(C, el);
  const { data } = await C.sb.rpc('assinatura_minha');
  return data ? el => cliente(C, el, data) : null;
}

function cliente(C, el, a) {
  const f = a.fatura, [t, k] = SIT[a.status];
  el.innerHTML = `<div class="card" data-cg="ass" style="max-width:720px;display:grid;gap:16px"><div class="row"><h2 style="font-size:18px;flex:1">Assinatura do PagNow</h2><span class="pill ${a.cancelado_em ? 'warn' : k}">${a.cancelado_em && a.status !== 'encerrada' ? 'Cancelada' : t}</span></div>
    <p class="mu sm">${a.cancelado_em && a.status !== 'encerrada' ? `O sistema continua liberado até o fim de ${mes(a.ultima_competencia)}, a última mensalidade.` : f ? `Mensalidade de ${mes(f.competencia)}: ${reais(f.valor)}, vencimento em ${dia(f.vencimento)}.` : 'Nenhuma mensalidade em aberto.'}</p>
    <p class="erro" id="assErro"></p>
    <div class="row" style="gap:10px;flex-wrap:wrap;justify-content:flex-end">${a.cancelado_em || a.status === 'encerrada' ? '' : '<button class="btn dang" id="assCanc">Cancelar assinatura</button>'}<a class="btn pri" style="text-decoration:none" target="_blank" rel="noopener" href="${link(a.token)}">Pagamentos e cartão</a></div></div>`;
  C.mostrar?.();
  const b = el.querySelector('#assCanc');
  if (b) b.onclick = async () => {
    if (!confirm('Cancelar a assinatura do PagNow?\n\nNão há multa. Você paga só a mensalidade do mês que vem e usa o sistema até o fim dele.')) return;
    b.disabled = true;
    try { await api(C, 'cancelar'); C.toast('Assinatura cancelada'); const { data } = await C.sb.rpc('assinatura_minha'); cliente(C, el, data); }
    catch (e) { el.querySelector('#assErro').textContent = e.message; b.disabled = false; }
  };
}

async function equipe(C, el) {
  const { esc, toast } = C;
  el.innerHTML = '<div class="card" data-cg="ass" style="max-width:920px"><p class="mu sm">Carregando…</p></div>'; C.mostrar?.();
  let r; try { r = await api(C, 'equipe_lista'); } catch (e) { el.innerHTML = `<div class="card" data-cg="ass" style="max-width:920px"><p class="mu sm">${esc(e.message)}</p></div>`; C.mostrar?.(); return; }
  const c = r.config, G = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:14px';
  const campo = (id, rot, val = '', extra = '') => `<label class="f">${rot}<input id="as_${id}" value="${esc(val ?? '')}" ${extra}></label>`;
  const aberta = a => (a.faturas || []).filter(f => f.status === 'aberta').sort((x, y) => x.competencia < y.competencia ? -1 : 1)[0];
  const pagam = r.lista.filter(a => a.status === 'ativa' && !a.cancelado_em);
  el.innerHTML = `<div class="card" data-cg="ass" style="max-width:920px;display:grid;gap:16px">
    <div class="row" style="gap:12px;flex-wrap:wrap"><div style="flex:1;min-width:240px"><h2 style="font-size:18px">Venda pelo site</h2><p class="mu sm" style="margin-top:4px">O cliente assina e paga em <a href="../assinar/" target="_blank" rel="noopener" style="color:inherit">app.pagnow.com.br/assinar</a> e a conta abre sozinha.</p></div><span class="pill ${c.aberta ? 'ok' : 'warn'}">${c.aberta ? 'Aberta' : 'Fechada'}</span><button class="btn ${c.aberta ? '' : 'pri'}" id="asAbre">${c.aberta ? 'Fechar a venda' : 'Abrir a venda'}</button></div>
    <p class="sm">${pagam.length} ${pagam.length === 1 ? 'assinatura ativa' : 'assinaturas ativas'}, ${reais(pagam.reduce((s, a) => s + a.total, 0))} por mês.</p>
    ${r.lista.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Cliente</th><th>Situação</th><th>Mensalidade</th><th></th></tr></thead><tbody>${r.lista.map((a, i) => { const f = aberta(a), atraso = f && a.status !== 'aguardando' && f.vencimento < r.hoje, [t, k] = SIT[a.status], dobro = (a.faturas || []).some(x => x.pago_em_dobro); return `<tr>
      <td><b>${esc(a.cliente)}</b><br><small class="mu">${a.caixas_ligados} de ${a.caixas} ${a.caixas === 1 ? 'caixa ligado' : 'caixas ligados'}</small></td>
      <td><span class="pill ${a.cancelado_em ? 'warn' : k}">${a.cancelado_em && a.status !== 'encerrada' ? 'Cancelada, até ' + mes(a.ultima_competencia) : t}</span>${atraso ? `<br><small style="color:var(--bad)">Venceu em ${dia(f.vencimento)}${f.recusa ? ': ' + esc(f.recusa) : ''}</small>` : ''}${a.erro ? `<br><small style="color:var(--bad)">${esc(a.erro)}</small>` : ''}${dobro ? '<br><small style="color:var(--bad)">Pagou em dobro: devolver no Mercado Pago</small>' : ''}</td>
      <td class="num">${reais(a.total)}<br><small class="mu">${a.forma === 'cartao' ? 'Cartão' : 'Pix'}</small></td>
      <td style="text-align:right"><div class="row" style="gap:8px;justify-content:flex-end;flex-wrap:wrap">${atraso && ['ativa', 'suspensa'].includes(a.status) ? `<a class="btn sm" style="text-decoration:none;color:var(--ink)" target="_blank" rel="noopener" data-av="${i}" href="${esc(cobrar(a, f))}">${a.avisado_em ? 'Avisar de novo' : 'Avisar atraso'}</a>` : ''}<button class="btn sm" data-cp="${i}">Copiar link</button></div></td></tr>`; }).join('')}</tbody></table></div>
      <p class="mu sm">Conta em atraso só é suspensa 5 dias depois do vencimento e 2 dias depois do seu aviso, como diz o contrato.</p>` : '<p class="vazio">Nenhuma assinatura pelo site ainda.</p>'}
  </div>
  <div class="card" data-cg="ass" style="max-width:920px;display:grid;gap:18px;margin-top:16px"><div><h2 style="font-size:18px">Conta que recebe: Mercado Pago da INOV 360</h2><p class="mu sm" style="margin-top:4px">${c.token_final ? `Conta ${esc(c.conta || '')}, chave ${esc(c.token_final)}.` : 'Ainda não cadastrada.'} As chaves ficam no cofre e não voltam para a tela.</p></div>
    <div style="${G}">${campo('access_token', 'Access Token de produção', '', `type="password" autocomplete="off" placeholder="${c.token_final ? 'Cadastrado. Cole outro para trocar' : 'APP_USR-…'}"`)}${campo('public_key', 'Public Key de produção', '', `autocomplete="off" placeholder="${c.public_key ? 'Cadastrada. Cole outra para trocar' : 'APP_USR-…'}"`)}${campo('webhook_secret', 'Assinatura secreta do webhook', '', `type="password" autocomplete="off" placeholder="${c.webhook ? 'Cadastrada. Cole outra para trocar' : 'Página de Webhooks'}"`)}</div>
    <div style="display:grid;gap:6px"><span class="sm"><b>Endereço do webhook</b>, com os eventos Order (Mercado Pago) e Planos e assinaturas:</span><div class="row" style="gap:10px;flex-wrap:wrap"><code style="flex:1;min-width:220px;overflow-wrap:anywhere;font-size:13px">${esc(c.url_webhook)}</code><button class="btn sm" id="asUrl">Copiar</button></div></div>
    <h3 style="font-size:15px">Quem assina o contrato pela INOV 360</h3>
    <div style="${G}">${campo('contratada_rep', 'Representante legal', c.contratada_rep, 'maxlength="120"')}${campo('contratada_rep_cpf', 'CPF do representante', c.contratada_rep_cpf, 'inputmode="numeric" maxlength="14"')}${campo('contratada_endereco', 'Endereço com complemento e CEP', c.contratada_endereco, 'maxlength="240"')}</div>
    <h3 style="font-size:15px">Preço por caixa</h3>
    <div style="${G}">${campo('preco', 'Campanha (R$)', (c.preco / 100).toFixed(2).replace('.', ','), 'inputmode="decimal"')}${campo('preco_normal', 'Preço normal (R$)', (c.preco_normal / 100).toFixed(2).replace('.', ','), 'inputmode="decimal"')}${campo('vagas', 'Assinaturas no preço de campanha', c.vagas, 'inputmode="numeric"')}</div>
    <p class="erro" id="asErro" role="alert"></p><div class="row" style="justify-content:flex-end"><button class="btn pri" id="asSalva">Salvar</button></div></div>`;
  C.mostrar?.();
  const q = s => el.querySelector(s), erro = m => { q('#asErro').textContent = m || ''; if (m) q('#asErro').scrollIntoView({ block: 'center' }); };
  const cent = v => { const s = String(v).replace(/[^\d,.]/g, ''); return Math.round(Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) * 100); };
  const copia = t => navigator.clipboard.writeText(t).then(() => toast('Copiado'), () => toast('Não deu para copiar'));
  q('#asUrl').onclick = () => copia(c.url_webhook);
  el.querySelectorAll('[data-cp]').forEach(b => b.onclick = () => copia(link(r.lista[+b.dataset.cp].token)));
  el.querySelectorAll('[data-av]').forEach(b => b.onclick = () => api(C, 'equipe_avisado', { id: r.lista[+b.dataset.av].id }).then(() => toast('Aviso registrado'), e => toast(e.message)));
  const mandar = async (b, corpo, msg) => { b.disabled = true; erro(); try { await api(C, 'equipe_config', corpo); toast(msg); equipe(C, el); } catch (e) { erro(e.message); b.disabled = false; } };
  q('#asSalva').onclick = e => mandar(e.target, { ...Object.fromEntries(['access_token', 'public_key', 'webhook_secret', 'contratada_rep', 'contratada_rep_cpf', 'contratada_endereco'].map(i => [i, q('#as_' + i).value.trim()])), preco: cent(q('#as_preco').value), preco_normal: cent(q('#as_preco_normal').value), vagas: Number(q('#as_vagas').value) }, 'Salvo');
  q('#asAbre').onclick = e => { if (!c.aberta || confirm('Fechar a venda pelo site? Quem já assinou continua normal.')) mandar(e.target, { aberta: !c.aberta }, c.aberta ? 'Venda fechada' : 'Venda aberta'); };
}
const cobrar = (a, f) => { const w = so(a.whats); return 'https://wa.me/' + (w.length <= 11 ? '55' : '') + w + '?text=' + encodeURIComponent(`Olá, ${String(a.rep).split(' ')[0]}! A mensalidade do PagNow de ${mes(f.competencia)} (${reais(f.valor)}) venceu em ${dia(f.vencimento)} e ainda não foi paga. Para o sistema não ser suspenso, regularize pelo link: ${link(a.token)}`); };
