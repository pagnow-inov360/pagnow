import { createRequire } from 'node:module'; import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'; import { extname, join } from 'node:path';
import { registerHooks } from 'node:module';
const { chromium } = createRequire(process.cwd() + '/')('playwright');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.md': 'text/plain' };
const { CARTAS } = await import('../supabase/functions/_shared/aviso-assinatura.ts');
mkdirSync('fotos', { recursive: true }); let falhas = 0; const ok = (n, c, x = '') => { if (!c) falhas++; console.log((c ? 'PASSOU ' : 'FALHOU ') + n + (x === '' ? '' : ' | ' + x)); };
const falso = readFileSync('testes/aparelhos/servidor-falso.js', 'utf8');
const nav = await chromium.launch();
const TAM = { cel: { width: 390, height: 844 }, pc: { width: 1366, height: 860 }, tab: { width: 800, height: 1280 }, tabd: { width: 1280, height: 800 } };
async function abrir(tam, url, { mock = {}, raiz = '.', host = 'app.pagnow.com.br', init } = {}) {
  const ctx = await nav.newContext({ serviceWorkers: 'block', viewport: TAM[tam], hasTouch: tam !== 'pc', isMobile: tam === 'cel', deviceScaleFactor: 1 }); const pg = await ctx.newPage(), er = [];
  pg.on('pageerror', e => er.push(e.message)); pg.on('dialog', d => d.accept());
  await ctx.route('**/*', async r => { const u = new URL(r.request().url());
    if (/fonts\.g/.test(u.hostname)) return r.continue();
    if (u.hostname === host) { let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html'; if (mock[p]) return r.fulfill({ body: mock[p], contentType: 'text/html' }); const f = join(raiz, p); if (existsSync(f) && !statSync(f).isDirectory()) return r.fulfill({ body: p === '/index.html' && raiz === '.' ? (h => { const i = h.indexOf('desenhar();', h.indexOf('if(kitSemPin()){')); if (i < 0) throw new Error('fim do caixa não achado'); return h.slice(0, i) + 'window.__p={mostrar,pausar,sincronizar};' + h.slice(i); })(readFileSync(f, 'utf8')) : readFileSync(f), contentType: T[extname(f)] || 'application/octet-stream' }); return r.fulfill({ status: 404 }); }
    if (/supabase\.co/.test(u.hostname)) { const fn = (u.pathname.match(/functions\/v1\/([\w-]+)/) || [])[1]; let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch {} const m = fn && mock[fn + ':' + b.acao]; const x = m ? m(b) : {}; return r.fulfill({ status: x?.st ?? 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify(x?.corpo ?? x) }); }
    return r.fulfill({ status: 404 }); });
  if (init) await ctx.addInitScript(init.f, init.a);
  await pg.goto('https://' + host + url); await pg.waitForTimeout(900);
  return { pg, er, foto: async (n, full) => { await pg.waitForTimeout(350); const s = await pg.evaluate(() => Math.max(document.documentElement.scrollWidth, innerWidth) - screen.width); ok('largura ' + n + ' ' + tam, s <= 1, s + ' px'); await pg.screenshot({ path: `fotos/${n}-${tam}.png`, fullPage: !!full }); }, fim: async n => { ok('sem erro ' + n + ' ' + tam, !er.length, er.join(' ; ')); await ctx.close(); } };
}
// ---- caixa em pausa
for (const t of ['tab', 'tabd', 'cel']) {
  let pausa = true; const cat = { produtos: [{ id: '11111111-1111-4111-8111-000000000001', nome: 'Água 500ml', preco: 350, unidade: 'UN', codigos: ['7891234567895'], categoria: null }], promocoes: [], fuso: 'America/Fortaleza', empresa: { nome_exibicao: 'Mercado Teste' }, loja: 'Loja Teste', categorias: [], mais_vendidos: [], gravacao: { modo: 'nenhuma' }, midia: [] }, vendas = [];
  const P = { st: 423, corpo: { erro: 'Conta em pausa.', pausada: true } };
  const a = await abrir(t, '/', { mock: { 'pdv:catalogo': () => pausa ? P : cat, 'cartao:config': () => pausa ? P : { pronto: true, pix: true, principal: 'mercadopago' }, 'pdv:venda': b => { vendas.push(b); return { ok: true }; }, 'pdv:imagens_pend': () => pausa ? P : {} },
    init: { f: () => { if (localStorage.getItem('sem')) return; localStorage.setItem('sem', 1); localStorage.setItem('bp-token', '"tok-de-teste"'); localStorage.setItem('bp-loja', '{"id":"33333333-3333-4333-8333-333333333333","nome":"Loja Teste"}'); localStorage.setItem('bp-pin', '"1234"'); localStorage.setItem('bp-voz', 'false'); localStorage.setItem('bp-nav-livre', 'true'); localStorage.setItem('bp-fila', '[{"id":"v1"}]'); } } });
  const tela = () => a.pg.evaluate(() => document.querySelector('.tela.on')?.id), ls = k => a.pg.evaluate(k => localStorage.getItem(k), k);
  await a.pg.waitForTimeout(1500); ok('pausa mostra a tela', await tela() === 'pausaT', await tela()); ok('guarda acesso, PIN e loja', await ls('bp-token') && await ls('bp-pin') && await ls('bp-loja')); await a.foto('caixa-pausa');
  await a.pg.keyboard.type('7891234567895'); await a.pg.keyboard.press('Enter'); await a.pg.waitForTimeout(400); ok('leitor não abre compra na pausa', await tela() === 'pausaT', await tela());
  await a.pg.reload(); await a.pg.waitForTimeout(1500); ok('reiniciou e segue em pausa', await tela() === 'pausaT', await tela());
  for (let i = 0; i < 5; i++) await a.pg.click('#pausaLogo'); await a.pg.waitForTimeout(300); ok('gerente ainda entra pelo logo', await tela() === 'pinT', await tela()); await a.pg.evaluate(() => __p.mostrar('espera'));
  pausa = false; await a.pg.evaluate(() => __p.sincronizar(true, true)); await a.pg.waitForTimeout(900); ok('liberou: volta sozinho', await tela() === 'espera', await tela()); ok('marca da pausa saiu', !(await ls('bp-pausa')));
  ok('venda guardada foi enviada', vendas.length === 1 && await ls('bp-fila') === '[]', vendas.length + ' ' + await ls('bp-fila')); await a.foto('caixa-voltou');
  // pausou, desligou o tablet, pagou, ligou: volta já na abertura, mesmo com a lista guardada igual
  await a.pg.evaluate(() => localStorage.setItem('bp-pausa', 'true')); await a.pg.reload(); await a.pg.waitForTimeout(1500); ok('pagou com o tablet desligado: abre vendendo', await tela() === 'espera', await tela());
  // pausa no meio do pagamento não derruba a tela
  await a.pg.evaluate(() => { __p.mostrar('pagamento'); __p.pausar(true); }); await a.pg.waitForTimeout(5500); ok('não corta quem está pagando', await tela() === 'pagamento', await tela()); await a.pg.evaluate(() => __p.mostrar('ok')); await a.pg.waitForTimeout(300); await a.pg.evaluate(() => __p.mostrar('espera')); ok('depois da compra entra em pausa', await tela() === 'pausaT', await tela());
  await a.fim('caixa');
}
// ---- aparelho realmente desligado continua limpando
{ const a = await abrir('tab', '/', { mock: { 'pdv:catalogo': () => ({ st: 401, corpo: { erro: 'Aparelho não autorizado. Ative de novo.' } }) }, init: { f: () => { localStorage.setItem('bp-token', '"tok"'); localStorage.setItem('bp-loja', '{"id":"3"}'); localStorage.setItem('bp-pin', '"1234"'); } } }); await a.pg.waitForTimeout(1000); ok('aparelho tirado da loja volta para a ativação', await a.pg.evaluate(() => document.querySelector('.tela.on')?.id) === 'ativar' && !(await a.pg.evaluate(() => localStorage.getItem('bp-token')))); await a.fim('401'); }
// ---- guia
for (const t of ['cel', 'pc']) {
  const a = await abrir(t, '/instalar/'); await a.foto('guia-1-inicio', true);
  await a.pg.click('[data-e=tab]'); await a.pg.waitForTimeout(600); ok('QR do aplicativo', await a.pg.evaluate(() => !!document.querySelector('[data-qr] svg'))); await a.foto('guia-2-tablet', true);
  await a.pg.click('[data-e=pagar]'); await a.pg.click('[data-maq=mod]'); await a.foto('guia-3-pagar', true); await a.pg.click('[data-e=nota]'); await a.foto('guia-4-nota', true);
  await a.pg.click('[data-e=ter]'); for (let i = 0; i < 60; i++) { const b = await a.pg.$('.et.on .mk[aria-checked=false]'); if (!b) { const e = await a.pg.$('.et.atual>button[aria-expanded=false]'); if (!e) break; await e.click(); continue; } await b.click(); }
  await a.pg.waitForTimeout(900); ok('chega ao fim', await a.pg.evaluate(() => !!document.querySelector('.fim')), await a.pg.textContent('#an')); await a.pg.evaluate(() => scrollTo(0, 0)); await a.foto('guia-5-fim'); await a.pg.reload(); await a.pg.waitForTimeout(600); ok('fica salvo', await a.pg.evaluate(() => !!document.querySelector('.fim'))); await a.fim('guia');
}
// ---- assinar
const TK = 'a'.repeat(48), base = { status: 'ativa', cliente: 'Mercado Teste LTDA', email: 'dono@exemplo.com', caixas: 2, preco: 16900, total: 33800, forma: 'cartao', cartao_aviso: null, conta_aberta: true, cancelado_em: null, ultima_competencia: null, contrato: 'x', public_key: 'pk', fatura: null, faturas: [{ competencia: '2027-01-01', valor: 33800, status: 'paga', forma: 'cartao', pago_em: '2027-01-01T12:00:00Z' }] };
const fa = (x = {}) => ({ competencia: '2027-02-01', vencimento: '2027-02-01', valor: 33800, recusa: null, atrasada: false, processando: false, pix: null, ...x });
for (const t of ['cel', 'pc']) {
  let a = await abrir(t, '/assinar/?novo=1', { mock: { 'assinar:info': () => ({ aberta: true, preco: 16900, preco_normal: 23400, hoje: '2027-01-10', proximo: '2027-02-01' }) } }); await a.foto('assinar-1', true); await a.pg.click('#vai'); await a.pg.waitForTimeout(500);
  const uf = await a.pg.$('select'); if (uf) { await uf.selectOption('SP').catch(() => {}); await a.pg.waitForTimeout(300); } ok('aviso de nota em SP', await a.pg.evaluate(() => { const e = document.querySelector('#nfuf'); return !!e && !e.hidden && e.textContent.length > 20; })); await a.foto('assinar-2-sp', true); await a.fim('assinar');
  for (const [n, v] of [['recusado', { ...base, fatura: fa({ recusa: 'Saldo ou limite insuficiente.', atrasada: true }) }], ['suspensa', { ...base, forma: 'pix', status: 'suspensa', fatura: fa({ atrasada: true }) }], ['semauto', { ...base, forma: 'pix', cartao_aviso: 'A cobrança automática no cartão ainda não está ligada. As próximas mensalidades ficam no Pix até você tocar em Pagar no cartão automático.' }], ['encerrada', { ...base, forma: 'pix', status: 'encerrada', faturas: [{ competencia: '2027-02-01', valor: 33800, status: 'cancelada' }, ...base.faturas] }]]) {
    a = await abrir(t, '/assinar/?a=' + TK, { mock: { 'assinar:status': () => v, 'assinar:ver': () => v } }); if (n === 'recusado') { ok('botão paga a dívida', /Pagar com outro cartão/.test(await a.pg.textContent('#trocar'))); } await a.foto('minha-' + n, true); await a.fim('minha ' + n); }
}
// ---- equipe e avisos (peças soltas, com dados de mentira)
const peca = (css, js) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body style="padding:20px"><div id="p"></div><script type="module">${js}</script></body></html>`;
const estilo = p => (readFileSync(p, 'utf8').match(/<style>[\s\S]*?<\/style>/g) || []).join('') + (readFileSync(p, 'utf8').match(/<link[^>]+stylesheet[^>]+>/g) || []).join('').replaceAll('href="./', 'href="/' + p.split('/')[0] + '/');
for (const t of ['cel', 'pc']) {
  const esc = `const esc=s=>String(s??'').replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');`;
  let a = await abrir(t, '/gestao/peca.html', { mock: { '/gestao/peca.html': peca(estilo('gestao/index.html'), esc + `import{cfgAvisos}from'./avisos.js?v=36';const q={select(){return q},eq(){return q},maybeSingle(){return Promise.resolve({data:{agente:{}}})},single(){return Promise.resolve({data:{agente:{}}})},then(f){return Promise.resolve({data:[]}).then(f)}};cfgAvisos({esc,toast(){},S:{papel:'dono',emp:{id:'1',agente:{}}},sb:{from:()=>q,rpc:()=>Promise.resolve({data:null}),functions:{invoke:()=>Promise.resolve({data:{}})},auth:{getSession:()=>Promise.resolve({data:{session:null}})}},SB_URL:'https://x.supabase.co'},document.querySelector('#p')).catch(e=>{document.querySelector('#p').textContent='ERRO '+e.message})`) } });
  ok('tela de avisos abre', await a.pg.evaluate(() => !!document.querySelector('#avEmail')), (await a.pg.textContent('#p')).slice(0, 80)); await a.foto('avisos', true); await a.fim('avisos');
  a = await abrir(t, '/gestao/peca.html', { mock: { '/gestao/peca.html': peca(estilo('gestao/index.html'), esc + `document.body.innerHTML='<div id="raiz"></div>';const $=q=>document.querySelector(q);import('./licenca.js?v=5').then(m=>m.telaFim({$,esc,logoPN:()=>'../site/marca/logo-fundo-claro.svg',sb:{rpc:()=>Promise.resolve({data:{status:'encerrada',token:'x',fatura:null}})}},{licenca:'bloqueada',nome_exibicao:'Mercado Teste'}))`) } }); ok('fim tem Assinar de novo', /Assinar de novo/.test(await a.pg.textContent('body'))); await a.foto('painel-fim'); await a.fim('painel fim');
}
// ---- cartas
for (const [n, c] of Object.entries({ boas: CARTAS.boasVindas('https://app.pagnow.com.br/assinar/?a=exemplo'), atraso: CARTAS.atraso({ competencia: '2027-02-01', vencimento: '2027-02-01', valor: 16900 }, 'https://app.pagnow.com.br/', '2027-02-06') })) { const a = await abrir('cel', '/carta.html', { mock: { '/carta.html': c.html } }); await a.foto('carta-' + n); await a.fim('carta'); }
// ---- site
for (const t of ['cel', 'pc']) { for (const [n, u, sel] of [['site-planos', '/', '#assinar'], ['site-duvidas', '/', '#duvidas'], ['site-rodape', '/', 'footer'], ['site-faq', '/perguntas-frequentes/', 'footer']]) { const a = await abrir(t, u, { host: 'pagnow.com.br', raiz: 'site-novo' }); await a.pg.evaluate(() => { document.querySelector('.ck')?.remove(); document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '*{scroll-behavior:auto!important}' })); }); await a.pg.evaluate(s => (document.querySelector(s) || [...document.querySelectorAll('h2')].find(h => /Tudo inclu/.test(h.textContent)))?.scrollIntoView(), sel); await a.pg.waitForTimeout(2500); await a.foto(n); ok('12 meses saiu', !/12 meses/.test(await a.pg.textContent('body'))); await a.fim(n); } }
// ---- manual
{ const a = await abrir('cel', '/manual/#config-4-avisos'); await a.foto('manual', false); await a.fim('manual'); }
await nav.close(); console.log('FALHAS', falhas);
