// Prevenção › Bloqueio facial (14/12/2026).
// Lista de pessoas que não podem comprar no caixa, reconhecidas pelo rosto no próprio tablet.
// Regras de Tom (14/12): só entra quem tem o delito comprovado (relato, data, hora, loja e vídeo; BO não é
// exigido); vale 12 meses; regularizou o débito, sai da lista na hora (libera o dono ou o gerente).
// LGPD: rosto é dado sensível. Só dono e gerente veem; fotos e vídeo no bucket privado "seguranca"; a liberação
// apaga o cadastro, as fotos e o vídeo e deixa só um registro sem biometria (quem saiu, quando e por quê).
const P = { aba: 'lista' };
const brl = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const quando = d => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const dia = d => new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR');
const parecenca = dist => Math.max(0, Math.min(99, Math.round((1 - dist / 0.9) * 100)));
const IC_ROSTO = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="9.5" cy="10" r=".6" fill="currentColor"/><circle cx="14.5" cy="10" r=".6" fill="currentColor"/><path d="M9.5 15c1.4 1 3.6 1 5 0"/></svg>';

let carregando = null;
function rosto() {
  if (window.PagNowRosto) return Promise.resolve(window.PagNowRosto);
  return carregando || (carregando = new Promise((ok, falha) => {
    const s = document.createElement('script'); s.src = new URL('../rosto.js?v=3', import.meta.url).href;
    s.onload = () => ok(window.PagNowRosto); s.onerror = () => { carregando = null; falha(new Error('Não carregou o leitor de rosto')) };
    document.head.appendChild(s);
  }));
}
async function links(sb, paths) {
  const ps = [...new Set(paths.filter(Boolean))];
  if (!ps.length) return new Map();
  const { data } = await sb.storage.from('seguranca').createSignedUrls(ps, 3600);
  return new Map((data || []).filter(u => u.signedUrl).map(u => [u.path, u.signedUrl]));
}

// estilo do quadro da busca no vídeo (só desta tela)
if (!document.getElementById('rc-css')) { const st = document.createElement('style'); st.id = 'rc-css'; st.textContent = '.rc-varre{padding:12px 14px;border-radius:12px;background:var(--p2);border:1px solid var(--line);margin:2px 0 10px;display:grid;gap:4px}.rc-varre.ok{border-color:rgba(34,197,94,.45)}.rc-varre.warn{border-color:rgba(245,158,11,.5)}.rc-varre.bad{border-color:rgba(239,68,68,.5)}'; document.head.appendChild(st) }

export async function telaBloqueio(c) {
  const { sb, S, $, esc, lojas } = c, M = $('#main'), t0 = S.tela, pode = S.papel === 'dono' || S.papel === 'gerente';
  M.innerHTML = `<div class="head"><div><h1>Bloqueio facial</h1><p>Quem tem um delito comprovado em vídeo pode ser cadastrado aqui. O caixa reconhece o rosto na hora da compra, não libera e avisa você no celular. A comparação é feita no próprio tablet: o rosto dos outros clientes não é guardado. Cada cadastro vale 12 meses e sai na hora quando o débito é regularizado.</p></div>
   ${pode ? '<div class="row"><button class="btn pri" id="rbNovo">Cadastrar pessoa</button></div>' : ''}</div>
   <div class="grid4" id="rbKpi" style="margin-bottom:18px"></div>
   <div class="card" id="rbLojas" style="margin-bottom:18px"></div>
   <div id="rbRefaz"></div>
   <div class="row" id="rbAbas" style="gap:8px;margin-bottom:12px"></div><div id="rbCorpo"><p class="vazio">Carregando…</p></div>`;
  const desde30 = new Date(Date.now() - 30 * 86400000).toISOString();
  const [bl, oc, lb, ls] = await Promise.all([
    sb.from('rosto_bloqueados').select('id,nome,motivo,ocorrido_em,local_id,video_path,valor_devido,lojas,fotos,descritores,aprendidos,rostos_v,valido_ate,ativo,criado_em').eq('empresa_id', S.emp.id).order('criado_em', { ascending: false }),
    sb.from('rosto_ocorrencias').select('id,local_id,bloqueado_id,nome,distancia,foto_path,ocorrido_em,revisao').eq('empresa_id', S.emp.id).order('ocorrido_em', { ascending: false }).limit(500),
    sb.from('rosto_liberacoes').select('id,nome,motivo,valor_devido,obs,liberado_em').eq('empresa_id', S.emp.id).order('liberado_em', { ascending: false }).limit(300),
    sb.from('locais').select('id,rosto_bloqueio').eq('empresa_id', S.emp.id)]);
  if (S.tela !== t0) return;
  if (bl.error) { $('#rbCorpo').innerHTML = `<p class="vazio">${esc(bl.error.message)}</p>`; return }
  const L = bl.data || [], O = oc.data || [], LB = lb.data || [];
  const loja = id => S.locais.find(l => l.id === id)?.nome || '—';
  const ligada = id => !!ls.data?.find(l => l.id === id)?.rosto_bloqueio;
  const pend = O.filter(o => o.revisao === 'pendente').length;
  $('#rbKpi').innerHTML = `<div class="kpi"><span>Na lista</span><b class="num">${L.length}</b><small>${L.length === 1 ? 'pessoa' : 'pessoas'}</small></div>
   <div class="kpi"><span>Bloqueios em 30 dias</span><b class="num">${O.filter(o => o.ocorrido_em >= desde30).length}</b><small>compras não liberadas</small></div>
   <div class="kpi"><span>Para conferir</span><b class="num" style="color:${pend ? 'var(--warnt)' : 'inherit'}">${pend}</b><small>bloqueios sem revisão</small></div>
   <div class="kpi"><span>Valor em aberto</span><b class="num">${brl(L.reduce((t, x) => t + Number(x.valor_devido || 0), 0))}</b><small>dos cadastrados</small></div>`;

  // lojas: liga e desliga por loja (desligado por padrão)
  const lj = lojas().filter(l => !/lira\s*holanda/i.test(l.nome));
  $('#rbLojas').innerHTML = `<div class="row"><h3 style="font-size:17px">Lojas com bloqueio facial</h3><span class="sp"></span><span class="mu sm">Ligada, o caixa mostra "reconhecimento facial para segurança" na tela inicial. Coloque também a placa na loja.</span></div>
   <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:10px;margin-top:12px">${lj.map(l => `<label class="opt" style="padding:12px;align-items:center"><input type="checkbox" data-lj="${l.id}" ${ligada(l.id) ? 'checked' : ''} ${pode ? '' : 'disabled'}><span><b>${esc(l.nome)}</b><small>${ligada(l.id) ? 'Bloqueando pelo rosto' : 'Desligado'}</small></span></label>`).join('')}</div>`;
  $('#rbLojas').querySelectorAll('[data-lj]').forEach(i => i.onchange = async () => {
    const { error } = await sb.from('locais').update({ rosto_bloqueio: i.checked }).eq('id', i.dataset.lj);
    if (error) { i.checked = !i.checked; c.toast('Não foi possível salvar: ' + error.message); return }
    const r = ls.data?.find(l => l.id === i.dataset.lj); if (r) r.rosto_bloqueio = i.checked;
    i.closest('label').querySelector('small').textContent = i.checked ? 'Bloqueando pelo rosto' : 'Desligado';
    c.toast(i.checked ? 'Ligado. O caixa da loja recebe a lista na hora.' : 'Desligado nesta loja.');
  });

  const abas = [['lista', `Lista de bloqueio · ${L.length}`], ['oc', `Bloqueios no caixa${pend ? ' · ' + pend + ' para conferir' : ''}`], ['lib', `Liberados · ${LB.length}`]];
  const desenharAbas = () => { $('#rbAbas').innerHTML = abas.map(([k, t]) => `<button class="btn sm ${P.aba === k ? 'pri' : ''}" data-aba="${k}">${esc(t)}</button>`).join(''); $('#rbAbas').querySelectorAll('[data-aba]').forEach(b => b.onclick = () => { P.aba = b.dataset.aba; desenharAbas(); corpo() }) };
  const fotos = await links(sb, [...L.map(x => x.fotos?.[0]), ...O.map(o => o.foto_path)]);
  if (S.tela !== t0) return;
  const primeiraFoto = id => fotos.get(L.find(x => x.id === id)?.fotos?.[0]);
  const thumb = (u, t = 56) => u ? `<img src="${esc(u)}" alt="" style="width:${t}px;height:${t}px;object-fit:cover;border-radius:12px;display:block;background:var(--p2)">` : `<span style="width:${t}px;height:${t}px;border-radius:12px;display:grid;place-items:center;background:var(--p2);color:var(--mu)">${IC_ROSTO}</span>`;
  const vezes = id => O.filter(o => o.bloqueado_id === id).length;

  function corpo() {
    const C = $('#rbCorpo');
    if (P.aba === 'lista') {
      c.lista(C, {
        id: 'rbl', itens: L, ph: 'Buscar por nome, loja ou relato', unidade: 'pessoas', nome: x => x.nome, busca: x => x.nome + ' ' + loja(x.local_id) + ' ' + x.motivo,
        chips: [{ v: 'todos', t: 'Todos' }, { v: 'venc', t: 'Vencem em 30 dias', f: x => new Date(x.valido_ate) - Date.now() < 30 * 86400000, ocultarVazio: true }, { v: 'deve', t: 'Com valor devido', f: x => Number(x.valor_devido) > 0, ocultarVazio: true }],
        filtros: [{ id: 'loja', t: 'Loja da ocorrência', todos: 'todas', val: x => x.local_id, nome: loja }],
        ordens: [{ v: 'cad', t: 'Cadastro', f: x => x.criado_em, dir: -1 }, { v: 'oc', t: 'Data do delito', f: x => x.ocorrido_em, dir: -1 }, { v: 'nome', t: 'Nome', f: x => x.nome, dir: 1 }, { v: 'valor', t: 'Valor devido', f: x => Number(x.valor_devido || 0), dir: -1 }, { v: 'vence', t: 'Vencimento', f: x => x.valido_ate, dir: 1 }],
        desenhar: (Ls, box) => {
          box.innerHTML = `<div class="tblwrap"><table class="tbl mid"><thead><tr><th></th><th>Pessoa</th><th>Delito</th><th class="n" style="white-space:nowrap">Valor devido</th><th style="white-space:nowrap">Vale até</th><th class="n">Bloqueios</th><th></th></tr></thead><tbody>${Ls.map(x => `<tr>
            <td style="width:72px">${thumb(fotos.get(x.fotos?.[0]))}</td>
            <td><b>${esc(x.nome)}</b><div class="mu sm">${x.lojas?.length ? 'Só em ' + esc(x.lojas.map(loja).join(', ')) : 'Todas as lojas'} · ${(x.descritores?.length || 0) + (x.aprendidos?.length || 0)} rostos</div></td>
            <td><span style="white-space:nowrap">${esc(loja(x.local_id))}</span> <span class="mu sm num" style="white-space:nowrap">· ${quando(x.ocorrido_em)}</span><div class="mu sm" style="max-width:300px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(x.motivo)}</div></td>
            <td class="n num">${brl(x.valor_devido)}</td><td class="num">${dia(x.valido_ate)}</td><td class="n num">${vezes(x.id)}</td>
            <td class="n" style="white-space:nowrap"><div class="row" style="gap:6px;justify-content:flex-end;flex-wrap:nowrap"><button class="btn sm" data-ver="${x.id}">Ver</button>${pode ? `<button class="btn sm pri" data-lib="${x.id}">Débito regularizado</button>` : ''}</div></td></tr>`).join('') || `<tr><td colspan="7" class="vazio">${L.length ? 'Ninguém neste filtro.' : 'Ninguém na lista. Para cadastrar, tenha em mãos o vídeo do delito.'}</td></tr>`}</tbody></table></div>`;
          box.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => ver(L.find(x => x.id === b.dataset.ver)));
          box.querySelectorAll('[data-lib]').forEach(b => b.onclick = () => liberar(L.find(x => x.id === b.dataset.lib)));
        },
      });
    } else if (P.aba === 'oc') {
      c.lista(C, {
        id: 'rbo', itens: O, ph: 'Buscar por nome ou loja', unidade: 'bloqueios', nome: o => o.ocorrido_em, busca: o => (o.nome || '') + ' ' + loja(o.local_id),
        chips: [{ v: 'todos', t: 'Todos' }, { v: 'pend', t: 'Para conferir', f: o => o.revisao === 'pendente' }, { v: 'eng', t: 'Engano', f: o => o.revisao === 'engano', ocultarVazio: true }],
        filtros: [{ id: 'loja', t: 'Loja', todos: 'todas', val: o => o.local_id, nome: loja }],
        ordens: [{ v: 'quando', t: 'Quando', f: o => o.ocorrido_em, dir: -1 }, { v: 'par', t: 'Parecença', f: o => -(o.distancia ?? 1), dir: -1 }],
        desenhar: (Ls, box) => {
          box.innerHTML = `<div class="tblwrap"><table class="tbl mid"><thead><tr><th>No caixa</th><th>Cadastro</th><th>Quem</th><th>Quando</th><th class="n">Parecença</th><th></th></tr></thead><tbody>${Ls.map(o => `<tr>
            <td style="width:80px">${thumb(fotos.get(o.foto_path), 64)}</td><td style="width:80px">${thumb(primeiraFoto(o.bloqueado_id), 64)}</td>
            <td><b>${esc(o.nome || 'Cadastro removido')}</b>${o.bloqueado_id ? '' : '<div class="mu sm">já saiu da lista</div>'}</td><td>${esc(loja(o.local_id))}<div class="mu sm num">${quando(o.ocorrido_em)}</div></td>
            <td class="n num">${o.distancia != null ? parecenca(o.distancia) + '%' : '—'}</td>
            <td class="n" style="white-space:nowrap">${o.revisao === 'pendente' && pode ? `<div class="row" style="gap:6px;justify-content:flex-end;flex-wrap:nowrap"><button class="btn sm" data-rev="confirmado" data-id="${o.id}">Era a pessoa</button><button class="btn sm" data-rev="engano" data-id="${o.id}">Foi engano</button></div>` : `<span class="pill ${o.revisao === 'engano' ? 'bad' : o.revisao === 'confirmado' ? 'ok' : 'warn'}">${o.revisao === 'engano' ? 'Engano' : o.revisao === 'confirmado' ? 'Era a pessoa' : 'Para conferir'}</span>`}</td></tr>`).join('') || `<tr><td colspan="6" class="vazio">${O.length ? 'Nenhum bloqueio neste filtro.' : 'Nenhum bloqueio no caixa até agora.'}</td></tr>`}</tbody></table></div>`;
          box.querySelectorAll('[data-rev]').forEach(b => b.onclick = async () => {
            const { error } = await sb.from('rosto_ocorrencias').update({ revisao: b.dataset.rev, revisado_por: S.user.id, revisado_em: new Date().toISOString() }).eq('id', b.dataset.id);
            if (error) return c.toast('Não foi possível salvar: ' + error.message);
            const o = O.find(x => x.id === b.dataset.id); if (o) o.revisao = b.dataset.rev;
            // engano: o caixa tinha guardado aquela leitura no cadastro; tira para não repetir
            if (b.dataset.rev === 'engano' && o?.bloqueado_id) {
              const { data: cad } = await sb.from('rosto_bloqueados').select('aprendidos').eq('id', o.bloqueado_id).maybeSingle();
              const ap = Array.isArray(cad?.aprendidos) ? cad.aprendidos : [];
              if (ap.some(a => a.oc === o.id)) await sb.from('rosto_bloqueados').update({ aprendidos: ap.filter(a => a.oc !== o.id) }).eq('id', o.bloqueado_id);
            }
            c.toast(b.dataset.rev === 'engano' ? 'Marcado como engano. A leitura desse dia saiu do cadastro. Se acontecer de novo, troque o vídeo ou as fotos do cadastro.' : 'Confirmado.');
            corpo();
          });
        },
      });
    } else {
      const MOT = { regularizado: 'Débito regularizado', erro_cadastro: 'Cadastro errado', vencido: 'Venceu (12 meses)' };
      c.lista(C, {
        id: 'rblb', itens: LB, ph: 'Buscar por nome', unidade: 'liberações', nome: x => x.nome, busca: x => x.nome + ' ' + (x.obs || ''),
        chips: [{ v: 'todos', t: 'Todos' }, ...Object.entries(MOT).map(([v, t]) => ({ v, t, f: x => x.motivo === v, ocultarVazio: true }))],
        ordens: [{ v: 'quando', t: 'Quando', f: x => x.liberado_em, dir: -1 }, { v: 'nome', t: 'Nome', f: x => x.nome, dir: 1 }],
        desenhar: (Ls, box) => {
          box.innerHTML = `<div class="tblwrap"><table class="tbl mid"><thead><tr><th>Pessoa</th><th>Motivo</th><th class="n">Valor</th><th>Quando</th><th>Observação</th></tr></thead><tbody>${Ls.map(x => `<tr><td><b>${esc(x.nome)}</b></td><td><span class="pill ${x.motivo === 'regularizado' ? 'ok' : 'new'}">${MOT[x.motivo] || x.motivo}</span></td><td class="n num">${brl(x.valor_devido)}</td><td class="num">${quando(x.liberado_em)}</td><td class="mu sm">${esc(x.obs || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="vazio">Ninguém foi liberado ainda.</td></tr>'}</tbody></table></div><p class="mu sm" style="margin-top:10px">Ao liberar, o rosto, as fotos e o vídeo são apagados. Fica só este registro, sem nenhuma imagem.</p>`;
        },
      });
    }
  }

  async function ver(x) {
    const u = await links(sb, [x.video_path, ...(x.fotos || [])]);
    $('#modal').classList.add('wide');
    c.modal(`<h2>${esc(x.nome)}</h2>
     <div class="row" style="gap:10px;flex-wrap:wrap">${(x.fotos || []).map(f => thumb(u.get(f), 88)).join('')}</div>
     ${u.get(x.video_path) ? `<video src="${esc(u.get(x.video_path))}" controls playsinline style="width:100%;max-height:52vh;border-radius:12px;background:#000"></video>` : `<p class="mu">${S.emp.imagens_servidor ? 'Vídeo indisponível.' : 'O PagNow não guarda as fotos nem o vídeo deste cadastro. O vídeo está no lugar escolhido pela sua empresa.'}</p>`}
     <div class="g2"><div><p class="opt-tit">Delito</p><p>${esc(loja(x.local_id))} · ${quando(x.ocorrido_em)}</p></div><div><p class="opt-tit">Valor devido</p><p>${brl(x.valor_devido)}</p></div></div>
     <div><p class="opt-tit">Relato</p><p style="white-space:pre-wrap">${esc(x.motivo)}</p></div>
     <p class="mu sm">Cadastrado em ${quando(x.criado_em)}. Sai da lista sozinho em ${dia(x.valido_ate)}. Bloqueado ${vezes(x.id)} ${vezes(x.id) === 1 ? 'vez' : 'vezes'} no caixa.</p>
     <div class="row">${pode ? `<button class="lnk" id="rbErro">Remover: cadastro errado</button>` : ''}<span class="sp"></span>${pode ? `<button class="btn" id="rbLib">Débito regularizado</button>` : ''}<button class="btn pri" data-close>Fechar</button></div>`);
    const b1 = $('#rbLib'), b2 = $('#rbErro');
    if (b1) b1.onclick = () => liberar(x);
    if (b2) b2.onclick = () => liberar(x, 'erro_cadastro');
  }

  // cadastros feitos antes de 15/12 (rostos_v 1) têm 1 a 4 rostos num formato diferente do caixa e falham às vezes.
  // Ao abrir a tela, o Painel refaz esses cadastros sozinho a partir do vídeo e das fotos guardados, no formato do caixa
  // (até 30 rostos), e os caixas recebem na hora. Os rostos antigos ficam no fim da lista, como reserva.
  async function refazerAntigos() {
    const velhos = L.filter(x => (x.rostos_v || 1) < 2 && (x.video_path || x.fotos?.length));
    if (!velhos.length) return;
    const box = $('#rbRefaz'), aviso = (h, cl = '') => { if (document.body.contains(box)) box.innerHTML = `<div class="rc-varre ${cl}" style="margin-bottom:18px">${h}</div>` };
    let R; try { R = await rosto() } catch (e) { return aviso(`<b>Não consegui carregar o leitor de rosto para atualizar ${velhos.length} ${velhos.length === 1 ? 'cadastro antigo' : 'cadastros antigos'}.</b><div class="mu sm">Abra esta tela de novo com internet.</div>`, 'bad') }
    const feitos = [];
    for (const [i, x] of velhos.entries()) {
      if (S.tela !== t0) return;
      const pre = `Atualizando ${i + 1} de ${velhos.length}: ${esc(x.nome)}`;
      aviso(`<b>${pre}…</b><div class="mu sm">Cadastro antigo: o PagNow está tirando mais rostos do vídeo guardado, no formato que o caixa lê. Pode continuar usando o Painel.</div>`);
      const u = await links(sb, [x.video_path, ...(x.fotos || [])]);
      const novos = [];
      for (const f of x.fotos || []) {
        if (!u.get(f)) continue;
        try { const img = new Image(); img.crossOrigin = 'anonymous'; img.src = u.get(f); await img.decode(); const r = await R.daFoto(img); if (r) novos.push(R.curto(r.d)) } catch (_) { }
      }
      let vid = [];
      if (u.get(x.video_path)) {
        const rodar = async ancora => {
          const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.crossOrigin = 'anonymous'; v.preload = 'auto'; v.src = u.get(x.video_path);
          try { return (await R.doVideo(v, { ancora, max: 24, progresso: (p, k) => aviso(`<b>${pre}… ${Math.round(p * 100)}%</b><div class="mu sm">${k} ${k === 1 ? 'rosto visto' : 'rostos vistos'} no vídeo guardado.</div>`), parar: () => S.tela !== t0 })).rostos }
          catch (_) { return [] } finally { v.removeAttribute('src'); v.load() }
        };
        // a pessoa certa: a mais parecida com o rosto já cadastrado; se não achar, a que mais aparece
        vid = await rodar(novos[0] || x.descritores?.[0] || null);
        if (!vid.length) vid = await rodar(null);
      }
      if (S.tela !== t0) return;
      const descritores = [...novos.slice(0, 6), ...vid.map(q => R.curto(q.d)), ...(x.descritores || [])].slice(0, 30);
      if (descritores.length <= (x.descritores?.length || 0)) { feitos.push({ x, n: 0 }); continue }
      const { error } = await sb.from('rosto_bloqueados').update({ descritores, rostos_v: 2, atualizado_em: new Date().toISOString() }).eq('id', x.id);
      if (!error) { x.descritores = descritores; x.rostos_v = 2 }
      feitos.push({ x, n: error ? -1 : descritores.length });
    }
    corpo();
    const ok = feitos.filter(f => f.n > 0), ruins = feitos.filter(f => f.n <= 0);
    aviso(`<b>${ok.length ? `${ok.length === 1 ? 'Cadastro antigo atualizado' : ok.length + ' cadastros antigos atualizados'}: ${ok.map(f => `${esc(f.x.nome)} (${f.n} rostos)`).join(', ')}. Os caixas já receberam.` : 'Nenhum cadastro antigo pôde ser atualizado.'}</b>${ruins.length ? `<div class="mu sm">Sem rostos bons no vídeo de ${ruins.map(f => esc(f.x.nome)).join(', ')}: cadastre de novo com outro vídeo ou fotos de frente.</div>` : ''}`, ruins.length ? 'warn' : 'ok');
  }

  function liberar(x, motivo = 'regularizado') {
    $('#modal').classList.remove('wide');
    const reg = motivo === 'regularizado';
    c.modal(`<h2>${reg ? 'Débito regularizado' : 'Remover cadastro'}: ${esc(x.nome)}</h2>
     <p>${reg ? `A pessoa sai da lista agora e volta a comprar normalmente${x.valor_devido ? ` (valor devido: ${brl(x.valor_devido)})` : ''}.` : 'Use quando a pessoa foi cadastrada por engano.'} O rosto, as fotos e o vídeo são apagados e não dá para desfazer. Fica só o registro de quem liberou e quando.</p>
     <label class="f">Observação (opcional)<input id="rbObs" maxlength="300" placeholder="${reg ? 'Ex.: pagou por Pix em 14/12' : 'Ex.: pessoa errada'}"></label>
     <div class="row"><span class="sp"></span><button class="btn" data-close>Cancelar</button><button class="btn pri" id="rbOk">${reg ? 'Liberar' : 'Remover'}</button></div>`);
    $('#rbOk').onclick = async e => {
      const b = e.currentTarget; b.disabled = true;
      const { data, error } = await sb.rpc('rosto_liberar', { p_id: x.id, p_motivo: motivo, p_obs: $('#rbObs').value || null });
      if (error) { b.disabled = false; return c.toast('Não foi possível liberar: ' + error.message) }
      const arqs = (data?.arquivos || []).filter(Boolean);
      if (arqs.length) await sb.storage.from('seguranca').remove(arqs);
      c.fechar(); c.toast(reg ? `${x.nome} liberado. Os caixas param de bloquear na hora.` : 'Cadastro removido.');
      telaBloqueio(c);
    };
  }

  desenharAbas(); corpo();
  if (pode) refazerAntigos();
  const bn = $('#rbNovo'); if (bn) bn.onclick = () => cadastrar(c, L, loja);
  if (P.videoInicial) { const v = P.videoInicial; P.videoInicial = null; cadastrar(c, L, loja, v) }
}

// chamado por Vendas › Vídeos de segurança: "Bloquear pelo rosto" já com o vídeo escolhido
export function bloquearComVideo(c, video) { P.videoInicial = video; P.aba = 'lista'; c.ir('rbl') }

// ---------- cadastro ----------
// O rosto entra de 2 jeitos, sempre no MESMO formato que o caixa lê (ver rosto.js):
//  - do vídeo: o Painel percorre o vídeo inteiro e guarda até 24 rostos bons da pessoa (ângulos e luz diferentes);
//  - fotos: até 6 (de frente, nítidas).
// Juntos, até 30 rostos por cadastro. Depois, a cada bloqueio, o caixa guarda mais 1 leitura da câmera da loja.
async function cadastrar(c, lista, loja, videoInicial) {
  const { sb, S, $, esc, lojas } = c;
  const F = { fotos: [], vid: [], ancora: null, video: null, url: null, rodada: 0 };   // fotos: [{blob, d, url}]; vid: [{d, quadro}]
  const lj = lojas().filter(l => !/lira\s*holanda/i.test(l.nome));
  const agora = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  $('#modal').classList.add('wide');
  c.modal(`<h2>Cadastrar pessoa no bloqueio facial</h2>
   <p class="mu sm">Só cadastre quem tem o delito comprovado no vídeo. O cadastro vale 12 meses e sai na hora quando a pessoa regulariza o débito.</p>
   <div class="g2"><label class="f">Nome ou apelido<input id="rcNome" maxlength="80" placeholder="Ex.: Homem de boné azul, apto 302"></label>
    <label class="f">Valor devido (R$)<input id="rcValor" inputmode="decimal" placeholder="0,00"></label></div>
   <div class="g2"><label class="f">Loja do delito<select id="rcLoja">${lj.map(l => `<option value="${l.id}">${esc(l.nome)}</option>`).join('')}</select></label>
    <label class="f">Data e hora do delito<input id="rcQuando" type="datetime-local" max="${agora}"></label></div>
   <label class="f">Relato do que aconteceu<textarea id="rcMotivo" rows="3" style="font:inherit;color:inherit;width:100%;min-height:84px;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:var(--p2);outline:none;resize:vertical" maxlength="1000" placeholder="Ex.: pegou 2 cervejas e 1 chocolate, cancelou a compra no caixa e saiu sem pagar."></textarea></label>
   <label class="f">Vale em<select id="rcOnde"><option value="todas">Todas as lojas</option><option value="uma">Só na loja do delito</option></select></label>
   <p class="opt-tit">Vídeo que comprova</p>
   <div class="row" style="gap:8px"><button class="btn sm" id="rcVidCaixa">Escolher vídeo do caixa</button><label class="btn sm" style="cursor:pointer">Enviar arquivo de vídeo<input id="rcVidArq" type="file" accept="video/*" hidden></label><span class="mu sm" id="rcVidNome">Nenhum vídeo escolhido</span></div>
   <div id="rcVidBox"></div>
   <p class="opt-tit">Rostos</p>
   <p class="mu sm">Ao escolher o vídeo, o PagNow passa por ele inteiro e guarda os rostos bons da pessoa, de vários ângulos e com luz diferente. Se aparecer mais de uma pessoa, pause no rosto certo e toque em "Esta é a pessoa". Fotos nítidas de frente também ajudam (até 6).</p>
   <div id="rcVarre"></div>
   <div class="row" style="gap:8px"><label class="btn sm" style="cursor:pointer">Enviar fotos<input id="rcFotos" type="file" accept="image/*" multiple hidden></label><span class="mu sm" id="rcRostoMsg"></span></div>
   <div class="row" id="rcThumbs" style="gap:10px;flex-wrap:wrap"></div>
   <div class="row"><span class="sp"></span><button class="btn" data-close>Cancelar</button><button class="btn pri" id="rcSalvar">Cadastrar</button></div>`);
  const msg = t => { $('#rcRostoMsg').textContent = t };
  const urlDe = q => q.url || (q.url = q.quadro.toDataURL('image/jpeg', 0.85));
  const thumbs = () => {
    const vs = F.vid.slice(0, 12);
    $('#rcThumbs').innerHTML = F.fotos.map((f, i) => `<div style="position:relative"><img src="${f.url}" alt="" style="width:76px;height:76px;object-fit:cover;border-radius:12px;display:block"><button class="lnk" data-rm="${i}" aria-label="Tirar esta foto" style="position:absolute;top:4px;right:4px;background:rgba(0,0,0,.6);color:#fff;border-radius:999px;width:22px;height:22px;display:grid;place-items:center;padding:0">×</button></div>`).join('')
      + vs.map(q => `<img src="${urlDe(q)}" alt="" title="Rosto tirado do vídeo" style="width:76px;height:76px;object-fit:cover;border-radius:12px;display:block;outline:1px solid var(--line)">`).join('')
      + (F.vid.length > vs.length ? `<div style="width:76px;height:76px;border-radius:12px;display:grid;place-items:center;background:var(--p2);font-weight:700">+${F.vid.length - vs.length}</div>` : '');
    $('#rcThumbs').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { F.fotos.splice(Number(b.dataset.rm), 1); thumbs() });
  };
  const parecido = (R, d) => { for (const x of lista) for (const e of x.descritores || []) if (R.distancia(d, e) < R.LIMIAR) return x.nome; return null };

  // ---- varredura do vídeo ----
  async function varrer() {
    if (!F.url) return;
    const rodada = ++F.rodada, box = $('#rcVarre');
    const barra = (p, k) => { if (rodada !== F.rodada) return; box.innerHTML = `<div class="rc-varre"><div class="row" style="justify-content:space-between"><b>Buscando o rosto no vídeo inteiro…</b><span class="mu sm num">${Math.round(p * 100)}% · ${k} ${k === 1 ? 'rosto visto' : 'rostos vistos'}</span></div><div style="height:6px;border-radius:99px;background:var(--p2);margin-top:8px;overflow:hidden"><div style="height:100%;width:${Math.round(p * 100)}%;background:var(--y);transition:width .2s"></div></div></div>` };
    barra(0, 0);
    try {
      const R = await rosto();
      const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.crossOrigin = 'anonymous'; v.preload = 'auto'; v.src = F.url;
      const r = await R.doVideo(v, { ancora: F.ancora, max: 24, progresso: barra, parar: () => rodada !== F.rodada || !document.body.contains(box) });
      v.removeAttribute('src'); v.load();
      if (rodada !== F.rodada) return;
      F.vid = r.rostos; thumbs();
      const n = r.rostos.length, dup = n && parecido(R, r.rostos[0].d);
      const nivel = n >= 8 ? 'ok' : n >= 3 ? 'warn' : 'bad';
      const txt = !n ? 'Não achei um rosto bom no vídeo. Use outro trecho em que a pessoa olha para o caixa, ou envie fotos de frente.'
        : n < 3 ? `Só ${n} ${n === 1 ? 'rosto bom' : 'rostos bons'} no vídeo: o rosto aparece pouco, de lado ou longe. O caixa pode demorar ou falhar. Envie também fotos de frente.`
        : n < 8 ? `${n} rostos bons tirados do vídeo. Dá para usar; com mais fotos de frente o caixa acerta mais.`
        : `${n} rostos bons tirados do vídeo, de ângulos e luz diferentes.`;
      box.innerHTML = `<div class="rc-varre ${nivel}"><b>${txt}</b>${r.outros ? `<div class="mu sm">Apareceram outras pessoas no vídeo (${r.outros} ${r.outros === 1 ? 'rosto' : 'rostos'}); ficaram de fora. ${F.ancora ? '' : 'Se pegou a pessoa errada, pause no rosto certo e toque em "Esta é a pessoa".'}</div>` : ''}${dup ? `<div class="mu sm" style="color:var(--warn)">Atenção: parece com ${esc(dup)}, que já está na lista.</div>` : ''}</div>`;
    } catch (e) { if (rodada === F.rodada) box.innerHTML = `<div class="rc-varre bad"><b>Não consegui ler o vídeo aqui: ${esc(e.message || String(e))}.</b><div class="mu sm">Pause no rosto e toque em "Esta é a pessoa", ou envie fotos.</div></div>` }
  }

  // foto enviada ou momento do vídeo: maior rosto, no formato do caixa
  async function addFoto(fonte) {
    if (F.fotos.length >= 6) return msg('Já tem 6 fotos. Tire uma para pôr outra.');
    msg('Procurando o rosto…');
    try {
      const R = await rosto(), r = await R.daFoto(fonte);
      if (!r) return msg('Não achei um rosto nesta imagem. Escolha um momento com o rosto de frente e mais perto.');
      const blob = await new Promise(ok => r.quadro.toBlob(ok, 'image/jpeg', 0.88));
      F.fotos.push({ blob, d: R.curto(r.d), url: URL.createObjectURL(blob) }); thumbs();
      const dup = parecido(R, r.d);
      msg(dup ? `Atenção: parece com ${dup}, que já está na lista.` : r.quantos > 1 ? `Rosto guardado (havia ${r.quantos} pessoas; usei a mais próxima).` : 'Rosto guardado.');
      return r.d;
    } catch (e) { msg('Não foi possível ler o rosto: ' + (e.message || e)) }
  }
  $('#rcFotos').onchange = async e => {
    for (const f of [...e.target.files].slice(0, 6)) {
      const img = new Image(); img.src = URL.createObjectURL(f);
      try { await img.decode() } catch (_) { msg('Imagem inválida: ' + f.name); continue }
      await addFoto(img);
    }
    e.target.value = '';
  };
  function mostrarVideo(url, nome) {
    F.url = url; F.ancora = null; F.vid = []; thumbs();
    $('#rcVidNome').textContent = nome;
    $('#rcVidBox').innerHTML = `<video id="rcVid" src="${esc(url)}" controls playsinline crossorigin="anonymous" style="width:100%;max-height:46vh;border-radius:12px;background:#000;margin-top:6px"></video><div class="row" style="margin-top:8px"><span class="mu sm">Mais de uma pessoa no vídeo? Pause no rosto certo.</span><span class="sp"></span><button class="btn sm pri" id="rcCap">Esta é a pessoa</button></div>`;
    $('#rcCap').onclick = async () => {
      const v = $('#rcVid'); if (!v.videoWidth) return msg('O vídeo ainda está carregando.'); v.pause();
      const d = await addFoto(v); if (d) { F.ancora = d; varrer() }
    };
    varrer();
  }
  $('#rcVidArq').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 200 * 1048576) return c.toast('Vídeo grande demais (máximo 200 MB). Corte só o trecho do delito.');
    F.video = { tipo: 'arquivo', file: f }; mostrarVideo(URL.createObjectURL(f), f.name);
  };
  async function usarVideoCaixa(v) {
    if (v.destino === 'drive') return c.toast('Baixe o vídeo do seu Google Drive e envie o arquivo aqui.');
    let url; try { url = await (await import('./imagens.js?v=1')).abrir(c, v, 3600) } catch (e) { return c.toast(e.message) }
    F.video = { tipo: 'caixa', v };
    $('#rcLoja').value = v.local_id;
    const dt = new Date(v.inicio); $('#rcQuando').value = new Date(dt - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    mostrarVideo(url, `Caixa · ${loja(v.local_id)} · ${quando(v.inicio)}`);
  }
  $('#rcVidCaixa').onclick = async () => {
    const box = $('#rcVidBox'); box.innerHTML = '<p class="mu sm">Carregando os vídeos do caixa…</p>';
    const { data, error } = await sb.from('videos_seguranca').select('id,local_id,path,destino,drive_id,motivo,inicio,fim').eq('empresa_id', S.emp.id).eq('enviado', true).neq('motivo', 'alarme').order('inicio', { ascending: false }).limit(60);
    if (error) { box.innerHTML = `<p class="vazio">${esc(error.message)}</p>`; return }
    const MOT = { paga: 'Paga', cancelada: 'Cancelada', abandonada: 'Abandonada', recusada: 'Recusada' };
    box.innerHTML = data.length ? `<div class="tblwrap" style="max-height:260px;margin-top:6px"><table class="tbl mid"><tbody>${data.map(v => `<tr><td class="num">${quando(v.inicio)}</td><td>${esc(loja(v.local_id))}</td><td><span class="pill ${v.motivo === 'paga' ? 'ok' : 'warn'}">${MOT[v.motivo] || v.motivo}</span></td><td class="n"><button class="btn sm" data-v="${v.id}">Usar</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhum vídeo do caixa guardado. Envie o arquivo do vídeo.</p>';
    box.querySelectorAll('[data-v]').forEach(b => b.onclick = () => usarVideoCaixa(data.find(x => x.id === b.dataset.v)));
  };
  if (videoInicial) usarVideoCaixa(videoInicial);

  $('#rcSalvar').onclick = async e => {
    const nome = $('#rcNome').value.trim(), motivo = $('#rcMotivo').value.trim(), local = $('#rcLoja').value, q = $('#rcQuando').value;
    const valor = $('#rcValor').value.trim() ? Number($('#rcValor').value.replace(/\./g, '').replace(',', '.')) : null;
    if (nome.length < 2) return c.toast('Informe o nome ou um apelido');
    if (!local) return c.toast('Escolha a loja do delito');
    if (!q) return c.toast('Informe a data e a hora do delito');
    if (new Date(q) > new Date()) return c.toast('A data do delito não pode ser no futuro');
    if (motivo.length < 10) return c.toast('Escreva o relato do que aconteceu');
    if (valor != null && !(valor >= 0)) return c.toast('Valor devido inválido');
    if (!F.video) return c.toast('Anexe o vídeo que comprova o delito');
    if (!F.fotos.length && !F.vid.length) return c.toast('Falta o rosto: espere a busca no vídeo terminar, ou envie uma foto');
    const R = await rosto();
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Salvando…';
    F.rodada++;   // para a varredura, se ainda estiver rodando
    const guarda = S.emp.imagens_servidor === true; // só a Beep guarda fotos e vídeo no servidor; nas outras vão só as medidas do rosto
    const id = crypto.randomUUID(), base = `${S.emp.id}/rosto/${id}/`, enviados = [];
    try {
      // fotos guardadas (para o Painel mostrar): as enviadas + os melhores rostos do vídeo, até 6
      const blobs = guarda ? F.fotos.map(f => f.blob) : [];
      if (guarda) for (const q of F.vid) { if (blobs.length >= 6) break; blobs.push(await new Promise(ok => q.quadro.toBlob(ok, 'image/jpeg', 0.85))) }
      const fotos = [];
      for (const [i, bl] of blobs.entries()) {
        const p = `${base}foto-${i + 1}.jpg`;
        const { error } = await sb.storage.from('seguranca').upload(p, bl, { contentType: 'image/jpeg' });
        if (error) throw error; enviados.push(p); fotos.push(p);
      }
      let video = '';
      if (!guarda) { /* o vídeo fica com a empresa */ } else if (F.video.tipo === 'caixa') {
        video = base + 'video.' + (F.video.v.path.split('.').pop() || 'webm');
        const { error } = await sb.storage.from('seguranca').copy(F.video.v.path, video);
        if (error) throw error;
      } else {
        const ext = (F.video.file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'mp4';
        video = base + 'video.' + ext;
        b.textContent = 'Enviando o vídeo…';
        const { error } = await sb.storage.from('seguranca').upload(video, F.video.file, { contentType: F.video.file.type || 'video/mp4' });
        if (error) throw error;
      }
      if (video) enviados.push(video);
      const descritores = [...F.fotos.map(f => f.d), ...F.vid.map(q => R.curto(q.d))].slice(0, 30);
      const { error } = await sb.from('rosto_bloqueados').insert({
        id, empresa_id: S.emp.id, nome, motivo, ocorrido_em: new Date(q).toISOString(), local_id: local, video_path: video,
        video_origem: F.video.tipo === 'caixa' ? F.video.v.id : null, valor_devido: valor, lojas: $('#rcOnde').value === 'uma' ? [local] : null,
        descritores, fotos, rostos_v: 2,
      });
      if (error) throw error;
      c.fechar(); c.toast(`${nome} cadastrado com ${descritores.length} ${descritores.length === 1 ? 'rosto' : 'rostos'}. Os caixas recebem na hora.`);
      telaBloqueio(c);
    } catch (x) {
      if (enviados.length) await sb.storage.from('seguranca').remove(enviados);
      b.disabled = false; b.textContent = 'Cadastrar';
      c.toast('Não foi possível cadastrar: ' + (x.message || x));
    }
  };
}
