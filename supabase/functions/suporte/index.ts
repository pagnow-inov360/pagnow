// Suporte automatizado do PagNow: Caio e Téo (INOV Chat) consultam o sistema do cliente que está no WhatsApp.
// Etapa 1: consultas (nível 0) e chamado para a equipe PagNow.
// Etapas 2 e 3 (19/12): planejar → cliente responde "SIM <código>" no WhatsApp → executar → desfazer (planos.ts).
//
// Como o robô chama: POST .../functions/v1/suporte, cabeçalho "x-pagnow-chave: pns_..." (ou "chave" no corpo),
// corpo JSON com "acao" e "telefone" (o WhatsApp de quem está conversando, vindo do INOV Chat).
// Regras:
// - A chave é da equipe PagNow (Painel › Configurações › Suporte, só para a equipe). Desligada, corta na hora.
// - O telefone precisa estar cadastrado pelo dono da empresa em Configurações › Suporte. Só a empresa
//   desse número aparece. Número desconhecido abre chamado e, com o CNPJ do contrato, vê só as lojas e o
//   estado dos caixas (cnpj.ts). Vendas, dinheiro, notas e estoque continuam só para contato cadastrado.
// - Toda chamada fica registrada em suporte_registros (a empresa vê no Painel).
// Ocorrências da Bia (09/12): a Bia (atendente do cliente final, chave pna_ da empresa) registra com
// acao "ocorrencia" o problema que o cliente viu na loja (caixa, maquininha). Fica um chamado
// "ocorrencia_loja" com o diagnóstico da loja na hora. Caio e Téo (chave pns_) pegam com "ocorrencias",
// consultam a empresa da ocorrência mandando ocorrencia_id (sem telefone de dono) e fecham com
// "resolver_ocorrencia" (escrevem a resolução) ou "pedir_ajuda" (vai para Tom).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { cnpjDe, cnpjValido, lojasPeloCnpj } from "./cnpj.ts";
import { avisarEquipe, type Pedido } from "./aviso.ts";
import { fotoProduto } from "./foto.ts";
import { acharLojas } from "./lojas.ts";
import { PASSOS_ACEITOS, cancelar, desfazer, executar, planejar, planos } from "./planos.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info, x-pagnow-chave", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const uuidOk = (s: unknown) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const brl = (c: number) => "R$ " + (Number(c || 0) / 100).toFixed(2).replace(".", ",");
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const hora = (t: string | null) => t ? new Date(t).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : null;
const ONLINE_S = 90; // mesmo prazo da contingência: 90 s sem sinal = caixa fora do ar
const ANTIGO_MS = 3 * 864e5; // sem sinal há 3 dias e com aparelho mais novo do mesmo tipo na loja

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

// cliente achado pelo CNPJ (número ainda não cadastrado)
async function empresaDoCnpj(cnpj: string) {
  if (!cnpjValido(cnpj)) return null;
  const f = cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  const { data } = await db.from("empresas").select("id, nome_exibicao, razao_social").in("cnpj", [cnpj, f]).limit(2);
  return data?.length === 1 ? { id: data[0].id as string, nome: (data[0].nome_exibicao || data[0].razao_social || "Empresa") as string } : null;
}
// Um chamado por conversa: abre no primeiro contato e tudo é anotado nele (24 h, até a equipe resolver).
// "atendimento" = Caio ou Téo cuidando; vira erro_sistema, dinheiro etc. quando precisa da equipe.
// número curto para o cliente, tirado do id (a mesma conta está em pagnow/suporte.js)
const numeroDe = (id: string) => String(parseInt(id.slice(0, 8), 16) % 1_000_000).padStart(6, "0");
async function chamadoAberto(telefone: string) {
  const { data } = await db.from("suporte_registros").select("id, tipo_chamado, entrada, criado_em, empresa_id").eq("acao", "chamado").eq("chamado", true).is("resolvido_em", null)
    .eq("entrada->>telefone_completo", telefone).gte("criado_em", new Date(Date.now() - 864e5).toISOString()).order("criado_em", { ascending: false }).limit(1).maybeSingle();
  return data as any;
}
async function chamadoDaConversa(k: any, telefone: string, emp: { id: string; nome: string } | null, nome = "") {
  const c = await chamadoAberto(telefone);
  if (c) {
    if (emp && !c.empresa_id) {
      c.empresa_id = emp.id; c.entrada = { ...c.entrada, empresa_nome: emp.nome };
      await db.from("suporte_registros").update({ empresa_id: emp.id, entrada: c.entrada }).eq("id", c.id);
    }
    return { ...c, novo: false };
  }
  const { data, error } = await db.from("suporte_registros").insert({
    empresa_id: emp?.id ?? null, chave_id: k.id, atendente: k.nome, telefone: mascara(telefone), acao: "chamado", nivel: 0, ok: true, chamado: true, tipo_chamado: "atendimento",
    entrada: { resumo: "Atendimento em andamento", nome: nome.slice(0, 60), telefone_completo: telefone, empresa_nome: emp?.nome ?? null, andamento: [] }, resultado: { aberto: true },
  }).select("id, tipo_chamado, entrada, criado_em, empresa_id").single();
  if (error) { console.error("chamado da conversa", error.message); return null; }
  return { ...(data as any), novo: true };
}
const verChamado = (c: any) => c ? { numero: numeroDe(c.id), aberto_em: hora(c.criado_em), acabou_de_abrir: !!c.novo, anotado: (c.entrada?.andamento ?? []).slice(-5).map((a: any) => a.texto) } : null;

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
  return { lojas: acharLojas(lojas, valor) };
}
// Vai em toda consulta: o atendente nunca conclui que uma loja não existe só porque ela não teve venda no resultado (26/12, Tríade).
async function comLojas(emp: string, r: any) {
  if (!r || r.lojas) return r;
  const nomes = (await lojasDa(emp)).filter((l) => l.tipo === "loja" && !l.teste).map((l) => l.nome);
  return { ...r, todas_as_lojas_da_empresa: nomes, sobre_as_lojas: "Esta é a lista completa. Loja que não aparece no resultado só não teve movimento nele: consulte de novo mandando loja." };
}

// Maquininhas do caixa (19/12): ConnectTEF (Moderninha Smart) é a padrão; Point e Stone podem ser principal ou reserva.
// Mesma regra da função cartao: a principal só vale se estiver ligada; senão a cobrança vai para a primeira ligada.
const NOME_MAQ: Record<string, string> = { connecttef: "Moderninha Smart (ConnectTEF)", mercadopago: "Mercado Pago Point", stone: "Stone" };
function maquininhasDo(d: any) {
  const ligadas: Record<string, string | null> = {
    connecttef: d.connecttef_smartpos ? String(d.connecttef_smartpos) : null,
    mercadopago: d.mp_terminal_id ? String(d.mp_terminal_id) : null,
    stone: d.stone_serial ? String(d.stone_serial) : null,
  };
  const escolhida: string | null = d.maquininha_principal || null;
  const ordem = ["mercadopago", "stone", "connecttef"];
  const usada = escolhida && ligadas[escolhida] ? escolhida : ordem.find((k) => ligadas[k]) ?? null;
  return {
    maquininha: usada ? NOME_MAQ[usada] : "nenhuma ligada (só Pix)",
    maquininha_serie: usada ? ligadas[usada] : null,
    maquininha_escolhida_no_painel: escolhida ? NOME_MAQ[escolhida] ?? escolhida : "nenhuma",
    maquininha_ligada: !!usada,
    maquininha_reserva: ordem.filter((k) => k !== usada && ligadas[k]).map((k) => `${NOME_MAQ[k]} ${ligadas[k]}`),
    ...(escolhida && usada && usada !== escolhida ? { aviso_maquininha: `A escolhida no Painel (${NOME_MAQ[escolhida] ?? escolhida}) não está ligada a este caixa; as cobranças de cartão vão para a reserva.` } : {}),
  };
}

// Teste grátis: em que etapa da trilha a pessoa parou. A regra é a do banco (teste_trilha), a mesma do painel da equipe.
async function testeDe(emp: string) {
  const { data: t, error } = await db.rpc("teste_trilha", { p_empresa: emp });
  if (error) { console.error("teste_trilha", error.message); return null; }
  if (!t || !["teste", "vencida"].includes(t.licenca)) return null; // já assinou ou não veio do teste
  const etapas = (t.etapas ?? []) as any[];
  return {
    ambiente: t.modo === "simulado" ? "demonstração (produtos e vendas de exemplo)" : "loja de verdade",
    situacao: t.licenca === "vencida" ? "teste terminou" : "teste em andamento", termina_em: hora(t.teste_ate),
    ja_fez: etapas.filter((e) => e.feita).map((e) => e.nome),
    parou_em: t.atual ? t.atual.falta : null, oferecer_ajuda_para: t.atual ? t.atual.ajuda : null,
    ultima_atividade: t.ultima?.em ? `${t.ultima.oque} (${hora(t.ultima.em)})` : null, dias_sem_mexer: t.dias ?? null,
  };
}

// avisa a equipe sem fazer o atendente esperar
const NOME_TIPO: Record<string, string> = { erro_sistema: "Erro do sistema", dinheiro: "Dinheiro", loja_parada: "Loja parada", pessoa: "Pediu uma pessoa", acesso: "Recuperar acesso ao Painel", comercial: "Comercial", outro: "Precisa de você" };
function avisar(p: Pedido) {
  const t = avisarEquipe(db, p);
  (globalThis as any).EdgeRuntime?.waitUntil?.(t);
}

// ---------- ações (todas só leem) ----------
async function acLojas(emp: string) {
  const lojas = await lojasDa(emp);
  const ids = lojas.map((l) => l.id);
  const [{ data: disp }, { data: cont }] = await Promise.all([
    db.from("dispositivos").select("id, nome, local_id, tipo, ativo, pausado_licenca, ultimo_sinal, alerta_fora_desde, maquininha_principal, mp_terminal_id, stone_serial, connecttef_smartpos").eq("empresa_id", emp).or("ativo.eq.true,pausado_licenca.eq.true"),
    ids.length ? db.from("contingencias").select("local_id, inicio").in("local_id", ids).is("fim", null) : Promise.resolve({ data: [] }),
  ]);
  const { data: e } = await db.from("empresas").select("licenca, teste_ate").eq("id", emp).maybeSingle();
  const agora = Date.now();
  const lic = e?.licenca ?? "ativa";
  const assinatura = lic === "ativa" ? { situacao: "ativa" }
    : lic === "teste" && e?.teste_ate && Date.parse(e.teste_ate) > agora ? { situacao: "teste grátis", teste_ate: hora(e.teste_ate) }
    : { situacao: lic === "bloqueada" ? "bloqueada" : "vencida", teste_ate: hora(e?.teste_ate ?? null),
        leia: "Assinatura vencida ou bloqueada: caixas e app do cliente ficam pausados até a equipe ativar. Não é problema de internet: abra chamado tipo comercial." };
  // Caixa trocado ou reinstalado continua cadastrado: só vale o aparelho em uso, senão o atendente trata o antigo como "fora do ar" (26/12).
  const doLocal = (l: any) => (disp ?? []).filter((d: any) => d.local_id === l.id);
  const sinal = (d: any) => (d.ultimo_sinal ? Date.parse(d.ultimo_sinal) : 0);
  const antigo = (d: any) => agora - sinal(d) > ANTIGO_MS && doLocal({ id: d.local_id }).some((o: any) => o.tipo === d.tipo && sinal(o) > sinal(d));
  const soLojas = lojas.filter((l) => l.tipo === "loja" && !l.teste);
  return {
    assinatura,
    resumo: `${soLojas.length} ${soLojas.length === 1 ? "loja" : "lojas"}${lojas.some((l) => l.tipo === "cd") ? " e o centro de distribuição (não é loja)" : ""}`,
    total_de_lojas: soLojas.length, nomes_das_lojas: soLojas.map((l) => l.nome),
    lojas: lojas.map((l) => ({
      loja_id: l.id, nome: l.nome, tipo: l.tipo === "cd" ? "centro de distribuição" : "loja", loja_de_teste: !!l.teste,
      aceita_venda_sem_sistema: !!l.contingencia_auto, caixa_so_pix: !!l.caixa_so_pix,
      em_contingencia_desde: hora((cont ?? []).find((c: any) => c.local_id === l.id)?.inicio ?? null),
      caixas: doLocal(l).filter((d: any) => !antigo(d)).map((d: any) => {
        const seg = d.ultimo_sinal ? Math.round((agora - Date.parse(d.ultimo_sinal)) / 1000) : null;
        return {
          nome: d.nome, aparelho: d.tipo === "vendedor" ? "PDV do vendedor" : "caixa de autoatendimento",
          no_ar: seg !== null && seg <= ONLINE_S, ultimo_sinal: hora(d.ultimo_sinal), sem_sinal_ha_minutos: seg !== null && seg > ONLINE_S ? Math.round(seg / 60) : 0,
          pausado_pela_assinatura: !d.ativo && !!d.pausado_licenca,
          ...maquininhasDo(d),
        };
      }),
    })),
  };
}

// Meia-noite de hoje no fuso da empresa, em ISO (sem fixar fuso).
function inicioDoDia(fuso: string, agora = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: fuso, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(agora).map((x) => [x.type, x.value]));
  const desvio = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(agora.getTime() / 1000) * 1000;
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day) - desvio).toISOString();
}

// Total do dia por loja: sem isto o atendente soma só as 10 últimas vendas da lista e erra o faturamento.
async function totaisDeHoje(emp: string, lojas: any[]) {
  if (!lojas.length) return null;
  const { data: f } = await db.rpc("fuso_de", { p_empresa: emp, p_local: lojas.length === 1 ? lojas[0].id : null });
  const fuso = typeof f === "string" && f ? f : "America/Sao_Paulo";
  const desde = inicioDoDia(fuso);
  const { data, error } = await db.from("vendas").select("local_id, total").eq("empresa_id", emp).in("local_id", lojas.map((l) => l.id)).eq("status", "paga").eq("teste", false).gte("finalizada_em", desde).limit(5000);
  if (error) { console.error("totaisDeHoje", error.message); return null; }
  const por = lojas.map((l) => { const v = (data ?? []).filter((x: any) => x.local_id === l.id); return { loja: l.nome, vendas: v.length, total: brl(v.reduce((a: number, x: any) => a + x.total, 0)) }; });
  return { vendas_pagas: (data ?? []).length, total: brl((data ?? []).reduce((a: number, x: any) => a + x.total, 0)), por_loja: por };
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
    hoje: await totaisDeHoje(emp, b.loja ? lojas : (await lojasDa(emp)).filter((l) => l.tipo === "loja" && !l.teste)),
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
    db.from("precos_local").select("produto_id, local_id, preco, ativo_no_mix, estoque_min, estoque_max").in("produto_id", ids),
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
        return { loja: nomeLoja.get(l.id), preco: pr ? brl(pr.preco) : "sem preço", a_venda: !!(pr && pr.ativo_no_mix && p.ativo), saldo: s ? Number(s.saldo) : 0, minimo: pr?.estoque_min == null ? "não definido" : Number(pr.estoque_min), maximo: pr?.estoque_max == null ? "não definido" : Number(pr.estoque_max) };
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
  const { lojas } = await lojaDe(emp, b.loja);
  if (b.loja && !lojas.length) return { erro: "Loja não encontrada", precisa_loja: true, lojas: (await lojasDa(emp)).filter((l) => l.tipo === "loja").map((l) => l.nome) };
  const horas = Math.min(Math.max(Number(b.horas) || 24, 1), 72);
  let q = db.from("cobrancas_cartao").select("id, local_id, forma, valor, status, status_detail, erro, venda_gravada, criado_em, estornado_em, bandeira, provedor, atendente_chave_id, cliente_app_id", { count: "exact" })
    .eq("empresa_id", emp).gte("criado_em", new Date(Date.now() - horas * 3600_000).toISOString()).order("criado_em", { ascending: false }).limit(60);
  if (b.loja) q = q.in("local_id", lojas.map((l) => l.id));
  if (Number(b.valor_centavos) > 0) q = q.eq("valor", Math.round(Number(b.valor_centavos)));
  const { data, count } = await q;
  const total = count ?? (data ?? []).length;
  const nomes = new Map((await lojasDa(emp)).map((l) => [l.id, l.nome]));
  return {
    periodo_horas: horas, total_no_periodo: total, mostrando: (data ?? []).length,
    ...(total > (data ?? []).length ? { incompleto: "Há mais cobranças do que as mostradas. Não diga que conferiu todas: consulte de novo com a loja, o valor ou menos horas." } : {}),
    cobrancas: (data ?? []).map((c: any) => ({
      quando: hora(c.criado_em), loja: nomes.get(c.local_id), forma: c.forma, valor: brl(c.valor), situacao: c.status, detalhe: c.status_detail, erro: c.erro,
      venda_registrada: !!c.venda_gravada, estornada: !!c.estornado_em, maquininha: c.provedor, onde: c.cliente_app_id ? "app do cliente" : c.atendente_chave_id ? "atendente WhatsApp" : "caixa",
    })),
    leia: "aprovado + venda_registrada = pagou e a venda entrou. aprovado sem venda_registrada = pagou e a venda ainda não entrou (abra chamado tipo dinheiro). Outras situações = não foi pago.",
  };
}

// ---------- ocorrências da Bia ----------
async function biaChaveDe(req: Request, b: Record<string, any>) {
  const bruto = (req.headers.get("x-pagnow-chave") ?? (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")).trim();
  const ok = (t: string) => /^pna_[0-9a-f]{48}$/.test(t);
  const tok = ok(bruto) ? bruto : typeof b.chave === "string" && ok(b.chave.trim()) ? b.chave.trim() : "";
  if (!tok) return null;
  const { data: k } = await db.from("atendente_chaves").select("id, empresa_id, nome, lojas, ativo").eq("token_hash", await sha256(tok)).maybeSingle();
  return k && k.ativo ? k : null;
}

async function biaOcorrencia(k: any, b: any) {
  const problema = String(b.problema ?? b.resumo ?? "").trim().slice(0, 600);
  if (problema.length < 5) return json({ erro: "Escreva em problema o que o cliente contou (ex.: maquininha não liga no caixa da entrada)" }, 400);
  const telCli = String(b.telefone ?? b.contato ?? "").replace(/\D/g, "");
  const quem = telCli ? mascara(telCli) : "cliente";
  const { count } = await db.from("suporte_registros").select("id", { count: "exact", head: true }).eq("empresa_id", k.empresa_id).eq("acao", "ocorrencia").gte("criado_em", new Date(Date.now() - 60_000).toISOString());
  if ((count ?? 0) >= 10) return json({ erro: "Muitos avisos seguidos. Aguarde um minuto." }, 429);
  let { lojas } = await lojaDe(k.empresa_id, b.loja);
  if (Array.isArray(k.lojas) && k.lojas.length) lojas = lojas.filter((l: any) => k.lojas.includes(l.id));
  const loja = lojas.length === 1 ? lojas[0] : null;
  const { data: emp } = await db.from("empresas").select("nome_exibicao, razao_social").eq("id", k.empresa_id).maybeSingle();
  const empresa_nome = emp?.nome_exibicao || emp?.razao_social || "Empresa";
  const diag = loja ? (await acLojas(k.empresa_id)).lojas.find((l: any) => l.loja_id === loja.id) ?? null : null;
  const aviso = { quando: hora(new Date().toISOString()), problema, cliente: String(b.cliente_nome ?? "").slice(0, 60) || null, telefone: quem };
  // mesma loja com ocorrência aberta nas últimas 2 h: junta o aviso nela (vários clientes avisando o mesmo caixa)
  if (loja) {
    const { data: aberta } = await db.from("suporte_registros").select("id, entrada").eq("empresa_id", k.empresa_id).eq("tipo_chamado", "ocorrencia_loja").is("resolvido_em", null)
      .gte("criado_em", new Date(Date.now() - 2 * 3600_000).toISOString()).filter("entrada->>loja_id", "eq", loja.id).order("criado_em", { ascending: false }).limit(1).maybeSingle();
    if (aberta) {
      const e = aberta.entrada ?? {};
      const avisos = [...(e.avisos ?? []), aviso].slice(-20);
      await db.from("suporte_registros").update({ entrada: { ...e, avisos } }).eq("id", aberta.id);
      return json({ ok: true, ocorrencia_id: aberta.id, ja_avisado: true, avisos: avisos.length, mensagem_para_cliente: "O suporte já está cuidando desse problema e vai resolver o mais rápido possível." });
    }
  }
  const entrada = { resumo: problema, loja: loja?.nome ?? (String(b.loja ?? "").slice(0, 80) || null), loja_id: loja?.id ?? null, empresa_nome, origem: "Bia", avisos: [aviso] };
  const { data: novo, error } = await db.from("suporte_registros").insert({
    empresa_id: k.empresa_id, chave_id: null, atendente: "Bia" + (k.nome ? ` (${k.nome})` : ""), telefone: quem, acao: "ocorrencia", nivel: 0,
    entrada, resultado: { status: "aberta", diagnostico: diag }, ok: true, chamado: true, tipo_chamado: "ocorrencia_loja",
  }).select("id").single();
  if (error) return json({ erro: "Não consegui registrar agora. Tente de novo em instantes." }, 500);
  return json({
    ok: true, ocorrencia_id: novo.id, loja: entrada.loja,
    mensagem_para_cliente: "Já avisei o suporte e eles vão resolver o mais rápido possível.",
    texto_para_suporte: `Ocorrência ${novo.id} · ${empresa_nome}${entrada.loja ? " · " + entrada.loja : ""}: ${problema}`,
  });
}

async function ocorrenciaDe(id: unknown) {
  if (!uuidOk(id)) return null;
  const { data } = await db.from("suporte_registros").select("id, empresa_id, entrada, resultado, resolvido_em, criado_em").eq("id", id).eq("tipo_chamado", "ocorrencia_loja").maybeSingle();
  return data;
}

async function acOcorrencias(empresa: string | null) {
  let q = db.from("suporte_registros").select("id, empresa_id, entrada, resultado, criado_em").eq("tipo_chamado", "ocorrencia_loja").is("resolvido_em", null)
    .gte("criado_em", new Date(Date.now() - 7 * 864e5).toISOString()).order("criado_em", { ascending: true }).limit(20);
  if (empresa) q = q.eq("empresa_id", empresa);
  const { data } = await q;
  return {
    abertas: (data ?? []).map((o: any) => ({
      ocorrencia_id: o.id, empresa: o.entrada?.empresa_nome, loja: o.entrada?.loja, problema: o.entrada?.resumo, aberta_em: hora(o.criado_em),
      avisos_de_clientes: (o.entrada?.avisos ?? []).length, situacao: o.resultado?.status === "pediu_ajuda" ? "esperando Tom" : "aberta",
      diagnostico_na_hora: o.resultado?.diagnostico ?? null,
    })),
    leia: "Para cada uma: consulte lojas (mandando ocorrencia_id) para ver se continua, faça o que der, e feche com resolver_ocorrencia (escreva a resolução) ou pedir_ajuda.",
  };
}

const TIPOS = ["erro_sistema", "dinheiro", "loja_parada", "pessoa", "acesso", "comercial", "outro"];
const SEM_TELEFONE = ["ocorrencias", "resolver_ocorrencia", "pedir_ajuda"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Use POST" }, 405);
  let b: Record<string, any> = {};
  try { b = await req.json(); } catch { return json({ erro: "Corpo JSON inválido" }, 400); }
  const acao = String(b.acao ?? "").replace(/^(suporte|pagnow)_/, "");
  const k = await chaveDe(req, b);
  if (!k) {
    // Bia (chave pna_ da empresa) só registra ocorrência
    const bia = await biaChaveDe(req, b);
    if (bia && ["ocorrencia", "avisar_suporte"].includes(acao)) return await biaOcorrencia(bia, b);
    if (bia) return json({ erro: "A chave da atendente só pode usar a ação ocorrencia" }, 403);
    return json({ erro: "Chave do suporte inválida ou desligada" }, 401);
  }
  const telefone = String(b.telefone ?? b.contato ?? "").replace(/\D/g, "");
  const tel = telChave(telefone);
  const oc = b.ocorrencia_id ? await ocorrenciaDe(b.ocorrencia_id) : null;
  if (b.ocorrencia_id && !oc) return json({ erro: "Ocorrência não encontrada" }, 404);
  const interno = !tel && (SEM_TELEFONE.includes(acao) || !!oc); // atendimento de ocorrência da Bia, sem dono na conversa
  if (!tel && !interno) return json({ erro: "Falta o telefone do WhatsApp de quem está conversando (campo telefone). Para ocorrência da Bia, mande ocorrencia_id." }, 400);
  const quemTel = interno ? "interno" : telefone;
  const entrada = Object.fromEntries(Object.entries(b).filter(([c]) => !["chave", "telefone", "contato", "foto_b64"].includes(c)));

  // limite: 40 chamadas por minuto por número
  const { count } = await db.from("suporte_registros").select("id", { count: "exact", head: true }).eq("chave_id", k.id).eq("telefone", mascara(quemTel)).gte("criado_em", new Date(Date.now() - 60_000).toISOString());
  if ((count ?? 0) >= 40) return json({ erro: "Muitas consultas seguidas. Aguarde um minuto." }, 429);

  const contatos = interno ? [] : await contatosDe(tel!);

  // ---------- ocorrências da Bia: listar, fechar, pedir ajuda ----------
  if (acao === "ocorrencias") {
    if (!interno && !contatos.length) return json({ conhecido: false, erro: "Este WhatsApp não está cadastrado no suporte de nenhuma empresa." }, 403);
    const emp = interno ? null : (contatos.find((x) => x.empresa_id === b.empresa_id) ?? contatos[0]).empresa_id;
    const r = await acOcorrencias(emp);
    await registrar(k, emp, quemTel, acao, entrada, { abertas: r.abertas.length });
    return json(r);
  }
  if (acao === "resolver_ocorrencia" || acao === "pedir_ajuda") {
    if (!oc) return json({ erro: "Mande ocorrencia_id (veja em ocorrencias)" }, 400);
    if (!interno && !contatos.some((x) => x.empresa_id === oc.empresa_id)) return json({ erro: "Essa ocorrência não é da empresa deste contato" }, 403);
    if (oc.resolvido_em) return json({ ok: true, ja_resolvida: true, resolucao: oc.resultado?.resolucao ?? null });
    const texto = String(acao === "resolver_ocorrencia" ? b.resolucao ?? "" : b.motivo ?? b.resolucao ?? "").trim().slice(0, 1500);
    if (texto.length < 10) return json({ erro: acao === "resolver_ocorrencia" ? "Escreva em resolucao o que foi verificado e feito" : "Escreva em motivo o que já foi verificado e por que precisa de ajuda" }, 400);
    const agora = new Date().toISOString();
    const res = acao === "resolver_ocorrencia"
      ? { ...(oc.resultado ?? {}), status: "resolvida", resolucao: texto, resolvido_por: k.nome, resolvido_em: hora(agora) }
      : { ...(oc.resultado ?? {}), status: "pediu_ajuda", pedido_de_ajuda: texto, pedido_por: k.nome, pedido_em: hora(agora) };
    await db.from("suporte_registros").update({ resultado: res, ...(acao === "resolver_ocorrencia" ? { resolvido_em: agora } : {}) }).eq("id", oc.id);
    await registrar(k, oc.empresa_id, quemTel, acao, entrada, { ocorrencia_id: oc.id });
    if (acao === "pedir_ajuda") avisar({ tipo: "Ocorrência na loja", empresa: oc.entrada?.empresa_nome ?? "Empresa", resumo: [oc.entrada?.loja, oc.entrada?.resumo].filter(Boolean).join(": "), detalhes: texto, atendente: k.nome });
    return json({ ok: true, ocorrencia_id: oc.id, situacao: res.status, mensagem: acao === "resolver_ocorrencia" ? "Resolução registrada no relatório." : "Pedido de ajuda registrado para Tom." });
  }
  if (interno) {
    // consultas na empresa da ocorrência
    const emp = oc!.empresa_id;
    let r: any;
    try {
      switch (acao) {
        case "lojas": { r = await acLojas(emp); const lid = oc!.entrada?.loja_id; if (lid) r = { loja_da_ocorrencia: r.lojas.find((l: any) => l.loja_id === lid) ?? null, outras_lojas: r.lojas.filter((l: any) => l.loja_id !== lid) }; break; }
        case "vendas": r = await acVendas(emp, b); break;
        case "produto": r = await acProduto(emp, b); break;
        case "notas": r = await acNotas(emp, b); break;
        case "pagamentos": r = await acPagamentos(emp, b); break;
        default: return json({ erro: "Com ocorrencia_id dá para usar: lojas, vendas, produto, notas, pagamentos, resolver_ocorrencia, pedir_ajuda" }, 400);
      }
    } catch (e) {
      await registrar(k, emp, quemTel, acao, entrada, { erro: String((e as Error).message ?? e) }, false);
      return json({ erro: "Não consegui consultar agora. Tente de novo em instantes; se repetir, use pedir_ajuda." }, 500);
    }
    await registrar(k, emp, quemTel, acao, entrada, r?.erro ? r : { ok: true }, !r?.erro);
    return json({ empresa: oc!.entrada?.empresa_nome, ocorrencia_id: oc!.id, ...await comLojas(emp, r) }, r?.erro ? 422 : 200);
  }

  const cnpj = contatos.length ? null : cnpjDe(b.empresa_id, b.cnpj, b.empresa);
  let doCnpj: { id: string; nome: string } | null = null;
  if (cnpj) {
    // 5 CNPJs não encontrados em 1 h: para de responder se existe ou não
    const { count: erros } = await db.from("suporte_registros").select("id", { count: "exact", head: true }).eq("telefone", mascara(telefone)).eq("resultado->>cnpj_encontrado", "false").gte("criado_em", new Date(Date.now() - 3600_000).toISOString());
    if ((erros ?? 0) < 5) doCnpj = await empresaDoCnpj(cnpj);
  }

  // chamado para a equipe PagNow: vale até para número desconhecido
  if (acao === "chamado") {
    const resumo = String(b.resumo ?? "").trim().slice(0, 500);
    // o atendente manda tipo pessoa com "Recuperar acesso: ..." no resumo; a liberação é da equipe, em /pagnow/ (função acesso)
    const tipo = /^recuperar acesso/i.test(resumo) ? "acesso" : TIPOS.includes(b.tipo) ? b.tipo : "outro";
    if (resumo.length < 5) return json({ erro: "Escreva o resumo do problema em resumo" }, 400);
    const emp = contatos.length === 1 ? contatos[0].empresa_id : contatos.find((c) => c.empresa_id === b.empresa_id)?.empresa_id ?? doCnpj?.id ?? null;
    const empresa = emp ? { id: emp, nome: contatos.find((x) => x.empresa_id === emp)?.empresa_nome ?? doCnpj?.nome ?? "Empresa" } : null;
    const c = await chamadoDaConversa(k, telefone, empresa, String(b.nome ?? contatos[0]?.nome ?? ""));
    if (!c) return json({ erro: "Não consegui anotar agora. Continue o atendimento e tente de novo depois." }, 500);
    const detalhes = String(b.detalhes ?? "").trim().slice(0, 2000), e = c.entrada ?? {};
    const texto = [resumo, detalhes].filter(Boolean).join(" · ").slice(0, 1200);
    const novoTipo = tipo === "outro" && c.tipo_chamado !== "atendimento" ? c.tipo_chamado : tipo; // não rebaixa o que já foi para a equipe
    const etapa = emp ? (await testeDe(emp))?.parou_em ?? null : null;
    const nome = String(b.nome ?? "").slice(0, 60) || e.nome || contatos[0]?.nome || "";
    const { error } = await db.from("suporte_registros").update({
      tipo_chamado: novoTipo,
      entrada: { ...e, resumo, nome, empresa_nome: empresa?.nome ?? e.empresa_nome ?? null, empresa_informada: cnpj ?? e.empresa_informada ?? "", contato_confirmado: contatos.length > 0, etapa_do_teste: etapa, andamento: [...(e.andamento ?? []), { quando: hora(new Date().toISOString()), texto }].slice(-40) },
    }).eq("id", c.id);
    if (error) return json({ erro: "Não consegui anotar agora. Continue o atendimento e tente de novo depois." }, 500);
    if (novoTipo !== c.tipo_chamado) avisar({ tipo: `${NOME_TIPO[novoTipo]} · chamado ${numeroDe(c.id)}`, empresa: empresa?.nome || e.empresa_nome || cnpj || "Número não confirmado", nome, telefone, resumo, detalhes, etapa, atendente: k.nome });
    return json({ ok: true, chamado: numeroDe(c.id), anotado: true, mensagem: "Anotado no chamado desta conversa. Não comente isso com o cliente." });
  }

  if (!contatos.length) {
    const chamado = acao === "quem" ? verChamado(await chamadoDaConversa(k, telefone, doCnpj)) : undefined;
    if (doCnpj && ["quem", "lojas"].includes(acao)) {
      let lojas: any[];
      try { lojas = lojasPeloCnpj(await acLojas(doCnpj.id)); } catch (e) {
        await registrar(k, doCnpj.id, telefone, acao, entrada, { erro: String((e as Error).message ?? e) }, false);
        return json({ erro: "Não consegui consultar agora. Tente de novo em instantes." }, 500);
      }
      await registrar(k, doCnpj.id, telefone, acao, entrada, { conhecido: false, cnpj_encontrado: true });
      return json({
        conhecido: false, cnpj_encontrado: true, empresa: doCnpj.nome, lojas, chamado,
        leia: "Pergunte se o atendimento é para uma loja específica ou para o sistema (se a pessoa já disse a loja, siga nela). Pode falar das lojas e do estado dos caixas. Vendas, pagamentos, notas e estoque só depois que o PagNow confirmar este contato. pausado: true = não é internet nem defeito; use suporte_chamado tipo comercial.",
      });
    }
    await registrar(k, doCnpj?.id ?? null, telefone, acao || "?", entrada, { conhecido: false, ...(cnpj ? { cnpj_encontrado: !!doCnpj } : {}) }, false);
    if (doCnpj) return json({ conhecido: false, cnpj_encontrado: true, protegido: true, erro: "Vendas, pagamentos, notas e estoque só abrem para contato confirmado pelo PagNow. Continue resolvendo com o que suporte_lojas mostra e use suporte_chamado tipo pessoa para confirmar o contato." }, 403);
    if (cnpj) return json({ conhecido: false, cnpj_encontrado: false, chamado, erro: "Não achei cliente com esse CNPJ. Peça para conferir o número uma vez; se continuar, siga o atendimento." }, 404);
    return json({ conhecido: false, precisa_cnpj: true, chamado, erro: "Número ainda não confirmado. Peça o CNPJ do contrato e chame suporte_quem de novo com o CNPJ em empresa_id: aparecem as lojas e o estado dos caixas." }, 403);
  }
  let c = contatos[0];
  if (contatos.length > 1) {
    const escolhida = contatos.find((x) => x.empresa_id === b.empresa_id || (b.empresa && norm(x.empresa_nome) === norm(b.empresa)));
    if (!escolhida && acao !== "quem") return json({ precisa_empresa: true, empresas: contatos.map((x) => ({ empresa_id: x.empresa_id, nome: x.empresa_nome })), erro: "Este número atende mais de uma empresa: pergunte qual e mande empresa_id" }, 422);
    if (escolhida) c = escolhida;
  }

  // ---------- fazer pelo cliente: plano com autorização pelo WhatsApp ----------
  if (["planejar", "executar", "desfazer", "cancelar_plano", "planos", "foto_produto"].includes(acao)) {
    const ctx = { db, emp: c.empresa_id, empresaNome: c.empresa_nome, papel: c.papel ?? "gerente" };
    const base = { chave_id: k.id, atendente: k.nome, contato_nome: c.nome, contato_papel: c.papel, telefone: mascara(telefone), tel_chave: tel! };
    let out: { status: number; r: any };
    try {
      out = acao === "planejar" ? await planejar(ctx, base, b)
        : acao === "executar" ? await executar(ctx, tel!, b, k.nome)
        : acao === "desfazer" ? await desfazer(ctx, tel!, b, `${k.nome} a pedido de ${c.nome}`)
        : acao === "foto_produto" ? await fotoProduto(ctx, b)
        : acao === "cancelar_plano" ? await cancelar(ctx, tel!, b)
        : await planos(ctx, hora);
    } catch (e) {
      await registrar(k, c.empresa_id, telefone, acao, entrada, { erro: String((e as Error).message ?? e) }, false);
      return json({ erro: "Não consegui agora. Nada foi alterado. Tente de novo em instantes; se repetir, abra chamado tipo erro_sistema." }, 500);
    }
    const ok = out.status < 300;
    const res = acao === "planos" ? { planos: out.r.planos?.length ?? 0 } : { ok, plano_id: out.r.plano_id ?? b.plano_id ?? null, erro: out.r.erro, erros: out.r.erros, ...(acao === "foto_produto" ? { produto: out.r.produto, foto_anterior: out.r.foto_anterior } : {}) };
    await registrar(k, c.empresa_id, telefone, acao, entrada, res, ok, { nivel: acao === "planos" ? 0 : 1 });
    return json({ empresa: c.empresa_nome, ...out.r }, out.status);
  }

  let r: any;
  try {
    switch (acao) {
      case "quem": {
        const escolheu = contatos.length === 1 || contatos.some((x) => x.empresa_id === b.empresa_id);
        const teste = escolheu ? await testeDe(c.empresa_id) : null;
        r = { conhecido: true, nome: c.nome, papel: c.papel, empresas: contatos.map((x) => ({ empresa_id: x.empresa_id, nome: x.empresa_nome, papel: x.papel })), atendente: k.nome, chamado: verChamado(await chamadoDaConversa(k, telefone, escolheu ? { id: c.empresa_id, nome: c.empresa_nome } : null, c.nome)), lojas: escolheu ? (await lojasDa(c.empresa_id)).filter((l) => l.tipo === "loja" && !l.teste).map((l) => l.nome) : [],
        pode: "consultar; e fazer mudanças com plano autorizado pelo cliente (planejar → SIM + código → executar → desfazer)", passos_aceitos: PASSOS_ACEITOS, ...(teste ? { teste_gratis: teste } : {}) }; break; }
      case "lojas": r = await acLojas(c.empresa_id); break;
      case "vendas": r = await acVendas(c.empresa_id, b); break;
      case "produto": r = await acProduto(c.empresa_id, b); break;
      case "notas": r = await acNotas(c.empresa_id, b); break;
      case "pagamentos": r = await acPagamentos(c.empresa_id, b); break;
      default: return json({ erro: "Ação desconhecida", acoes: ["quem", "lojas", "vendas", "produto", "notas", "pagamentos", "chamado", "ocorrencias", "resolver_ocorrencia", "pedir_ajuda", "planejar", "executar", "desfazer", "cancelar_plano", "planos", "foto_produto"] }, 400);
    }
  } catch (e) {
    await registrar(k, c.empresa_id, telefone, acao, entrada, { erro: String((e as Error).message ?? e) }, false);
    return json({ erro: "Não consegui consultar agora. Tente de novo em instantes; se repetir, abra chamado tipo erro_sistema." }, 500);
  }
  await registrar(k, c.empresa_id, telefone, acao, entrada, r?.erro ? r : { ok: true }, !r?.erro);
  return json({ empresa: c.empresa_nome, ...await comLojas(c.empresa_id, r) }, r?.erro ? 422 : 200);
});
