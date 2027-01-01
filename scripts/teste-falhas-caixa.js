// Simulação de falhas do caixa (index.html) com um servidor de mentira: nada sai para o Supabase,
// nenhuma loja nem venda real é tocada. Rodar antes de publicar mudança no caixa:
//   node scripts/teste-falhas-caixa.js          (tudo, uns 3 min)
//   node scripts/teste-falhas-caixa.js 1/3      (só a parte 1 de 3; as partes podem rodar ao mesmo tempo)
// Precisa do Playwright com Chromium. Sai com código 1 se algum cenário falhar.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
function servir() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(RAIZ, path.normalize(p));
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

const AGUA = '7891234567895', CHOCO = '7890000000017';
const CAT = {
  produtos: [
    { id: '11111111-1111-4111-8111-111111111111', nome: 'Água 500ml', preco: 350, unidade: 'UN', maior18: false, foto: null, codigos: [AGUA], categoria: null, oculto: false, estoque: null },
    { id: '22222222-2222-4222-8222-222222222222', nome: 'Chocolate', preco: 590, unidade: 'UN', maior18: false, foto: null, codigos: [CHOCO], categoria: null, oculto: false, estoque: null },
  ],
  promocoes: [], fuso: 'America/Sao_Paulo', trava: false, maquininha: 'mercadopago',
  empresa: { nome_exibicao: 'Loja Teste', cores: null, logo: null, logo_versao: null },
  loja: 'Loja Teste (simulada)', loja_teste: false, sem_estoque: 'apagado', controla_estoque: false,
  sem_categorias: true, categorias: [], mais_vendidos: [], gravacao: { modo: 'nenhuma', dias: 1 }, midia: [],
};
const CFG = { pronto: true, pix: true, principal: 'mercadopago', terminal: 'PAX_A910__TESTE' };

// cenário: resp(fn, acao) devolve o corpo, 'travar' (nunca responde) ou {__http: 500, body}
async function abrirCaixa(b, base, cen) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const reg = { chamadas: {}, erros: [] };
  await ctx.addInitScript(() => {
    localStorage.setItem('bp-token', JSON.stringify('token-de-teste'));
    localStorage.setItem('bp-loja', JSON.stringify({ id: 'teste', nome: 'Loja Teste' }));
    localStorage.setItem('bp-voz', 'false');
    // como no tablet: app instalado, sem o aviso "Instale o caixa para usar"
    const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode/.test(q) ? { matches: true, media: q, addEventListener() {}, addListener() {}, removeEventListener() {} } : mm(q);
  });
  // encurta os 2 min de inatividade para 6 s neste cenário
  if (cen.inatividadeCurta) await ctx.addInitScript(() => { const st = window.setTimeout; window.setTimeout = (fn, ms, ...a) => st(fn, ms === 120000 ? 6000 : ms, ...a); });
  await ctx.route(/supabase\.co|openai|googleapis/, async route => {
    const url = route.request().url();
    let corpo = {}; try { corpo = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
    const fn = (url.match(/functions\/v1\/([a-z-]+)/) || [])[1] || 'rest';
    const k = fn + ':' + (corpo.acao || ''); reg.chamadas[k] = (reg.chamadas[k] || 0) + 1;
    if (cen.semInternet && cen.semInternet()) return route.abort('internetdisconnected');
    let r;
    if (fn === 'pdv' && corpo.acao === 'catalogo') r = cen.catalogo ? await cen.catalogo() : CAT;
    else if (fn === 'cartao' && corpo.acao === 'config') r = cen.cfg || CFG;
    else r = cen.resp ? await cen.resp(fn, corpo.acao, reg) : undefined;
    if (r === 'travar') return;
    if (r && r.__http) return route.fulfill({ status: r.__http, contentType: 'application/json', body: JSON.stringify(r.body || {}) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r ?? (fn === 'rest' ? [] : {})) });
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => reg.erros.push(e.message.slice(0, 150)));
  await pg.goto(base + '/');
  await pg.waitForTimeout(2500);
  return { ctx, pg, reg };
}
const tela = pg => pg.evaluate(() => document.querySelector('.tela.on')?.id);
const texto = pg => pg.evaluate(() => {
  const t = document.querySelector('.tela.on');
  const el = t?.id === 'pagamento' ? document.querySelector('#cobranca') : t;
  return (el?.innerText || '').replace(/\s+/g, ' ').slice(0, 160);
});
const existe = (pg, sel) => pg.evaluate(s => !!document.querySelector(s), sel);
const clicar = (pg, sel) => pg.evaluate(s => document.querySelector(s).click(), sel);
async function bipar(pg, cod) { await pg.keyboard.type(cod, { delay: 15 }); await pg.keyboard.press('Enter'); await pg.waitForTimeout(500); }
async function pagar(pg, forma) { await clicar(pg, '#btnPagar'); await pg.waitForTimeout(600); await clicar(pg, `.forma[data-f="${forma}"]`); }
// status da cobrança: devolve os itens da lista em ordem e repete o último
const sequencia = (...lista) => { let i = 0; return () => lista[Math.min(i++, lista.length - 1)]; };
const NA = { status: 'na_maquininha' }, APROVADO = { status: 'aprovado', venda_gravada: true, total: 350, bandeira: 'visa' };

const CTEF = { pronto: true, pix: true, principal: 'connecttef', terminal: null };
const SEM_CONF = { status: 'falhou', detalhe: 'sem_confirmacao', mensagem: 'A maquininha não confirmou o pagamento', total: 350, pedido: 'ok' };
// com FOTOS=pasta guarda a tela (1280 e 800 em pé, como os tablets)
const foto = async (pg, n) => { if (!process.env.FOTOS) return; await pg.screenshot({ path: `${process.env.FOTOS}/${n}-deitado.png` }); await pg.setViewportSize({ width: 800, height: 1280 }); await pg.waitForTimeout(300); await pg.screenshot({ path: `${process.env.FOTOS}/${n}-em-pe.png` }); await pg.setViewportSize({ width: 1280, height: 800 }); };

const CENARIOS = [
  ['Cartão aprovado', () => { const st = sequencia(NA, APROVADO); return { resp: (fn, a) => a === 'iniciar' ? { cobranca: 'c1', total: 350, status: 'aguardando' } : a === 'status' ? st() : undefined }; },
    async (pg, reg) => { await bipar(pg, AGUA); await pagar(pg, 'debito'); await pg.waitForTimeout(6500); return [await tela(pg) === 'ok', `tela ${await tela(pg)}`]; }],
  ['Internet cai 9 s no meio do cartão', () => { const st = sequencia(NA, NA, APROVADO); const c = { off: false, resp: (fn, a) => a === 'iniciar' ? { cobranca: 'c2', total: 350, status: 'aguardando' } : a === 'status' ? st() : undefined }; c.semInternet = () => c.off; return c; },
    async (pg, reg, cen) => { await bipar(pg, AGUA); await pagar(pg, 'credito'); await pg.waitForTimeout(3000); cen.off = true; await pg.waitForTimeout(9000); const meio = await texto(pg); cen.off = false; await pg.waitForTimeout(8000);
      const fim = await tela(pg); return [/sem internet/i.test(meio) && ['ok', 'espera'].includes(fim) && reg.chamadas['cartao:iniciar'] === 1, `sem internet: "${meio.slice(0, 80)}" | fim ${fim} | cobranças ${reg.chamadas['cartao:iniciar']}`]; }],
  ['Maquininha desligada', () => ({ resp: (fn, a) => a === 'iniciar' ? { cobranca: 'c3', total: 350, status: 'aguardando' } : a === 'status' ? { status: 'aguardando' } : a === 'cancelar' ? { status: 'cancelado' } : undefined }),
    async (pg, reg) => { await bipar(pg, AGUA); await pagar(pg, 'debito'); await pg.waitForTimeout(24000); const pix = await existe(pg, '#pagParaPix');
      return [pix && !!reg.chamadas['cartao:sem_resposta'], `Pagar com Pix: ${pix} | aviso ao dono: ${!!reg.chamadas['cartao:sem_resposta']}`]; }],
  ['Erro 500 ao iniciar o pagamento', () => ({ resp: (fn, a) => a === 'iniciar' ? { __http: 500, body: { erro: 'Falha no servidor' } } : undefined }),
    async pg => { await bipar(pg, AGUA); await pagar(pg, 'debito'); await pg.waitForTimeout(2000); const b = await existe(pg, '#pagDeNovo'); return [b, `Tentar de novo: ${b}`]; }],
  ['Servidor travado ao iniciar o pagamento', () => ({ resp: (fn, a) => a === 'iniciar' ? 'travar' : undefined }),
    async pg => { await bipar(pg, AGUA); await pagar(pg, 'debito'); await pg.waitForTimeout(30000); const b = await existe(pg, '#pagDeNovo'); return [b, `após 30 s: "${(await texto(pg)).slice(0, 90)}"`]; }],
  ['Pix aprovado', () => { const st = sequencia({ status: 'aguardando' }, APROVADO); return { resp: (fn, a) => a === 'iniciar' ? { cobranca: 'c6', total: 350, status: 'aguardando', pix_qr_img: 'iVBORw0KGgo=' } : a === 'status' ? st() : undefined }; },
    async pg => { await bipar(pg, AGUA); await pagar(pg, 'pix'); await pg.waitForTimeout(6000); return [await tela(pg) === 'ok', `tela ${await tela(pg)}`]; }],
  ['Cliente cancela no meio', () => ({ resp: (fn, a) => a === 'iniciar' ? { cobranca: 'c9', total: 350, status: 'aguardando' } : a === 'status' ? NA : a === 'cancelar' ? { status: 'cancelado' } : undefined }),
    async (pg, reg) => { await bipar(pg, AGUA); await pagar(pg, 'debito'); await pg.waitForTimeout(3000); await clicar(pg, '#pagCancelar'); await pg.waitForTimeout(3000);
      return [!!reg.chamadas['cartao:cancelar'] && /cancelado/i.test(await texto(pg)), `"${(await texto(pg)).slice(0, 60)}"`]; }],
  // Moderninha que aprova e não avisa (20/12/2026): a compra nunca vira "cancelada" e ninguém paga duas vezes
  ['Maquininha não confirma e o cliente viu APROVADO', () => ({ cfg: CTEF, resp: (fn, a) => a === 'iniciar' ? { cobranca: 'c20', total: 350, status: 'na_maquininha' } : a === 'status' ? NA : a === 'cancelar' ? SEM_CONF : undefined }),
    async (pg, reg) => { await bipar(pg, AGUA); await pagar(pg, 'credito'); await pg.waitForTimeout(3000); await clicar(pg, '#pagCancelar'); await pg.waitForTimeout(1500); const perg = await texto(pg); await foto(pg, 'pergunta');
      await clicar(pg, '#pagViu'); await pg.waitForTimeout(800); const t = await tela(pg); await foto(pg, 'viu'); await pg.waitForTimeout(5500);
      return [/APROVADO/.test(perg) && !/cancelado/i.test(perg) && t === 'ok' && reg.chamadas['cartao:cliente_viu'] === 1 && reg.chamadas['cartao:iniciar'] === 1 && await tela(pg) === 'espera', `"${perg.slice(0, 70)}" | ${t} | avisou o servidor: ${reg.chamadas['cartao:cliente_viu']} | cobranças ${reg.chamadas['cartao:iniciar']}`]; }],
  ['Maquininha não confirma, não aprovou: vai para o Pix', () => ({ cfg: CTEF, resp: (fn, a, reg) => a === 'iniciar' ? (reg.chamadas['cartao:iniciar'] === 1 ? { cobranca: 'c21', total: 350, status: 'na_maquininha' } : { cobranca: 'c22', total: 350, status: 'aguardando', pix_qr_img: 'iVBORw0KGgo=' }) : a === 'status' ? NA : a === 'cancelar' ? SEM_CONF : undefined }),
    async (pg, reg) => { await bipar(pg, AGUA); await pagar(pg, 'debito'); await pg.waitForTimeout(36000); await foto(pg, 'oferece-pix'); await clicar(pg, '#pagParaPix'); await pg.waitForTimeout(1500); const perg = await texto(pg), antes = reg.chamadas['cartao:iniciar'];
      await clicar(pg, '#pagNaoViu'); await pg.waitForTimeout(1500); const fim = await texto(pg);
      return [/APROVADO/.test(perg) && antes === 1 && reg.chamadas['cartao:iniciar'] === 2 && /Pix/.test(fim), `pergunta antes do Pix: ${/APROVADO/.test(perg)} | depois: "${fim.slice(0, 50)}"`]; }],
  ['Maquininha não confirma e o aprovado chega atrasado', () => { let canc = false; return { cfg: CTEF, resp: (fn, a) => a === 'iniciar' ? { cobranca: 'c23', total: 350, status: 'na_maquininha' } : a === 'status' ? (canc ? APROVADO : NA) : a === 'cancelar' ? (canc = true, SEM_CONF) : undefined }; },
    async (pg, reg) => { await bipar(pg, AGUA); await pagar(pg, 'credito'); await pg.waitForTimeout(3000); await clicar(pg, '#pagCancelar'); await pg.waitForTimeout(1200); const perg = await existe(pg, '#pagViu'); await clicar(pg, '.forma[data-f="pix"]'); await pg.waitForTimeout(3800);
      return [perg && await tela(pg) === 'ok' && reg.chamadas['cartao:iniciar'] === 1, `perguntou: ${perg} | tela ${await tela(pg)} | cobranças ${reg.chamadas['cartao:iniciar']}`]; }],
  ['Maquininha muda: o caixa manda para o Pix', () => ({ cfg: CTEF, resp: (fn, a, reg) => a === 'iniciar' ? (reg.chamadas['cartao:iniciar'] === 1 ? { __http: 409, body: { erro: 'A maquininha está sem comunicação agora.', maquininha_muda: true } } : { cobranca: 'c24', total: 350, status: 'aguardando', pix_qr_img: 'iVBORw0KGgo=' }) : a === 'status' ? { status: 'aguardando' } : undefined }),
    async pg => { await bipar(pg, AGUA); await pagar(pg, 'credito'); await pg.waitForTimeout(1500); const t = await texto(pg); await foto(pg, 'muda'); await clicar(pg, '#pagMudaPix'); await pg.waitForTimeout(1500); const d = await texto(pg); return [/sem comunicação/.test(t) && /leia o QR/.test(d), `"${t.slice(0, 80)}" | um toque: "${d.slice(0, 40)}"`]; }],
  ['Caixa religa sem internet (lista salva)', () => { const c = { off: false }; c.semInternet = () => c.off; return c; },
    async (pg, reg, cen) => { cen.off = true; await pg.reload(); await pg.waitForTimeout(3000); const t = await tela(pg); await bipar(pg, CHOCO); const t2 = await tela(pg);
      return [t === 'espera' && t2 === 'carrinho', `abriu em ${t}, bipou → ${t2}`]; }],
  // sem campo focado o Google Teclado não mostra a barra flutuante; o leitor continua valendo (com e sem Enter)
  ['Leitor sem campo focado (sem a barra do teclado)', () => ({ catalogo: () => ({ ...CAT, loja: 'Villa Solis' }) }),
    async pg => { const foco = () => pg.evaluate(() => document.activeElement.tagName), itens = () => pg.evaluate(() => document.querySelector('#contItens').textContent);
      const f1 = await foco(); await bipar(pg, AGUA); const f2 = await foco();
      await pg.keyboard.type(CHOCO, { delay: 15 }); await pg.waitForTimeout(700); const semEnter = await itens();
      // último botão tocado continua com o foco: o Enter do leitor não pode apertá-lo
      await pg.focus('#btnBusca'); await bipar(pg, AGUA); const t = await tela(pg), tot = await itens(), f3 = await foco();
      return [[f1, f2, f3].every(x => x !== 'INPUT') && /^2 /.test(semEnter) && t === 'carrinho' && /^3 /.test(tot), `foco ${f1}/${f2}/${f3} | sem Enter: ${semEnter} | com botão focado: ${t}, ${tot}`]; }],
  ['Cada bipe renova o tempo de inatividade', () => ({ inatividadeCurta: true }),
    async pg => { for (let i = 0; i < 5; i++) { await bipar(pg, i % 2 ? CHOCO : AGUA); await pg.waitForTimeout(2500); } const passando = await tela(pg), itens = await pg.evaluate(() => document.querySelector('#contItens').textContent); await pg.waitForTimeout(5500); const parado = await tela(pg);
      return [passando === 'carrinho' && /^5 /.test(itens) && parado === 'ruim', `passando produtos: ${passando} com ${itens} | parado: ${parado}`]; }],
  ['Servidor lento (20 s) ao abrir', () => ({ catalogo: () => new Promise(ok => setTimeout(() => ok(CAT), 20000)) }),
    async pg => [await tela(pg) === 'espera', `tela ${await tela(pg)}`]],
];

const [PARTE, PARTES] = (process.argv[2] || '1/1').split('/').map(Number);
const RODAR = CENARIOS.filter((_, i) => i % PARTES === PARTE - 1);

(async () => {
  const srv = await servir();
  const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  let falhas = 0;
  for (const [nome, fazCen, passos] of RODAR) {
    if (process.env.SO && !new RegExp(process.env.SO, 'i').test(nome)) continue;
    const cen = fazCen();
    const { ctx, pg, reg } = await abrirCaixa(b, base, cen);
    let ok = false, det = '';
    try { [ok, det] = await passos(pg, reg, cen); } catch (e) { det = 'erro: ' + e.message.split('\n')[0]; }
    if (reg.erros.length) { ok = false; det += ' | erros na tela: ' + reg.erros.join(' / '); }
    if (!ok) falhas++;
    console.log(`${ok ? 'OK   ' : 'FALHA'} ${nome} — ${det}`);
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log(falhas ? `\n${falhas} de ${RODAR.length} cenários falharam` : `\n${RODAR.length} de ${RODAR.length} cenários ok`);
  process.exit(falhas ? 1 : 0);
})();
