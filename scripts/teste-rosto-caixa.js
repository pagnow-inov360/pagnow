// Leitor facial do caixa (rosto.js + index.html) com e sem placa de vídeo, com câmera e servidor de mentira.
//   node scripts/teste-rosto-caixa.js <foto-com-um-rosto.jpg>
// A foto vira a câmera (não fica no repositório). Precisa do Playwright com Chromium e do python3 com Pillow.
// Cada cenário abre o próprio navegador; rodam juntos. Sai com código 1 se algum falhar.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const FOTO = process.argv[2]; if (!FOTO) { console.error('informe uma foto com um rosto'); process.exit(2); }
const RAIZ = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rosto-'));
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
// câmera: mjpeg de 320x240 com o rosto, e outro vazio (cinza)
execFileSync('python3', ['-I', '-c', `
import sys,io
from PIL import Image,ImageOps
f=Image.open(sys.argv[1]).convert('RGB');a=ImageOps.pad(f,(320,240));v=Image.new('RGB',(320,240),(120,120,120))
a.save(sys.argv[2]+'/rosto.jpg',quality=92)
for n,i in(('rosto',a),('vazio',v)):
  b=io.BytesIO();i.save(b,'JPEG',quality=92);open(sys.argv[2]+'/'+n+'.mjpeg','wb').write(b.getvalue()*30)`, FOTO, TMP]);
const AGUA = '7891234567895';
const CAT = { produtos: [{ id: '11111111-1111-4111-8111-111111111111', nome: 'Água 500ml', preco: 350, unidade: 'UN', maior18: false, foto: null, codigos: [AGUA], categoria: null, oculto: false, estoque: null }],
  promocoes: [], fuso: 'America/Sao_Paulo', trava: false, empresa: { nome_exibicao: 'Loja Teste' }, loja: 'Loja Teste (simulada)', loja_teste: false, sem_estoque: 'apagado', controla_estoque: false, sem_categorias: true, categorias: [], mais_vendidos: [], gravacao: { modo: 'nenhuma', dias: 1 }, midia: [], rosto: true };
// placa de vídeo que aceita os comandos e nunca responde
const GPU_MUDA = () => { window.__curto = true; const P = WebGL2RenderingContext.prototype; P.clientWaitSync = () => 0x911B; P.getSyncParameter = () => 0x9118; P.getQueryParameter = () => false; };
const SEM_GPU = () => { const g = HTMLCanvasElement.prototype.getContext; const f = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a) }; HTMLCanvasElement.prototype.getContext = f; if (window.OffscreenCanvas) { const o = OffscreenCanvas.prototype.getContext; OffscreenCanvas.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : o.call(this, t, ...a) } } };

async function cenario(base, { nome, camera, antes, lista, falhaDownload, confere }) {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${TMP}/${camera}.mjpeg`, '--enable-unsafe-swiftshader'] });
  let ok = false, det = '';
  try {
    const ctx = await b.newContext({ viewport: { width: 800, height: 1280 }, serviceWorkers: 'block', permissions: ['camera'] });
    let falhou = 0, diag = null; const tipos = [], erros = [];
    await ctx.addInitScript(() => {
      localStorage.setItem('bp-token', JSON.stringify('token-de-teste')); localStorage.setItem('bp-loja', JSON.stringify({ id: 'teste', nome: 'Loja Teste' })); localStorage.setItem('bp-voz', 'false');
      const st = window.setTimeout; window.setTimeout = (fn, ms, ...a) => st(fn, ms === 25000 && window.__curto ? 5000 : ms === 60000 ? 1500 : ms, ...a); // encurta os prazos
    });
    if (antes) await ctx.addInitScript(antes);
    await ctx.route(/\/vendor\/rosto\/.*\.bin/, r => falhaDownload && falhou < falhaDownload ? (falhou++, r.abort()) : r.continue());
    await ctx.route(/supabase\.co|googleapis|gstatic/, async r => {
      let c = {}; try { c = JSON.parse(r.request().postData() || '{}') } catch (e) { }
      if (c.acao) tipos.push(c.acao); if (c.p_info?.rosto) diag = c.p_info.rosto;
      const j = c.acao === 'catalogo' ? CAT : c.acao === 'rosto_lista' ? { ligado: true, lista: lista || [], limiar: .48, forte: .40 } : c.acao === 'config' ? { pronto: true, pix: true, principal: 'connecttef' } : {};
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(j) });
    });
    const pg = await ctx.newPage(); pg.on('pageerror', e => erros.push(e.message.slice(0, 120)));
    await pg.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await pg.waitForFunction(() => rostoPronto, null, { timeout: 45000 });
    await pg.waitForFunction(() => document.querySelector('.tela.on')?.id === 'espera');
    await pg.keyboard.type(AGUA, { delay: 15 }); await pg.keyboard.press('Enter');
    let aviso = false, bloq = false; const ini = Date.now();
    while (Date.now() - ini < 14000 && !bloq && !aviso) { await pg.waitForTimeout(700); await pg.evaluate(() => document.querySelector('.tela.on')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); [aviso, bloq] = await pg.evaluate(() => [!document.querySelector('#escAviso').hidden, document.querySelector('.tela.on')?.id === 'bloqT']); }
    diag = null; await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(1500); const r = diag || {};
    ok = confere({ aviso, bloq, r }) && !erros.length; det = `aviso ${aviso} | bloqueio ${bloq} | modo ${r.modo} | leitura ${r.ms} ms | tentativas ${r.tent} | motivo ${r.erro}${erros.length ? ' | ERROS ' + erros.join(' / ') : ''}`;
  } catch (e) { det = 'erro: ' + e.message.split('\n')[0] }
  await b.close(); console.log(`${ok ? 'OK   ' : 'FALHA'} ${nome} — ${det}`); return ok;
}
(async () => {
  const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/foto.jpg') p = null; else if (p.endsWith('/')) p += 'index.html'; const f = p ? path.join(RAIZ, path.normalize(p)) : TMP + '/rosto.jpg';
    if (p && !f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() } s.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s) });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const base = 'http://127.0.0.1:' + srv.address().port;
  // descritor da pessoa pela placa de vídeo e pelo modo reserva: têm de ser o mesmo rosto
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }), p = await b.newPage(); await p.goto(base + '/promocoes.js');
  const d = await p.evaluate(async () => { await new Promise((ok, f) => { const s = document.createElement('script'); s.src = '/rosto.js'; s.onload = ok; s.onerror = f; document.head.appendChild(s) }); const i = new Image(); i.src = '/foto.jpg'; await i.decode(); const R = window.PagNowRosto, L = async () => { const r = await R.ler(i, { tamanho: 224, nota: .35, minimo: 44 }); return r && Array.from(r.d) };
    const a1 = (await R.preparar({ teste: 40000 })).modo, a = await L(); R.reserva('teste'); const b1 = (await R.preparar()).modo, c = await L(); return { a1, b1, a, dist: a && c ? R.distancia(a, c) : null } });
  await b.close();
  const igual = d.a1 === 'webgl' && d.b1 === 'wasm' && d.dist !== null && d.dist < .05; console.log(`${igual ? 'OK   ' : 'FALHA'} Mesmo rosto nos dois modos — ${d.a1} x ${d.b1}, distância ${d.dist}`);
  const lista = [{ id: 'x', nome: 'Pessoa Teste', d: [d.a] }];
  const rs = await Promise.all([
    { nome: 'Placa de vídeo ok, ninguém na frente', camera: 'vazio', confere: x => x.aviso && x.r.modo === 'webgl' },
    { nome: 'Placa de vídeo muda, ninguém na frente', camera: 'vazio', antes: GPU_MUDA, confere: x => x.aviso && x.r.modo === 'wasm' && /placa/.test(x.r.erro) },
    { nome: 'Placa de vídeo muda, cliente na frente', camera: 'rosto', antes: GPU_MUDA, confere: x => !x.aviso && !x.bloq && x.r.modo === 'wasm' },
    { nome: 'Placa de vídeo muda, pessoa bloqueada', camera: 'rosto', antes: GPU_MUDA, lista, confere: x => x.bloq && x.r.modo === 'wasm' },
    { nome: 'Sem placa de vídeo, download falha 1 vez', camera: 'vazio', antes: SEM_GPU, falhaDownload: 1, confere: x => x.aviso && x.r.tent >= 2 && x.r.modo === 'wasm' },
  ].map(c => cenario(base, c)));
  srv.close(); fs.rmSync(TMP, { recursive: true }); process.exit(igual && rs.every(Boolean) ? 0 : 1);
})();
