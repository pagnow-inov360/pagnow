// Kits de fábrica: prepara um tablet novo para ser vendido. Ele sai mostrando o QR para o cliente criar a conta sozinho (gestao/kit.js).
import { data as dia } from './util.js';

export async function telaKits(C, el) {
  const { esc, $ } = C;
  const { data, error } = await C.sb.from('kit_seriais').select('final,rotulo,criado_em,usado_em').order('criado_em', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  if (!el.isConnected) return;
  el.innerHTML = C.cab('Kits de fábrica', 'Tablets preparados para venda. O cliente liga, lê o QR da tela e cria a conta sozinho.', '<button class="btn pri" id="fabNovo">Preparar tablet</button>') + '<div class="card" id="fabLista"></div>';
  C.tabela(el.querySelector('#fabLista'), {
    chave: 'kits', dados: data, um: 'tablet', muitos: 'tablets', busca: k => `${k.rotulo} ${k.final}`,
    filtros: [['espera', 'Aguardando o cliente', k => !k.usado_em], ['usado', 'Ativados', k => k.usado_em]],
    ordens: [['novo', 'Mais novos', (a, b) => b.criado_em.localeCompare(a.criado_em)], ['nome', 'Identificação', (a, b) => (a.rotulo || '').localeCompare(b.rotulo || '')]],
    colunas: ['Identificação', 'Série', 'Preparado', 'Situação'],
    linha: k => `<td><b>${esc(k.rotulo || 'Sem nome')}</b></td><td class="num">…${esc(k.final)}</td><td class="num">${dia(k.criado_em)}</td><td>${k.usado_em ? '<span class="pill ok">Ativado pelo cliente</span>' : '<span class="pill">Aguardando o cliente</span>'}</td>`,
    vazio: 'Nenhum tablet preparado ainda.',
  });
  el.querySelector('#fabNovo').onclick = () => {
    C.modal('<h2>Preparar tablet de fábrica</h2><p class="mu sm">Dê um nome para lembrar qual tablet é, como o da etiqueta da caixa.</p><label class="f">Identificação<input id="fabRot" maxlength="60" placeholder="Ex.: Kit 001, Samsung Tab A9"></label><p class="erro" id="fabErr" role="alert"></p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="fabOk">Gerar</button></div>');
    $('#fabOk').onclick = async () => {
      const b = $('#fabOk'); b.disabled = true;
      try {
        const r = await C.funcao('kit', { acao: 'gerar_serial', rotulo: $('#fabRot').value }), link = new URL('../#fabrica=' + r.serial, location.href).href;
        const { default: Q } = await import('../vendor/qr-esm.js'), qr = Q(0, 'M'); qr.addData(link); qr.make();
        C.modal(`<h2>Abra este link no tablet novo</h2><p class="mu sm">Leia o QR com a câmera do tablet, ou abra o link no navegador dele, uma vez só. Ele guarda o número de série e passa a mostrar o QR de boas-vindas. Este link não aparece de novo.</p>
          <div style="width:220px;height:220px;background:#fff;border-radius:16px;padding:8px;justify-self:center">${qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div><code style="overflow-wrap:anywhere;font-size:13px">${esc(link)}</code><div class="row" style="justify-content:flex-end"><button class="btn" id="fabCopia">Copiar link</button><button class="btn pri" data-close>Pronto</button></div>`);
        $('#fabCopia').onclick = () => C.copiar(link);
        if (el.isConnected) telaKits(C, el);
      } catch (e) { if ($('#fabErr')) $('#fabErr').textContent = e.message; b.disabled = false; }
    };
  };
}
