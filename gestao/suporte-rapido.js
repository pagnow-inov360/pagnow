// Botão flutuante "Suporte rápido": abre o WhatsApp do suporte PagNow (Caio e Téo) em qualquer tela do Painel.
// Só para donos e gerentes; quem compra na loja fala com o número da própria loja.
const FONE = '5585992858209';
const FOLGA = 12;

const CSS = `
.suprap{position:fixed;right:18px;bottom:calc(var(--supb,18px) + env(safe-area-inset-bottom,0px));z-index:40;display:inline-flex;align-items:center;gap:10px;height:48px;padding:0 18px 0 5px;border-radius:999px;background:var(--p1);border:1px solid var(--line);color:var(--ink);font:600 14px/1 Inter,sans-serif;text-decoration:none;white-space:nowrap;box-shadow:0 10px 30px var(--sombra);transition:border-color .15s,bottom .18s}
.suprap i{display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:#25d366;color:#fff;flex:none}
.suprap svg{display:block;width:20px;height:20px}
.suprap:hover{border-color:#25d366}
.suprap:focus-visible{outline:2px solid #25d366;outline-offset:3px}
body:has(.suprap) .av-pop{bottom:calc(var(--supb,18px) + 60px + env(safe-area-inset-bottom,0px))}
@media(max-width:900px){.suprap{right:12px}body:has(.suprap) .toast{bottom:calc(var(--supb,12px) + 60px + env(safe-area-inset-bottom,0px))}}
@media(prefers-reduced-motion:reduce){.suprap{transition:none}}
@media print{.suprap{display:none!important}}
`;
// símbolo do WhatsApp
const ZAP = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>';

export function suporteRapido({ $, S }) {
  const app = document.querySelector('.app'), main = $('#main');
  if (!app || !main || document.querySelector('.suprap')) return;
  if (!document.getElementById('suprapCss')) { const s = document.createElement('style'); s.id = 'suprapCss'; s.textContent = CSS; document.head.appendChild(s); }
  const nome = S.emp?.nome_exibicao || S.emp?.razao_social || '';
  const a = document.createElement('a');
  a.className = 'suprap'; a.target = '_blank'; a.rel = 'noopener';
  a.href = `https://wa.me/${FONE}?text=${encodeURIComponent(`Olá! ${nome ? `Sou da empresa ${nome} e preciso` : 'Preciso'} de ajuda no PagNow.`)}`;
  a.setAttribute('aria-label', 'Suporte rápido pelo WhatsApp (abre em outra janela)');
  a.innerHTML = `<i>${ZAP}</i><span>Suporte rápido</span>`;
  app.appendChild(a);

  // as barras de salvar ficam presas embaixo da tela: o botão sobe para não cobrir o "Salvar"
  let marcado = 0;
  const ajustar = () => {
    marcado = 0;
    const base = innerWidth <= 900 ? 12 : 18, r = a.getBoundingClientRect();
    let b = base;
    main.querySelectorAll('.barra:not(.camqr),.lg-salvar').forEach(x => {
      const q = x.getBoundingClientRect();
      if (q.height && q.right > r.left && q.top < innerHeight - base + FOLGA && q.bottom > innerHeight - base - r.height - FOLGA) b = Math.max(b, innerHeight - q.top + FOLGA);
    });
    document.documentElement.style.setProperty('--supb', Math.round(b) + 'px');
  };
  const pedir = () => { if (!marcado) marcado = requestAnimationFrame(ajustar); };
  addEventListener('scroll', pedir, { passive: true }); addEventListener('resize', pedir);
  new MutationObserver(pedir).observe(main, { childList: true, subtree: true });
  ajustar();
}
