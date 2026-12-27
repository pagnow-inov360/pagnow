// Conferência por amostragem no app do abastecedor (pedida no Painel › Estoque › Conferências ou pelo suporte).
// A contagem é às cegas: a tela não mostra o saldo do sistema. Cada número fica guardado no aparelho na hora
// e, sem internet, o envio entra na mesma fila das movimentações (tipo "amostra").
export const TA = { nome: 'Conferência por amostragem', curto: 'Conferência', cor: 'var(--vi)' };

export function criarAmostra(A) {
  const { D, I, $, ls, esc, nf, bonito, sem, soNum, toast, vibra, sb, erroDeRede, topo, ligarVoltar, nomeLocal, fila, gravarFila, enviar, acharCodigo, acharCodigoAtualizando, abrirCam, hojeISO, ir, tela } = A;
  const LK = () => 'pn-abs-amostras:' + D.emp.id, CK = () => 'pn-abs-amostra-cont:' + D.emp.id;
  const G = { id: null, sel: null, filtro: 'falta', ord: 'nome', q: '', env: false, erro: '' };
  const conts = () => ls(() => JSON.parse(localStorage.getItem(CK()) || '{}'), {}) || {};
  const gravarConts = m => ls(() => localStorage.setItem(CK(), JSON.stringify(m)));
  const plu = (n, a, b) => `${nf(n)} ${n === 1 ? a : b}`;

  // o que já foi contado e está na fila do aparelho não volta para a lista
  const naFila = id => fila().some(x => x.p.tipo === 'amostra' && x.p.id === id && !x.erro);
  const todas = () => { if (!D.amostras) D.amostras = ls(() => JSON.parse(localStorage.getItem(LK()) || '[]'), []) || []; return D.amostras; };
  const abertas = () => todas().filter(a => !naFila(a.id) && D.locais.some(l => l.id === a.local_id)).sort((a, b) => a.prazo.localeCompare(b.prazo) || a.criado_em.localeCompare(b.criado_em));
  async function carregar() {
    const r = await sb.from('conferencias_amostra').select('id,local_id,prazo,observacao,itens,criado_em').eq('empresa_id', D.emp.id).eq('status', 'aberta').order('prazo').limit(50);
    if (r.error) throw r.error;
    D.amostras = r.data; ls(() => localStorage.setItem(LK(), JSON.stringify(r.data)));
    // pedido concluído ou cancelado: a contagem guardada dele não serve mais
    const m = conts(), vivas = new Set([...r.data.map(a => a.id), ...fila().map(x => x.p.id)]); let mudou = false;
    for (const k in m) if (!vivas.has(k)) { delete m[k]; mudou = true; }
    if (mudou) gravarConts(m);
    return r.data;
  }
  const prazoTxt = p => { const h = hojeISO(), n = Math.round((new Date(p + 'T12:00:00') - new Date(h + 'T12:00:00')) / 864e5); return n < 0 ? `<em>atrasada, era para ${p.slice(8)}/${p.slice(5, 7)}</em>` : n === 0 ? '<em>para hoje</em>' : n === 1 ? 'para amanhã' : `até ${p.slice(8)}/${p.slice(5, 7)}`; };
  const feitos = a => { const c = conts()[a.id] || {}; return a.itens.filter(i => c[i.produto_id]).length; };

  // tela inicial: só aparece quando há pedido
  function bloco() {
    const L = abertas(); if (!L.length) return '';
    return `<div class="secao">Conferência pedida pelo gerente</div><div class="cards" style="margin-bottom:22px">${L.map(a => { const f = feitos(a);
      return `<button class="card" data-amo="${a.id}" style="--c:var(--vi)"><span class="ic">${I.conferir}</span><span><b>Contar ${plu(a.itens.length, 'produto', 'produtos')}</b><small>${esc(nomeLocal(a.local_id))} · ${prazoTxt(a.prazo)}${f ? ` · ${f} de ${a.itens.length} contados` : ''}</small></span><span class="seta">${I.seta}</span></button>`; }).join('')}</div>`;
  }
  function ligar() { document.querySelectorAll('[data-amo]').forEach(b => b.onclick = () => abrir(b.dataset.amo)); }
  function abrir(id) { if (G.id !== id) Object.assign(G, { id, sel: null, filtro: 'falta', ord: 'nome', q: '', erro: '' }); ir('amostra'); }

  const atual = () => todas().find(a => a.id === G.id);
  const cont = () => conts()[G.id] || {};
  function gravar(pid, v) { const m = conts(), c = m[G.id] || (m[G.id] = {}); if (v === null) delete c[pid]; else c[pid] = { q: v, em: new Date().toISOString() }; gravarConts(m); }

  function desenhar() {
    const a = atual(); if (!a) { toast('Esta conferência não está mais aberta'); ir('ini'); return; }
    $('#app').innerHTML = `<div class="wrap">${topo('Conferência por amostragem', esc(nomeLocal(a.local_id)) + ' · ' + prazoTxt(a.prazo).replace(/<\/?em>/g, ''))}
  ${a.observacao ? `<div class="info">${I.i}<div><b>Recado do gerente:</b> ${esc(a.observacao)}</div></div>` : ''}
  <div class="bip"><div class="in">${I.lupa}<input type="search" id="amQ" placeholder="Bipe ou digite o nome" autocomplete="off" enterkeyhint="search" value="${esc(G.q)}"></div><button class="cam" id="amCam" aria-label="Ler com a câmera">${I.cam}</button></div>
  <div class="cfbar"><div class="secao" id="amN"></div><select id="amOrd" aria-label="Ordenar">${[['nome', 'Nome A a Z'], ['nomez', 'Nome Z a A'], ['rec', 'Último contado']].map(([k, t]) => `<option value="${k}" ${G.ord === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
  <div class="chips" id="amF"></div><div class="itens" id="amL"></div></div>
  <div class="barra"><div class="in"><div class="resumo"><span id="amR"></span><b class="num" id="amP"></b></div><button class="btn pri" id="amOk"></button></div></div>`;
    ligarVoltar();
    const q = $('#amQ');
    q.oninput = () => { G.q = q.value; if (!acharCodigo(q.value.trim())) lista(); };
    q.onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); const v = q.value.trim(); if (!v) return;
      const usa = p => { q.value = ''; G.q = ''; if (!bipou(p)) lista(); };
      const p = acharCodigo(v); if (p) return usa(p);
      if (soNum(v) === v && v.length >= 6) acharCodigoAtualizando(v).then(p2 => { if (p2) usa(p2); else { vibra([80, 60, 80]); toast('Código não cadastrado'); q.select(); } });
      else { const L = visiveis(); if (L.length === 1) { q.value = ''; G.q = ''; selecionar(L[0].produto_id); } } };
    $('#amCam').onclick = () => abrirCam(p => { A.fecharCam(); bipou(p); }, true);
    $('#amOrd').onchange = e => { G.ord = e.target.value; lista(); };
    $('#amOk').onclick = concluir;
    lista();
  }
  function bipou(p) {
    const a = atual(); if (!a.itens.some(i => i.produto_id === p.id)) { vibra([80, 60, 80]); toast(`${bonito(p.nome)} não está nesta conferência`); return false; }
    vibra(30); selecionar(p.id); return true;
  }
  function selecionar(pid) { G.sel = pid; G.filtro = 'todos'; G.q = ''; const q = $('#amQ'); if (q) q.value = ''; lista(); const el = document.querySelector(`[data-am="${pid}"]`); if (el) { el.scrollIntoView({ block: 'center' }); el.querySelector('input')?.focus({ preventScroll: true }); } }
  function visiveis() {
    const a = atual(), c = cont(), q = sem(G.q).trim().split(/\s+/).filter(Boolean);
    const em = i => c[i.produto_id]?.em || '';
    return a.itens.filter(i => (G.filtro === 'todos' || (G.filtro === 'falta') === !c[i.produto_id] || i.produto_id === G.sel) && q.every(w => sem(i.nome).includes(w)))
      .sort((x, y) => G.ord === 'rec' ? em(y).localeCompare(em(x)) || x.nome.localeCompare(y.nome, 'pt-BR') : (G.ord === 'nomez' ? -1 : 1) * x.nome.localeCompare(y.nome, 'pt-BR'));
  }
  function lista() {
    const a = atual(), el = $('#amL'); if (!a || !el) return;
    const c = cont(), L = visiveis(), n = a.itens.length, f = feitos(a);
    $('#amF').innerHTML = [['falta', 'Falta contar', n - f], ['ok', 'Contados', f], ['todos', 'Todos', n]].map(([k, t, x]) => `<button data-f="${k}" class="${G.filtro === k ? 'on' : ''}">${t} ${x}</button>`).join('');
    $('#amF').querySelectorAll('button').forEach(b => b.onclick = () => { G.filtro = b.dataset.f; G.sel = null; lista(); });
    el.innerHTML = L.map(i => { const v = c[i.produto_id], p = D.porId.get(i.produto_id), ab = G.sel === i.produto_id;
      return `<div class="it am${v ? ' ok' : ''}${ab ? ' ab' : ''}" data-am="${i.produto_id}"><div><b>${esc(bonito(i.nome))}</b><small>${v ? 'Contado' : 'Falta contar'}${p?.ean ? ' · ' + esc(p.ean) : ''}</small>${v ? '<button class="tira" data-limpa>Limpar</button>' : '<button class="tira" data-zero>Não tem nenhum</button>'}</div>
     <div class="qt"><button data-m="-1" aria-label="Menos">−</button><input inputmode="decimal" value="${v ? nf(v.q).replace(/\./g, '') : ''}" placeholder="—" aria-label="Quantos tem de ${esc(bonito(i.nome))}"><button data-m="1" aria-label="Mais">+</button></div></div>`; }).join('')
      || `<div class="vazio">${G.q.trim() ? 'Nenhum produto desta conferência com esse nome.' : G.filtro === 'falta' ? 'Tudo contado. Toque em Enviar contagem.' : 'Nada contado ainda.'}</div>`;
    el.querySelectorAll('[data-am]').forEach(d => { const pid = d.dataset.am, inp = d.querySelector('input');
      const por = v => { G.sel = pid; gravar(pid, v); lista(); };
      d.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const at = cont()[pid]; por(at ? Math.max(0, +(at.q + +b.dataset.m).toFixed(3)) : b.dataset.m === '1' ? 1 : 0); });
      // digitando: guarda a cada tecla, sem redesenhar a linha
      inp.onfocus = () => { G.sel = pid; inp.select(); };
      inp.oninput = () => { const t = inp.value.trim().replace(',', '.'); const v = t === '' ? null : Number(t); if (v !== null && (!Number.isFinite(v) || v < 0 || v > 100000)) { inp.classList.add('ruim'); return; } inp.classList.remove('ruim'); gravar(pid, v); rodape(); };
      inp.onchange = () => { if (inp.classList.contains('ruim')) toast('Digite só a quantidade'); lista(); };
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } };
      const z = d.querySelector('[data-zero]'); if (z) z.onclick = () => por(0);
      const l = d.querySelector('[data-limpa]'); if (l) l.onclick = () => por(null); });
    rodape();
  }
  function rodape() {
    const a = atual(), n = a.itens.length, f = feitos(a);
    $('#amN').textContent = plu(n, 'produto', 'produtos') + ' para contar';
    $('#amR').textContent = f === n ? 'Tudo contado' : f ? `${n - f === 1 ? 'Falta' : 'Faltam'} ${n - f}` : 'Conte cada produto na prateleira'; $('#amP').textContent = `${f} de ${n}`;
    const b = $('#amOk'); b.disabled = !f || G.env; b.textContent = G.env ? 'Enviando…' : 'Enviar contagem';
  }
  async function concluir() {
    const a = atual(); if (!a || G.env) return;
    const c = cont(), its = a.itens.filter(i => c[i.produto_id]).map(i => ({ produto_id: i.produto_id, contado: c[i.produto_id].q, em: c[i.produto_id].em })), falta = a.itens.length - its.length;
    if (!its.length) return;
    if (falta && !confirm(`${falta === 1 ? 'Falta 1 produto' : `Faltam ${falta} produtos`} sem contar. Enviar só o que foi contado? Depois de enviar não dá para completar.`)) return;
    const info = { p: { id: a.id, tipo: 'amostra', origem_id: a.local_id, itens: its }, v: {}, origem: nomeLocal(a.local_id), destino: null, n: its.length, itens: its.map(x => ({ nome: a.itens.find(i => i.produto_id === x.produto_id).nome, q: x.contado })) };
    G.env = true; rodape();
    try { info.r = await enviar(info.p); }
    catch (e) {
      if (!erroDeRede(e)) { G.env = false; rodape(); toast(e.message || 'Não foi possível enviar'); if (/cancelada|não encontrada/.test(e.message || '')) carregar().then(() => ir('ini')).catch(() => {}); return; }
      const f = fila().filter(x => x.p.id !== a.id); f.push({ ...info, em: Date.now() }); gravarFila(f); info.fila = true;
    }
    G.env = false; if (!info.fila) enviada(a.id);
    ir('feito', info);
  }
  // chegou no sistema (na hora ou pela fila): sai da lista e o rascunho da contagem não é mais preciso
  function enviada(id) {
    const m = conts(); if (m[id]) { delete m[id]; gravarConts(m); }
    D.amostras = todas().filter(x => x.id !== id); ls(() => localStorage.setItem(LK(), JSON.stringify(D.amostras)));
  }
  // busca de novo sem atrapalhar quem está digitando
  async function atualizar() { try { await carregar(); if (tela() === 'ini') A.redesenhar(); } catch (e) { /* sem internet ou banco ainda sem a tabela: fica o que está guardado */ } }
  return { bloco, ligar, desenhar, atualizar, enviada };
}
