// Servidor de mentira que entra na página só durante o teste em vários aparelhos.
// Responde no lugar do Supabase: nenhuma loja, venda ou cobrança real é tocada.
(() => {
  const erros = [], fora = [];
  let pago = false, valor = 0;
  addEventListener('error', e => { if (e.message) erros.push(String(e.message).slice(0, 200)); });
  addEventListener('unhandledrejection', e => {
    const m = String(e.reason?.message || e.reason).slice(0, 200);
    if (!/service ?worker/i.test(m)) erros.push(m); // o modo offline fica fora deste teste
  });

  // o que o aparelho virtual entregou à página desde o último passo: separa engasgo do emulador de defeito do caixa
  let teclas = [], toques = [], alvoAtual = null, rastro = [];
  addEventListener('keydown', e => teclas.push({ t: performance.now(), k: e.key, rep: e.repeat }), true);
  // o que o campo do leitor recebeu, número a número: mostra quando o Android escreve a mais
  const anotar = o => { if (rastro.length < 60) rastro.push(o + ' [' + (document.querySelector('#leitor')?.value ?? '') + '] ' + Math.round(performance.now())); };
  for (const ev of ['keydown', 'input', 'focus', 'blur', 'compositionstart', 'compositionend']) addEventListener(ev, e => {
    if (ev === 'keydown' || e.target?.id === 'leitor') anotar(ev + ' ' + (e.key ?? e.data ?? '') + (e.inputType ? ' ' + e.inputType : '') + (ev === 'keydown' ? '>' + (e.target?.id || e.target?.tagName) : '')); }, true);
  for (const ev of ['pointerdown', 'pointercancel', 'contextmenu', 'click']) addEventListener(ev, e => toques.push({ ev, caminho: e.composedPath() }), true);

  const LOJA = '33333333-3333-4333-8333-333333333333';
  const NOMES = ['Água Mineral 500ml', 'Chocolate ao Leite 90g', 'Refrigerante Cola Lata 350ml', 'Salgadinho de Queijo 84g', 'Suco de Uva Integral 300ml', 'Biscoito Recheado Morango 140g', 'Iogurte Natural 170g', 'Café Solúvel 50g', 'Pão de Forma Tradicional 500g', 'Sorvete Napolitano 1,5 Litro', 'Detergente Neutro 500ml', 'Amendoim Japonês Embalagem Família 400g'];
  const CATS = [{ id: 'c1', nome: 'Bebidas' }, { id: 'c2', nome: 'Doces e salgados' }, { id: 'c3', nome: 'Mercearia' }];
  const id = i => '11111111-1111-4111-8111-' + String(i).padStart(12, '0');
  const produtos = NOMES.map((nome, i) => ({ id: id(i), nome, preco: 350 + i * 240, unidade: 'UN', maior18: false, foto: null, codigos: [['7891234567895', '7890000000017'][i] || '78900000001' + String(10 + i)], categoria: CATS[i % 3].id, oculto: false, estoque: null }));
  const PIX = 'TESTE-SEM-VALOR-PAGNOW-APARELHOS';
  const catalogo = {
    produtos, promocoes: [], fuso: 'America/Sao_Paulo', trava: false, maquininha: 'mercadopago',
    empresa: { nome_exibicao: 'Mercado Teste', cores: null, logo: null, logo_versao: null },
    loja: 'Loja Teste (simulada)', loja_teste: false, sem_estoque: 'apagado', controla_estoque: false,
    sem_categorias: false, categorias: CATS, mais_vendidos: produtos.slice(0, 6).map(p => p.id), gravacao: { modo: 'nenhuma', dias: 1 }, midia: [],
  };
  const perm = { compra: true, maquininha: false, pendente: false, contingencia: false };
  const somar = itens => (itens || []).reduce((s, i) => s + (produtos.find(p => p.id === (i.produto_id || i.id))?.preco || 0) * (i.quantidade || i.q || 1), 0);

  // QR de verdade (com um texto sem valor), para a tela do Pix sair como na loja
  function qrPng() {
    const c = document.createElement('canvas'), n = 29, z = 8; c.width = c.height = (n + 8) * z;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    const quadro = (x, y) => { g.fillRect((x + 4) * z, (y + 4) * z, 7 * z, 7 * z); g.fillStyle = '#fff'; g.fillRect((x + 5) * z, (y + 5) * z, 5 * z, 5 * z); g.fillStyle = '#000'; g.fillRect((x + 6) * z, (y + 6) * z, 3 * z, 3 * z); };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!((x < 8 && y < 8) || (x > 20 && y < 8) || (x < 8 && y > 20)) && (x * 7 + y * 13 + x * y) % 3 === 0) g.fillRect((x + 4) * z, (y + 4) * z, z, z);
    quadro(0, 0); quadro(22, 0); quadro(0, 22);
    return c.toDataURL('image/png').split(',')[1];
  }
  const situacao = () => pago ? { status: 'aprovado', venda_gravada: true, total: valor, bandeira: null } : { status: 'na_maquininha' };
  function cobrar(b) { pago = false; valor = somar(b.itens) || 940; return { cobranca: 'teste-' + Date.now(), total: valor, status: 'aguardando', pix_qr: PIX, pix_qr_img: qrPng() }; }

  const RESPOSTAS = {
    'pdv:catalogo': () => catalogo,
    'cartao:config': () => ({ pronto: true, pix: true, principal: 'mercadopago', terminal: 'MAQUININHA_TESTE' }),
    'cartao:iniciar': cobrar, 'cartao:app_pix': cobrar,
    'cartao:status': situacao,
    'cartao:app_status': () => pago ? situacao() : { status: 'aguardando' },
    'cartao:app_cartao_info': () => ({ disponivel: false }),
    'cliente:loja': () => ({ loja: { id: LOJA, nome: 'Teste' }, empresa: 'Mercado Teste', logo: null, cor: null, tema: null, contingencia: false }),
    'cliente:cadastrar': () => ({ token: 'token-de-teste' }),
    'cliente:me': () => ({ cliente: { nome: 'Cliente Teste', unidade: 'Apto 101', cpf: '***', email: 'cl•••@exemplo.com' }, loja: { id: LOJA, nome: 'Teste', empresa: 'Mercado Teste', logo: null, cor: null, tema: null }, lojas: [], perm, pagamento_teste: false, termos_ok: true }),
    'cliente:catalogo': () => ({ produtos, categorias: CATS, mais_vendidos: catalogo.mais_vendidos, promocoes: [], fuso: catalogo.fuso, sem_estoque: 'apagado', perm, avisos: [], chegaram: [] }),
    'cliente:anuncios': () => ({ anuncios: [] }),
  };
  const original = window.fetch.bind(window);
  window.fetch = async (alvo, op = {}) => {
    const url = new URL(typeof alvo === 'string' ? alvo : alvo.url || String(alvo), location.href);
    if (url.origin === location.origin || !/^https?:$/.test(url.protocol)) return original(alvo, op);
    if (!url.hostname.endsWith('.supabase.co')) { fora.push(url.hostname); throw new TypeError('Failed to fetch'); }
    const fn = (url.pathname.match(/functions\/v1\/([a-z-]+)/) || [])[1] || 'rest';
    let corpo = {}; try { corpo = JSON.parse(op.body || '{}'); } catch (e) {}
    const r = RESPOSTAS[fn + ':' + corpo.acao];
    return new Response(JSON.stringify(r ? r(corpo) : fn === 'rest' ? [] : {}), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  window.WebSocket = class { constructor() { this.readyState = 0; } send() {} close() {} addEventListener() {} removeEventListener() {} };

  try {
    if (!localStorage.getItem('teste-semeado')) {
      localStorage.setItem('teste-semeado', '1');
      if (location.pathname === '/') {
        localStorage.setItem('bp-token', '"token-de-teste"');
        localStorage.setItem('bp-loja', JSON.stringify({ id: LOJA, nome: 'Loja Teste' }));
        localStorage.setItem('bp-voz', 'false');
      }
    }
  } catch (e) {}

  const visivel = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  // área que rola (faixa de categorias, lista): o que passa da borda ali é esperado
  const rola = (e, eixo) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p)['overflow' + eixo]; if (/auto|scroll/.test(o) && (eixo === 'X' ? p.scrollWidth > p.clientWidth : p.scrollHeight > p.clientHeight)) return true; } return false; };
  const nome = e => (e.innerText || e.getAttribute('aria-label') || e.id || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);

  window.__teste = {
    pagar() { pago = true; },
    marcar() { teclas = []; toques = []; rastro = []; const t = document.querySelector('#toast'); if (t) t.textContent = ''; return true; },
    teclas: () => ({ lidas: teclas.filter(x => /^\d$/.test(x.k)).map(x => x.k).join(''), enter: teclas.some(x => x.k === 'Enter'), repetidas: teclas.filter(x => x.rep).length,
      pausa: Math.round(Math.max(0, ...teclas.slice(1).map((x, i) => x.t - teclas[i].t))), aviso: document.querySelector('#toast')?.textContent || '' }),
    rastro: () => rastro.join(' | '),
    toques: () => ({ clicou: toques.some(x => x.ev === 'click' && x.caminho.includes(alvoAtual)), vistos: toques.map(x => x.ev).join(', ') || 'nenhum' }),
    erros: () => ({ erros, fora }),
    // o que o cliente não conseguiria ver ou tocar nesta tela
    medir() {
      const L = innerWidth, A = innerHeight, r = [], raiz = document.documentElement;
      if (raiz.scrollWidth > L + 1) r.push('a tela passa ' + (raiz.scrollWidth - L) + ' px para o lado');
      const paginaRola = raiz.scrollHeight > A + 1 && !/hidden|clip/.test(getComputedStyle(document.body).overflowY + getComputedStyle(raiz).overflowY);
      for (const e of document.querySelectorAll('button,input,a.btn,.big,h1')) {
        if (!visivel(e)) continue;
        const b = e.getBoundingClientRect();
        if ((b.left < -1 || b.right > L + 1) && !rola(e, 'X')) r.push('"' + nome(e) + '" cortado na lateral');
        if ((b.top < -1 || b.bottom > A + 1) && !rola(e, 'Y') && !paginaRola) r.push('"' + nome(e) + '" cortado em cima ou embaixo');
      }
      return r;
    },
    // centro do botão, já conferindo se não há nada por cima dele
    alvo(sel) {
      const e = document.querySelector(sel); if (!e) return { erro: 'não achei ' + sel }; alvoAtual = e;
      if (!visivel(e)) return { erro: sel + ' não está visível' };
      e.scrollIntoView({ block: 'center', inline: 'nearest' });
      const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, t = document.elementFromPoint(x, y);
      if (!t) return { erro: '"' + nome(e) + '" fora da tela' };
      if (t !== e && !e.contains(t) && !t.contains(e)) return { erro: '"' + nome(e) + '" coberto por ' + (t.id || t.className || t.tagName) };
      return { x, y, largura: innerWidth };
    },
    preencher(campos) { for (const [s, v] of Object.entries(campos)) { const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } },
  };
})();
