// Pergunte com IA (opcional, por empresa): monta um resumo compacto dos números que a inteligência já calculou
// e manda para a função "pergunte" do servidor, que usa a conta de IA conectada pelo dono.
// Valores em reais (o sistema guarda em centavos). Nada de dado pessoal de cliente vai junto.
const SB_URL = 'https://gdnvjpmpfgautrmtkjmx.supabase.co';
const r2 = v => Math.round((+v || 0) * 100) / 100;
const rs = c => Math.round(+c || 0) / 100;
const dm = iso => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : null);
const ST = { ok: '', falta: 'falta', sumiu: 'parou', acaba: 'acaba', parado: 'parado', sem_saldo: 'sem saldo' };

export function iaDisponivel(intel) {
  const ia = intel?.ia;
  return !!(ia?.ativo && (ia.provedor === 'anthropic' || ia.provedor === 'openai'));
}

export function pacoteDados(G) {
  const { A, X, M, V } = G, hoje = X.hoje;
  const idx = new Map(A.lojas.map((l, i) => [l.id, i]));
  const dias = [...Array(35)].map((_, k) => new Date(new Date(hoje + 'T12:00:00Z').getTime() - k * 864e5).toISOString().slice(0, 10)).reverse();
  const lojas = A.lojas.map((l, i) => {
    const d = X.diario.get(l.id) || new Map(), m = M.lojas.find(x => x.loja.id === l.id), mg = A.margemLoja.find(x => x.loja.id === l.id), s = V.porLoja.find(x => x.loja.id === l.id), inf = A.infoLoja.get(l.id);
    const vd = {}; for (const dia of dias) { const x = d.get(dia); if (x && x.v) vd[dm(dia)] = rs(x.v); }
    const cp = {}; for (const dia of dias) { const x = d.get(dia); if (x && x.t) cp[dm(dia)] = x.t; }
    return {
      i, nome: l.nome, dados_ate: dm(inf?.ultima), vende_pelo_pagnow: !!m?.aoVivo,
      vendas_por_dia: vd, compras_pagnow_por_dia: cp,
      hoje: m ? { vendido: rs(m.hoje), meta: rs(m.meta), normal_ate_agora: rs(m.esperado), projecao: m.proj ? rs(m.proj) : null } : null,
      margem_90d: mg?.margem != null ? r2(mg.margem * 100) : null, lucro_bruto_90d: mg ? rs(mg.lucro) : null, vendido_90d: mg ? rs(mg.bruto) : null, vendas_com_custo_pct: mg ? Math.round(mg.cobertura * 100) : null,
      ocorrencias: s ? { hoje: s.totHoje, d7: s.s7, d30: s.s30, fora_do_normal: s.fora, taxa_cancelamento_pct: s.taxaCancel != null ? r2(s.taxaCancel * 100) : null } : null,
    };
  });
  // produtos: só o que vende ou tem estoque em alguma loja
  const porProd = new Map(), b90 = new Map();
  for (const v of X.base?.produtos || []) b90.set(v.produto_id + '|' + v.local_id, v);
  for (const x of A.itensLoja) {
    const r = x.status === 'sumiu' ? x.rPrev : x.r;
    if (!(r > 0 || (x.saldo || 0) > 0 || x.q90 > 0)) continue;
    let p = porProd.get(x.p.id);
    if (!p) {
      p = { n: x.p.nome, c: rs(x.custo) };
      const cd = A.cd ? A.saldoDe(A.cd.id, x.p.id).q : null; if (cd != null) p.cd = cd;
      if (x.abc) p.abc = x.abc; if (x.essencial) p.npf = 1;
      p.L = []; porProd.set(x.p.id, p);
    }
    const v = b90.get(x.p.id + '|' + x.loja.id);
    // [loja, preço, venda/dia, saldo, situação, levar, dias até acabar, unidades 90d, vendido R$ 90d]
    p.L.push([idx.get(x.loja.id), rs(x.preco), r2(r), x.saldo ?? '', ST[x.status] ?? x.status, x.levar || 0, x.dias != null && Number.isFinite(x.dias) ? Math.round(x.dias) : '', x.q90 || 0, v ? Math.round(rs(v.bruto90)) : 0]);
  }
  return {
    hoje: dm(hoje), dia_da_semana: M.dia, hora: Math.round(M.hora * 10) / 10, parte_do_dia_ja_vendida_pct: Math.round(M.frac * 100),
    config: { margem_alvo_pct: A.cfg.margem_alvo, taxa_media_cartao_pix_pct: A.cfg.taxa_media, ciclo_abastecimento_dias: A.cfg.ciclo_abastecimento, prazo_fornecedor_dias: A.cfg.prazo_fornecedor },
    lojas,
    legenda_produtos: 'n = nome; c = custo da unidade em R$ (última nota ou cadastro); cd = saldo no centro de distribuição; abc = curva ABC; npf = está na lista "não pode faltar"; L = uma linha por loja: [índice da loja em lojas, preço R$, venda por dia, saldo na loja (vazio = sem controle), situação (vazio = normal; falta, parou = parou de vender, provável falta; acaba = acaba antes do abastecimento; parado = sem venda), sugestão de levar do CD, dias até acabar, unidades vendidas em 90 dias, vendido R$ em 90 dias].',
    produtos: [...porProd.values()],
    abaixo_do_custo: (A.abaixoProd || []).map(x => ({ nome: x.p.nome, preco: rs(x.preco), custo: rs(x.custo), lojas: x.lojas.map(l => l.nome), perda_mes: rs(x.perdaMes), diagnostico: x.diag?.texto, correcao: x.diag?.correcao })),
    custo_subiu_na_nota: A.custoSubiu.slice(0, 40).map(x => ({ nome: x.p.nome, antes: rs(x.velho), na_nota: rs(x.novo), alta_pct: Math.round(x.alta * 100), fornecedor: x.fornecedor })),
    pedido_de_compra: A.compra.slice(0, 60).map(x => ({ nome: x.p.nome, qtd: x.qtd, caixas: x.caixas, valor: rs(x.valor), urgente: x.urgente, cd_cobre_dias: Number.isFinite(x.cobre) ? Math.round(x.cobre) : null, fornecedor: x.fornecedor })),
    parados: A.parados.slice(0, 40).map(x => ({ nome: x.p.nome, loja: x.loja.nome, saldo: x.saldo, dinheiro_parado: rs(x.preso) })),
    caixas: V.caixas.map(c => ({ nome: c.nome, loja: c.loja, situacao: { on: 'online', oscila: 'sem sinal há pouco', off: 'sem sinal', velho: 'parado há mais de 1 dia' }[c.st], minutos_sem_sinal: Number.isFinite(c.min) ? Math.round(c.min) : null })),
    contingencias_abertas: V.abertas.length,
    contas_a_pagar: X.contas ? { vencidas: X.contas.vencidas, vencidas_valor: rs(X.contas.vencidasValor), vencem_hoje: X.contas.hoje, proximos_3_dias: X.contas.proximas, proximos_3_dias_valor: rs(X.contas.proximasValor) } : null,
    notas_de_compra_para_lancar: X.notas || 0,
  };
}

export async function perguntarIA(C, G, pergunta, historico) {
  const { data: { session } } = await C.sb.auth.getSession();
  if (!session) throw new Error('Entre no Painel de novo');
  const r = await fetch(SB_URL + '/functions/v1/pergunte', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
    body: JSON.stringify({ empresa: C.S.emp.id, pergunta, historico, dados: pacoteDados(G) }),
  });
  const j = await r.json().catch(() => ({ erro: 'Resposta inválida da IA' }));
  if (!r.ok || j.erro) throw new Error(j.erro || 'Não foi possível falar com a IA');
  return j;
}
