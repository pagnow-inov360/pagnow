// Atendente externo (INOV Chat no WhatsApp, ou outro robô) ligado ao PagNow.
// O robô chama a função cartao com a chave do atendente da empresa (Painel › App do cliente › Atendente › WhatsApp),
// no cabeçalho "x-pagnow-chave" (ou "Authorization: Bearer pna_..."). Ações:
//   atendente_lojas     lojas que o atendente atende
//   atendente_produtos  busca por nome ou código de barras: preço da loja e se tem na prateleira
//   atendente_cotar     confere os itens que o cliente consumiu e devolve o total (nada é gravado)
//   atendente_pix       gera o Pix (QR + copia e cola) com o total calculado aqui
//   atendente_status    diz se o Pix foi pago (a venda entra sozinha quando o Mercado Pago confirma)
//   atendente_cancelar  cancela um Pix ainda não pago
// Regras: preço sempre do servidor; a chave só enxerga a própria empresa; um Pix aberto por contato;
// bebida alcoólica exige a confirmação de 18 anos ou mais feita pelo cliente na conversa.
import { ABERTOS, FINAIS, lerPix, motivo } from "../_shared/mp.ts";

type Ctx = {
  db: any;
  json: (b: unknown, s?: number) => Response;
  erro: (m: string, s?: number, extra?: Record<string, unknown>) => Response;
  sha256: (t: string) => Promise<string>;
  uuidOk: (s: unknown) => boolean;
  agora: () => string;
  credencial: (empresaId: string) => Promise<{ token: string }>;
  enviarOrdem: (c: any, tk: string) => Promise<{ ok: boolean; status: number; corpo: any }>;
  aplicarOrdem: (c: any, ordem: any) => Promise<any>;
  atualizar: (c: any, tk: string, forcar?: boolean) => Promise<any>;
  cancelarNoMp: (c: any, tk: string) => Promise<{ ok: boolean; status: number; corpo: any }>;
  encerrarAnterior: (a: any, tk: string) => Promise<any>;
  msgMp: (r: { status: number; corpo: any }) => string;
};

const brl = (c: number) => "R$ " + (c / 100).toFixed(2).replace(".", ",");
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const DISP: Record<string, string> = { tem: "tem na loja", poucos: "últimas unidades", esgotado: "esgotado no sistema" };

// ---------- chave do atendente ----------
async function chaveDe(x: Ctx, req: Request, b: Record<string, any>) {
  const bruto = (req.headers.get("x-pagnow-chave") ?? (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "") ?? "").trim();
  const tok = /^pna_[0-9a-f]{48}$/.test(bruto) ? bruto : typeof b.chave === "string" && /^pna_[0-9a-f]{48}$/.test(b.chave.trim()) ? b.chave.trim() : "";
  if (!tok) return null;
  const { data: k } = await x.db.from("atendente_chaves").select("id, empresa_id, cobrar, lojas, ativo, ultimo_uso_em").eq("token_hash", await x.sha256(tok)).maybeSingle();
  if (!k || !k.ativo) return null;
  if (!k.ultimo_uso_em || Date.now() - Date.parse(k.ultimo_uso_em) > 300_000) await x.db.from("atendente_chaves").update({ ultimo_uso_em: x.agora() }).eq("id", k.id);
  return k;
}

async function lojasDa(x: Ctx, k: any) {
  const { data } = await x.db.from("locais").select("id, nome, sem_estoque, ultimas_unidades").eq("empresa_id", k.empresa_id).eq("tipo", "loja").eq("ativo", true).order("nome");
  const todas = (data ?? []) as any[];
  return Array.isArray(k.lojas) && k.lojas.length ? todas.filter((l) => k.lojas.includes(l.id)) : todas;
}

// loja pelo id ou pelo nome; com uma loja só, é ela
async function lojaDe(x: Ctx, k: any, valor: unknown) {
  const lojas = await lojasDa(x, k);
  const lista = lojas.map((l) => ({ id: l.id, nome: l.nome }));
  if (!lojas.length) return { erro: x.erro("Nenhuma loja liberada para o atendente", 404) };
  if (x.uuidOk(valor)) {
    const l = lojas.find((l) => l.id === valor);
    return l ? { l } : { erro: x.erro("Loja não encontrada", 404, { lojas: lista }) };
  }
  const q = norm(valor);
  if (!q) return lojas.length === 1 ? { l: lojas[0] } : { erro: x.erro("Pergunte ao cliente em qual loja ele está", 422, { precisa_loja: true, lojas: lista }) };
  const achou = lojas.filter((l) => norm(l.nome) === q);
  const parecidas = achou.length ? achou : lojas.filter((l) => norm(l.nome).includes(q) || q.split(" ").every((t) => norm(l.nome).includes(t)));
  if (parecidas.length === 1) return { l: parecidas[0] };
  return { erro: x.erro("Não deu para saber a loja. Confirme com o cliente.", 422, { precisa_loja: true, lojas: parecidas.length ? parecidas.map((l) => ({ id: l.id, nome: l.nome })) : lista }) };
}

// ---------- catálogo da loja (preço e disponibilidade), guardado por 60 s ----------
const catCache = new Map<string, { t: number; itens: any[] }>();
async function catalogo(x: Ctx, k: any, loja: any) {
  const c = catCache.get(loja.id);
  if (c && Date.now() - c.t < 60_000) return c.itens;
  const [{ data: precos }, { data: saldos }] = await Promise.all([
    x.db.from("precos_local").select("preco, produtos!inner(id, nome, ean, ativo, empresa_id, idade_minima, nao_controla_estoque, produto_codigos(ean, quantidade))").eq("local_id", loja.id).eq("ativo_no_mix", true),
    x.db.from("saldos_estoque").select("produto_id, saldo").eq("local_id", loja.id),
  ]);
  const saldo = new Map<string, number>();
  for (const s of saldos ?? []) saldo.set(s.produto_id, Number(s.saldo));
  const ativos = (precos ?? []).filter((p: any) => p.produtos.ativo && p.produtos.empresa_id === k.empresa_id && p.preco > 0);
  // mesma regra do app do cliente: loja que quase não lança estoque não mostra "esgotado"
  const comSaldo = ativos.filter((p: any) => (saldo.get(p.produtos.id) ?? 0) > 0).length;
  const controla = loja.sem_estoque === "so_estoque" || comSaldo >= Math.max(5, ativos.length * 0.3);
  const poucos = Number.isInteger(loja.ultimas_unidades) ? loja.ultimas_unidades : 3;
  const itens = ativos.map((p: any) => {
    const q = saldo.get(p.produtos.id) ?? 0;
    return {
      id: p.produtos.id, nome: p.produtos.nome, n: norm(p.produtos.nome), preco: p.preco, maior18: (p.produtos.idade_minima ?? 0) >= 18,
      codigos: [p.produtos.ean, ...(p.produtos.produto_codigos ?? []).filter((c: any) => !(Number(c.quantidade) > 1)).map((c: any) => c.ean)].filter(Boolean).map(String),
      estoque: !controla || p.produtos.nao_controla_estoque ? null : q <= 0 ? "esgotado" : q <= poucos ? "poucos" : "tem",
    };
  });
  catCache.set(loja.id, { t: Date.now(), itens });
  return itens;
}

function buscar(itens: any[], termo: unknown, max = 8) {
  const q = norm(termo);
  if (!q) return [];
  if (/^\d{8,14}$/.test(q)) return itens.filter((p) => p.codigos.includes(q)).slice(0, max);
  const tokens = q.split(" ").filter(Boolean);
  const pontos = (p: any) => {
    const palavras = p.n.split(" ");
    let s = 0;
    for (const t of tokens) {
      if (palavras.includes(t)) s += 3;
      else if (palavras.some((w: string) => w.startsWith(t))) s += 2;
      else if (p.n.includes(t)) s += 1;
      else if (t.length >= 4 && palavras.some((w: string) => w.startsWith(t.slice(0, -1)))) s += 1; // plural: "cocas", "trufas"
      else return 0;
    }
    return s * 100 - p.n.length;
  };
  return itens.map((p) => ({ p, s: pontos(p) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s).slice(0, max).map((r) => r.p);
}

const vitrine = (p: any) => ({ produto_id: p.id, nome: p.nome, preco: brl(p.preco), preco_centavos: p.preco, disponibilidade: p.estoque ? DISP[p.estoque] : "a loja não controla o estoque deste produto", maior18: p.maior18 });

// itens do cliente → linhas com preço da loja. Aceita produto_id ou nome (se o nome for claro).
function montarItens(x: Ctx, itens: any[], itensIn: unknown) {
  const lista = Array.isArray(itensIn) ? itensIn.slice(0, 40) : [];
  if (!lista.length) return { erro: "Informe os itens que o cliente consumiu" };
  const linhas: any[] = [], duvidas: any[] = [];
  const porId = new Map(itens.map((p) => [p.id, p]));
  for (const i of lista) {
    const q = Number(i?.quantidade ?? 1);
    if (!Number.isInteger(q) || q <= 0 || q > 99) return { erro: "Quantidade inválida" };
    let p: any = x.uuidOk(i?.produto_id) ? porId.get(i.produto_id) : null;
    if (x.uuidOk(i?.produto_id) && !p) return { erro: "Um dos produtos não está à venda nesta loja" };
    if (!p) {
      const achou = buscar(itens, i?.nome, 5);
      const exato = achou.filter((a) => a.n === norm(i?.nome));
      if (exato.length === 1 || achou.length === 1) p = exato[0] ?? achou[0];
      else { duvidas.push({ pedido: String(i?.nome ?? "").slice(0, 80), opcoes: achou.map(vitrine) }); continue; }
    }
    const ja = linhas.find((l) => l.produto_id === p.id);
    if (ja) { ja.quantidade += q; continue; }
    linhas.push({ produto_id: p.id, quantidade: q, preco_unit: p.preco, nome: p.nome, maior18: p.maior18 });
  }
  if (duvidas.length) return { duvidas };
  if (linhas.some((l) => l.quantidade > 99)) return { erro: "Quantidade inválida" };
  const total = linhas.reduce((s, l) => s + l.preco_unit * l.quantidade, 0);
  const texto = linhas.map((l) => `${l.quantidade}x ${l.nome}: ${brl(l.preco_unit * l.quantidade)}`).join("\n") + `\nTotal: ${brl(total)}`;
  return { linhas, total, texto, maior18: linhas.some((l) => l.maior18) };
}

const contatoDe = (s: unknown) => { const d = String(s ?? "").replace(/\D/g, ""); return d.length >= 8 && d.length <= 15 ? d : null; };

// link da imagem do QR (o WhatsApp manda como foto): assinado, só abre a imagem desta cobrança
async function assinatura(x: Ctx, id: string) {
  return (await x.sha256("qr:" + id + ":" + (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""))).slice(0, 32);
}
async function urlQr(x: Ctx, id: string) {
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/cartao?qr=${id}&s=${await assinatura(x, id)}`;
}
export async function qrImagem(x: Ctx, url: URL) {
  const id = url.searchParams.get("qr") ?? "";
  if (!x.uuidOk(id) || url.searchParams.get("s") !== await assinatura(x, id)) return new Response("não encontrado", { status: 404 });
  const { data: c } = await x.db.from("cobrancas_cartao").select("pix_qr_img, status").eq("id", id).maybeSingle();
  if (!c?.pix_qr_img || FINAIS.has(c.status)) return new Response("Este Pix não está mais disponível", { status: 410 });
  const bin = Uint8Array.from(atob(c.pix_qr_img), (ch) => ch.charCodeAt(0));
  return new Response(bin, { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=1800" } });
}

async function respostaPix(x: Ctx, c: any) {
  const pago = c.status === "aprovado";
  const aberto = !FINAIS.has(c.status);
  return {
    cobranca: c.id, status: c.status, pago, venda_registrada: !!c.venda_gravada, total: brl(c.valor), total_centavos: c.valor,
    ...(aberto && c.pix_qr ? { pix_copia_e_cola: c.pix_qr, qr_code_url: c.pix_qr_img ? await urlQr(x, c.id) : null, validade_minutos: 30 } : {}),
    mensagem_cliente: pago ? `Pagamento de ${brl(c.valor)} confirmado. Obrigado!` : aberto ? `Seu Pix de ${brl(c.valor)} está aguardando pagamento.` : (motivo(c.status_detail, c.status) || "Este Pix não está mais valendo") + ". Se quiser, gero outro.",
  };
}

export async function atendente(x: Ctx, req: Request, b: Record<string, any>) {
  const k = await chaveDe(x, req, b);
  if (!k) return x.erro("Chave do atendente inválida ou desligada", 401);

  if (b.acao === "atendente_lojas") {
    return x.json({ lojas: (await lojasDa(x, k)).map((l) => ({ id: l.id, nome: l.nome })) });
  }

  // consultar ou cancelar um Pix não depende da loja
  if (b.acao === "atendente_status" || b.acao === "atendente_cancelar") {
    const tk = (await x.credencial(k.empresa_id)).token;
    if (tk.length <= 20) return x.erro("O Pix ainda não está configurado nesta empresa", 503);
    const contato = contatoDe(b.contato ?? b.telefone);

    // cobrança pelo id ou, sem id, o último Pix deste contato
    const minha = async () => {
      let q = x.db.from("cobrancas_cartao").select("*").eq("empresa_id", k.empresa_id).not("atendente_chave_id", "is", null);
      if (x.uuidOk(b.cobranca)) q = q.eq("id", b.cobranca);
      else if (contato) q = q.eq("atendente_contato", contato).order("criado_em", { ascending: false }).limit(1);
      else return null;
      const { data } = await q;
      return data?.[0] ?? null;
    };

    if (b.acao === "atendente_status") {
      const c = await minha();
      if (!c) return x.erro("Pix não encontrado", 404);
      return x.json(await respostaPix(x, await x.atualizar(c, tk)));
    }

    if (b.acao === "atendente_cancelar") {
      const c0 = await minha();
      if (!c0) return x.erro("Pix não encontrado", 404);
      let c = await x.atualizar(c0, tk);
      if (!FINAIS.has(c.status) && c.mp_order_id) {
        const r = await x.cancelarNoMp(c, tk);
        if (r.ok && r.corpo?.status) c = await x.aplicarOrdem(c, r.corpo);
        if (!FINAIS.has(c.status)) c = await x.atualizar(c, tk);
      }
      return x.json(await respostaPix(x, c));
    }

    return x.erro("Ação desconhecida");
  }

  const ld = await lojaDe(x, k, b.loja ?? b.loja_id);
  if (ld.erro) return ld.erro;
  const loja = ld.l;
  const itens = await catalogo(x, k, loja);

  if (b.acao === "atendente_produtos") {
    const achou = buscar(itens, b.busca ?? b.nome ?? b.termo, Math.min(Number(b.limite) || 8, 15));
    return x.json({ loja: { id: loja.id, nome: loja.nome }, produtos: achou.map(vitrine), ...(achou.length ? {} : { aviso: "Nenhum produto com esse nome nesta loja. Peça outro nome ou a marca." }) });
  }

  if (b.acao === "atendente_cotar") {
    const m: any = montarItens(x, itens, b.itens);
    if (m.erro) return x.erro(m.erro);
    if (m.duvidas) return x.json({ loja: { id: loja.id, nome: loja.nome }, precisa_escolher: m.duvidas });
    return x.json({ loja: { id: loja.id, nome: loja.nome }, itens: m.linhas.map((l: any) => ({ produto_id: l.produto_id, nome: l.nome, quantidade: l.quantidade, preco: brl(l.preco_unit), subtotal: brl(l.preco_unit * l.quantidade) })), total: brl(m.total), total_centavos: m.total, resumo: m.texto, tem_bebida_alcoolica: m.maior18 });
  }

  if (b.acao === "atendente_pix") {
    const tk = (await x.credencial(k.empresa_id)).token;
    if (tk.length <= 20) return x.erro("O Pix ainda não está configurado nesta empresa", 503);
    const contato = contatoDe(b.contato ?? b.telefone);
    // ---------- gerar o Pix ----------
    if (!k.cobrar) return x.erro("Este atendente só consulta produtos. A cobrança por Pix está desligada no Painel.", 403);
    if (Deno.env.get("MP_PIX_DESLIGADO") === "true") return x.erro("Pix desligado no momento", 409);
    if (!contato) return x.erro("Informe o telefone (WhatsApp) do cliente em 'contato'");
    const m: any = montarItens(x, itens, b.itens);
    if (m.erro) return x.erro(m.erro);
    if (m.duvidas) return x.json({ precisa_escolher: m.duvidas }, 422);
    if (m.total <= 0) return x.erro("Valor inválido");
    if (m.maior18 && b.maior18_confirmado !== true) return x.erro("Tem bebida alcoólica: pergunte se o cliente tem 18 anos ou mais e mande maior18_confirmado = true.", 428, { maior18: true });
    const linhas = m.linhas.map((l: any, i: number) => ({ seq: i + 1, produto_id: l.produto_id, quantidade: l.quantidade, preco_unit: l.preco_unit }));
    const mesmo = (c: any) => c.local_id === loja.id && c.valor === m.total && JSON.stringify((c.itens ?? []).map((i: any) => [i.produto_id, i.quantidade])) === JSON.stringify(linhas.map((i: any) => [i.produto_id, i.quantidade]));

    // um Pix aberto por contato: o mesmo pedido devolve o mesmo Pix; pedido diferente encerra o anterior
    const { data: abertas } = await x.db.from("cobrancas_cartao").select("*").eq("atendente_chave_id", k.id).eq("atendente_contato", contato).in("status", ABERTOS);
    for (const a0 of abertas ?? []) {
      const a1 = await x.atualizar(a0, tk);
      if (!FINAIS.has(a1.status) && mesmo(a1) && a1.pix_qr) return x.json({ ...(await respostaPix(x, a1)), repetido: true });
      const a = FINAIS.has(a1.status) ? a1 : await x.encerrarAnterior(a1, tk);
      if (a.status === "aprovado") return x.json({ ...(await respostaPix(x, a)), aviso: "O Pix anterior deste cliente já foi pago." });
      if (!FINAIS.has(a.status)) return x.erro("Ainda há um Pix deste cliente em andamento. Aguarde um instante e tente de novo.", 409);
    }

    const { data: cob, error } = await x.db.from("cobrancas_cartao").insert({
      empresa_id: k.empresa_id, local_id: loja.id, dispositivo_id: null, cliente_app_id: null, atendente_chave_id: k.id, atendente_contato: contato,
      venda_id: crypto.randomUUID(), forma: "pix", valor: m.total, itens: linhas.map((l: any) => ({ ...l, custo_unit: null })), iniciada_em: x.agora(),
      maior18_em: m.maior18 ? x.agora() : null, terminal_id: null, status: "criando", contingencia: false,
    }).select("*").single();
    if (error?.code === "23505") return x.erro("Ainda há um Pix deste cliente em andamento. Aguarde um instante e tente de novo.", 409);
    if (error || !cob) return x.erro("Não foi possível registrar o Pix", 500);
    const r = await x.enviarOrdem(cob, tk);
    if (r.status === 0) {
      await x.db.from("cobrancas_cartao").update({ erro: x.msgMp(r), atualizado_em: x.agora() }).eq("id", cob.id);
      return x.erro("Sem resposta do Mercado Pago. Tente de novo.", 504);
    }
    if (!r.ok || !r.corpo?.id) {
      await x.db.from("cobrancas_cartao").update({ status: "falhou", erro: x.msgMp(r), atualizado_em: x.agora() }).eq("id", cob.id);
      return x.erro("O Mercado Pago não gerou o Pix. Tente de novo.", 502);
    }
    const pix = lerPix(r.corpo);
    const { data: c1 } = await x.db.from("cobrancas_cartao").update({ mp_order_id: String(r.corpo.id), pix_qr: pix.qr, pix_qr_img: pix.img, erro: null, atualizado_em: x.agora() }).eq("id", cob.id).select("*").single();
    const fim = await x.aplicarOrdem(c1 ?? { ...cob, mp_order_id: String(r.corpo.id), pix_qr: pix.qr, pix_qr_img: pix.img }, r.corpo);
    if (!pix.qr && !FINAIS.has(fim.status)) {
      await x.cancelarNoMp(fim, tk);
      await x.atualizar(fim, tk, true);
      return x.erro("O Mercado Pago não devolveu o código do Pix. Tente de novo.", 502);
    }
    return x.json({ ...(await respostaPix(x, { ...fim, pix_qr: pix.qr, pix_qr_img: pix.img })), loja: loja.nome, resumo: m.texto });
  }

  return x.erro("Ação desconhecida");
}
