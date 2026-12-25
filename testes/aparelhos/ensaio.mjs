// Ensaio rápido do mesmo roteiro no Chromium do computador, sem Android (precisa do Playwright):
//   node testes/aparelhos/preparar-site.mjs /tmp/ap && node testes/aparelhos/ensaio.mjs /tmp/ap
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const PASTA = process.argv[2], so = process.argv[3];
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
const roteiros = JSON.parse(readFileSync(join(PASTA, 'roteiros.json')));
const aparelhos = JSON.parse(readFileSync(new URL('./aparelhos.json', import.meta.url))).filter(a => !so || a.id.includes(so));
mkdirSync(join(PASTA, 'ensaio'), { recursive: true });
const nav = await chromium.launch();
let falhas = 0;
const fila = [...aparelhos];
const trabalhar = async () => { for (let a; (a = fila.shift());) {
  const [l, h] = a.tela.split('x').map(Number), k = a.dpi / 160;
  for (const r of roteiros[a.tipo]) {
    const ctx = await nav.newContext({ viewport: { width: Math.round(l / k), height: Math.round(h / k) }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 BeepCaixaApp/ensaio' });
    await ctx.route('**/*', rota => {
      const u = new URL(rota.request().url()); let p = normalize(decodeURIComponent(u.pathname)); if (p.endsWith('/')) p += 'index.html';
      const f = join(PASTA, 'site', p);
      if (u.hostname !== 'app.pagnow.com.br' || !existsSync(f) || statSync(f).isDirectory()) return rota.fulfill({ status: 404 });
      return rota.fulfill({ body: readFileSync(f), contentType: TIPOS[extname(f)] || 'application/octet-stream' });
    });
    await ctx.addInitScript(() => localStorage.setItem('bp-nav-livre', 'true')); // no app de verdade não existe o aviso "Instale o caixa"
    const pg = await ctx.newPage(), prob = [];
    await pg.goto('https://app.pagnow.com.br/' + r.pagina);
    try {
      for (const s of r.passos) {
        if (s.esperar) { const fim = Date.now() + 15000; while (!await pg.evaluate(s.esperar)) { if (Date.now() > fim) throw new Error('não aconteceu: ' + s.diz); await pg.waitForTimeout(150); } }
        else if (s.bipar) { await pg.evaluate(() => __teste.marcar()); await pg.keyboard.type(s.bipar, { delay: 15 }); await pg.keyboard.press('Enter'); const l = (await pg.evaluate(() => __teste.teclas())).lidas; if (l !== s.bipar) throw new Error('leitor chegou como ' + l); }
        else if (s.tocar) { await pg.waitForTimeout(400); const t = await pg.evaluate(x => __teste.alvo(x), s.tocar); if (t.erro) throw new Error(t.erro); await pg.evaluate(() => __teste.marcar()); await pg.touchscreen.tap(t.x, t.y); await pg.waitForTimeout(300); const v = await pg.evaluate(() => __teste.toques()); if (!v.clicou) throw new Error('toque em ' + s.tocar + ' não virou clique (' + v.vistos + ')'); }
        else if (s.preencher) await pg.evaluate(c => __teste.preencher(c), s.preencher);
        else if (s.js) await pg.evaluate(s.js);
        else if (s.foto) { await pg.waitForTimeout(500); prob.push(...(await pg.evaluate(() => __teste.medir())).map(m => s.foto + ': ' + m)); await pg.screenshot({ path: join(PASTA, 'ensaio', `${a.id}-${r.app}-${s.foto}.png`) }); }
      }
    } catch (e) { prob.push('PAROU ' + e.message.split('\n')[0]); }
    const { erros, fora } = await pg.evaluate(() => __teste.erros());
    prob.push(...erros.map(e => 'erro na tela: ' + e), ...new Set(fora.map(f => 'tentou sair para ' + f)));
    if (prob.length) falhas++;
    console.log(`${prob.length ? 'FALHA' : 'OK   '} ${a.nome} · ${r.nome}${prob.map(p => '\n        ' + p).join('')}`);
    await ctx.close();
  }
} };
await Promise.all([trabalhar(), trabalhar(), trabalhar(), trabalhar()]);
await nav.close();
process.exit(falhas ? 1 : 0);
