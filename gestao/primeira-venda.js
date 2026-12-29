// Trilha sugerida "Primeiro produto e venda teste": no topo do Início de empresa nova, acima da Central de ações,
// até a primeira venda. Cada passo se marca sozinho pelos dados de verdade (produto, estoque, caixa e venda).
// Modo teste (locais.teste): ligado no passo 3 com o botão, desligado sozinho depois da venda, e a unidade volta ao estoque.
// Fica anotado em empresas.agente.onboarding: venda_teste {local, em} enquanto o modo teste está ligado e primeira_venda {em, venda} no fim.
// Loja com a conta do Mercado Pago conectada não usa o modo teste: a primeira venda é de valor baixo e pode ser estornada.
const DEMO = 'Venda de demonstração'; // vendas de exemplo que o cadastro cria sozinho
const OK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>';
let relogio = 0;

const certo = r => { if (r.error) throw new Error(r.error.message); return r.data; };
async function anotar(C, muda) {
  const { sb, S } = C, ag = certo(await sb.from('empresas').select('agente').eq('id', S.emp.id).single()).agente || {};
  const onboarding = { ...(ag.onboarding || {}), ...muda };
  certo(await sb.from('empresas').update({ agente: { ...ag, onboarding } }).eq('id', S.emp.id).select('id').single());
  return onboarding;
}
async function modoTeste(C, local, ligado) {
  // a anotação vem antes de ligar e sai depois de desligar: o modo teste nunca fica ligado sem o check-list saber
  if (ligado) await anotar(C, { venda_teste: { local, em: new Date().toISOString() } });
  certo(await C.sb.from('locais').update({ teste: ligado }).eq('id', local).eq('empresa_id', C.S.emp.id).select('id').single());
  if (!ligado) await anotar(C, { venda_teste: null });
}

// aberta: o check-list já está na tela, então a venda que chegou agora é a dele
async function ler(C, mp, aberta) {
  const { sb, S } = C, e = S.emp.id, demo = S.emp.teste_modo === 'simulado';
  const [emp, vend] = await Promise.all([
    sb.from('empresas').select('agente').eq('id', e).single(),
    sb.from('vendas').select('id,local_id,total,teste,finalizada_em').eq('empresa_id', e).eq('status', 'paga').or(`observacao.is.null,observacao.neq."${DEMO}"`).order('finalizada_em', { ascending: false }).limit(1)
  ]);
  const ob = certo(emp).agente?.onboarding || {}, venda = certo(vend)[0] || null;
  if (ob.primeira_venda || (venda && !ob.venda_teste && !aberta)) return null;
  const lojas = C.lojas(); if (!lojas.length) return null;
  const [dp, lt] = await Promise.all([
    sb.from('dispositivos').select('id,nome,local_id').eq('empresa_id', e).eq('ativo', true),
    sb.from('locais').select('id,teste').eq('empresa_id', e)
  ]);
  const disp = certo(dp), loja = lojas.find(l => l.id === ob.venda_teste?.local) || lojas.find(l => disp.some(d => d.local_id === l.id)) || lojas[0];
  const saldo = new Map(certo(await sb.from('saldos_estoque').select('produto_id,saldo').eq('empresa_id', e).eq('local_id', loja.id).gt('saldo', 0).limit(1000)).map(x => [x.produto_id, +x.saldo]));
  const preco = new Map(S.precos.filter(x => x.local_id === loja.id && x.ativo_no_mix && x.preco > 0).map(x => [x.produto_id, x.preco]));
  const ativos = S.produtos.filter(p => p.ativo), prontos = ativos.filter(p => preco.has(p.id)), tem = p => p.nao_controla_estoque || saldo.has(p.id);
  const prod = prontos.find(tem) || prontos[0] || null;
  return { ob, venda, loja, demo, mp: !!mp, prod, semPreco: prod ? null : ativos[0] || null, preco: prod && preco.get(prod.id), saldo: prod && saldo.get(prod.id), estoque: !!prod && tem(prod),
    caixa: disp.find(d => d.local_id === loja.id) || null, teste: !!certo(lt).find(l => l.id === loja.id)?.teste };
}

// depois da venda: desliga o modo teste e devolve ao estoque o que a venda teste baixou.
// O id da contagem é o da venda: repetir por queda de internet não devolve duas vezes.
async function concluir(C, d) {
  const { sb, S } = C, vt = d.ob.venda_teste;
  if (vt && !d.demo) {
    certo(await sb.from('locais').update({ teste: false }).eq('id', vt.local).eq('empresa_id', S.emp.id).select('id').single());
    const vendas = certo(await sb.from('vendas').select('id,venda_itens(produto_id,quantidade)').eq('empresa_id', S.emp.id).eq('local_id', vt.local).eq('status', 'paga').eq('teste', true).gte('finalizada_em', vt.em));
    for (const v of vendas) {
      const qtd = new Map();
      v.venda_itens.forEach(i => { if (!S.produtos.find(p => p.id === i.produto_id)?.nao_controla_estoque) qtd.set(i.produto_id, (qtd.get(i.produto_id) || 0) + +i.quantidade); });
      if (!qtd.size) continue;
      const s = new Map(certo(await sb.from('saldos_estoque').select('produto_id,saldo').eq('local_id', vt.local).in('produto_id', [...qtd.keys()])).map(x => [x.produto_id, +x.saldo]));
      certo(await sb.rpc('contar_estoque', { p: { id: v.id, origem_id: vt.local, obs: 'Devolução da venda teste', itens: [...qtd].map(([produto_id, q]) => ({ produto_id, qtd: (s.get(produto_id) || 0) + q })) } }));
    }
  }
  await anotar(C, { venda_teste: null, primeira_venda: { em: d.venda.finalizada_em, venda: d.venda.id } });
}

function passos(C, d) {
  const { esc, brl, bonito } = C, nome = d.prod ? esc(bonito(d.prod.nome)) : '', simula = d.demo || d.teste || !d.caixa;
  return [
    { c: 'Primeiro produto', t: 'Cadastre o primeiro produto', ok: !!d.prod, feito: `${nome}, ${brl(d.preco || 0)}.`,
      p: d.semPreco ? `Falta o preço de ${esc(bonito(d.semPreco.nome))} em ${esc(d.loja.nome)}. Sem preço ele não aparece no caixa.` : `Bastam o nome e o preço em ${esc(d.loja.nome)}. Foto, código de barras e dados fiscais podem entrar depois.`,
      a: `<button class="btn sm pri" data-pv="produto">${d.semPreco ? 'Pôr o preço' : 'Cadastrar produto'}</button>` },
    { c: 'Unidades na loja', t: 'Informe quantas unidades estão na loja', ok: d.estoque, feito: d.prod?.nao_controla_estoque ? 'Este produto não controla estoque.' : `${(d.saldo || 0).toLocaleString('pt-BR')} de ${nome}.`,
      p: `O caixa só vende o que tem estoque. Conte ${nome || 'o produto'} e digite a quantidade.`,
      a: '<form class="pv-qtd" data-pv="estoque"><input name="q" inputmode="numeric" maxlength="6" placeholder="Ex.: 10" aria-label="Quantidade na loja" required><button class="btn sm pri">Salvar</button></form>' },
    { c: d.mp || d.demo ? 'Caixa ligado' : 'Caixa em modo teste', t: d.mp || d.demo ? 'Ligue o caixa' : 'Ligue o caixa em modo teste', ok: !!d.caixa, feito: `${esc(d.caixa?.nome || 'Caixa')} ligado.`,
      p: `Pode ser um tablet ou o seu celular. O botão ${d.mp || d.demo ? '' : 'liga o modo teste, em que nada é cobrado, e '}mostra o QR que abre o caixa.`,
      a: '<button class="btn sm pri" data-pv="caixa">Mostrar o QR</button>' },
    { c: d.mp ? 'Primeira venda' : 'Venda teste', t: d.mp ? 'Faça a primeira venda' : 'Faça a venda teste', ok: false,
      p: d.mp ? 'Sua conta do Mercado Pago já está conectada, então a cobrança é de verdade. Venda um item barato e, se quiser, devolva em Vendas, no botão Estornar.'
        : simula ? `No caixa, escolha ${nome || 'o produto'}, toque em Pagar, depois em Pix e em Aprovado. Nada é cobrado. A venda aparece aqui sozinha.`
          : 'Ligue o modo teste para o caixa aceitar um pagamento de mentira. O caixa muda em até 10 minutos, ou na hora se você fechar e abrir de novo.',
      a: d.mp || d.demo || d.teste ? '<span class="pill pv-esp"><i></i>Esperando a venda</span>' : '<button class="btn sm pri" data-pv="teste">Ligar modo teste</button>' }
  ];
}

function css() {
  if (document.getElementById('pvCss')) return;
  const s = document.createElement('style'); s.id = 'pvCss';
  s.textContent = `.pv-h{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap}.pv-h h2{margin:0;font-size:17px;line-height:24px;flex:1 1 auto}
.pv-prog{display:flex;align-items:center;gap:10px;font-size:12.5px;color:var(--mu);font-weight:600;white-space:nowrap}.pv-prog i{display:block;width:120px;height:6px;border-radius:99px;background:var(--p3);overflow:hidden}.pv-prog b{display:block;height:100%;background:var(--ok);border-radius:99px;transition:width .3s}
.pv-l{list-style:none;padding:0;margin:20px 0 0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}.pv-l li{position:relative;padding-right:20px;min-width:0}
.pv-l li:not(:last-child)::before{content:"";position:absolute;left:36px;right:8px;top:13px;height:2px;border-radius:2px;background:var(--line)}.pv-l li.ok:not(:last-child)::before{background:var(--ok)}
.pv-n{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font:700 13px/1 Manrope,Inter,sans-serif;background:var(--p3);color:var(--mu)}
.pv-l .agora .pv-n{background:var(--y);color:#111}.pv-l .ok .pv-n{background:var(--ok);color:#06200f}
.pv-l b{display:block;font-size:14px;line-height:20px;margin-top:10px}.pv-l li:not(.ok):not(.agora) b{color:var(--mu)}
.pv-l p{color:var(--mu);font-size:12.5px;line-height:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pv-d{display:flex;align-items:center;gap:12px 24px;margin-top:18px;padding:16px 18px;border-radius:14px;background:var(--p3)}.pv-t{flex:1;min-width:0}.pv-t b{display:block;font-size:15px;line-height:22px}.pv-t p{color:var(--mu);font-size:13px;line-height:20px;margin-top:2px;max-width:78ch}
.pv-qtd{display:flex;gap:8px}.pv-qtd input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=file]){width:92px;min-height:34px;height:34px;text-align:center}
.pv-esp i{width:7px;height:7px;border-radius:50%;background:var(--y);animation:pvp 1.4s ease-in-out infinite}@keyframes pvp{50%{opacity:.25}}
.pv-pe{display:flex;align-items:center;gap:8px 16px;margin-top:14px}
.pv-fim{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-top:14px;padding:18px;border-radius:14px;background:rgba(34,197,94,.07);border:1px solid rgba(34,197,94,.22)}.pv-fim>div{flex:1 1 240px;min-width:0}
.pv-fim .pv-n{background:var(--ok);color:#06200f;align-self:center}
@media(max-width:720px){.pv-prog{width:100%}.pv-prog i{flex:1}.pv-l{grid-template-columns:1fr 1fr 1fr 28px}.pv-l li{padding:0}.pv-l b,.pv-l p{display:none}.pv-d{flex-direction:column;align-items:stretch}.pv-a>.btn{width:100%}.pv-qtd input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=file]){flex:1;width:auto;min-width:0}}
@media(prefers-reduced-motion:reduce){.pv-esp i{animation:none}.pv-prog b{transition:none}}`;
  document.head.appendChild(s);
}

const topo = (n, total) => `<div class="pv-h"><h2>Trilha sugerida: primeiro produto e venda teste</h2><span class="pv-prog">${n} de ${total} feitos<i><b style="width:${n / total * 100}%"></b></i></span></div>`;

// el: espaço reservado no topo do Início. Devolve true se a trilha está na tela. aoFechar() roda quando ela sai, depois da venda.
export async function primeiraVenda(C, el, { mp, aoFechar }) {
  clearInterval(relogio);
  if (C.S.papel !== 'dono' || C.S.pvFora) return false;
  let d = await ler(C, mp);
  if (!d) { C.S.pvFora = true; return false; }
  if (!el.isConnected) return true;
  css();
  el.innerHTML = '<section class="card" style="margin-bottom:16px"></section>'; el = el.firstElementChild;
  const { esc, brl, toast } = C, erro = x => toast('Não foi possível concluir: ' + x.message);
  let fora = false;
  const sair = () => { fora = true; clearInterval(relogio); el.remove(); aoFechar(); };

  const fim = async () => {
    clearInterval(relogio);
    const teste = d.venda.teste, volta = teste && !d.demo;
    try { await concluir(C, d); }
    catch (x) {
      el.innerHTML = `${topo(3, 4)}<div class="pv-fim"><div><b>A venda chegou, falta encerrar o teste</b><p class="mu sm">O modo teste ainda pode estar ligado. ${esc(x.message)}</p></div><button class="btn sm pri" data-de-novo>Tentar de novo</button></div>`;
      el.querySelector('[data-de-novo]').onclick = e => { e.currentTarget.disabled = true; fim(); };
      return;
    }
    if (!el.isConnected) return;
    el.innerHTML = `${topo(4, 4)}<div class="pv-fim"><span class="pv-n">${OK}</span><div><b>${teste ? 'Venda teste' : 'Primeira venda'} de ${brl(d.venda.total)} recebida</b><p class="mu sm">${volta ? 'O modo teste foi desligado e o produto voltou ao estoque. Para cobrar de verdade, falta conectar o pagamento.' : 'O caminho do produto até o Painel está funcionando.'}</p></div><button class="btn sm pri" data-seguir>Ver o que falta</button></div>`;
    el.querySelector('[data-seguir]').onclick = sair;
  };

  const pintar = () => {
    if (d.venda) return fim();
    const L = passos(C, d), agora = L.findIndex(x => !x.ok), n = L.filter(x => x.ok).length;
    const x = L[agora];
    el.innerHTML = `${topo(n, L.length)}
      <ol class="pv-l">${L.map((y, i) => `<li class="${y.ok ? 'ok' : i === agora ? 'agora' : ''}"${i === agora ? ' aria-current="step"' : ''}><span class="pv-n">${y.ok ? OK : i + 1}</span><b>${y.c}</b>${y.ok ? `<p>${y.feito}</p>` : ''}</li>`).join('')}</ol>
      <div class="pv-d"><div class="pv-t"><b>${x.t}</b><p>${x.p}</p></div><div class="pv-a">${x.a}</div></div>
      ${d.teste && !d.demo ? '<div class="pv-pe"><span class="pill warn">Modo teste ligado</span><button class="lnk" data-pv="desligar">Desligar</button></div>' : ''}`;
    const on = (k, f) => el.querySelectorAll(`[data-pv="${k}"]`).forEach(b => { b[b.tagName === 'FORM' ? 'onsubmit' : 'onclick'] = async e => {
      e.preventDefault(); const bt = b.tagName === 'FORM' ? b.querySelector('button') : b; bt.disabled = true;
      try { await f(b); } catch (x) { erro(x); } bt.disabled = false; }; });
    const reler = async () => { d = await ler(C, mp, true) || d; if (el.isConnected && !fora) pintar(); };
    on('produto', () => C.abrirProduto(d.semPreco?.id || null));
    on('estoque', async f => {
      const q = Number(f.q.value.trim());
      if (!Number.isInteger(q) || q < 1) { toast('Digite uma quantidade inteira, ex.: 10'); f.q.focus(); return; }
      certo(await C.sb.rpc('contar_estoque', { p: { id: crypto.randomUUID(), origem_id: d.loja.id, obs: 'Primeira contagem', itens: [{ produto_id: d.prod.id, qtd: q }] } }));
      await reler();
    });
    on('caixa', async () => { if (!d.mp && !d.demo && !d.teste) { await modoTeste(C, d.loja.id, true); await reler(); } await C.gerarCodigo(); });
    on('teste', async () => { await modoTeste(C, d.loja.id, true); await reler(); });
    on('desligar', async () => { await modoTeste(C, d.loja.id, false); await reler(); });
  };
  pintar();

  // caixa ligado e venda feita aparecem sozinhos
  let lendo = false;
  relogio = setInterval(async () => {
    if (!el.isConnected || fora) return clearInterval(relogio);
    if (lendo || document.hidden || !d.estoque) return;
    lendo = true;
    try {
      const n = await ler(C, mp, true);
      if (n && el.isConnected && !fora && (n.caixa?.id !== d.caixa?.id || n.venda || n.teste !== d.teste)) {
        const ligou = n.caixa && !d.caixa; d = n;
        if (ligou && C.$('#modal').classList.contains('on') && C.$('#lnk')) { C.fechar(); toast('Caixa ligado'); }
        pintar();
      }
    } catch (x) { /* sem internet: tenta na próxima */ }
    lendo = false;
  }, 5000);
  return true;
}
