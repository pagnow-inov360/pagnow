// Página pública do manual: o assunto aberto fica no endereço (#assunto), para o suporte mandar o link certo.
import { montarManual } from './manual.js?v=6';

const ler = () => decodeURIComponent(location.hash.slice(1));
const aviso = document.getElementById('aviso'); let some;
const m = montarManual(document.getElementById('manual'), {
  ler,
  gravar: id => history.pushState(null, '', id ? '#' + id : location.pathname),
  titulo: t => { document.title = t ? `${t} · Manual do PagNow` : 'Manual do PagNow'; },
  toast: t => { aviso.textContent = t; aviso.classList.add('on'); clearTimeout(some); some = setTimeout(() => aviso.classList.remove('on'), 2200); }
});
addEventListener('popstate', () => m.mostrar(ler()));
document.querySelector('.marca').onclick = e => { e.preventDefault(); if (ler()) history.pushState(null, '', location.pathname); m.mostrar(''); };
