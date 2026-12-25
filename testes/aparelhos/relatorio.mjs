// Junta o resultado dos aparelhos num relatório só (HTML com as fotos) e num resumo em texto.
//   node relatorio.mjs <pasta com uma subpasta por aparelho> <relatorio.html> [resumo.md]
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [, , PASTA, HTML, MD] = process.argv;
const aparelhos = JSON.parse(readFileSync(new URL('./aparelhos.json', import.meta.url)));
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lista = aparelhos.map(a => {
  const d = join(PASTA, a.id), f = join(d, 'resultado.json');
  if (!existsSync(f)) return { ...a, ok: false, problemas: ['o teste não terminou neste aparelho'], avisos: [], fotos: [], etapas: 0 };
  const r = JSON.parse(readFileSync(f)), apps = r.apps || [];
  const ordem = ['app-', ...apps.map(x => x.app + '-')], pos = n => ordem.findIndex(o => n.startsWith(o));
  const fotos = readdirSync(d).filter(n => n.endsWith('.jpg')).sort((x, y) => pos(x) - pos(y) || x.localeCompare(y));
  return { ...a, ok: r.ok, android: r.android, webview: r.webview, etapas: apps.reduce((s, x) => s + x.feitos.length, 0),
    problemas: [...(r.erro ? [r.erro] : []), ...apps.flatMap(x => x.problemas.map(p => `${x.nome} · ${p}`))],
    avisos: apps.flatMap(x => (x.avisos || []).map(p => `${x.nome} · ${p}`)),
    fotos: fotos.map(n => ({ n: n.replace('.jpg', ''), src: 'data:image/jpeg;base64,' + readFileSync(join(d, n)).toString('base64') })) };
});
const bons = lista.filter(a => a.ok).length;
writeFileSync(HTML, `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PagNow em ${lista.length} aparelhos</title>
<style>*{box-sizing:border-box;margin:0}body{background:#0b0b0b;color:#f5f5f5;font:16px/1.5 system-ui,sans-serif;padding:32px;max-width:1400px;margin:auto}h1{font-size:28px;line-height:1.2}p{color:#a1a1aa}section{border-top:1px solid #2c2c2c;padding:24px 0;margin-top:24px}h2{font-size:18px}.s{font-weight:700;color:#22c55e}.s.x{color:#f87171}ul{padding-left:20px;margin:8px 0;color:#fca5a5}.f{display:flex;gap:12px;overflow-x:auto;padding-top:14px}figure{flex:none}img{height:340px;border-radius:8px;border:1px solid #2c2c2c;display:block}figcaption{font-size:13px;color:#a1a1aa;margin-top:4px}</style>
<h1>PagNow em ${lista.length} aparelhos virtuais</h1><p>${bons} sem problemas, ${lista.length - bons} com problemas. Servidor simulado: nenhuma venda real.</p>
${lista.map(a => `<section><h2>${esc(a.nome)}</h2><p><span class="s${a.ok ? '' : ' x'}">${a.ok ? 'Tudo certo' : 'Com problema'}</span> · Android ${esc(a.android ?? '?')} · tela ${a.tela} · ${a.etapas} etapas concluídas</p>${a.problemas.length ? `<ul>${a.problemas.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}${a.avisos.length ? `<p>Engasgo do aparelho virtual, passo repetido: ${a.avisos.map(esc).join('; ')}</p>` : ''}<div class="f">${a.fotos.map(f => `<figure><img src="${f.src}" alt="${esc(f.n)}"><figcaption>${esc(f.n)}</figcaption></figure>`).join('')}</div></section>`).join('')}</html>`);
const md = `## PagNow em ${lista.length} aparelhos: ${bons} sem problemas\n\n| Aparelho | Android | Resultado | Problemas | Engasgos do emulador |\n|---|---|---|---|---|\n` +
  lista.map(a => `| ${a.nome} | ${a.android ?? '?'} | ${a.ok ? '✅' : '❌'} ${a.etapas} etapas | ${a.problemas.join('<br>').replace(/\|/g, '/')} | ${a.avisos.join('<br>').replace(/\|/g, '/')} |`).join('\n') + '\n';
if (MD) writeFileSync(MD, md, { flag: 'a' }); else console.log(md);
