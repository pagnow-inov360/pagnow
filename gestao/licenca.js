// Teste grátis de 30 dias: faixa com os dias que faltam e tela de fim do teste.
// A licença fica em empresas.licenca / teste_ate / teste_modo e só o servidor muda (gatilho no banco).
// No fim do prazo o banco pausa os caixas da empresa (licencas_vencer, a cada 10 min); aqui o Painel fecha junto.
const WHATS = '5585999017203';
const PRECO = 'R$ 169 por loja/mês na Campanha 2027 (preço normal R$ 234)';

export function estado(emp) {
  const lic = emp?.licenca || 'ativa';
  if (lic === 'ativa') return { tipo: 'ativa' };
  const ate = emp.teste_ate ? new Date(emp.teste_ate) : null;
  const ms = ate ? ate - Date.now() : -1;
  if (lic === 'bloqueada' || lic === 'vencida' || ms <= 0) return { tipo: 'fim', simulado: emp.teste_modo === 'simulado' };
  return { tipo: 'teste', dias: Math.max(1, Math.ceil(ms / 86400000)), ate, simulado: emp.teste_modo === 'simulado' };
}

const linkAssinar = (emp) => 'https://wa.me/' + WHATS + '?text=' + encodeURIComponent(
  `Olá! Quero assinar o PagNow para a empresa ${emp.nome_exibicao || emp.razao_social || ''}.`);

function css() {
  if (document.getElementById('licCss')) return;
  const s = document.createElement('style'); s.id = 'licCss';
  s.textContent = `
  #licbar{padding:64px 32px 0}@media(max-width:900px){#licbar{padding:16px 16px 0}}#licbar:empty{display:none}
  .licbar{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:0;padding:12px 14px 12px 16px;border-radius:14px;
    background:linear-gradient(90deg,rgba(255,214,10,.14),rgba(255,214,10,.04));border:1px solid rgba(255,214,10,.35)}
  .licbar .dias{display:grid;place-items:center;min-width:52px;height:52px;border-radius:12px;background:var(--y);color:#0b0c0e;line-height:1}
  .licbar .dias b{font-size:22px;font-weight:800}.licbar .dias small{font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
  .licbar .txt{flex:1 1 260px;min-width:0}.licbar .txt b{display:block;font-size:15px}.licbar .txt span{color:var(--mu);font-size:13px}
  .licbar .acs{display:flex;gap:8px;flex-wrap:wrap}
  .licbar .acs .btn{min-height:40px;padding:0 18px}
  .licbar .demo{font-style:normal;display:inline-block;margin-left:8px;padding:2px 8px;border-radius:99px;background:var(--p3);color:var(--ink);font-size:11px;font-weight:700;vertical-align:2px}
  .licfim{max-width:520px}
  .licfim h1{font-size:26px;margin:0}.licfim ul{margin:0;padding-left:18px;color:var(--mu);display:grid;gap:6px}
  .licfim .preco{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.licfim .preco s{color:var(--mu);font-size:17px;font-weight:600;text-decoration-thickness:2px}.licfim .preco b{font-size:30px}.licfim .preco span{color:var(--mu)}`;
  document.head.appendChild(s);
}

// faixa no topo do Painel durante o teste (fica fora do <main>, que cada tela redesenha)
export function faixa(emp, alvo) {
  const e = estado(emp);
  if (e.tipo !== 'teste' || !alvo) return;
  css();
  alvo.innerHTML = '';
  const d = document.createElement('div'); d.className = 'licbar';
  const ate = e.ate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  d.innerHTML = `<div class="dias"><b>${e.dias}</b><small>${e.dias === 1 ? 'dia' : 'dias'}</small></div>
    <div class="txt"><b>Teste grátis até ${ate}${e.simulado ? '<span class="demo">Demonstração</span>' : ''}</b>
    <span>${e.simulado ? 'Produtos e vendas de exemplo para você explorar à vontade. ' : ''}Depois, ${PRECO}, sem taxa de implantação.</span></div>
    <div class="acs"><a class="btn pri sm" target="_blank" rel="noopener" href="${linkAssinar(emp)}">Assinar agora</a></div>`;
  alvo.appendChild(d);
}

// fim do teste: o Painel fica fechado até a assinatura (os dados continuam guardados)
export function telaFim({ $, esc, sb, logoPN }, emp) {
  css();
  const e = estado(emp);
  $('#raiz').innerHTML = `<div class="login"><div class="card licfim">
    <img class="pnlogo" src="${logoPN()}" alt="PagNow">
    <div><h1>Seu teste grátis terminou</h1>
    <p class="mu">${esc(emp.nome_exibicao || '')}: ${e.simulado ? 'o ambiente de demonstração' : 'seus produtos, vendas e configurações'} ficam guardados. Assine para continuar de onde parou.</p></div>
    <div class="preco"><s>R$ 234</s><b>R$ 169</b><span>por loja/mês · Campanha 2027 · sem implantação</span></div>
    <ul><li>Caixa de autoatendimento com Pix e maquininha</li><li>Painel, estoque, abastecimento e financeiro</li><li>Suporte pelo WhatsApp</li></ul>
    <a class="btn pri" target="_blank" rel="noopener" href="${linkAssinar(emp)}">Assinar pelo WhatsApp</a>
    <button class="lnk" type="button" id="licSair" style="justify-self:center">Sair</button>
  </div></div>`;
  $('#licSair').onclick = async () => { await sb.auth.signOut(); location.reload(); };
}
