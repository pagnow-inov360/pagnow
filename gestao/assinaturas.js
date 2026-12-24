// Configurações › Assinatura: para o dono que assinou pelo site (pagar, trocar cartão, cancelar). A parte da equipe PagNow fica em pagnow/assinaturas.js.
// Os dados vêm da função "assinar"; as tabelas não abrem para o navegador.

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mes = d => MESES[+d.slice(5, 7) - 1] + ' de ' + d.slice(0, 4), dia = d => d.split('-').reverse().join('/');
const reais = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const link = t => new URL('../assinar/?a=' + t, location.href).href;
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
