// Manual do PagNow. A mesma tela serve o Painel (Ajuda › Manual) e a página app.pagnow.com.br/manual/#assunto.
// O texto e as imagens ficam em conteudo.js. Aqui só tem a leitura: índice, busca, filtros e o passo a passo.
import { CAPITULOS, TRILHA, PROBLEMAS, PALAVRAS } from './conteudo.js?v=2';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const puro = s => String(s).replace(/\*\*/g, '');
const limpa = s => puro(s).toLowerCase().replace(/wi-fi/g, 'wifi').replace(/e-mail/g, 'email').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tela = n => new URL(`telas/${n}.webp`, import.meta.url).href;
const PUBLICO = 'https://app.pagnow.com.br/manual/#';

const ASSUNTOS = CAPITULOS.flatMap(c => c.grupos.flatMap(g => g.itens.map(i => ({ ...i, cap: c, grupo: g.nome }))));
const DE = new Map(ASSUNTOS.map((a, n) => [a.id, { ...a, n }]));
const DUVIDAS = PROBLEMAS.flatMap(g => g.itens.map(i => ({ ...i, grupo: g.nome })));
const DUV = new Map(DUVIDAS.map(d => [d.id, d]));
const PARTES = [['', 'Tudo'], ['painel', 'Painel'], ['caixa', 'Caixa'], ['cliente', 'App do cliente'], ['abastecedor', 'Abastecedor'], ['vendedor', 'Vendedor'], ['problemas', 'Problemas']];

const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  busca: ic('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'), vai: ic('<path d="M9 6l6 6-6 6"/>'), volta: ic('<path d="M15 6l-6 6 6 6"/>'),
  link: ic('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  copia: ic('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  abre: ic('<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4"/>'), fecha: ic('<path d="M6 6l12 12M18 6L6 18"/>')
};

// ---------- busca: todas as palavras precisam aparecer; título vale mais que passo, passo vale mais que sinônimo
const VAZIAS = new Set('a o as os um uma de do da dos das em no na nos nas para pra por com e ou que como quero preciso eu meu minha se ao fazer faco nao'.split(' '));
const indice = [
  ...ASSUNTOS.map(a => ({ tipo: 'assunto', parte: a.cap.parte, x: a, t: limpa(a.t), m: limpa([a.cam, a.grupo, a.cap.nome, ...a.passos, a.dica || ''].join(' ')), k: limpa(a.k || '') })),
  ...DUVIDAS.map(d => ({ tipo: 'duvida', parte: 'problemas', x: d, t: limpa(d.p), m: limpa(d.r.join(' ')), k: limpa(d.k || '') }))
];
// verbos de ação ajudam a ordenar, mas não são exigidos: "trocar preço" acha "Colocar preço"
const VERBOS = new Set('trocar mudar alterar editar colocar botar por cadastrar criar adicionar incluir ver achar abrir usar ligar configurar instalar resolver funciona'.split(' '));
const raiz = w => w.length > 5 ? w.replace(/(oes|ais|eis|ndo|ar|er|ir|os|as|s|r|o|a)$/, '') : w.length > 4 ? w.replace(/s$/, '') : w;
function buscar(q, parte) {
  let ws = limpa(q).split(/[^a-z0-9%+]+/).filter(Boolean);
  const boas = ws.filter(w => !VAZIAS.has(w)); if (boas.length) ws = boas;
  const nomes = ws.filter(w => !VERBOS.has(w)).map(raiz), verbos = nomes.length ? ws.filter(w => VERBOS.has(w)).map(raiz) : [];
  ws = nomes.length ? nomes : ws.map(raiz);
  const L = [], quase = [];
  for (const i of indice) {
    if (parte && i.parte !== parte) continue;
    let p = 0, tem = 0;
    for (const w of ws) { const v = i.t.includes(w) ? (new RegExp('\\b' + w.replace(/[+%]/g, '\\$&')).test(i.t) ? 12 : 7) : i.k.includes(w) ? 5 : i.m.includes(w) ? 2 : 0; if (v) tem++; p += v; }
    if (tem) for (const w of verbos) p += i.t.includes(w) ? 4 : i.k.includes(w) ? 3 : 0;
    if (tem && p > 4) quase.push([p + tem * 10, i]);
    if (tem === ws.length || (ws.length > 2 && tem >= ws.length - 1 && p > 9)) L.push([p + (tem === ws.length ? 20 : 0), i]);
  }
  return (L.length ? L : quase).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}

// el: onde montar. o.painel: dentro do Painel (mostra "Abrir esta tela"). o.ir(tela): abre a tela do Painel.
// o.ler() e o.gravar(id): de onde vem e para onde vai o assunto aberto (endereço da página ou histórico do Painel).
export function montarManual(el, o) {
  const $ = s => el.querySelector(s), aviso = o.toast || (() => {});
  let id = o.ler() || '', q = '', parte = '';
  el.innerHTML = `<div class="mn${o.painel ? ' mn-pn' : ''}">
    <aside class="mn-lado">
      <label class="mn-busca">${IC.busca}<input type="search" placeholder="Buscar no manual" aria-label="Buscar no manual" autocomplete="off" enterkeyhint="search"></label>
      <button type="button" class="mn-sum" aria-expanded="false"><span>Assuntos</span>${IC.vai}</button>
      <nav class="mn-ind" aria-label="Assuntos do manual"></nav>
    </aside>
    <article class="mn-corpo" tabindex="-1"></article>
  </div>`;
  const campo = $('.mn-busca input'), corpo = $('.mn-corpo'), ind = $('.mn-ind'), sum = $('.mn-sum');

  const abrir = (novo, semGravar) => {
    id = novo; q = ''; campo.value = '';
    if (!semGravar) o.gravar(id);
    sum.setAttribute('aria-expanded', 'false'); ind.classList.remove('ab');
    pintar(); subir();
  };
  const subir = () => { const y = el.getBoundingClientRect().top + scrollY - (o.painel ? 90 : 88); scrollTo({ top: Math.max(0, Math.min(scrollY, y)) }); if (scrollY > y) scrollTo({ top: Math.max(0, y) }); };

  // ---------- índice
  function indiceLateral() {
    const a = DE.get(id), capAtual = q ? '' : a ? a.cap.id : DUV.has(id) || id === 'problemas' ? 'problemas' : CAPITULOS.some(c => c.id === id) ? id : id === 'palavras' ? id : '';
    ind.innerHTML = `<button type="button" class="mn-cap${!id && !q ? ' on' : ''}" data-a="">Abertura</button>`
      + CAPITULOS.map(c => `<div class="mn-g${c.id === capAtual ? ' ab' : ''}"><button type="button" class="mn-cap${c.id === id && !q ? ' on' : ''}" data-a="${c.id}" aria-expanded="${c.id === capAtual}">${esc(c.nome)}</button>${c.id === capAtual
        ? `<div class="mn-sub">${c.grupos.map(g => `${c.grupos.length > 1 ? `<h4>${esc(g.nome)}</h4>` : ''}${g.itens.map(i => `<button type="button" data-a="${i.id}"${i.id === id ? ' class="on" aria-current="page"' : ''}>${esc(i.t)}</button>`).join('')}`).join('')}</div>` : ''}</div>`).join('')
      + `<div class="mn-g"><button type="button" class="mn-cap${capAtual === 'problemas' ? ' on' : ''}" data-a="problemas">Resolver problemas</button></div><div class="mn-g"><button type="button" class="mn-cap${id === 'palavras' ? ' on' : ''}" data-a="palavras">Palavras do sistema</button></div>`;
    sum.firstElementChild.textContent = a ? `${a.cap.nome} › ${a.t}` : 'Assuntos';
    const on = ind.querySelector('.mn-sub .on'); // o assunto aberto fica à vista no índice, sem mexer na página
    if (on && ind.scrollHeight > ind.clientHeight) ind.scrollTop = Math.max(0, on.offsetTop - ind.clientHeight / 2);
  }

  // ---------- pedaços
  const filtros = n => `<div class="mn-filtros" role="group" aria-label="Filtrar por parte do sistema">${PARTES.map(([k, r]) => `<button type="button" data-p="${k}" aria-pressed="${k === parte}">${r}<em>${n(k)}</em></button>`).join('')}</div>`;
  const linha = a => `<button type="button" class="mn-l" data-a="${a.id}"><span class="mn-mini${a.img[0][2] > a.img[0][1] * 1.2 ? ' alto' : ''}"><img src="${tela(a.img[0][0])}" alt="" loading="lazy" width="${a.img[0][1]}" height="${a.img[0][2]}"></span><span class="mn-lt"><b>${esc(a.t)}</b><small>${esc(a.cam)}</small></span>${IC.vai}</button>`;
  const linhaD = d => `<button type="button" class="mn-l mn-ld" data-a="${d.id}"><span class="mn-lt"><b>${esc(d.p)}</b><small>Problemas › ${esc(d.grupo)}</small></span>${IC.vai}</button>`;
  const cabeca = (t, sub) => `<header class="mn-cab"><h1>${esc(t)}</h1>${sub ? `<p class="mn-sob">${esc(sub)}</p>` : ''}</header>`;
  const figura = (a, [n, w, h], i, total) => `<figure class="mn-fig${h > w * 1.05 ? ' alta' : ''}${w <= 520 ? ' cel' : ''}"><button type="button" data-zoom="${i}" aria-label="Ampliar a tela${total > 1 ? ' ' + (i + 1) + ' de ' + total : ''}"><img src="${tela(n)}" width="${w}" height="${h}" alt="Tela do passo a passo: ${esc(a.t)}"${i > 1 ? ' loading="lazy"' : ''}></button></figure>`;

  // ---------- telas
  function abertura() {
    return `<header class="mn-cab mn-capa"><h1>Manual do PagNow</h1><p class="mn-sob">Cada assunto mostra a tela de verdade, com os números na ordem em que você toca.</p></header>
    <section class="mn-sec"><h2>Do zero à loja vendendo</h2><ol class="mn-trilha">${TRILHA.map((t, i) => `<li><button type="button" data-a="${t.ver}"><i>${i + 1}</i><span><b>${esc(t.t)}</b><small>${esc(t.d)}</small></span></button></li>`).join('')}</ol></section>
    <section class="mn-sec"><h2>Todos os assuntos</h2><p class="mn-sob">Na mesma ordem do menu do sistema.</p>
      ${filtros(k => k === 'problemas' ? DUVIDAS.length : k ? ASSUNTOS.filter(a => a.cap.parte === k).length : ASSUNTOS.length + DUVIDAS.length)}
      <div class="mn-caps">${CAPITULOS.filter(c => !parte || c.parte === parte).map(c => `<div class="mn-cx"><button type="button" class="mn-cxt" data-a="${c.id}"><b>${esc(c.nome)}</b><small>${esc(c.resumo)}</small></button><ul>${c.grupos.map(g => `<li><button type="button" data-a="${g.itens[0].id}">${esc(g.nome)}<em>${g.itens.length}</em></button></li>`).join('')}</ul></div>`).join('')}
      ${!parte || parte === 'problemas' ? `<div class="mn-cx"><button type="button" class="mn-cxt" data-a="problemas"><b>Resolver problemas</b><small>O que fazer quando algo não sai como esperado.</small></button><ul>${PROBLEMAS.map(g => `<li><button type="button" data-a="problemas" data-gr="${esc(g.nome)}">${esc(g.nome)}<em>${g.itens.length}</em></button></li>`).join('')}</ul></div>` : ''}</div></section>`;
  }
  const capitulo = c => cabeca(c.nome, c.resumo) + c.grupos.map(g => `<section class="mn-sec">${c.grupos.length > 1 ? `<h2>${esc(g.nome)}</h2>` : ''}<div class="mn-lista">${g.itens.map(linha).join('')}</div></section>`).join('');

  function assunto(a) {
    const prox = ASSUNTOS[a.n + 1], ant = ASSUNTOS[a.n - 1], altas = a.img.every(([, w, h]) => h > w * 1.05), par = a.img.filter(([, w, h]) => h > w * 1.05).length > 1;
    return cabeca(a.t) + `<p class="mn-onde"><span>Onde fica</span>${a.cam.split('›').map(x => `<b>${esc(x.trim())}</b>`).join('<i>›</i>')}</p>
    <div class="mn-acoes">${o.painel && a.tela ? `<button type="button" class="btn pri" data-tela="${a.tela}">${IC.abre}Abrir esta tela</button>` : ''}<button type="button" class="btn" data-copiar="passos">${IC.copia}Copiar o passo a passo</button><button type="button" class="btn" data-copiar="link">${IC.link}Copiar o link</button></div>
    <div class="mn-duas${altas ? ' mn-alt' : ''}"><div class="mn-esq"><ol class="mn-passos">${a.passos.map((p, i) => `<li><i>${i + 1}</i><div><p>${md(p)}</p>${i === 0 && a.menu ? `<img class="mn-menu" src="${tela(a.menu[0])}" width="${a.menu[1]}" height="${a.menu[2]}" alt="Item marcado no menu do Painel">` : ''}</div></li>`).join('')}</ol>${a.dica ? `<p class="mn-dica">${md(a.dica)}</p>` : ''}</div>
      <div class="mn-telas${par ? ' par' : ''}">${a.img.map((g, i) => figura(a, g, i, a.img.length)).join('')}</div></div>
    <nav class="mn-ap" aria-label="Seguir no manual">${ant ? `<button type="button" data-a="${ant.id}">${IC.volta}<span><small>Anterior</small><b>${esc(ant.t)}</b></span></button>` : '<span></span>'}${prox ? `<button type="button" class="dir" data-a="${prox.id}"><span><small>Próximo</small><b>${esc(prox.t)}</b></span>${IC.vai}</button>` : ''}</nav>`;
  }
  const problemas = () => cabeca('Resolver problemas', 'Toque no que está acontecendo.')
    + PROBLEMAS.map(g => `<section class="mn-sec" data-grp="${esc(g.nome)}"><h2>${esc(g.nome)}</h2><div class="mn-dv">${g.itens.map(d => `<details${d.id === id ? ' open' : ''} id="mn-${d.id}"><summary>${esc(d.p)}${IC.vai}</summary><div><ol class="mn-passos mn-peq">${d.r.map((r, i) => `<li>${d.r.length > 1 ? `<i>${i + 1}</i>` : ''}<div><p>${md(r)}</p></div></li>`).join('')}</ol><div class="mn-ver">${d.ver.map(v => `<button type="button" class="btn sm" data-a="${v}">${esc(DE.get(v).t)}</button>`).join('')}<button type="button" class="mn-lk" data-copiar-d="${d.id}">Copiar a resposta</button></div></div></details>`).join('')}</div></section>`).join('');
  const palavras = () => cabeca('Palavras do sistema', 'O que cada nome quer dizer.') + `<dl class="mn-pal">${PALAVRAS.map(([p, d]) => `<div><dt>${esc(p)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`;
  function resultados() {
    const L = buscar(q, parte), n = k => buscar(q, k).length;
    return cabeca(L.length ? `${L.length} ${L.length === 1 ? 'resultado' : 'resultados'}` : 'Nada encontrado', L.length ? `Para "${q}"` : `Tente outra palavra no lugar de "${q}", como produto, estoque ou maquininha.`) + filtros(n)
      + `<div class="mn-lista">${L.map(i => i.tipo === 'assunto' ? linha(i.x) : linhaD(i.x)).join('')}</div>`;
  }

  function pintar() {
    const a = DE.get(id), c = CAPITULOS.find(x => x.id === id);
    if (id && !a && !c && !DUV.has(id) && !['problemas', 'palavras'].includes(id)) { id = ''; }
    corpo.innerHTML = q ? resultados() : a ? assunto(a) : c ? capitulo(c) : id === 'palavras' ? palavras() : id ? problemas() : abertura();
    indiceLateral();
    if (o.titulo) o.titulo(q ? '' : a ? a.t : c ? c.nome : id === 'palavras' ? 'Palavras do sistema' : id ? 'Resolver problemas' : '');
    if (!q && DUV.has(id)) setTimeout(() => corpo.querySelector('#mn-' + id)?.scrollIntoView({ block: 'center' }), 60);
  }

  async function copiar(txt, ok) {
    try { await navigator.clipboard.writeText(txt); } catch (e) {
      const t = document.createElement('textarea'); t.value = txt; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    aviso(ok);
  }
  const zap = s => s.replace(/\*\*(.+?)\*\*/g, '*$1*'); // negrito do WhatsApp

  // ---------- imagem ampliada
  function ampliar(a, i) {
    const d = document.createElement('dialog'); d.className = 'mn-zoom'; d.setAttribute('aria-label', 'Tela ampliada: ' + a.t);
    const ver = () => { const [n, w, h] = a.img[i]; d.innerHTML = `<div class="mn-zt"><b>${esc(a.t)}</b>${a.img.length > 1 ? `<span>${i + 1} de ${a.img.length}</span>` : ''}<button type="button" data-f aria-label="Fechar">${IC.fecha}</button></div><div class="mn-zi"><img src="${tela(n)}" width="${w}" height="${h}" alt="Tela do passo a passo: ${esc(a.t)}"></div>${a.img.length > 1 ? `<button type="button" class="mn-zn v" data-n="-1" aria-label="Tela anterior"${i ? '' : ' disabled'}>${IC.volta}</button><button type="button" class="mn-zn" data-n="1" aria-label="Próxima tela"${i < a.img.length - 1 ? '' : ' disabled'}>${IC.vai}</button>` : ''}`; };
    const anda = k => { if (a.img[i + k]) { i += k; ver(); } };
    ver(); el.appendChild(d);
    d.onclick = e => { const n = e.target.closest('[data-n]'); if (n) anda(+n.dataset.n); else if (e.target.tagName !== 'IMG') d.close(); };
    d.onkeydown = e => { if (e.key === 'ArrowRight') anda(1); if (e.key === 'ArrowLeft') anda(-1); };
    d.onclose = () => d.remove(); d.showModal();
  }

  el.onclick = e => {
    const b = e.target.closest('button'); if (!b || b.closest('dialog')) return;
    const D = b.dataset, a = DE.get(id);
    if (b === sum) { const ab = ind.classList.toggle('ab'); sum.setAttribute('aria-expanded', ab); return; }
    if (D.a !== undefined) { abrir(D.a); if (D.gr) corpo.querySelector(`[data-grp="${D.gr}"]`)?.scrollIntoView({ block: 'start' }); return; }
    if (D.p !== undefined) { parte = D.p; pintar(); corpo.querySelector(`[data-p="${parte}"]`)?.focus({ preventScroll: true }); return; }
    if (D.zoom) return ampliar(a, +D.zoom);
    if (D.tela) return o.ir(D.tela);
    if (D.copiar === 'link') return copiar(PUBLICO + a.id, 'Link copiado');
    if (D.copiar) return copiar(`*${a.t}*\n${a.cam}\n\n${a.passos.map((p, i) => `${i + 1}. ${zap(p)}`).join('\n')}${a.dica ? `\n\n${zap(a.dica)}` : ''}\n\nCom as telas: ${PUBLICO}${a.id}`, 'Passo a passo copiado');
    if (D.copiarD) { const d = DUV.get(D.copiarD); return copiar(`*${d.p}*\n\n${d.r.map((r, i) => (d.r.length > 1 ? `${i + 1}. ` : '') + zap(r)).join('\n')}\n\nPasso a passo: ${PUBLICO}${d.ver[0]}`, 'Resposta copiada'); }
  };
  let espera;
  campo.oninput = () => { clearTimeout(espera); espera = setTimeout(() => { const antes = q; q = campo.value.trim(); if (q === antes) return; if (!q) parte = ''; pintar(); subir(); }, 120); };
  campo.onkeydown = e => { if (e.key === 'Escape' && q) { campo.value = ''; q = ''; parte = ''; pintar(); } if (e.key === 'Enter') { campo.blur(); } };
  pintar();
  return { mostrar: novo => { if (novo !== id || q) abrir(novo, true); } };
}

export function estiloManual() {
  if (document.getElementById('mnCss')) return Promise.resolve();
  return new Promise(ok => { const l = document.createElement('link'); l.id = 'mnCss'; l.rel = 'stylesheet'; l.href = new URL('manual.css?v=1', import.meta.url).href; l.onload = l.onerror = () => ok(); document.head.appendChild(l); });
}
