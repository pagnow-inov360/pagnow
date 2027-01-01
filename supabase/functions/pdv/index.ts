// PDV no telefone/tablet: ativação por código de uso único e token do aparelho.
// O aparelho nunca tem chave do banco: só um token aleatório, guardado como hash.
// Preços e total são sempre calculados aqui, nunca confiados ao aparelho.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { aplicarCupom, resumoCupom } from "../_shared/desconto.ts";
import { aplicarPromocoes, promocoesDaLoja, resumoPromocoes } from "../_shared/promocoes.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
// logo da empresa (marca própria, bucket privado "marca"): link assinado de 30 dias; o caixa guarda uma cópia local
async function logoAssinado(path: string | null | undefined) {
  if (!path) return null;
  const { data, error } = await db.storage.from("marca").createSignedUrl(path, 60 * 60 * 24 * 30);
  if (error) console.error("catalogo: logo", error.message);
  return data?.signedUrl ?? null;
}
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (m: string, s = 400) => json({ erro: m }, s);

async function sha256(t: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const normCodigo = (c: unknown) => String(c ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const uuidOk = (s: unknown) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);

async function ativacao(codigo: string) {
  const { data } = await db.from("dispositivo_ativacoes").select("*").eq("codigo_hash", await sha256(codigo)).maybeSingle();
  if (!data || data.usado_em || new Date(data.expira_em) < new Date() || data.tentativas >= 10) return null;
  return data;
}

// Conta pausada (mensalidade em atraso ou teste vencido): o aparelho continua da loja, só espera a liberação.
// 423 e não 401: com 401 o caixa apaga o acesso, o PIN e as vendas guardadas, e alguém teria que ir à loja ativar de novo.
const PAUSADA = "Conta em pausa. O caixa volta sozinho quando o Painel for liberado.";
async function aparelho(req: Request) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (tok.length < 40) return null;
  const { data } = await db.from("dispositivos").select("id, empresa_id, local_id, nome, ativo, pausado_licenca, maquininha_principal, vendedor").eq("token_hash", await sha256(tok)).maybeSingle();
  return data && (data.ativo || data.pausado_licenca) ? data : null;
}

// modo quiosque do app Android (Painel › Caixas). O sal do PIN é o id do caixa, igual ao cálculo do banco.
// Lido à parte e sem derrubar o catálogo: se a coluna ainda não existir, o caixa só não recebe o quiosque.
async function quiosqueDoCaixa(d: any) {
  const { data, error } = await db.from("dispositivos").select("quiosque").eq("id", d.id).maybeSingle();
  if (error) { console.error("catalogo: quiosque", error.message); return null; }
  const q = data?.quiosque;
  if (!q || typeof q !== "object") return null;
  return { ligado: !!q.ligado, pin_hash: q.pin_hash ?? null, sal: d.id, pagina: q.pagina === "vendedor" ? "vendedor" : "caixa", atualizado: q.atualizado ?? null };
}

// atendimento por áudio da loja (Painel › Caixas): botão ligado/desligado e, se ligado, entendimento pela IA externa.
// Lido à parte e sem derrubar o catálogo: se a leitura falhar, o caixa segue como antes (áudio ligado, sem IA).
async function vozDaLoja(d: any) {
  const [{ data: l, error }, { data: e }] = await Promise.all([
    db.from("locais").select("voz_audio, voz_ia").eq("id", d.local_id).maybeSingle(),
    db.from("empresas").select("ia:inteligencia->ia").eq("id", d.empresa_id).maybeSingle(),
  ]);
  if (error) { console.error("catalogo: voz", error.message); return { ligado: true, ia: false }; }
  const ia: any = (e as any)?.ia;
  return { ligado: l?.voz_audio !== false, ia: l?.voz_audio !== false && !!l?.voz_ia && !!ia?.ativo && ["anthropic", "openai"].includes(ia?.provedor) };
}

// anúncios com canal "caixa" para a loja do aparelho, em ordem fixa (pagos primeiro, ofertas da loja depois)
async function midiaCaixa(d: any) {
  const br = new Date(Date.now() - 3 * 3600 * 1000), hoje = br.toISOString().slice(0, 10);
  const { data: camps } = await db.from("campanhas_midia").select("id, anunciante_id, anuncios, locais, hora_inicio, hora_fim, ordem, criado_em").eq("empresa_id", d.empresa_id).eq("status", "ativa").lte("inicio", hoje).gte("fim", hoje).contains("canais", ["caixa"]);
  const validas = (camps ?? []).filter((c: any) => !c.locais?.length || c.locais.includes(d.local_id));
  const ids = [...new Set(validas.flatMap((c: any) => c.anuncios ?? []))];
  if (!ids.length) return [];
  const [{ data: ads }, { data: an }] = await Promise.all([
    db.from("anuncios").select("id, anunciante_id, titulo, texto, formato, arquivo_path, link_url, cupom, duracao_s").eq("empresa_id", d.empresa_id).eq("aprovado", true).in("id", ids),
    db.from("anunciantes").select("id, nome, ativo, proprio").eq("empresa_id", d.empresa_id),
  ]);
  const anm = new Map((an ?? []).filter((a: any) => a.ativo).map((a: any) => [a.id, a]));
  const paths = (ads ?? []).map((a: any) => a.arquivo_path);
  const { data: urls } = paths.length ? await db.storage.from("midia").createSignedUrls(paths, 60 * 60 * 24) : { data: [] };
  const url = new Map((urls ?? []).filter((u: any) => u.signedUrl).map((u: any) => [u.path, u.signedUrl]));
  validas.sort((x: any, y: any) => (anm.get(x.anunciante_id)?.proprio ? 1 : 0) - (anm.get(y.anunciante_id)?.proprio ? 1 : 0) || x.ordem - y.ordem || String(x.criado_em).localeCompare(String(y.criado_em)));
  const out: any[] = [];
  for (const c of validas) for (const id of c.anuncios ?? []) {
    const a: any = (ads ?? []).find((x: any) => x.id === id), n: any = a && anm.get(a.anunciante_id);
    if (!a || !n || !url.get(a.arquivo_path)) continue;
    out.push({ id: a.id, campanha_id: c.id, titulo: a.titulo, texto: a.texto, cupom: a.cupom, link: a.link_url, video: a.formato !== "imagem", midia: url.get(a.arquivo_path), segundos: a.duracao_s || 10, anunciante: n.nome, proprio: !!n.proprio, hora_inicio: c.hora_inicio, hora_fim: c.hora_fim });
  }
  return out.slice(0, 20);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return erro("use POST", 405);
  let b: Record<string, any>;
  try { b = await req.json(); } catch { return erro("JSON inválido"); }
  const acao = b.acao;

  // 1) código de ativação -> lista de lojas da empresa
  if (acao === "lojas") {
    const a = await ativacao(normCodigo(b.codigo));
    if (!a) return erro("Código inválido ou vencido", 403);
    const { data: lojas } = await db.from("locais").select("id, nome").eq("empresa_id", a.empresa_id).eq("tipo", "loja").eq("ativo", true).order("nome");
    const { data: emp } = await db.from("empresas").select("nome_exibicao, cores").eq("id", a.empresa_id).single();
    return json({ empresa: emp, lojas });
  }

  // 2) ativar o aparelho numa loja -> token (mostrado uma vez)
  if (acao === "ativar") {
    const codigo = normCodigo(b.codigo);
    const a = await ativacao(codigo);
    if (!a) return erro("Código inválido ou vencido", 403);
    if (!uuidOk(b.local_id)) return erro("Escolha a loja");
    const { data: loja } = await db.from("locais").select("id, nome, empresa_id").eq("id", b.local_id).eq("empresa_id", a.empresa_id).eq("tipo", "loja").maybeSingle();
    if (!loja) { await db.from("dispositivo_ativacoes").update({ tentativas: a.tentativas + 1 }).eq("id", a.id); return erro("Loja inválida", 403); }
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") + "." + crypto.randomUUID();
    const nome = String(b.nome ?? "Telefone").slice(0, 40);
    const { data: disp, error } = await db.from("dispositivos").insert({ empresa_id: a.empresa_id, local_id: loja.id, nome, tipo: "telefone", vendedor: b.app === "vendedor", token_hash: await sha256(token), ativado_em: new Date().toISOString(), ultimo_sinal: new Date().toISOString() }).select("id").single();
    if (error) return erro("Não foi possível ativar", 500);
    // uso único: só marca se ainda não foi usado (evita dois aparelhos com o mesmo código)
    const { data: marcou } = await db.from("dispositivo_ativacoes").update({ usado_em: new Date().toISOString(), dispositivo_id: disp.id }).eq("id", a.id).is("usado_em", null).select("id");
    if (!marcou?.length) { await db.from("dispositivos").delete().eq("id", disp.id); return erro("Código já usado", 409); }
    return json({ token, loja: { id: loja.id, nome: loja.nome } });
  }

  const d = await aparelho(req);
  if (!d) return erro("Aparelho não autorizado. Ative de novo.", 401);
  // a venda já feita e paga antes da pausa (guardada no aparelho) ainda entra
  if (!d.ativo && acao !== "venda") return json({ erro: PAUSADA, pausada: true }, 423);

  // PDV do vendedor: o mesmo aparelho atende qualquer loja da empresa (pedido de Tom 18/12).
  // O app do vendedor se identifica; o sinal dele deixa de contar como "caixa da loja" (contingência e avisos).
  if (b.app === "vendedor" && !d.vendedor) {
    const { error } = await db.from("dispositivos").update({ vendedor: true }).eq("id", d.id);
    if (!error) d.vendedor = true; else console.error("vendedor: marcar", error.message);
  }

  // lojas em que o vendedor pode entrar: todas as lojas ativas da própria empresa
  if (acao === "lojas_vendedor") {
    if (!d.vendedor) return erro("Só o PDV do vendedor troca de loja", 403);
    const { data: lojas } = await db.from("locais").select("id, nome, teste").eq("empresa_id", d.empresa_id).eq("tipo", "loja").eq("ativo", true).order("nome");
    return json({ atual: d.local_id, lojas: lojas ?? [] });
  }

  // troca a loja do aparelho do vendedor (sem nova ativação). Venda e cobrança gravam a loja do momento.
  if (acao === "trocar_loja") {
    if (!d.vendedor) return erro("Só o PDV do vendedor troca de loja", 403);
    if (!uuidOk(b.local_id)) return erro("Escolha a loja");
    const { data: loja } = await db.from("locais").select("id, nome").eq("id", b.local_id).eq("empresa_id", d.empresa_id).eq("tipo", "loja").eq("ativo", true).maybeSingle();
    if (!loja) return erro("Loja inválida", 403);
    if (loja.id === d.local_id) return json({ loja });
    const { data: abertas } = await db.from("cobrancas_cartao").select("id").eq("dispositivo_id", d.id).in("status", ["criando", "aguardando", "na_maquininha", "verificar"]).limit(1);
    if (abertas?.length) return erro("Há uma cobrança em andamento neste aparelho. Termine ou cancele antes de trocar de loja.", 409);
    const { error } = await db.from("dispositivos").update({ local_id: loja.id, alerta_tipo: null, alerta_fora_desde: null }).eq("id", d.id).eq("empresa_id", d.empresa_id);
    if (error) return erro("Não foi possível trocar de loja", 500);
    await db.from("contingencias").update({ fim: new Date().toISOString() }).eq("dispositivo_id", d.id).is("fim", null);
    return json({ loja });
  }

  if (acao === "catalogo") {
    const [{ data: precos }, { data: emp }, { data: loja }, { data: saldos }] = await Promise.all([
      db.from("precos_local").select("preco, ativo_no_mix, produtos!inner(id, nome, ean, unidade, ativo, idade_minima, categoria_id, esconder_lista, nao_controla_estoque, produto_codigos(ean, quantidade))").eq("local_id", d.local_id).eq("ativo_no_mix", true),
      db.from("empresas").select("nome_exibicao, cores, gravacao, dias_video, logo_path, imagens_servidor, imagens_destino").eq("id", d.empresa_id).single(),
      db.from("locais").select("nome, teste, sem_estoque, caixa_sem_categorias, caixa_toque, caixa_so_pix, caixa_dica_leitor, caixa_camera_leitor, rosto_bloqueio").eq("id", d.local_id).single(),
      db.from("saldos_estoque").select("produto_id, saldo").eq("local_id", d.local_id),
    ]);
    await db.from("dispositivos").update({ ultimo_sinal: new Date().toISOString() }).eq("id", d.id);
    const ativos = (precos ?? []).filter((p: any) => p.produtos.ativo);
    // foto principal de cada produto: link assinado (bucket privado) válido por 7 dias
    const fotos = new Map<string, string>();
    const ids = ativos.map((p: any) => p.produtos.id);
    if (ids.length) {
      // consulta em lotes de 150 produtos: a lista com centenas de ids numa URL só ficava longa demais e a consulta falhava calada (sem nenhuma foto)
      const fs: any[] = [];
      for (let i = 0; i < ids.length; i += 150) {
        const { data, error } = await db.from("produto_fotos").select("produto_id, path, principal, ordem").eq("empresa_id", d.empresa_id).in("produto_id", ids.slice(i, i + 150)).order("principal", { ascending: false }).order("ordem");
        if (error) console.error("catalogo: fotos", error.message);
        fs.push(...(data ?? []));
      }
      const primeira = new Map<string, string>();
      for (const f of fs) if (!primeira.has(f.produto_id)) primeira.set(f.produto_id, f.path);
      const paths = [...primeira.values()];
      const porPath = new Map<string, string>();
      // links assinados em lotes de 100
      for (let i = 0; i < paths.length; i += 100) {
        const { data: urls, error: eUrls } = await db.storage.from("produtos").createSignedUrls(paths.slice(i, i + 100), 60 * 60 * 24 * 7);
        if (eUrls) console.error("catalogo: links das fotos", eUrls.message);
        for (const u of urls ?? []) if (u.signedUrl && u.path) porPath.set(u.path, u.signedUrl);
      }
      for (const [pid, path] of primeira) if (porPath.has(path)) fotos.set(pid, porPath.get(path)!);
    }
    // estoque da loja: só vale se a loja já lança estoque (30% dos produtos com saldo); senão vai null e o caixa mostra tudo
    const saldo = new Map<string, number>();
    for (const m of saldos ?? []) saldo.set(m.produto_id, Number(m.saldo));
    const comSaldo = ativos.filter((p: any) => (saldo.get(p.produtos.id) ?? 0) > 0).length;
    // "Só o que tem estoque" (loja nova ou pequena): vale desde o primeiro produto lançado, sem esperar os 30%
    const estrito = loja?.sem_estoque === "so_estoque";
    const controla = estrito || comSaldo >= Math.max(5, ativos.length * 0.3);
    const produtos = ativos.map((p: any) => ({
      id: p.produtos.id, nome: p.produtos.nome, preco: p.preco, unidade: p.produtos.unidade, maior18: p.produtos.idade_minima === 18, foto: fotos.get(p.produtos.id) ?? null,
      // código de caixa/pack (quantidade > 1) é só de compra: entra na nota fiscal, mas o bip dele no caixa não vende 1 unidade
      codigos: [...new Set([p.produtos.ean, ...(p.produtos.produto_codigos ?? []).filter((c: any) => !(Number(c.quantidade) > 1)).map((c: any) => c.ean)].filter(Boolean))],
      categoria: p.produtos.categoria_id ?? null,
      // "esconder da lista": fora da lista e dos cards, mas vende pelo bip e aparece quando o cliente digita na busca
      oculto: !!p.produtos.esconder_lista,
      // saldo na loja (null = loja sem controle de estoque). Sem estoque: some ou fica apagado na tela, conforme a loja; o bipe vende sempre
      // produto que não controla estoque (Painel › Produtos, ex.: pão entregue direto na loja) vai sempre null: nunca some nem fica apagado
      estoque: controla && !p.produtos.nao_controla_estoque ? (saldo.get(p.produtos.id) ?? 0) : null,
    }));
    // categorias principais da empresa (cards da tela "Escolha os produtos"); se a leitura falhar, o caixa só não mostra os cards
    const { data: cats, error: eCats } = await db.from("categorias").select("id, nome, ordem").eq("empresa_id", d.empresa_id).is("pai_id", null).order("ordem", { ascending: true, nullsFirst: false }).order("nome");
    if (eCats) console.error("catalogo: categorias", eCats.message);
    const categorias = (cats ?? []).map((c: any) => ({ id: c.id, nome: c.nome }));
    // loja com poucos itens (Painel › Caixas): sem categorias no caixa, só a lista de produtos na ordem dos mais vendidos
    const semCats = !!loja?.caixa_sem_categorias || !!loja?.caixa_toque;
    // "Mais vendidos": ranking da loja nos últimos 30 dias (dias com venda, depois compras e unidades), completado pela rede; vai o ranking inteiro porque o caixa ordena todas as listas (Todos e cada categoria) por ele; a categoria "Mais vendidos" mostra só os 12 primeiros
    const { data: mv, error: eMv } = await db.rpc("mais_vendidos_loja", { p_empresa: d.empresa_id, p_local: d.local_id, p_dias: 30, p_limite: 2000 });
    if (eMv) console.error("catalogo: mais vendidos", eMv.message);
    const mais_vendidos = (mv ?? []).map((m: any) => m.produto_id);
    // destino dos vídeos: só a Beep guarda no servidor; nas outras o vídeo sai do tablet direto para o lugar do cliente
    const gravacao = { modo: emp?.gravacao ?? "intercorrencias", dias: emp?.dias_video ?? 3, destino: emp?.imagens_servidor === true ? "servidor" : emp?.imagens_destino ?? "tablet" };
    // trava antifurto do app Android (Painel › Caixas › Quiosque): ligada, a não ser que o Painel desligue
    const { data: tv, error: eTv } = await db.from("dispositivos").select("trava").eq("id", d.id).maybeSingle();
    if (eTv) console.error("catalogo: trava", eTv.message);
    const trava = (tv as any)?.trava?.ligada !== false;
    // maquininha do caixa escolhida no Painel: "pagbank" = Moderninha Pro 2 pelo app Android (Bluetooth); as outras vão pela função cartao
    const maquininha = (d as any).maquininha_principal ?? "mercadopago";
    // promoções da loja: o caixa mostra os selos, a aba Promoções e Ofertas do Dia, e faz a mesma conta do servidor
    const promo = await promocoesDaLoja(db, d.local_id);
    return json({ promocoes: promo.promocoes, fuso: promo.fuso, trava, maquininha, empresa: { nome_exibicao: emp?.nome_exibicao, cores: emp?.cores, logo: await logoAssinado(emp?.logo_path), logo_versao: emp?.logo_path ?? null }, loja: loja?.nome, loja_teste: !!loja?.teste, sem_estoque: loja?.sem_estoque === "esconder" || estrito ? "esconder" : "apagado", controla_estoque: controla, sem_categorias: semCats, toque: !!loja?.caixa_toque, so_pix: !!loja?.caixa_so_pix, dica_leitor: !!(loja as any)?.caixa_dica_leitor && !loja?.caixa_toque, camera_leitor: !!(loja as any)?.caixa_camera_leitor && !loja?.caixa_toque, aparelho: d.nome, gravacao, produtos, categorias, mais_vendidos, midia: await midiaCaixa(d), quiosque: await quiosqueDoCaixa(d), voz: await vozDaLoja(d), rosto: !!(loja as any)?.rosto_bloqueio, atualizado: new Date().toISOString() });
  }

  // preços sempre daqui: o aparelho nunca define o valor
  async function calcular(itensIn: any[]) {
    const itens = Array.isArray(itensIn) ? itensIn.slice(0, 100) : [];
    if (!itens.length) return { erro: "Carrinho vazio" };
    const ids = itens.map((i: any) => i.produto_id).filter(uuidOk);
    const { data: precos } = await db.from("precos_local").select("produto_id, preco, produtos!inner(custo, empresa_id)").eq("local_id", d!.local_id).in("produto_id", ids);
    const mapa = new Map((precos ?? []).map((p: any) => [p.produto_id, p]));
    let total = 0;
    const linhas: any[] = [];
    for (const [k, i] of itens.entries()) {
      const p: any = mapa.get(i.produto_id);
      const q = Number(i.quantidade);
      if (!p || p.produtos.empresa_id !== d!.empresa_id) return { erro: "Produto sem preço nesta loja" };
      if (!Number.isInteger(q) || q <= 0 || q > 99) return { erro: "Quantidade inválida" };
      total += p.preco * q;
      linhas.push({ seq: k + 1, produto_id: i.produto_id, quantidade: q, preco_unit: p.preco, custo_unit: p.produtos.custo });
    }
    // promoções da loja (Painel › Promoções): desconto por linha, antes do cupom
    const pr = await aplicarPromocoes(db, d!.local_id, linhas);
    return { total: total - pr.desconto, linhas: pr.linhas, desconto: pr.desconto, promocoes: resumoPromocoes(pr.aplicadas) };
  }

  // total oficial antes de cobrar no cartão
  if (acao === "total") {
    const c: any = await calcular(b.itens);
    if (c.erro) return erro(c.erro);
    const cp = await aplicarCupom(db, d.empresa_id, d.local_id, b.cupom, c.linhas, "caixa:" + d.id);
    if (cp && "erro" in cp) return erro(cp.erro);
    return json({ total: cp ? cp.total : c.total, cupom: cp ? resumoCupom(cp) : null, desconto_promocoes: c.desconto, promocoes: c.promocoes });
  }

  // cupom de desconto: confere o código e devolve o desconto deste carrinho (nada é gravado aqui)
  if (acao === "cupom") {
    const c: any = await calcular(b.itens);
    if (c.erro) return erro(c.erro);
    const cp = await aplicarCupom(db, d.empresa_id, d.local_id, b.cupom, c.linhas, "caixa:" + d.id);
    if (!cp) return erro("Digite o código do cupom");
    if ("erro" in cp) return erro(cp.erro);
    return json({ ok: true, cupom: resumoCupom(cp) });
  }

  // compra que o cupom deixa em R$ 0,00: grava sem pagamento e sem nota (tudo conferido de novo no banco)
  if (acao === "venda_cupom") {
    if (!uuidOk(b.id)) return erro("id da venda inválido");
    const c: any = await calcular(b.itens);
    if (c.erro) return erro(c.erro);
    const { data: loc } = await db.from("locais").select("teste").eq("id", d.local_id).maybeSingle();
    const { data: r, error } = await db.rpc("gravar_venda_cupom", {
      p_venda: b.id, p_empresa: d.empresa_id, p_local: d.local_id, p_dispositivo: d.id, p_cliente_app: null, p_codigo: String(b.cupom ?? ""),
      p_linhas: c.linhas, p_iniciada: typeof b.iniciada_em === "string" ? b.iniciada_em : null, p_teste: !!loc?.teste, p_contingencia: false, p_quem: "caixa:" + d.id,
    });
    if (error || !r) return erro("Não foi possível registrar a compra agora. Tente de novo.", 500);
    if (r.erro) return json({ erro: r.erro, total: r.total ?? null }, 409);
    return json({ ok: true, venda: b.id, total: 0, desconto: r.desconto ?? null, repetida: !!r.repetida });
  }

  if (acao === "venda") {
    if (!uuidOk(b.id)) return erro("id da venda inválido");
    const forma = ["pix", "credito", "debito"].includes(b.forma) ? b.forma : null;
    if (!forma) return erro("Forma de pagamento inválida");
    const simulado = b.simulado !== false;
    // Venda paga de verdade entra só pela função "cartao" (Mercado Pago confirma cartão e Pix no servidor).
    // Aqui sobram dois caminhos, ambos sem prova de pagamento:
    //  - simulado: só em loja marcada como teste (locais.teste); grava como venda de teste.
    //  - maquininha PagBank (Moderninha Pro 2 por Bluetooth; o tablet informa o NSU): só no caixa em que o dono
    //    escolheu PagBank no Painel (ou com PDV_PERMITIR_PAGBANK=true). A venda fica marcada para conferir no extrato do PagBank.
    // As mensagens contêm "inválid" para o caixa não mostrar compra finalizada nem guardar na fila.
    const { data: loc } = await db.from("locais").select("teste").eq("id", d.local_id).maybeSingle();
    if (simulado && !loc?.teste) return erro("Pagamento simulado inválido nesta loja. Use o cartão na maquininha ou o Pix.", 403);
    const pagbank = (d as any).maquininha_principal === "pagbank" || Deno.env.get("PDV_PERMITIR_PAGBANK") === "true";
    if (!simulado && !pagbank) return erro("Pagamento inválido: este caixa não está configurado para a Moderninha do PagBank. Escolha a maquininha no Painel › Caixas.", 403);
    const cartao = !simulado ? (b.cartao ?? {}) : null;
    if (!simulado) {
      if (forma === "pix") return erro("Pix real ainda não está ligado neste aparelho", 403);
      const temId = [cartao.nsu, cartao.transacao, cartao.autorizacao].some((x: any) => typeof x === "string" && x.trim().length > 0);
      if (!temId) return erro("Pagamento sem comprovante da maquininha");
    }
    const { data: ja } = await db.from("vendas").select("id, total, status").eq("id", b.id).maybeSingle();
    if (ja) return json({ ok: true, venda: ja.id, total: ja.total, repetida: true });
    const c: any = await calcular(b.itens);
    if (c.erro) return erro(c.erro);
    // cupom: só na venda simulada (loja de teste); a venda paga de verdade leva o cupom pela função "cartao"
    const cp = simulado ? await aplicarCupom(db, d.empresa_id, d.local_id, b.cupom, c.linhas, "caixa:" + d.id) : null;
    if (cp && "erro" in cp) return erro("Cupom inválido: " + cp.erro);
    if (cp && cp.total <= 0) return erro("Cupom inválido: a compra ficou sem valor, use Finalizar com cupom");
    if (cp) c.linhas = cp.linhas;
    const total = cp ? cp.total : c.total;
    const pago = !simulado ? Number(cartao.valor) : total;
    // o cartão já foi cobrado: grava mesmo se o valor divergir, mas marca para conferência
    const divergente = !simulado && pago !== total;
    const linhas = c.linhas.map((l: any) => ({ venda_id: b.id, empresa_id: d.empresa_id, seq: l.seq, produto_id: l.produto_id, quantidade: l.quantidade, preco_unit: l.preco_unit, custo_unit: l.custo_unit, desconto: l.desconto ?? 0, promocao_id: l.promocao_id ?? null }));
    const descTotal = linhas.reduce((s: number, l: any) => s + (l.desconto || 0), 0);
    const agora = new Date().toISOString();
    const limpo = (x: any, n = 40) => (typeof x === "string" ? x.trim().slice(0, n) : null) || null;
    const { error: e1 } = await db.from("vendas").insert({ id: b.id, empresa_id: d.empresa_id, local_id: d.local_id, dispositivo_id: d.id, iniciada_em: b.iniciada_em ?? agora, finalizada_em: agora, status: "paga", total, desconto: descTotal, origem: "telefone", teste: simulado, observacao: simulado ? null : [divergente ? `Valor cobrado na maquininha (${pago}) diferente do total (${total})` : null, "PagBank: conferir no extrato"].filter(Boolean).join(" · ") });
    if (e1) return erro("Não foi possível gravar a venda", 500);
    await db.from("venda_itens").insert(linhas);
    await db.from("pagamentos").insert({
      venda_id: b.id, empresa_id: d.empresa_id, forma, valor: simulado ? total : (Number.isInteger(pago) ? pago : total), status: "aprovado",
      nsu: simulado ? "SIMULADO" : (limpo(cartao.nsu) ?? limpo(cartao.transacao)),
      autorizacao: simulado ? null : (limpo(cartao.autorizacao) ?? limpo(cartao.transacao)),
      bandeira: simulado ? null : limpo(cartao.bandeira, 30),
    });
    await db.from("estoque_mov").insert(linhas.map((l: any) => ({ empresa_id: d.empresa_id, local_id: d.local_id, produto_id: l.produto_id, tipo: "venda", quantidade: -l.quantidade, custo_unit: l.custo_unit, referencia: b.id, usuario_id: null })));
    if (cp) {
      await db.from("cupom_usos").insert({ empresa_id: d.empresa_id, cupom_id: cp.cupom_id, venda_id: b.id, cliente_id: null, valor: cp.desconto });
      await db.from("venda_descontos").insert({ empresa_id: d.empresa_id, venda_id: b.id, cupom_id: cp.cupom_id, valor: cp.desconto });
    }
    await db.rpc("promocoes_registrar", { p_venda: b.id, p_empresa: d.empresa_id, p_linhas: c.linhas });
    return json({ ok: true, venda: b.id, total, divergente });
  }

  // vídeo da câmera frontal: o aparelho pede um link de envio de uso único e manda o arquivo direto ao Storage
  if (acao === "video_inicio") {
    const motivos = ["paga", "cancelada", "abandonada", "recusada", "alarme"];
    if (!motivos.includes(b.motivo)) return erro("Motivo inválido");
    // respeita a escolha do cliente: gravar tudo, só intercorrências ou nada
    const { data: cfg } = await db.from("empresas").select("gravacao, dias_video, imagens_servidor, imagens_destino").eq("id", d.empresa_id).single();
    const modo = cfg?.gravacao ?? "intercorrencias";
    // alarme antifurto (tablet retirado): grava sempre que a trava está ligada e guarda 30 dias
    const alarme = b.motivo === "alarme";
    const dias = alarme ? 30 : cfg?.dias_video ?? 3;
    // compra paga com produto 18+ é guardada também em "só intercorrências" (prova da confirmação de idade)
    if (!alarme && (modo === "desligado" || (modo === "intercorrencias" && b.motivo === "paga" && b.maior18 !== true))) return json({ ignorado: true, modo });
    const tipo = String(b.tipo ?? "").startsWith("video/mp4") ? "mp4" : "webm";
    const inicio = new Date(b.inicio ?? Date.now()), fim = new Date(b.fim ?? Date.now());
    if (isNaN(+inicio) || isNaN(+fim) || +fim - +inicio > 30 * 60 * 1000) return erro("Horário inválido");
    // pedaço do alarme guardado no tablet sem internet: só vale até 7 dias depois
    if (alarme && Date.now() - +inicio > 7 * 86400000) return json({ ignorado: true });
    // limpeza: vídeos vencidos (prazo do cliente) saem do Storage e da tabela
    const { data: velhos } = await db.from("videos_seguranca").select("id, path, destino").eq("empresa_id", d.empresa_id).lt("expira_em", new Date().toISOString()).limit(100);
    if (velhos?.length) {
      const nossos = velhos.filter((v: any) => v.destino === "servidor").map((v: any) => v.path);
      if (nossos.length) await db.storage.from("seguranca").remove(nossos);
      await db.from("videos_seguranca").delete().in("id", velhos.map((v: any) => v.id));
    }
    // imagem de cliente PagNow não fica no nosso servidor: o tablet guarda e entrega no lugar escolhido (imagens-caixa.js)
    if (cfg?.imagens_servidor !== true) return json({ ignorado: true, guardar: true, destino: cfg?.imagens_destino ?? "tablet" });
    const dia = inicio.toISOString().slice(0, 10);
    const path = `${d.empresa_id}/${d.local_id}/${dia}/${inicio.toISOString().replace(/[:.]/g, "-")}_${b.motivo}_${crypto.randomUUID().slice(0, 8)}.${tipo}`;
    const { data: up, error } = await db.storage.from("seguranca").createSignedUploadUrl(path);
    if (error || !up) return erro("Não foi possível preparar o envio", 500);
    const { data: v, error: e2 } = await db.from("videos_seguranca").insert({ empresa_id: d.empresa_id, local_id: d.local_id, dispositivo_id: d.id, venda_id: uuidOk(b.venda_id) ? b.venda_id : null, path, motivo: b.motivo, inicio: inicio.toISOString(), fim: fim.toISOString(), expira_em: new Date(Date.now() + dias * 86400000).toISOString() }).select("id").single();
    if (e2) return erro("Não foi possível registrar o vídeo", 500);
    return json({ id: v.id, url: up.signedUrl });
  }

  if (acao === "video_fim") {
    if (!uuidOk(b.id)) return erro("id inválido");
    await db.from("videos_seguranca").update({ enviado: true, bytes: Number(b.bytes) || null }).eq("id", b.id).eq("dispositivo_id", d.id);
    return json({ ok: true });
  }

  // ---------- imagens fora do nosso servidor (Painel › Configurações › Câmera) ----------
  // quantos vídeos o tablet tem para entregar: o Painel do cliente usa para saber quando se conectar
  if (acao === "imagens_pend") {
    await db.from("dispositivos").update({ imagens_pend: Math.min(9999, Math.max(0, Math.trunc(Number(b.n)) || 0)) }).eq("id", d.id);
    return json({ ok: true });
  }
  // recado da conexão direta com o computador do cliente (imagens_ligar no banco); a imagem não passa por aqui
  if (acao === "imagens_oferta") {
    const { data: o } = await db.from("imagens_ponte").select("id, oferta").eq("dispositivo_id", d.id).is("resposta", null).gt("criado_em", new Date(Date.now() - 2 * 60000).toISOString()).order("criado_em", { ascending: false }).limit(1).maybeSingle();
    return json(o ?? {});
  }
  if (acao === "imagens_resposta") {
    if (!uuidOk(b.id) || typeof b.resposta !== "string" || b.resposta.length >= 20000) return erro("Resposta inválida");
    await db.from("imagens_ponte").update({ resposta: b.resposta }).eq("id", b.id).eq("dispositivo_id", d.id).is("resposta", null);
    return json({ ok: true });
  }
  // o vídeo já está no lugar do cliente: fica aqui só o registro para o Painel achar o arquivo
  if (acao === "video_entregue") {
    if (!uuidOk(b.id) || !["paga", "cancelada", "abandonada", "recusada", "alarme"].includes(b.motivo) || !["pasta", "hd", "drive"].includes(b.destino)) return erro("Registro inválido");
    const nome = String(b.nome ?? "").slice(0, 300), inicio = new Date(b.inicio), fim = new Date(b.fim);
    if (!nome || nome.includes("..") || isNaN(+inicio) || isNaN(+fim)) return erro("Registro inválido");
    const drive = b.destino === "drive" && /^[\w-]{10,100}$/.test(String(b.drive_id ?? "")) ? String(b.drive_id) : null;
    const { error } = await db.from("videos_seguranca").insert({ id: b.id, empresa_id: d.empresa_id, local_id: d.local_id, dispositivo_id: d.id, venda_id: uuidOk(b.venda_id) ? b.venda_id : null, path: `${b.destino}:${d.empresa_id}/${nome}`, destino: b.destino, drive_id: drive, motivo: b.motivo, inicio: inicio.toISOString(), fim: fim.toISOString(), bytes: Number(b.bytes) || null, enviado: true, expira_em: new Date(Date.now() + 365 * 86400000).toISOString() });
    if (error && error.code !== "23505") return erro("Não foi possível registrar o vídeo", 500);
    return json({ ok: true });
  }

  // exibições dos anúncios na tela de descanso do caixa
  if (acao === "midia_evento") {
    const evs = (Array.isArray(b.eventos) ? b.eventos.slice(0, 200) : []).filter((e: any) => uuidOk(e.anuncio_id) && uuidOk(e.campanha_id) && ["exibicao", "clique"].includes(e.tipo));
    if (!evs.length) return json({ ok: true });
    const { data: camps } = await db.from("campanhas_midia").select("id").eq("empresa_id", d.empresa_id).in("id", [...new Set(evs.map((e: any) => e.campanha_id))]);
    const ok = new Set((camps ?? []).map((c: any) => c.id));
    const linhas = evs.filter((e: any) => ok.has(e.campanha_id)).map((e: any) => ({ empresa_id: d.empresa_id, campanha_id: e.campanha_id, anuncio_id: e.anuncio_id, dispositivo_id: d.id, local_id: d.local_id, segundos: Math.min(60, Math.max(1, Number(e.segundos) || 8)), canal: "caixa", tipo: e.tipo, exibido_em: typeof e.em === "string" && !isNaN(Date.parse(e.em)) ? e.em : new Date().toISOString() }));
    if (linhas.length) await db.from("midia_exibicoes").insert(linhas);
    return json({ ok: true });
  }

  // trava antifurto do app Android: avisa o dono e o gerente no celular na hora
  // fase: alarme (tablet retirado, religou sem PIN ou teste), desligando (desligaram sem o PIN), desarmado (PIN)
  if (acao === "alarme") {
    const fase = String(b.fase ?? "");
    if (!["alarme", "desligando", "desarmado"].includes(fase)) return erro("Fase inválida");
    const motivo = ["movimento", "religou", "teste", "desligou"].includes(String(b.motivo)) ? String(b.motivo) : (fase === "desligando" ? "desligou" : "movimento");
    const em = typeof b.em === "string" && !isNaN(Date.parse(b.em)) && Math.abs(Date.now() - Date.parse(b.em)) < 7 * 86400000 ? new Date(b.em).toISOString() : new Date().toISOString();
    const { data: dv } = await db.from("dispositivos").select("trava").eq("id", d.id).maybeSingle();
    const tv = ((dv as any)?.trava ?? {}) as Record<string, any>;
    if (tv.ligada === false && motivo !== "teste") return json({ ignorado: true });
    // o mesmo aviso no máximo 1 vez a cada 2 minutos por caixa
    const chave = `${fase}:${motivo}`;
    const ult = tv.avisos?.[chave];
    if (ult && Date.now() - Date.parse(ult) < 2 * 60000) return json({ ok: true, repetido: true });
    await db.from("dispositivos").update({ trava: { ...tv, avisos: { ...(tv.avisos ?? {}), [chave]: new Date().toISOString() } } }).eq("id", d.id);
    const { error } = await db.rpc("avisos_caixa2", { p_disp: d.id, p_evento: "alarme", p_desde: em, p_tipo: chave, p_reaberto: b.atrasado === true });
    if (error) console.error("alarme: aviso", error.message);
    return json({ ok: true });
  }

  // ---------- bloqueio facial (Painel › Prevenção › Bloqueio facial) ----------
  // A lista vai só para caixa de loja com a opção ligada e fica na memória do tablet (não entra no catálogo guardado).
  // O tablet compara ali mesmo; o rosto de quem não está na lista nunca chega aqui.
  if (acao === "rosto_lista") {
    const { data: loja } = await db.from("locais").select("rosto_bloqueio").eq("id", d.local_id).maybeSingle();
    if (!loja?.rosto_bloqueio) return json({ ligado: false, lista: [] });
    // limpeza (LGPD): bloqueio vencido sai com fotos e vídeo; foto de ocorrência com mais de 90 dias some
    const hoje = new Date().toISOString().slice(0, 10);
    const { data: venc } = await db.from("rosto_bloqueados").select("id, nome, valor_devido, fotos, video_path").eq("empresa_id", d.empresa_id).lt("valido_ate", hoje).limit(50);
    if (venc?.length) {
      await db.storage.from("seguranca").remove(venc.flatMap((v: any) => [...(v.fotos ?? []), v.video_path]).filter(Boolean));
      await db.from("rosto_liberacoes").insert(venc.map((v: any) => ({ empresa_id: d.empresa_id, nome: v.nome, motivo: "vencido", valor_devido: v.valor_devido, liberado_por: null })));
      await db.from("rosto_bloqueados").delete().in("id", venc.map((v: any) => v.id));
    }
    const { data: velhas } = await db.from("rosto_ocorrencias").select("id, foto_path").eq("empresa_id", d.empresa_id).not("foto_path", "is", null).lt("ocorrido_em", new Date(Date.now() - 90 * 86400000).toISOString()).limit(100);
    if (velhas?.length) { await db.storage.from("seguranca").remove(velhas.map((v: any) => v.foto_path)); await db.from("rosto_ocorrencias").update({ foto_path: null }).in("id", velhas.map((v: any) => v.id)); }
    const { data: bl, error } = await db.from("rosto_bloqueados").select("id, nome, descritores, aprendidos, lojas").eq("empresa_id", d.empresa_id).eq("ativo", true).gte("valido_ate", hoje);
    if (error) return erro("Não foi possível ler a lista", 500);
    const lista = (bl ?? []).filter((x: any) => !x.lojas?.length || x.lojas.includes(d.local_id)).map((x: any) => ({ id: x.id, d: [...(x.descritores ?? []), ...(Array.isArray(x.aprendidos) ? x.aprendidos.map((a: any) => a?.d).filter((v: any) => Array.isArray(v) && v.length === 128) : [])] }));
    // limiar: até 0,48 bloqueia com 2 leituras em 10 s; abaixo de "forte" (0,40), num rosto firme, na 1ª leitura (ver index.html).
    // Medido em 15/12: a mesma pessoa fica entre 0,37 e 0,445 de câmeras diferentes; outra pessoa no teste, 0,74 (o padrão da biblioteca para "mesma pessoa" é 0,6).
    return json({ ligado: true, limiar: 0.48, forte: 0.40, lista });
  }

  // o caixa reconheceu alguém da lista e bloqueou a compra: registra, devolve link para a foto do momento e avisa dono e gerente
  if (acao === "rosto_alerta") {
    if (!uuidOk(b.bloqueado_id)) return erro("Cadastro inválido");
    const { data: p } = await db.from("rosto_bloqueados").select("id, nome").eq("id", b.bloqueado_id).eq("empresa_id", d.empresa_id).maybeSingle();
    if (!p) return erro("Cadastro não encontrado", 404);
    const em = typeof b.em === "string" && !isNaN(Date.parse(b.em)) && Math.abs(Date.now() - Date.parse(b.em)) < 86400000 ? new Date(b.em).toISOString() : new Date().toISOString();
    // a mesma pessoa no mesmo caixa: um registro a cada 3 minutos
    const { data: rec } = await db.from("rosto_ocorrencias").select("id").eq("dispositivo_id", d.id).eq("bloqueado_id", p.id).gt("ocorrido_em", new Date(Date.parse(em) - 3 * 60000).toISOString()).limit(1);
    if (rec?.length) return json({ ok: true, repetido: true });
    const id = crypto.randomUUID();
    // a foto do momento só é guardada no nosso servidor quando a empresa é a Beep
    const { data: cfgImg } = await db.from("empresas").select("imagens_servidor").eq("id", d.empresa_id).maybeSingle();
    const path = cfgImg?.imagens_servidor === true ? `${d.empresa_id}/rosto/oc/${em.slice(0, 10)}/${id}.jpg` : null;
    const dist = Number(b.distancia);
    const { error } = await db.from("rosto_ocorrencias").insert({ id, empresa_id: d.empresa_id, local_id: d.local_id, dispositivo_id: d.id, bloqueado_id: p.id, nome: p.nome, distancia: Number.isFinite(dist) ? Math.round(dist * 1000) / 1000 : null, foto_path: path, ocorrido_em: em });
    if (error) return erro("Não foi possível registrar", 500);
    const { data: up } = path ? await db.storage.from("seguranca").createSignedUploadUrl(path) : { data: null };
    const { error: eAv } = await db.rpc("avisos_caixa2", { p_disp: d.id, p_evento: "rosto", p_desde: em, p_tipo: p.nome, p_reaberto: false });
    if (eAv) console.error("rosto: aviso", eAv.message);
    // o caixa só bloqueia com leitura confirmada: guarda este rosto da câmera da loja no cadastro ("aprendidos", até 10,
    // ligados à ocorrência). Assim a luz e o ângulo do caixa passam a valer. "Foi engano" no Painel tira a leitura.
    const nd = Array.isArray(b.d) && b.d.length === 128 && b.d.every((x: unknown) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) < 2) ? b.d.map((x: number) => Math.round(x * 10000) / 10000) : null;
    if (nd && Number.isFinite(dist) && dist < 0.48) {
      const { data: cad } = await db.from("rosto_bloqueados").select("aprendidos").eq("id", p.id).maybeSingle();
      const ap = Array.isArray(cad?.aprendidos) ? cad.aprendidos : [];
      const novo = [...ap, { oc: id, d: nd, em }].slice(-10);
      const { error: eD } = await db.from("rosto_bloqueados").update({ aprendidos: novo, atualizado_em: new Date().toISOString() }).eq("id", p.id);
      if (eD) console.error("rosto: aprender", eD.message);
    }
    return json({ ok: true, id, url: up?.signedUrl ?? null });
  }

  if (acao === "evento") {
    const tipos = ["venda_cancelada", "pagamento_negado", "carrinho_abandonado", "item_removido", "rosto_escondido"];
    if (!tipos.includes(b.tipo)) return erro("Tipo inválido");
    await db.from("eventos_seguranca").insert({ empresa_id: d.empresa_id, local_id: d.local_id, dispositivo_id: d.id, tipo: b.tipo, venda_id: uuidOk(b.venda_id) ? b.venda_id : null, ocorrido_em: new Date().toISOString(), itens: Array.isArray(b.itens) ? b.itens.slice(0, 50) : [] });
    return json({ ok: true });
  }

  return erro("Ação desconhecida");
});
