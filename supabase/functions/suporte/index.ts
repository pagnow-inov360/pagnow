// Suporte automatizado do PagNow: Caio e Téo (INOV Chat) consultam o sistema do cliente que está no WhatsApp.
// Etapa 1: só consultas (nível 0) e abrir chamado para a equipe PagNow. Nada aqui altera dados do cliente.
//
// Como o robô chama: POST .../functions/v1/suporte, cabeçalho "x-pagnow-chave: pns_..." (ou "chave" no corpo),
// corpo JSON com "acao" e "telefone" (o WhatsApp de quem está conversando, vindo do INOV Chat).
// Regras:
// - A chave é da equipe PagNow (Painel › Configurações › Suporte, só para a equipe). Desligada, corta na hora.
// - O telefone precisa estar cadastrado pelo dono da empresa em Configurações › Suporte. Só a empresa
//   desse número aparece; número desconhecido só consegue abrir chamado.
// - Toda chamada fica registrada em suporte_registros (a empresa vê no Painel).
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info, x-pagnow-chave", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const uuidOk = (s: unknown) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const brl = (c: number) => "R$ " + (Number(c || 0) / 100).toFixed(2).replace(".", ",");
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const hora = (t: string | null) => t ? new Date(t).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : null;
const ONLINE_S = 90; // mesmo prazo da contingência: 90 s sem sinal = caixa fora do ar

async function sha256(t: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// DDD + últimos 8 dígitos (igual à função suporte_tel_chave do banco): casa com ou sem 55 e com ou sem o 9
function telChave(p: unknown) {
  let d = String(p ?? "").replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  return d.length >= 10 ? d.slice(0, 2) + d.slice(-8) : null;
}
const mascara = (p: string) => p.length > 4 ? p.slice(0, 4) + "•••" + p.slice(-2) : p;

async function chaveDe(req: Request, b: Record<string, any>) {
  const bruto = (req.headers.get("x-pagnow-chave") ?? (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")).trim();
  const ok = (t: string) => /^pns_[0-9a-f]{48}$/.test(t);
  const tok = ok(bruto) ? bruto : typeof b.chave === "string" && ok(b.chave.trim()) ? b.chave.trim() : "";
  if (!tok) return null;
  const { data: k } = await db.from("suporte_chaves").select("id, nome, nivel_max, ativo, ultimo_uso_em").eq("token_hash", await sha256(tok)).maybeSingle();
  if (!k || !k.ativo) return null;
  if (!k.ultimo_uso_em || Date.now() - Date.parse(k.ultimo_uso_em) > 300_000) await db.from("suporte_chaves").update({ ultimo_uso_em: new Date().toISOString() }).eq("id", k.id);
  return k;
}

// quem está falando: contatos ativos com esse número (pode ser de mais de uma empresa)
async function contatosDe(tel: string) {
  const { data } = await db.from("suporte_contatos").select("id, nome, papel, empresa_id, empresas(nome_exibicao, razao_social)").eq("tel_chave", tel).eq("ativo", true);
  return (data ?? []).map((c: any) => ({ ...c, empresa_nome: c.empresas?.nome_exibicao || c.empresas?.razao_social || "Empresa" }));
}

async function registrar(k: any, empresa: string | null, telefone: string, acao: string, entrada: unknown, resultado: unknown, ok = true, extra: Record<string, unknown> = {}) {
  const r = typeof resultado === "object" && resultado ? JSON.stringify(resultado) : String(resultado ?? "");
  await db.from("suporte_registros").insert({
    empresa_id: empresa, chave_id: k.id, atendente: k.nome, telefone: mascara(telefone), acao, nivel: 0,
    entrada, resultado: r.length > 4000 ? { resumo: r.slice(0, 4000) } : resultado, ok, ...extra,
  });
}

async function lojasDa(emp: string) {
  const { data } = await db.from("locais").select("id, nome, tipo, ativo, teste, contingencia_auto, caixa_so_pix, caixa_toque").eq("empresa_id", emp).eq("ativo", true).order("nome");
  return (data ?? []) as any[];
}
async function lojaDe(emp: string, valor: unknown) {
  const lojas = (await lojasDa(emp)).filter((l) => l.tipo === "loja");
  if (!valor) return { lojas };
  if (uuidOk(valor)) return { lojas: lojas.filter((l) => l.id === valor) };
  const q = norm(valor);
  const exato = lojas.filter((l) => norm(l.nome) === q);
  return { lojas: exato.length ? exato : lojas.filter((l) => q.split(" ").every((t) => norm(l.nome).includes(t))) };
}

// ---------- ações (todas só leem) ----------
async function acLojas(emp: string) {
  const lojas = await lojasDa(emp);
  const ids = lojas.map((l) => l.id);
  const [{ data: disp }, { data: cont }] = await Promise.all([
    db.from("dispositivos").select("id, nome, local_id, tipo, ultimo_sinal, alerta_fora_desde, maquininha_principal, mp_terminal_id, stone_serial").eq("empresa_id", emp).eq("ativo", true),
    ids.length ? db.from("contingencias").select("local_id, inicio").in("local_id", ids).is("fim", null) : Promise.resolve({ data: [] }),
  ]);
  const agora = Date.now();
  return {
    lojas: lojas.map((l) => ({
      loja_id: l.id, nome: l.nome, tipo: l.tipo === "cd" ? "centro de distribuição" : "loja", loja_de_teste: !!l.teste,
      aceita_venda_sem_sistema: !!l.contingencia_auto, caixa_so_pix: !!l.caixa_so_pix,
      em_contingencia_desde: hora((cont ?? []).find((c: any) => c.local_id === l.id)?.inicio ?? null),
      caixas: (disp ?? []).filter((d: any) => d.local_id === l.id).map((d: any) => {
        const seg = d.ultimo_sinal ? Math.round((agora - Date.parse(d.ultimo_sinal)) / 1000) : null;
        return {
          nome: d.nome, aparelho: d.tipo === "vendedor" ? "PDV do vendedor" : "caixa de autoatendimento",
          no_ar: seg !== null && seg <= ONLINE_S, ultimo_sinal: hora(d.ultimo_sinal), sem_sinal_ha_minutos: seg !== null && seg > ONLINE_S ? Math.round(seg / 60) : 0,
          maquininha: d.maquininha_principal || "mercadopago", maquininha_ligada: !!(d.mp_terminal_id || d.stone_serial),
        };
      }),
    })),
  };
}

async function acVendas(emp: string, b: any) {
  const { lojas } = await lojaDe(emp, b.loja);
  if (b.loja && !lojas.length) return { erro: "Loja não encontrada", precisa_loja: true, lojas: (await lojasDa(emp)).filter((l) => l.tipo === "loja").map((l) => l.nome) };
  const lim = Math.min(Math.max(Number(b.limite) || 10, 1), 30);
  let q = db.from("vendas").select("id, local_id, finalizada_em, iniciada_em, status, total, desconto, origem, teste, venda_itens(quantidade, preco_unit, produtos(nome)), pagamentos(forma, valor, status), nfce(status, numero, ultimo_erro)")
    .eq("empresa_id", emp).order("iniciada_em", { ascending: false }).limit(lim);
  if (b.loja) q = q.in("local_id", lojas.map((l) => l.id));
  if (b.status && ["paga", "cancelada", "nao_finalizada", "aberta"].includes(b.status)) q = q.eq("status", b.status);
  if (Number(b.valor_centavos) > 0) q = q.eq("total", Math.round(Number(b.valor_centavos)));
  const { data } = await q;
  const nomes = new Map((await lojasDa(emp)).map((l) => [l.id, l.nome]));
  return {
    vendas: (data ?? []).map((v: any) => ({
      venda_id: v.id, loja: nomes.get(v.local_id), quando: hora(v.finalizada_em || v.iniciada_em), situacao: v.status, total: brl(v.total), desconto: v.desconto ? brl(v.desconto) : null,
      origem: v.origem, teste: !!v.teste,
      itens: (v.venda_itens ?? []).map((i: any) => `${Number(i.quantidade)}x ${i.produtos?.nome ?? "produto"} ${brl(i.preco_unit)}`),
      pagamento: (v.pagamentos ?? []).map((p: any) => `${p.forma} ${brl(p.valor)} ${p.status}`).join(", ") || null,
      nota_fiscal: Array.isArray(v.nfce) ? (v.nfce[0] ? `${v.nfce[0].status}${v.nfce[0].ultimo_erro && v.nfce[0].status !== "autorizada" ? ": " + v.nfce[0].ultimo_erro : ""}` : null) : v.nfce ? `${v.nfce.status}` : null,
    })),
  };
}

async function acProduto(emp: string, b: any) {
  const termo = String(b.busca ?? "").trim();
  if (termo.length < 2) return { erro: "Diga o nome ou o código de barras do produto" };
  const so = termo.replace(/\D/g, "");
  let prods: any[] = [];
  if (/^\d{8,14}$/.test(termo)) {
    const [{ data: a }, { data: c }] = await Promise.all([
      db.from("produtos").select("id").eq("empresa_id", emp).eq("ean", so),
      db.from("produto_codigos").select("produto_id").eq("ean", so),
    ]);
    const ids = [...new Set([...(a ?? []).map((x: any) => x.id), ...(c ?? []).map((x: any) => x.produto_id)])];
    if (ids.length) prods = (await db.from("produtos").select("*").eq("empresa_id", emp).in("id", ids)).data ?? [];
  } else {
    const palavras = norm(termo).split(" ").filter((w) => w.length >= 2).slice(0, 4);
    let q = db.from("produtos").select("*").eq("empresa_id", emp).limit(40);
    for (const w of palavras) q = q.ilike("nome", `%${w}%`);
    prods = (await q).data ?? [];
    if (!prods.length && palavras.length) prods = (await db.from("produtos").select("*").eq("empresa_id", emp).ilike("nome", `%${palavras[0]}%`).limit(20)).data ?? [];
  }
  prods = prods.sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.length - b.nome.length).slice(0, 8);
  if (!prods.length) return { produtos: [], aviso: "Nenhum produto com esse nome ou código nesta empresa" };
  const ids = prods.map((p) => p.id);
  const lojas = await lojasDa(emp);
  const [{ data: precos }, { data: saldos }, { data: cats }] = await Promise.all([
    db.from("precos_local").select("produto_id, local_id, preco, ativo_no_mix").in("produto_id", ids),
    db.from("saldos_estoque").select("produto_id, local_id, saldo").in("produto_id", ids),
    db.from("categorias").select("id, nome").eq("empresa_id", emp),
  ]);
  const nomeLoja = new Map(lojas.map((l) => [l.id, l.nome]));
  const nomeCat = new Map((cats ?? []).map((c: any) => [c.id, c.nome]));
  return {
    produtos: prods.map((p) => ({
      produto_id: p.id, nome: p.nome, codigo_barras: p.ean, ativo: p.ativo, escondido_da_lista: !!p.esconder_lista,
      categoria: nomeCat.get(p.categoria_id) ?? null, tem_foto: !!p.foto_path, custo: p.custo ? brl(p.custo) : null,
      ncm: p.ncm, cfop: p.cfop_saida, maior18: (p.idade_minima ?? 0) >= 18, nao_controla_estoque: !!p.nao_controla_estoque, sem_nota_fiscal: !!p.sem_nfce,
      por_loja: lojas.map((l) => {
        const pr = (precos ?? []).find((x: any) => x.produto_id === p.id && x.local_id === l.id);
        const s = (saldos ?? []).find((x: any) => x.produto_id === p.id && x.local_id === l.id);
        if (!pr && !s) return null;
        return { loja: nomeLoja.get(l.id), preco: pr ? brl(pr.preco) : "sem preço", a_venda: !!(pr && pr.ativo_no_mix && p.ativo), saldo: s ? Number(s.saldo) : 0 };
      }).filter(Boolean),
    })),
  };
}

async function acNotas(emp: string, b: any) {
  const dias = Math.min(Math.max(Number(b.dias) || 7, 1), 30);
  const desde = new Date(Date.now() - dias * 864e5).toISOString();
  const { data } = await db.from("nfce").select("venda_id, numero, serie, status, cstat, ultimo_erro, tentativas, criado_em, ambiente").eq("empresa_id", emp).gte("criado_em", desde).order("criado_em", { ascending: false }).limit(500);
  const todas = data ?? [];
  const conta: Record<string, number> = {};
  for (const n of todas) conta[n.status] = (conta[n.status] ?? 0) + 1;
  const problemas = todas.filter((n: any) => n.status === "rejeitada" || n.status === "contingencia" || (n.status === "fila" && Date.now() - Date.parse(n.criado_em) > 15 * 60_000));
  return {
    periodo_dias: dias, totais_por_situacao: conta,
    com_problema: problemas.slice(0, 15).map((n: any) => ({ venda_id: n.venda_id, numero: n.numero, serie: n.serie, situacao: n.status, codigo_sefaz: n.cstat, motivo: n.ultimo_erro, tentativas: n.tentativas, quando: hora(n.criado_em) })),
  };
}

async function acPagamentos(emp: string, b: any) {
  const horas = Math.min(Math.max(Number(b.horas) || 24, 1), 72);
  let q = db.from("cobrancas_cartao").select("id, local_id, forma, valor, status, status_detail, erro, venda_gravada, criado_em, estornado_em, bandeira, provedor, atendente_chave_id, cliente_app_id")
    .eq("empresa_id", emp).gte("criado_em", new Date(Date.now() - horas * 3600_000).toISOString()).order("criado_em", { ascending: false }).limit(20);
  if (Number(b.valor_centavos) > 0) q = q.eq("valor", Math.round(Number(b.valor_centavos)));
  const { data } = await q;
  const nomes = new Map((await lojasDa(emp)).map((l) => [l.id, l.nome]));
  return {
    cobrancas: (data ?? []).map((c: any) => ({
      quando: hora(c.criado_em), loja: nomes.get(c.local_id), forma: c.forma, valor: brl(c.valor), situacao: c.status, detalhe: c.status_detail, erro: c.erro,
      venda_registrada: !!c.venda_gravada, estornada: !!c.estornado_em, maquininha: c.provedor, onde: c.cliente_app_id ? "app do cliente" : c.atendente_chave_id ? "atendente WhatsApp" : "caixa",
    })),
    leia: "aprovado + venda_registrada = pagou e a venda entrou. aprovado sem venda_registrada = pagou e a venda ainda não entrou (abra chamado tipo dinheiro). Outras situações = não foi pago.",
  };
}

const TIPOS = ["erro_sistema", "dinheiro", "loja_parada", "pessoa", "comercial", "outro"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Use POST" }, 405);
  let b: Record<string, any> = {};
  try { b = await req.json(); } catch { return json({ erro: "Corpo JSON inválido" }, 400); }
  const k = await chaveDe(req, b);
  if (!k) return json({ erro: "Chave do suporte inválida ou desligada" }, 401);
  const acao = String(b.acao ?? "").replace(/^suporte_/, "");
  const telefone = String(b.telefone ?? b.contato ?? "").replace(/\D/g, "");
  const tel = telChave(telefone);
  if (!tel) return json({ erro: "Falta o telefone do WhatsApp de quem está conversando (campo telefone)" }, 400);
  const entrada = Object.fromEntries(Object.entries(b).filter(([c]) => !["chave", "telefone", "contato"].includes(c)));

  // limite: 40 chamadas por minuto por número
  const { count } = await db.from("suporte_registros").select("id", { count: "exact", head: true }).eq("chave_id", k.id).eq("telefone", mascara(telefone)).gte("criado_em", new Date(Date.now() - 60_000).toISOString());
  if ((count ?? 0) >= 40) return json({ erro: "Muitas consultas seguidas. Aguarde um minuto." }, 429);

  const contatos = await contatosDe(tel);

  // chamado para a equipe PagNow: vale até para número desconhecido
  if (acao === "chamado") {
    const tipo = TIPOS.includes(b.tipo) ? b.tipo : "outro";
    const resumo = String(b.resumo ?? "").trim().slice(0, 500);
    if (resumo.length < 5) return json({ erro: "Escreva o resumo do problema em resumo" }, 400);
    const emp = contatos.length === 1 ? contatos[0].empresa_id : contatos.find((c) => c.empresa_id === b.empresa_id)?.empresa_id ?? null;
    const det = { resumo, empresa_nome: contatos.find((x) => x.empresa_id === emp)?.empresa_nome ?? null, detalhes: String(b.detalhes ?? "").slice(0, 2000), nome: String(b.nome ?? contatos[0]?.nome ?? "").slice(0, 60), telefone_completo: telefone, empresa_informada: String(b.empresa ?? "").slice(0, 80) };
    await registrar(k, emp, telefone, "chamado", det, { aberto: true }, true, { chamado: true, tipo_chamado: tipo });
    return json({ ok: true, chamado_aberto: true, tipo, mensagem: "Chamado registrado para a equipe PagNow." });
  }

  if (!contatos.length) {
    await registrar(k, null, telefone, acao || "?", entrada, { conhecido: false }, false);
    return json({ conhecido: false, erro: "Este WhatsApp não está cadastrado no suporte de nenhuma empresa. Só dá para tirar dúvidas gerais ou abrir chamado. Para liberar, o dono cadastra o número no Painel › Configurações › Suporte." }, 403);
  }
  let c = contatos[0];
  if (contatos.length > 1) {
    const escolhida = contatos.find((x) => x.empresa_id === b.empresa_id || (b.empresa && norm(x.empresa_nome) === norm(b.empresa)));
    if (!escolhida && acao !== "quem") return json({ precisa_empresa: true, empresas: contatos.map((x) => ({ empresa_id: x.empresa_id, nome: x.empresa_nome })), erro: "Este número atende mais de uma empresa: pergunte qual e mande empresa_id" }, 422);
    if (escolhida) c = escolhida;
  }

  let r: any;
  try {
    switch (acao) {
      case "quem": r = { conhecido: true, nome: c.nome, papel: c.papel, empresas: contatos.map((x) => ({ empresa_id: x.empresa_id, nome: x.empresa_nome, papel: x.papel })), atendente: k.nome, pode: "consultar (etapa 1)" }; break;
      case "lojas": r = await acLojas(c.empresa_id); break;
      case "vendas": r = await acVendas(c.empresa_id, b); break;
      case "produto": r = await acProduto(c.empresa_id, b); break;
      case "notas": r = await acNotas(c.empresa_id, b); break;
      case "pagamentos": r = await acPagamentos(c.empresa_id, b); break;
      default: return json({ erro: "Ação desconhecida", acoes: ["quem", "lojas", "vendas", "produto", "notas", "pagamentos", "chamado"] }, 400);
    }
  } catch (e) {
    await registrar(k, c.empresa_id, telefone, acao, entrada, { erro: String((e as Error).message ?? e) }, false);
    return json({ erro: "Não consegui consultar agora. Tente de novo em instantes; se repetir, abra chamado tipo erro_sistema." }, 500);
  }
  await registrar(k, c.empresa_id, telefone, acao, entrada, r?.erro ? r : { ok: true }, !r?.erro);
  return json({ empresa: c.empresa_nome, ...r }, r?.erro ? 422 : 200);
});
