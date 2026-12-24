// Copia as telas do repositório para uma pasta que vai dentro do app de teste, com o servidor de mentira.
//   node testes/aparelhos/preparar-site.mjs <pasta de saída>
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url)), RAIZ = join(AQUI, '../..');
const SAIDA = process.argv[2];
if (!SAIDA) { console.error('Diga a pasta de saída'); process.exit(2); }
const SITE = join(SAIDA, 'site');
rmSync(SITE, { recursive: true, force: true });
// sem os service workers: o teste sempre usa os arquivos desta versão
const semSw = o => !/[\\/]sw\.js$/.test(o);
for (const p of ['index.html', 'manifest.webmanifest', 'promocoes.js', 'imagens-caixa.js', 'codigo-camera.js', 'rosto.js', 'logo.png', 'logo-claro.png', 'icon-192.png', 'icon-512.png', 'mascotes', 'cliente', 'abastecedor', 'site/marca', 'vendor/qrcode.js', 'vendor/qr-esm.js', 'vendor/supabase-2.120.0.js'])
  cpSync(join(RAIZ, p), join(SITE, p), { recursive: true, filter: semSw });
// o nome não pode começar com "_": o Android descarta essas pastas ao montar o app
mkdirSync(join(SITE, 'apoio-teste'), { recursive: true });
cpSync(join(AQUI, 'servidor-falso.js'), join(SITE, 'apoio-teste/servidor.js'));
cpSync(join(AQUI, 'roteiros.json'), join(SAIDA, 'roteiros.json'));

// fontes do Google guardadas junto: a letra muda a largura dos textos, e o aparelho do teste não tem internet
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const baixar = async u => { const r = await fetch(u, { headers: { 'user-agent': UA } }); if (!r.ok) throw new Error(`${r.status} em ${u}`); return r; };
const nomeDe = u => createHash('sha1').update(u).digest('hex').slice(0, 16);
for (const pg of ['index.html', 'cliente/index.html', 'abastecedor/index.html']) {
  let h = readFileSync(join(SITE, pg), 'utf8');
  for (const [, link] of [...h.matchAll(/href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/g)]) {
    let css = await (await baixar(link.replace(/&amp;/g, '&'))).text();
    for (const u of new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]))) {
      const f = nomeDe(u) + '.woff2';
      writeFileSync(join(SITE, 'apoio-teste', f), Buffer.from(await (await baixar(u)).arrayBuffer()));
      css = css.replaceAll(u, '/apoio-teste/' + f);
    }
    const f = nomeDe(link) + '.css';
    writeFileSync(join(SITE, 'apoio-teste', f), css);
    h = h.replace(link, '/apoio-teste/' + f);
  }
  if (!h.includes('<head>')) throw new Error('sem <head> em ' + pg);
  writeFileSync(join(SITE, pg), h.replace('<head>', '<head><script src="/apoio-teste/servidor.js"></script>'));
}
console.log('Telas prontas em ' + SITE);
