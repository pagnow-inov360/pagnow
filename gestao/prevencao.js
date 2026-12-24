import { fuso, hojeNoFuso, inicioDoDia } from './fuso.js?v=1';
// Prevenção › Alertas de desvio e Câmeras (12/12/2026).
// As câmeras da loja passam pelo Frigate num computador da própria loja; o PagNow recebe só o evento
// "pessoa na loja", junta em visitas e cruza com as vendas. Nada de reconhecimento facial (LGPD).
const ALERTA = {
  recusado: 'Pagamento recusado e saiu',
  cancelado: 'Cancelou a compra e saiu',
  abandonado: 'Deixou a compra no caixa e saiu',
  pegou_sem_pagar: 'Pegou produto e saiu sem pagar',
  levou_mais: 'Levou mais do que pagou',
  zona_sem_pagar: 'Foi à área de produtos e saiu sem pagar',
  tempo_sem_compra: 'Ficou na loja e saiu sem compra',
};
const SITUACAO = { aberta: 'Em análise', com_compra: 'Com compra', sem_alerta: 'Só passou', abastecedor: 'Abastecimento', alerta: 'Alerta' };
const REVISAO = { pendente: 'Para revisar', furto: 'Provável furto', so_olhou: 'Só olhou', falso_alarme: 'Falso alarme' };
const EVSEG = { pagamento_negado: 'Pagamento recusado', venda_cancelada: 'Compra cancelada', carrinho_abandonado: 'Compra abandonada' };
const P = { dias: 7 };

const seg = (a, b) => Math.max(0, Math.round((new Date(b) - new Date(a)) / 1000));
const dur = s => s < 60 ? s + ' s' : Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + String(s % 60).padStart(2, '0') + ' s' : '');
const hora = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const quando = d => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const nomeZona = z => z.replace(/_/g, ' ');
function oQue(v) {
  if (v.situacao !== 'alerta') return SITUACAO[v.situacao] || v.situacao;
  if (v.alerta === 'zona_sem_pagar' && v.zonas?.length) return 'Passou por ' + v.zonas.filter(z => !/entrada|caixa|porta/.test(z)).map(nomeZona).join(', ') + ' e saiu sem pagar';
  if (v.alerta === 'levou_mais' && v.itens_estimados) return `Levou cerca de ${v.itens_estimados} ${v.itens_estimados === 1 ? 'item' : 'itens'} e pagou ${v.itens_pagos ?? 0}`;
  if (v.alerta === 'pegou_sem_pagar' && v.itens_estimados) return `Pegou cerca de ${v.itens_estimados} ${v.itens_estimados === 1 ? 'item' : 'itens'} e saiu sem pagar`;
  if (v.alerta === 'tempo_sem_compra') return 'Ficou ' + dur(seg(v.inicio, v.fim)) + ' e saiu sem compra';
  return ALERTA[v.alerta] || 'Alerta';
}
const pillRev = r => r === 'furto' ? 'bad' : r === 'pendente' ? 'warn' : 'ok';
const IC_CAM = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h12a2 2 0 0 1 2 2v1.5l4-2.5v8l-4-2.5V15a2 2 0 0 1-2 2H3z"/></svg>';

// ---------- Alertas de desvio ----------
export async function telaAlertas(c) {
  const { sb, S, $, esc, lista } = c, M = $('#main'), t0 = S.tela;
  M.innerHTML = `<div class="head"><div><h1>Alertas de desvio</h1><p>As câmeras da loja contam cada visita e o PagNow confere com as vendas. Quem saiu sem compra aprovada vira alerta, com o trecho do vídeo. Revise e marque o que foi.</p></div>
   <div class="row"><button class="btn" id="pvEnviar" title="Manda agora para o seu celular o resumo de hoje (o automático chega às 22h)">Enviar alertas agora</button><select id="pvDias" aria-label="Período" style="width:170px">${[[1, 'Hoje'], [7, 'Últimos 7 dias'], [30, 'Últimos 30 dias']].map(([d, t]) => `<option value="${d}" ${P.dias === d ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
   <div class="grid4" id="pvKpi" style="margin-bottom:18px"></div><div id="pvCorpo"><p class="vazio">Carregando…</p></div>`;
  $('#pvDias').onchange = e => { P.dias = Number(e.target.value); telaAlertas(c) };
  $('#pvEnviar').onclick = async e => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const { data: r, error } = await sb.functions.invoke('cameras', { body: { acao: 'resumo_agora' } });
      if (error) throw error;
      if (!r.resumo) c.toast('Nenhuma loja com câmeras ligadas ainda');
      else if (r.enviados) c.toast('Enviado para o seu celular: ' + r.resumo.titulo);
      else c.toast(r.resumo.titulo + '. Para receber no celular, ligue os avisos em Configurações › Avisos.');
    } catch (x) { c.toast('Não foi possível enviar: ' + (x.message || x)) } finally { b.disabled = false }
  };
  const desde = new Date(); desde.setHours(0, 0, 0, 0); desde.setDate(desde.getDate() - (P.dias - 1));
  const [{ data, error }, { data: pontes }] = await Promise.all([
    sb.from('cameras_visitas').select('id,local_id,inicio,fim,cameras,zonas,passagens,situacao,alerta,gravidade,venda_ids,eventos_seg,revisao,obs,clipes,clipe_pedido,midia_expira,origem,pegou,ia_resumo,itens_estimados,itens_pagos').eq('empresa_id', S.emp.id).gte('inicio', desde.toISOString()).order('inicio', { ascending: false }).limit(3000),
    sb.from('cameras_pontes').select('id').eq('empresa_id', S.emp.id).eq('ativo', true).limit(1)]);
  if (S.tela !== t0) return;
  const C = $('#pvCorpo');
  if (error) { C.innerHTML = `<p class="vazio">${esc(error.message)}</p>`; return }
  const loja = id => S.locais.find(l => l.id === id)?.nome || '—';
  const ehHoje = v => new Date(v.inicio).toLocaleDateString('sv') === new Date().toLocaleDateString('sv');
  const al = data.filter(v => v.situacao === 'alerta'), vh = data.filter(v => ehHoje(v) && v.situacao !== 'aberta' && v.situacao !== 'abastecedor');
  const comp = vh.filter(v => v.situacao === 'com_compra').length;
  $('#pvKpi').innerHTML = `<div class="kpi"><span>Para revisar</span><b class="num" style="color:${al.some(v => v.revisao === 'pendente') ? 'var(--warnt)' : 'inherit'}">${al.filter(v => v.revisao === 'pendente').length}</b><small>no período</small></div>
   <div class="kpi"><span>Prováveis furtos</span><b class="num" style="color:${al.some(v => v.revisao === 'furto') ? 'var(--badt)' : 'inherit'}">${al.filter(v => v.revisao === 'furto').length}</b><small>marcados na revisão</small></div>
   <div class="kpi"><span>Visitas hoje</span><b class="num">${vh.length}</b><small>pessoas que entraram e saíram</small></div>
   <div class="kpi"><span>Compraram hoje</span><b class="num">${vh.length ? Math.round(comp * 100 / vh.length) + '%' : '—'}</b><small>${comp} de ${vh.length} visitas</small></div>`;
  if (!data.length) {
    C.innerHTML = `<div class="card" style="display:grid;gap:10px;justify-items:start;padding:22px"><h3 style="font-size:18px">${pontes?.length ? 'Nenhuma visita no período' : 'Nenhuma câmera ligada ainda'}</h3>
     <p class="mu">${pontes?.length ? 'Quando alguém entrar na loja, a visita aparece aqui em até 3 minutos.' : 'Ligue as câmeras de uma loja na aba Câmeras. Você gera um código e instala o programa no computador da loja.'}</p>
     ${pontes?.length ? '' : '<button class="btn pri" id="pvIrCam">Ir para Câmeras</button>'}</div>`;
    const b = $('#pvIrCam'); if (b) b.onclick = () => c.ir('cam');
    return;
  }
  // fotos dos alertas (miniatura); links de 10 min
  const fotos = new Map();
  const fp = al.slice(0, 120).map(v => (v.clipes || []).find(x => x.foto)?.foto).filter(Boolean);
  if (fp.length) { const { data: us } = await sb.storage.from('seguranca').createSignedUrls(fp, 600); for (const u of us || []) if (u.signedUrl) fotos.set(u.path, u.signedUrl) }
  if (S.tela !== t0) return;
  C.innerHTML = '<div id="pvLista"></div>';
  const ordG = { alta: 2, media: 1 };
  lista($('#pvLista'), {
    id: 'pv', itens: data, ph: 'Buscar por loja, câmera ou zona', unidade: 'visitas', nome: v => v.inicio,
    busca: v => loja(v.local_id) + ' ' + (v.cameras || []).join(' ') + ' ' + (v.zonas || []).join(' ') + ' ' + oQue(v) + ' ' + (v.obs || ''),
    chips: [{ v: 'rev', t: 'Para revisar', f: v => v.situacao === 'alerta' && v.revisao === 'pendente' }, { v: 'al', t: 'Todos os alertas', f: v => v.situacao === 'alerta' },
      { v: 'furto', t: 'Prováveis furtos', f: v => v.revisao === 'furto', ocultarVazio: true }, { v: 'todas', t: 'Todas as visitas' }],
    filtros: [{ id: 'loja', t: 'Loja', todos: 'todas', val: v => v.local_id, nome: loja },
      { id: 'tipo', t: 'O que aconteceu', todos: 'tudo', val: v => v.situacao === 'alerta' ? v.alerta : v.situacao, nome: k => ALERTA[k] || SITUACAO[k] || k },
      { id: 'grav', t: 'Gravidade', todos: 'todas', val: v => v.gravidade, nome: g => g === 'alta' ? 'Alta' : 'Média', sem: 'Sem alerta' },
      { id: 'rev', t: 'Revisão', todos: 'todas', val: v => v.situacao === 'alerta' ? v.revisao : null, nome: r => REVISAO[r] || r, sem: 'Sem alerta' },
      { id: 'cam', t: 'Câmera', todos: 'todas', val: v => v.cameras, nome: nomeZona },
      { id: 'dia', t: 'Dia', todos: 'todos', val: v => new Date(v.inicio).toLocaleDateString('sv'), nome: d => d.slice(8, 10) + '/' + d.slice(5, 7) }],
    ordens: [{ v: 'quando', t: 'Mais recentes', f: v => v.inicio, dir: -1 }, { v: 'grav', t: 'Gravidade', f: v => ordG[v.gravidade] || 0, dir: -1 },
      { v: 'dur', t: 'Tempo na loja', f: v => seg(v.inicio, v.fim), dir: -1 }, { v: 'loja', t: 'Loja', f: v => loja(v.local_id), dir: 1 }],
    desenhar: (L, box) => {
      box.innerHTML = `<div class="tblwrap"><table class="tbl"><thead><tr><th style="width:112px"></th><th>Quando</th><th>Loja</th><th>O que aconteceu</th><th class="n">Na loja</th><th>Revisão</th><th></th></tr></thead><tbody>${L.slice(0, 400).map(v => {
        const f = (v.clipes || []).find(x => x.foto)?.foto, u = f && fotos.get(f), a = v.situacao === 'alerta';
        return `<tr><td>${u ? `<img src="${esc(u)}" alt="" loading="lazy" style="width:96px;height:54px;object-fit:cover;border-radius:8px;display:block;background:#000">` : `<div style="width:96px;height:54px;border-radius:8px;background:var(--p3);display:grid;place-items:center;color:var(--mu)">${IC_CAM}</div>`}</td>
         <td class="num">${quando(v.inicio)}</td><td>${esc(loja(v.local_id))}</td>
         <td>${a ? `<span class="pill ${v.gravidade === 'alta' ? 'bad' : 'warn'}" style="margin-right:6px">${v.gravidade === 'alta' ? 'Alta' : 'Média'}</span>` : ''}${esc(oQue(v))}<br><small class="mu">${esc((v.cameras || []).map(nomeZona).join(' · '))}${v.zonas?.length ? ' · zonas: ' + esc(v.zonas.map(nomeZona).join(', ')) : ''}</small></td>
         <td class="n num">${dur(seg(v.inicio, v.fim))}</td>
         <td>${a ? `<span class="pill ${pillRev(v.revisao)}">${REVISAO[v.revisao]}</span>` : `<span class="mu sm">${v.situacao === 'com_compra' ? 'Compra aprovada' : '—'}</span>`}</td>
         <td class="n"><button class="btn sm ${a ? 'pri' : ''}" data-pv="${v.id}">${a ? 'Revisar' : 'Detalhes'}</button></td></tr>`
      }).join('') || '<tr><td colspan="7" class="vazio">Nada neste filtro.</td></tr>'}</tbody></table></div>${L.length > 400 ? '<p class="mu sm" style="margin-top:8px">Mostrando as 400 primeiras. Use os filtros para achar as outras.</p>' : ''}`;
      box.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => detalhe(c, data.find(x => x.id === b.dataset.pv), () => telaAlertas(c)));
    }
  });
}

async function detalhe(c, v, depois) {
  const { sb, S, $, esc, modal, fechar, toast } = c;
  const loja = S.locais.find(l => l.id === v.local_id)?.nome || '—', a = v.situacao === 'alerta';
  const ini = new Date(new Date(v.inicio).getTime() - 120000).toISOString(), fim = new Date(new Date(v.fim).getTime() + 120000).toISOString();
  const paths = (v.clipes || []).flatMap(x => [x.video, x.foto]).filter(Boolean);
  const [urls, evs, vendas, vcx] = await Promise.all([
    paths.length ? sb.storage.from('seguranca').createSignedUrls(paths, 900).then(r => new Map((r.data || []).map(u => [u.path, u.signedUrl]))) : new Map(),
    v.eventos_seg?.length ? sb.from('eventos_seguranca').select('id,tipo,ocorrido_em').in('id', v.eventos_seg).order('ocorrido_em').then(r => r.data || []) : [],
    v.venda_ids?.length ? sb.from('vendas').select('id,total,finalizada_em,origem').in('id', v.venda_ids).then(r => r.data || []) : [],
    sb.from('videos_seguranca').select('id,path,destino,drive_id,motivo,inicio').eq('local_id', v.local_id).eq('enviado', true).lte('inicio', fim).gte('fim', ini).order('inicio').limit(4).then(r => r.data || [])]);
  const midia = (v.clipes || []).map(x => {
    const vu = x.video && urls.get(x.video), fu = x.foto && urls.get(x.foto);
    return `<figure style="margin:0;display:grid;gap:6px"><figcaption class="mu sm">${IC_CAM} ${esc(nomeZona(x.camera || 'câmera'))}</figcaption>${vu ? `<video src="${esc(vu)}" controls playsinline preload="metadata" ${fu ? `poster="${esc(fu)}"` : ''} style="width:100%;border-radius:12px;background:#000;aspect-ratio:16/9"></video>` : fu ? `<img src="${esc(fu)}" alt="Foto do momento" style="width:100%;border-radius:12px">` : '<p class="vazio">Sem imagem desta câmera.</p>'}</figure>`
  }).join('');
  const semMidia = a ? (v.midia_expira && new Date(v.midia_expira) < new Date() ? 'O vídeo deste alerta já foi apagado (guardamos 7 dias).' : v.clipe_pedido ? 'O vídeo está vindo do computador da loja. Chega em até 2 minutos.' : v.origem === 'video' ? (S.emp.imagens_servidor ? 'O vídeo deste alerta não foi enviado.' : 'O PagNow não guarda este vídeo. Ele está no computador de onde foi analisado.') : 'O computador da loja não mandou o vídeo deste alerta.') : 'Visitas sem alerta não guardam vídeo.';
  const linha = (h, t, cls = '') => `<li style="display:flex;gap:12px;padding:6px 0;border-bottom:1px solid var(--line)"><span class="num mu" style="min-width:74px">${h}</span><span class="${cls}">${t}</span></li>`;
  const tl = [[v.inicio, 'Entrou na câmera', ''], ...evs.map(e => [e.ocorrido_em, EVSEG[e.tipo] || e.tipo, 'mg baixa']), ...vendas.map(x => [x.finalizada_em, 'Compra aprovada · ' + (x.total / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), 'mg boa']), [v.fim, 'Saiu da câmera', '']]
    .sort((x, y) => new Date(x[0]) - new Date(y[0])).map(([h, t, k]) => linha(hora(h), esc(t), k)).join('');
  $('#modal').classList.add('wide');
  modal(`<h2>${esc(loja)} · ${quando(v.inicio)}</h2>
   <div class="row" style="gap:8px;flex-wrap:wrap">${a ? `<span class="pill ${v.gravidade === 'alta' ? 'bad' : 'warn'}">${v.gravidade === 'alta' ? 'Gravidade alta' : 'Gravidade média'}</span>` : `<span class="pill ok">${esc(SITUACAO[v.situacao] || v.situacao)}</span>`}<b>${esc(oQue(v))}</b><span class="sp"></span><span class="mu sm">${dur(seg(v.inicio, v.fim))} na loja · ${v.passagens} ${v.passagens === 1 ? 'passagem' : 'passagens'} na câmera</span></div>
   ${midia ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px">${midia}</div>` : `<p class="vazio">${esc(semMidia)}</p>`}
   <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px">
    <div><p class="opt-tit">Linha do tempo</p><ul style="list-style:none;margin:0;padding:0">${tl}</ul>${v.zonas?.length ? `<p class="mu sm" style="margin-top:8px">Zonas: ${esc(v.zonas.map(nomeZona).join(', '))}</p>` : ''}
     ${v.ia_resumo || v.itens_estimados != null ? `<p class="opt-tit" style="margin-top:14px">O que a análise viu</p><p style="margin:0">${esc(v.ia_resumo || '')}</p>${v.itens_estimados != null ? `<p class="mu sm" style="margin-top:6px">Itens na mão: cerca de ${v.itens_estimados} · pagos: ${v.itens_pagos ?? 0}. É uma estimativa pela imagem, confira no vídeo.</p>` : ''}` : ''}</div>
    <div><p class="opt-tit">Câmera do caixa nesse horário</p>${vcx.length ? vcx.map(x => `<button class="btn sm" data-vcx="${x.id}" style="margin:0 6px 6px 0">${hora(x.inicio)} · ${esc(x.motivo)}</button>`).join('') : '<p class="mu sm">O tablet não gravou nada nesse intervalo.</p>'}
     ${a ? `<p class="opt-tit" style="margin-top:14px">Revisão</p><div class="row" style="gap:8px;flex-wrap:wrap">${['furto', 'so_olhou', 'falso_alarme'].map(r => `<button class="btn sm ${v.revisao === r ? 'pri' : ''}" data-rev="${r}">${REVISAO[r]}</button>`).join('')}${v.revisao !== 'pendente' ? '<button class="lnk" data-rev="pendente">Desfazer</button>' : ''}</div>
     <label class="f" style="margin-top:10px">Observação<textarea id="pvObs" rows="2" maxlength="500" placeholder="Ex.: levou 1 Coca 2 L, conferido no abastecimento">${esc(v.obs || '')}</textarea></label>` : ''}</div></div>
   <p class="mu sm">Sem reconhecimento facial: o PagNow só registra que uma pessoa entrou e saiu, e guarda o vídeo dos alertas por 7 dias.</p>
   <div class="row"><span class="sp"></span><button class="btn pri" data-close>Fechar</button></div>`);
  document.querySelectorAll('#mbox [data-vcx]').forEach(b => b.onclick = async () => {
    const x = vcx.find(y => y.id === b.dataset.vcx); let url; try { url = await (await import('./imagens.js?v=1')).abrir(c, x) } catch (e) { return toast(e.message) }
    if (!url) return;
    b.outerHTML = `<video src="${esc(url)}" controls autoplay playsinline style="width:100%;border-radius:12px;background:#000;margin-top:6px"></video>`;
  });
  document.querySelectorAll('#mbox [data-rev]').forEach(b => b.onclick = async () => {
    const r = b.dataset.rev, obs = document.getElementById('pvObs')?.value ?? null;
    const { error } = await sb.rpc('prevencao_revisar', { p_visita: v.id, p_revisao: r, p_obs: obs });
    if (error) return toast('Não foi possível salvar: ' + error.message);
    v.revisao = r; v.obs = obs; fechar(); toast(r === 'pendente' ? 'Voltou para revisar' : 'Marcado: ' + REVISAO[r]); depois?.();
  });
}

// ---------- Câmeras (computador da loja, status e regras) ----------
export async function telaCameras(c) {
  const { sb, S, $, esc, lojas, modal, toast } = c, M = $('#main'), t0 = S.tela, dono = S.papel === 'dono' || S.papel === 'gerente';
  M.innerHTML = `<div class="head"><div><h1>Câmeras</h1><p>Cadastre as câmeras de cada loja e marque na imagem o que é fora da loja (porta, corredor) e onde ficam os produtos. Sem reconhecimento facial: o PagNow só vê que uma pessoa entrou, foi aos produtos e saiu. Coloque na loja a placa "Ambiente monitorado por câmeras".</p></div></div><div id="pcCorpo"><p class="vazio">Carregando…</p></div>`;
  const [{ data: ps, error }, { data: ls }] = await Promise.all([
    sb.from('cameras_pontes').select('id,local_id,nome,codigo_expira,ativo,ultimo_sinal,versao,cameras,criado_em').eq('empresa_id', S.emp.id).order('criado_em'),
    sb.from('locais').select('id,prevencao').eq('empresa_id', S.emp.id)]);
  if (S.tela !== t0) return;
  const C = $('#pcCorpo');
  if (error) { C.innerHTML = `<p class="vazio">${esc(error.message)}</p>`; return }
  const regras = id => ls?.find(l => l.id === id)?.prevencao || { alertas: true, tempo_min_s: 20, zonas_produto: ['geladeira', 'prateleira', 'freezer', 'produtos'] };
  const online = p => p.ultimo_sinal && Date.now() - new Date(p.ultimo_sinal) < 3 * 60000;
  const cartaoPonte = p => {
    if (p.codigo_expira) {
      const venc = new Date(p.codigo_expira) < new Date();
      return `<div class="row" style="gap:10px;padding:10px 0;border-top:1px solid var(--line)"><span class="pill ${venc ? 'bad' : 'new'}">${venc ? 'Código vencido' : 'Aguardando instalação'}</span><span class="mu sm">${venc ? 'Gere outro código.' : 'Código vale até ' + quando(p.codigo_expira)}</span><span class="sp"></span><button class="lnk" data-desl="${p.id}">Cancelar</button></div>`
    }
    const cams = p.cameras || [];
    return `<div style="display:grid;gap:8px;padding:10px 0;border-top:1px solid var(--line)"><div class="row" style="gap:10px"><span class="pill ${online(p) ? 'ok' : 'bad'}">${online(p) ? 'Ligado' : 'Sem sinal'}</span><b>${esc(p.nome)}</b><span class="mu sm">${p.ultimo_sinal ? 'último sinal ' + quando(p.ultimo_sinal) : 'nunca falou com o PagNow'}</span><span class="sp"></span><button class="lnk" data-desl="${p.id}">Desligar</button></div>
     ${cams.length ? `<div class="row" style="gap:8px;flex-wrap:wrap">${cams.map(k => `<span class="pill ${k.ok && online(p) ? 'ok' : 'bad'}">${IC_CAM} ${esc(nomeZona(k.nome))}${k.ok ? ' · ' + String(k.fps).replace('.', ',') + ' qps' : ' · sem imagem'}</span>`).join('')}</div>` : ''}</div>`
  };
  const camMibo = (l, r) => {
    const cs = r.cameras || [];
    return `<p class="opt-tit">Vídeos do app Mibo</p>
     ${cs.length ? cs.map((k, i) => `<div class="row" style="gap:10px;padding:8px 0;border-top:1px solid var(--line)"><span style="color:var(--mu)">${IC_CAM}</span><b>${esc(k.nome)}</b><span class="mu sm">${(k.fora || []).length} fora da loja · ${(k.produtos || []).length} de produtos</span><span class="sp"></span>${dono ? `<button class="btn sm" data-ed="${l.id}" data-i="${i}">Marcar áreas</button><button class="lnk" data-rm="${l.id}" data-i="${i}">Remover</button>` : ''}</div>`).join('')
      : '<p class="mu sm">Nenhuma câmera cadastrada. Cadastre cada câmera e marque na imagem o que é fora da loja e onde ficam os produtos.</p>'}
     ${dono ? `<div class="row"><button class="btn sm ${cs.length ? '' : 'pri'}" data-ed="${l.id}" data-i="-1">Adicionar câmera</button><span class="sp"></span>${cs.length ? `<button class="btn sm" data-env="${l.id}">Enviar vídeos</button>` : ''}</div>` : ''}`;
  };
  const ordem = lojas().filter(l => !/lira\s*holanda/i.test(l.nome)).sort((a, b) => (regras(b.id).cameras || []).length - (regras(a.id).cameras || []).length);
  C.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,400px),1fr));gap:16px;align-items:start">${ordem.map(l => {
    const pl = (ps || []).filter(p => p.local_id === l.id && p.ativo), r = regras(l.id);
    return `<div class="card" style="display:grid;gap:12px;align-content:start"><div class="row"><h3 style="font-size:18px">${esc(l.nome)}</h3></div>
     ${camMibo(l, r)}
     <p class="opt-tit">Computador na loja (automático)</p>
     ${pl.length ? pl.map(cartaoPonte).join('') : '<p class="mu sm">Opcional. Com um computador ligado na loja, as visitas chegam sozinhas, sem baixar vídeos.</p>'}
     ${dono ? `<div class="row"><button class="btn sm" data-lig="${l.id}">${pl.length ? 'Outro computador' : 'Ligar computador da loja'}</button></div>` : ''}
     <p class="opt-tit">Regras do alerta</p>
      <label class="opt" style="padding:12px"><input type="checkbox" data-r="alertas" data-loja="${l.id}" ${r.alertas !== false ? 'checked' : ''} ${dono ? '' : 'disabled'}><span><b>Gerar alertas</b><small>Desligado, as visitas continuam contadas, sem alerta.</small></span></label>
      <label class="opt" style="padding:12px;align-items:center"><span style="flex:1"><b>Tempo mínimo na loja</b><small>Só para câmera sem áreas marcadas: quem fica mais que isso e sai sem compra vira alerta. Em segundos.</small></span><input type="number" min="10" max="1800" step="5" inputmode="numeric" data-r="tempo_min_s" data-loja="${l.id}" value="${r.tempo_min_s ?? 20}" ${dono ? '' : 'disabled'} style="width:86px;text-align:center"></label>
      ${pl.length ? `<label class="opt" style="padding:12px;align-items:center"><span style="flex:1"><b>Zonas de produto no Frigate</b><small>Nomes das zonas desenhadas no computador da loja que contam como área de produtos.</small></span><input type="text" data-r="zonas_produto" data-loja="${l.id}" value="${esc((r.zonas_produto || []).join(', '))}" ${dono ? '' : 'disabled'} style="width:220px"></label>` : ''}</div>`
  }).join('')}</div>`;
  const salvarCams = async (id, cams) => {
    const { data, error: e } = await sb.rpc('prevencao_regras', { p_local: id, p_regras: { ...regras(id), cameras: cams } });
    if (e) { toast('Não foi possível salvar: ' + e.message); return false }
    const l = ls.find(x => x.id === id); if (l) l.prevencao = data; const sl = S.locais.find(x => x.id === id); if (sl) sl.prevencao = data;
    return true;
  };
  C.querySelectorAll('[data-env]').forEach(b => b.onclick = () => { P.lojaEnvio = b.dataset.env; c.ir('pvid') });
  C.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
    const id = b.dataset.rm, cams = [...(regras(id).cameras || [])], k = cams[+b.dataset.i];
    if (!confirm(`Remover a câmera "${k.nome}"? As visitas já enviadas continuam.`)) return;
    cams.splice(+b.dataset.i, 1); if (await salvarCams(id, cams)) { toast('Câmera removida'); telaCameras(c) }
  });
  C.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editarAreas(c, b.dataset.ed, +b.dataset.i, regras(b.dataset.ed).cameras || [], async cams => { if (await salvarCams(b.dataset.ed, cams)) { toast('Câmera salva'); telaCameras(c) } }));
  C.querySelectorAll('[data-r]').forEach(i => i.onchange = async () => {
    const id = i.dataset.loja, r = { ...regras(id) };
    if (i.dataset.r === 'alertas') r.alertas = i.checked;
    else if (i.dataset.r === 'tempo_min_s') r.tempo_min_s = Math.round(Number(i.value));
    else r.zonas_produto = i.value.split(',').map(s => s.trim().toLowerCase().replace(/\s+/g, '_')).filter(Boolean);
    const { data, error: e } = await sb.rpc('prevencao_regras', { p_local: id, p_regras: r });
    if (e) { toast('Não foi possível salvar: ' + e.message); return telaCameras(c) }
    const l = ls.find(x => x.id === id); if (l) l.prevencao = data;
    if (i.dataset.r === 'tempo_min_s') i.value = data.tempo_min_s;
    toast('Salvo. Vale para as próximas visitas.');
  });
  C.querySelectorAll('[data-desl]').forEach(b => b.onclick = async () => {
    const p = ps.find(x => x.id === b.dataset.desl);
    if (!p.codigo_expira && !confirm(`Desligar "${p.nome}"? As câmeras desta loja param de mandar visitas ao PagNow.`)) return;
    const { error: e } = await sb.rpc('prevencao_ponte_ativa', { p_ponte: p.id, p_ativo: false });
    if (e) return toast('Não foi possível: ' + e.message);
    toast('Desligado'); telaCameras(c);
  });
  C.querySelectorAll('[data-lig]').forEach(b => b.onclick = async () => {
    const l = S.locais.find(x => x.id === b.dataset.lig);
    const { data: r, error: e } = await sb.rpc('prevencao_ponte_codigo', { p_local: l.id, p_nome: 'Computador da loja' });
    if (e) return toast('Não foi possível gerar o código: ' + e.message);
    const cmd = `curl -fsSL ${location.origin + location.pathname.replace(/gestao\/?.*$/, '')}cameras/instalar.sh | sudo bash`;
    $('#modal').classList.add('wide');
    modal(`<h2>Ligar as câmeras · ${esc(l.nome)}</h2>
     <div style="display:grid;justify-items:center;gap:6px;padding:8px 0"><span class="mu sm">Código de ativação · vale 72 horas</span><b class="num" style="font:800 40px Manrope,Inter,sans-serif;letter-spacing:.14em">${esc(r.codigo)}</b></div>
     <ol style="display:grid;gap:10px;padding-left:20px;margin:0">
      <li><b>Câmeras:</b> no app Mibo, em cada câmera, toque na engrenagem › Avançado › Redes, desligue o IP dinâmico e anote o IP. A chave de acesso está em Etiqueta do dispositivo.</li>
      <li><b>Computador da loja</b> (Ubuntu ou Debian, ligado na mesma rede das câmeras): abra o Terminal e cole o comando abaixo. Ele pede este código, o IP e a chave de cada câmera.<div class="row" style="margin-top:8px"><input type="text" value="${esc(cmd)}" readonly style="font-family:ui-monospace,monospace"><button class="btn" id="pcCopia">Copiar</button></div></li>
      <li><b>Zonas:</b> no próprio computador, abra <span class="num">http://localhost:5000</span> e desenhe as zonas de cada câmera com os nomes <i>entrada</i>, <i>geladeira</i>, <i>prateleira</i> e <i>caixa</i>.</li>
      <li>Pronto. O computador aparece aqui como <b>Ligado</b> e as visitas entram em Alertas de desvio.</li></ol>
     <p class="mu sm">O vídeo fica no computador da loja. Só o trecho dos alertas vem para o PagNow e é apagado em 7 dias. A senha das câmeras não sai do computador da loja.</p>
     <div class="row"><span class="sp"></span><button class="btn pri" data-close>Fechar</button></div>`);
    $('#pcCopia').onclick = async () => { try { await navigator.clipboard.writeText(cmd); toast('Comando copiado') } catch (_) { } };
    telaCameras(c);
  });
}

// ---------- marcar as áreas de uma câmera (fora da loja / produtos) ----------
const COR = { fora: '#ff5a5f', produtos: '#ffd60a' };
const r3 = n => Math.round(n * 1000) / 1000;
async function editarAreas(c, lojaId, i, cams, onSave) {
  const { sb, S, $, esc, modal, fechar, toast } = c;
  const k = i >= 0 ? JSON.parse(JSON.stringify(cams[i])) : { nome: 'Câmera ' + (cams.length + 1), fora: [], produtos: [] };
  k.fora ??= []; k.produtos ??= [];
  let modo = k.produtos.length || !k.fora.length ? 'produtos' : 'fora', foto = null, nova = null, arrasto = null;
  if (k.ref) { const { data } = await sb.storage.from('seguranca').createSignedUrl(k.ref, 900); foto = data?.signedUrl || null }
  const loja = S.locais.find(l => l.id === lojaId)?.nome || '';
  $('#modal').classList.add('wide');
  modal(`<h2>${i >= 0 ? 'Marcar áreas' : 'Nova câmera'} · ${esc(loja)}</h2>
   <div class="row" style="gap:12px;flex-wrap:wrap;align-items:end"><label class="f" style="flex:1;min-width:200px">Nome da câmera<input id="ccNome" maxlength="40" value="${esc(k.nome)}" placeholder="Ex.: Entrada, Geladeiras"></label>
    <label class="btn" style="cursor:pointer">${IC_CAM} Escolher vídeo ou foto desta câmera<input type="file" id="ccArq" accept="video/*,image/*" hidden></label></div>
   <div class="row" style="gap:8px;flex-wrap:wrap"><span class="mu sm">Arraste na imagem para marcar:</span>
    <button class="btn sm" data-modo="fora"><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${COR.fora};margin-right:6px"></span>Fora da loja</button>
    <button class="btn sm" data-modo="produtos"><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${COR.produtos};margin-right:6px"></span>Área de produtos</button></div>
   <div id="ccPalco" style="position:relative;width:100%;aspect-ratio:4/3;max-height:62vh;border-radius:14px;overflow:hidden;background:var(--p2);border:1px solid var(--line);touch-action:none;user-select:none"></div>
   <div id="ccLista"></div>
   <p class="mu sm"><b>Fora da loja</b>: porta de vidro, corredor, rua. Quem só aparece ali não conta como visita. <b>Área de produtos</b>: geladeiras e prateleiras. Quem passa por ali e sai sem pagar vira alerta.</p>
   <div class="row"><span class="sp"></span><button class="btn" data-close>Cancelar</button><button class="btn pri" id="ccSalvar">Salvar câmera</button></div>`);
  const palco = $('#ccPalco');
  const desenhar = () => {
    document.querySelectorAll('#mbox [data-modo]').forEach(b => b.classList.toggle('pri', b.dataset.modo === modo));
    const rect = (r, t, j) => `<div style="position:absolute;left:${r[0] * 100}%;top:${r[1] * 100}%;width:${r[2] * 100}%;height:${r[3] * 100}%;border:2px solid ${COR[t]};background:${COR[t]}26;border-radius:4px;pointer-events:none"><span style="position:absolute;left:4px;top:3px;font:700 11px Inter,sans-serif;color:#111;background:${COR[t]};padding:1px 5px;border-radius:4px">${t === 'fora' ? 'Fora' : 'Produtos'} ${j + 1}</span></div>`;
    palco.innerHTML = (foto ? `<img src="${esc(foto)}" alt="Imagem da câmera" draggable="false" style="position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none">`
      : '<div class="mu" style="position:absolute;inset:0;display:grid;place-items:center;padding:20px;text-align:center">Escolha um vídeo ou foto baixado do app Mibo desta câmera para ver a imagem e marcar as áreas.</div>')
      + k.fora.map((r, j) => rect(r, 'fora', j)).join('') + k.produtos.map((r, j) => rect(r, 'produtos', j)).join('') + (arrasto?.r ? rect(arrasto.r, modo, (k[modo] || []).length) : '');
    const itens = [...k.fora.map((r, j) => ['fora', j]), ...k.produtos.map((r, j) => ['produtos', j])];
    $('#ccLista').innerHTML = itens.length ? `<div class="row" style="gap:8px;flex-wrap:wrap">${itens.map(([t, j]) => `<span class="pill" style="border:1px solid ${COR[t]}">${t === 'fora' ? 'Fora da loja' : 'Produtos'} ${j + 1}<button class="lnk" data-del="${t}:${j}" aria-label="Apagar" style="margin-left:6px">✕</button></span>`).join('')}</div>` : '<p class="mu sm">Nenhuma área marcada. Sem áreas, vale o tempo mínimo na loja.</p>';
    document.querySelectorAll('#mbox [data-del]').forEach(b => b.onclick = () => { const [t, j] = b.dataset.del.split(':'); k[t].splice(+j, 1); desenhar() });
    const im = palco.querySelector('img'); if (im) im.onload = () => { if (im.naturalWidth) palco.style.aspectRatio = im.naturalWidth + '/' + im.naturalHeight };
  };
  document.querySelectorAll('#mbox [data-modo]').forEach(b => b.onclick = () => { modo = b.dataset.modo; desenhar() });
  const pos = e => { const b = palco.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (e.clientY - b.top) / b.height))] };
  palco.onpointerdown = e => { if (!foto) return; palco.setPointerCapture(e.pointerId); arrasto = { a: pos(e), r: null } };
  palco.onpointermove = e => { if (!arrasto) return; const [x, y] = pos(e), [x0, y0] = arrasto.a; arrasto.r = [Math.min(x, x0), Math.min(y, y0), Math.abs(x - x0), Math.abs(y - y0)]; desenhar() };
  palco.onpointerup = () => { if (arrasto?.r && arrasto.r[2] > 0.02 && arrasto.r[3] > 0.02) { if (k.fora.length + k.produtos.length >= 12) toast('No máximo 12 áreas por câmera'); else k[modo].push(arrasto.r.map(r3)) } arrasto = null; desenhar() };
  $('#ccArq').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const m = await import('./prevencao-video.js?v=1'); nova = await m.primeiraImagem(f); foto = nova; desenhar() }
    catch (x) { toast('Não consegui abrir este arquivo: ' + (x.message || x)) }
  };
  $('#ccSalvar').onclick = async e => {
    const nome = $('#ccNome').value.trim().replace(/\s+/g, ' ');
    if (!nome) return toast('Dê um nome para a câmera');
    if (cams.some((x, j) => j !== i && x.nome.toLowerCase() === nome.toLowerCase())) return toast('Já existe uma câmera com esse nome nesta loja');
    e.currentTarget.disabled = true;
    k.nome = nome;
    if (nova && S.emp.imagens_servidor) { // (só no servidor da Beep) guarda a imagem de referência (640 px) para remarcar depois
      const img = new Image(); img.src = nova; await img.decode();
      const cv = document.createElement('canvas'), q = Math.min(1, 640 / img.naturalWidth); cv.width = Math.round(img.naturalWidth * q); cv.height = Math.round(img.naturalHeight * q);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.75));
      const path = `${S.emp.id}/${lojaId}/cameras/referencia/${Date.now()}.jpg`;
      const { error } = await sb.storage.from('seguranca').upload(path, blob, { contentType: 'image/jpeg' });
      if (!error) k.ref = path;
    }
    const lista = [...cams]; if (i >= 0) lista[i] = k; else lista.push(k);
    fechar(); onSave(lista);
  };
  desenhar();
}

// ---------- Enviar vídeos (baixados do app Mibo) ----------
export async function telaEnviar(c) {
  const { sb, S, $, esc, lojas, toast } = c, M = $('#main'), t0 = S.tela;
  M.innerHTML = `<div class="head"><div><h1>Enviar vídeos</h1><p>No fim do dia, baixe pelo app Mibo os vídeos das câmeras e envie aqui. O PagNow lê a hora gravada na imagem, vê se alguém entrou e foi aos produtos e confere com as vendas. Só os vídeos de alerta ficam guardados (7 dias).</p></div></div><div id="pvCorpo"><p class="vazio">Carregando…</p></div>`;
  const { data: ls } = await sb.from('locais').select('id,prevencao').eq('empresa_id', S.emp.id);
  if (S.tela !== t0) return;
  const comCam = lojas().filter(l => !/lira\s*holanda/i.test(l.nome)).filter(l => (ls?.find(x => x.id === l.id)?.prevencao?.cameras || []).length);
  const C = $('#pvCorpo');
  if (!comCam.length) {
    C.innerHTML = `<div class="card" style="display:grid;gap:10px;justify-items:start;padding:22px"><h3 style="font-size:18px">Cadastre as câmeras primeiro</h3><p class="mu">Em Câmeras, adicione cada câmera da loja e marque na imagem o que é fora da loja e onde ficam os produtos.</p><button class="btn pri" id="pvIrCam">Ir para Câmeras</button></div>`;
    $('#pvIrCam').onclick = () => c.ir('cam'); return;
  }
  const camsDe = id => ls.find(x => x.id === id)?.prevencao?.cameras || [];
  const hoje = new Date().toLocaleDateString('sv');
  const lojaIni = comCam.some(l => l.id === P.lojaEnvio) ? P.lojaEnvio : comCam[0].id;
  C.innerHTML = `<div class="card" style="display:grid;gap:14px">
    <div class="row" style="gap:12px;flex-wrap:wrap;align-items:end">
     <label class="f" style="min-width:200px;flex:1">Loja<select id="evLoja">${comCam.map(l => `<option value="${l.id}" ${l.id === lojaIni ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}</select></label>
     <label class="f" style="min-width:180px;flex:1">Câmera<select id="evCam"></select></label>
     <label class="f" style="width:170px">Dia dos vídeos<input type="date" id="evDia" value="${hoje}" max="${hoje}"></label></div>
    <label id="evDrop" style="display:grid;place-items:center;gap:6px;padding:26px;border:1.5px dashed var(--line);border-radius:14px;cursor:pointer;text-align:center"><b>Escolher vídeos</b><span class="mu sm">Pode escolher vários de uma vez. Se o dia estiver gravado na imagem, ele vale no lugar do dia acima.</span><input type="file" id="evArq" accept="video/*" multiple hidden></label>
    <p class="mu sm">Os vídeos são analisados aqui no seu navegador. Sem reconhecimento facial: só "pessoa", sem identificar quem é.</p></div>
   <div id="evRes" style="margin-top:16px"></div>`;
  const camSel = () => { const cs = camsDe($('#evLoja').value); $('#evCam').innerHTML = cs.map((k, j) => `<option value="${j}">${esc(k.nome)}</option>`).join('') };
  camSel(); $('#evLoja').onchange = () => { P.lojaEnvio = $('#evLoja').value; camSel() };
  const drop = $('#evDrop');
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.style.borderColor = 'var(--y)' }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.style.borderColor = '' }));
  drop.addEventListener('drop', e => processar([...e.dataTransfer.files].filter(f => f.type.startsWith('video/'))));
  $('#evArq').onchange = e => { processar([...e.target.files]); e.target.value = '' };

  let ocupado = false;
  async function processar(arqs) {
    if (!arqs.length) return; if (ocupado) return toast('Espere terminar os vídeos em andamento');
    ocupado = true;
    const local = $('#evLoja').value, cam = camsDe(local)[+$('#evCam').value], diaForm = $('#evDia').value;
    const R = $('#evRes');
    R.innerHTML = `<div class="tblwrap"><table class="tbl"><thead><tr><th>Vídeo</th><th>Hora na imagem</th><th>Resultado</th></tr></thead><tbody>${arqs.map((f, j) => `<tr><td>${esc(f.name)}<br><small class="mu">${(f.size / 1048576).toFixed(1).replace('.', ',')} MB</small></td><td class="num" id="evH${j}">—</td><td id="evS${j}" class="mu">Na fila</td></tr>`).join('')}</tbody></table></div><div id="evFim" style="margin-top:12px"></div>`;
    const st = (j, h) => { const e = document.getElementById('evS' + j); if (e) e.innerHTML = h };
    const tot = { alerta: 0, ok: 0, nada: 0, erro: 0 };
    let ctx;
    try { const m = await import('./prevencao-video.js?v=1'); ctx = await m.carregarVisao(t => st(0, esc(t))); ctx.m = m }
    catch (x) { ocupado = false; return st(0, `<span class="mg baixa">Não foi possível preparar a leitura: ${esc(x.message || x)}</span>`) }
    for (let j = 0; j < arqs.length; j++) {
      try {
        const a = await ctx.m.analisarVideo(arqs[j], cam, ctx, t => st(j, esc(t)));
        if (!a.pessoa) { tot.nada++; st(j, 'Ninguém entrou na loja neste vídeo'); continue }
        let base = a.hora.base;
        if (base == null) {
          st(j, `<div class="row" style="gap:6px;flex-wrap:wrap"><span>Não li a hora na imagem. Que horas o vídeo começa?</span><input type="time" step="1" id="evT${j}" style="width:130px"><button class="btn sm pri" id="evOk${j}">Usar</button><button class="lnk" id="evPula${j}">Pular</button></div>`);
          base = await new Promise(ok => { document.getElementById('evOk' + j).onclick = () => { const v = document.getElementById('evT' + j).value; if (!v) return; const [h, mi, s = 0] = v.split(':').map(Number); ok(h * 3600 + mi * 60 + s) }; document.getElementById('evPula' + j).onclick = () => ok(null) });
          if (base == null) { tot.erro++; st(j, 'Pulado'); continue }
        }
        const dia = a.hora.data && a.hora.data <= hoje ? a.hora.data : diaForm;
        const t0d = inicioDoDia(dia).getTime();
        const ini = new Date(t0d + (base + a.tIni) * 1000), fim = new Date(t0d + (base + a.tFim) * 1000);
        document.getElementById('evH' + j).textContent = `${dia.slice(8, 10)}/${dia.slice(5, 7)} ${hora(ini)}`;
        let ia = null;
        if (a.fotos.length && (a.tProd >= 2 || !a.comZonas)) {
          st(j, 'Conferindo se pegou produto…');
          const { data } = await sb.functions.invoke('cameras', { body: { acao: 'ia_pegou', empresa_id: S.emp.id, fotos: a.fotos.map(f => f.split(',')[1]) } }).catch(() => ({}));
          ia = data && data.pegou !== undefined ? data : null;
        }
        const zonas = a.tProd >= 3 ? ['loja', 'produtos'] : ['loja'];
        const { data: r, error } = await sb.rpc('prevencao_video', { p_local: local, p_inicio: ini.toISOString(), p_fim: fim.toISOString(), p_arquivo: arqs[j].name + ':' + arqs[j].size,
          p_camera: cam.nome, p_zonas: zonas, p_com_zonas: a.comZonas, p_pegou: ia?.pegou ?? null, p_ia: ia?.resumo || null, p_itens: ia?.itens ?? null });
        if (error) throw error;
        if (r.situacao === 'alerta') {
          tot.alerta++;
          if (!r.tem_video && !S.emp.imagens_servidor) { st(j, `<span class="pill bad">Alerta</span> ${esc(ALERTA[r.alerta] || 'Alerta')}<br><small class="mu">O PagNow não guarda este vídeo. Ele continua no seu computador.</small>`); continue }
          if (!r.tem_video) {
            st(j, 'Alerta. Guardando o vídeo…');
            const pre = `${S.emp.id}/${local}/cameras/${dia}/${r.id}_${Date.now()}`;
            const capa = await (await fetch(a.capa)).blob();
            const [fv, ff] = await Promise.all([sb.storage.from('seguranca').upload(pre + '.mp4', arqs[j], { contentType: arqs[j].type || 'video/mp4' }), sb.storage.from('seguranca').upload(pre + '.jpg', capa, { contentType: 'image/jpeg' })]);
            await sb.rpc('prevencao_video_midia', { p_visita: r.id, p_arquivo: arqs[j].name + ':' + arqs[j].size, p_video: fv.error ? null : pre + '.mp4', p_foto: ff.error ? null : pre + '.jpg' });
            if (fv.error) { st(j, `<span class="pill bad">Alerta</span> ${esc(ALERTA[r.alerta] || 'Alerta')}<br><small class="mu">O vídeo não subiu (${esc(fv.error.message)}); ficou só a foto.</small>`); continue }
          }
          st(j, `<span class="pill bad">Alerta</span> ${esc(ALERTA[r.alerta] || 'Alerta')}${ia?.resumo ? `<br><small class="mu">${esc(ia.resumo)}</small>` : ''}`);
        } else { tot.ok++; st(j, `<span class="pill ok">${esc(SITUACAO[r.situacao] || r.situacao)}</span>${r.ja_enviado ? ' <small class="mu">(já enviado antes)</small>' : ''}`) }
      } catch (x) { tot.erro++; st(j, `<span class="mg baixa">Não consegui ler: ${esc(x.message || x)}</span>`) }
    }
    ocupado = false;
    $('#evFim').innerHTML = `<div class="card row" style="gap:14px;flex-wrap:wrap"><b>${arqs.length} ${arqs.length === 1 ? 'vídeo' : 'vídeos'}</b><span>${tot.alerta} ${tot.alerta === 1 ? 'alerta' : 'alertas'}</span><span class="mu">${tot.ok} sem problema · ${tot.nada} sem ninguém${tot.erro ? ' · ' + tot.erro + ' não lidos' : ''}</span><span class="sp"></span><button class="btn pri" id="evVer">Ver alertas</button></div>`;
    $('#evVer').onclick = () => c.ir('prev');
  }
}
