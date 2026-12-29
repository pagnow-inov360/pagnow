// Etapas 2 e 3 do suporte (19/12/2026): Caio e Téo FAZEM pelo cliente, com autorização pelo WhatsApp.
// Fluxo: o dono/gerente pede → o atendente chama "planejar" com os passos (lista fechada abaixo) → o servidor confere tudo,
// guarda o plano e devolve o texto com um código → o atendente manda o texto ao cliente → o cliente responde "SIM <código>"
// → o atendente chama "executar" com a resposta do cliente → o banco faz tudo de uma vez (ou nada) → Desfazer por 7 dias.
// Nunca: estorno, cancelar nota, apagar vendas, dados fiscais, chaves, maquininha, outra empresa, código do sistema.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { acharLojas } from "./lojas.ts";

export const PASSOS_ACEITOS = {
  produto_novo: "cadastrar UM produto de teste, só para mostrar como funciona: nome, preco (R$), lojas ('todas' ou nomes), codigo_barras, categoria, maior18, unidade (UN/KG), ncm (opcional)",
  produto_alterar: "mudar produto: produto (nome, código ou id) e o que muda: nome, codigo_barras, categoria, ativo (true/false), maior18, esconder_lista",
  preco: "mudar preço: produto, preco (R$), lojas ('todas' ou nomes). Também põe o produto à venda numa loja onde ele ainda não estava",
  vender_na_loja: "ligar ou tirar o produto do caixa: produto, lojas, vender (true/false)",
  minmax: "mínimo e máximo da prateleira: produto, loja, min, max. Mudou só um? Mande só ele: o outro fica como está",
  funcionario_novo: "cadastrar funcionário (colaborador): nome, desconto (0 a 100, % no consumo), funcao (opcional), loja onde trabalha (opcional; sem ela, todas), telefone (opcional). Sem CPF",
  conferencia_nova: "pedir conferência por amostragem: loja, quantidade (1 a 100, padrão 15), criterio (risco, aleatorio, mais_vendidos, maior_valor), prazo_dias (0 = hoje, padrão 1), observacao (opcional)",
  loja_nova: "criar loja: nome, endereco (só o dono)",
  codigo_caixa: "código de ativação de um caixa novo (vale 72 h)",
  convite: "convite de acesso: papel 'gerente' (Painel, só o dono pede) ou 'abastecedor' (app do abastecedor). Dono(a) não: a própria pessoa convida em Cadastros › Equipe › Acesso ao Painel",
};
const CRITERIOS: Record<string, string> = { risco: "maior risco de diferença", aleatorio: "sorteados", mais_vendidos: "mais vendidos", maior_valor: "maior valor em estoque" };
const SO_DONO = new Set(["loja_nova"]);
const MAX_PASSOS = 10;
const VALIDADE_MIN = 30;
const ESPERA_MIN_S = 15; // o plano precisa ir ao cliente antes: executar na mesma hora não vale
const TENTATIVAS = 3;

type Ctx = { db: SupabaseClient; emp: string; empresaNome: string; papel: string };
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const uuidOk = (s: unknown) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const brl = (c: number) => "R$ " + (c / 100).toFixed(2).replace(".", ",");
const sim = (v: unknown) => v === true || ["true", "sim", "s", "1", "yes"].includes(norm(v));
const nao = (v: unknown) => v === false || ["false", "nao", "n", "0", "no"].includes(norm(v));
const bool = (v: unknown) => (sim(v) ? true : nao(v) ? false : null);

export function centavos(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 && v < 100000 ? Math.round(v * 100) : null;
  let s = String(v ?? "").replace(/r\$|\s/gi, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) && n > 0 && n < 100000 ? Math.round(n * 100) : null;
}

async function lojasDe(c: Ctx, v: unknown): Promise<{ ids?: string[]; nomes?: string[]; erro?: string }> {
  const { data } = await c.db.from("locais").select("id, nome").eq("empresa_id", c.emp).eq("tipo", "loja").eq("ativo", true).order("nome");
  const todas = (data ?? []) as { id: string; nome: string }[];
  if (!todas.length) return { erro: "A empresa ainda não tem loja ativa" };
  const lista = Array.isArray(v) ? v : v == null || v === "" ? [] : [v];
  if (!lista.length) return todas.length === 1 ? { ids: [todas[0].id], nomes: [todas[0].nome] } : { erro: `Diga em quais lojas (ou 'todas'): ${todas.map((l) => l.nome).join(", ")}` };
  if (lista.some((x) => norm(x) === "todas" || norm(x) === "todas as lojas")) return { ids: todas.map((l) => l.id), nomes: todas.map((l) => l.nome) };
  const ids: string[] = [], nomes: string[] = [];
  for (const x of lista) {
    const achou = uuidOk(x) ? todas.filter((l) => l.id === x) : acharLojas(todas, x);
    if (achou.length !== 1) return { erro: `Loja "${String(x).slice(0, 40)}" ${achou.length ? "é ambígua" : "não encontrada"}. Lojas: ${todas.map((l) => l.nome).join(", ")}` };
    if (!ids.includes(achou[0].id)) { ids.push(achou[0].id); nomes.push(achou[0].nome); }
  }
  return { ids, nomes };
}

export async function produtoDe(c: Ctx, v: unknown): Promise<{ p?: any; erro?: string }> {
  const t = String(v ?? "").trim();
  if (t.length < 2) return { erro: "Diga qual produto (nome, código de barras ou produto_id)" };
  const cols = "id, nome, ean, ativo, categoria_id";
  if (uuidOk(t)) {
    const { data } = await c.db.from("produtos").select(cols).eq("empresa_id", c.emp).eq("id", t).maybeSingle();
    return data ? { p: data } : { erro: "Produto não encontrado nesta empresa" };
  }
  if (/^\d{8,14}$/.test(t)) {
    const { data } = await c.db.from("produtos").select(cols).eq("empresa_id", c.emp).eq("ean", t);
    if (data?.length === 1) return { p: data[0] };
    const { data: cod } = await c.db.from("produto_codigos").select("produto_id").eq("empresa_id", c.emp).eq("ean", t).limit(1);
    if (cod?.length) { const { data: p } = await c.db.from("produtos").select(cols).eq("id", cod[0].produto_id).maybeSingle(); if (p) return { p }; }
    return { erro: `Nenhum produto com o código ${t}` };
  }
  const palavras = norm(t).split(" ").filter((w) => w.length >= 2).slice(0, 5);
  let q = c.db.from("produtos").select(cols).eq("empresa_id", c.emp).limit(12);
  for (const w of palavras) q = q.ilike("nome", `%${w}%`);
  const lista = ((await q).data ?? []) as any[];
  const exato = lista.filter((p) => norm(p.nome) === norm(t));
  const ativos = lista.filter((p) => p.ativo);
  const um = exato.length === 1 ? exato[0] : lista.length === 1 ? lista[0] : ativos.length === 1 ? ativos[0] : null;
  if (um) return { p: um };
  if (!lista.length) return { erro: `Nenhum produto com o nome "${t.slice(0, 60)}"` };
  return { erro: `Mais de um produto parecido com "${t.slice(0, 60)}": ${lista.slice(0, 6).map((p) => `${p.nome}${p.ean ? " (" + p.ean + ")" : ""}`).join("; ")}. Mande o código de barras ou o produto_id.` };
}

async function categoriaDe(c: Ctx, v: unknown): Promise<{ id?: string | null; nome?: string; erro?: string }> {
  if (v == null || v === "") return { id: null };
  const { data } = await c.db.from("categorias").select("id, nome").eq("empresa_id", c.emp).is("pai_id", null).order("nome");
  const cats = (data ?? []) as { id: string; nome: string }[];
  const q = norm(v);
  const achou = cats.filter((x) => x.id === v || norm(x.nome) === q);
  const parecida = achou.length ? achou : cats.filter((x) => norm(x.nome).includes(q));
  if (parecida.length === 1) return { id: parecida[0].id, nome: parecida[0].nome };
  return { erro: `Categoria "${String(v).slice(0, 40)}" não encontrada. Categorias: ${cats.map((x) => x.nome).join(", ")}` };
}

const eanOk = (v: unknown) => { const d = String(v ?? "").replace(/\D/g, ""); return d.length >= 8 && d.length <= 14 ? d : null; };
async function eanLivre(c: Ctx, ean: string, menos?: string) {
  const [{ data: a }, { data: b }] = await Promise.all([
    c.db.from("produtos").select("id, nome").eq("empresa_id", c.emp).eq("ean", ean).limit(2),
    c.db.from("produto_codigos").select("produto_id").eq("empresa_id", c.emp).eq("ean", ean).limit(2),
  ]);
  const outro = (a ?? []).find((x: any) => x.id !== menos);
  if (outro) return `O código ${ean} já é do produto ${outro.nome}`;
  if ((b ?? []).some((x: any) => x.produto_id !== menos)) return `O código ${ean} já está ligado a outro produto (código de pack)`;
  return null;
}

// confere um passo e devolve a versão normalizada (com ids) e a frase para o cliente
async function passoDe(c: Ctx, x: any): Promise<{ passo?: any; aviso?: string; erro?: string }> {
  const tipo = String(x?.tipo ?? "").trim();
  if (!(tipo in PASSOS_ACEITOS)) return { erro: `Tipo de passo desconhecido: "${tipo.slice(0, 30)}"` };
  if (SO_DONO.has(tipo) && c.papel !== "dono") return { erro: "Só o dono da empresa pode pedir isso" };

  if (tipo === "produto_novo") {
    const nome = String(x.nome ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
    if (nome.length < 3) return { erro: "Falta o nome do produto" };
    const preco = centavos(x.preco);
    if (!preco) return { erro: "Falta o preço de venda (em reais)" };
    const lj = await lojasDe(c, x.lojas ?? x.loja); if (lj.erro) return { erro: lj.erro };
    let ean: string | null = null;
    if (x.codigo_barras ?? x.ean) { ean = eanOk(x.codigo_barras ?? x.ean); if (!ean) return { erro: "Código de barras inválido (8 a 14 números)" }; const e = await eanLivre(c, ean); if (e) return { erro: e }; }
    const cat = await categoriaDe(c, x.categoria); if (cat.erro) return { erro: cat.erro };
    const ncm = String(x.ncm ?? "").replace(/\D/g, "");
    if (ncm && ncm.length !== 8) return { erro: "NCM tem 8 números (ou deixe em branco)" };
    const maior18 = bool(x.maior18) === true;
    const unidade = norm(x.unidade) === "kg" ? "KG" : "UN";
    const desc = `Cadastrar o produto "${nome}"${ean ? ` (código ${ean})` : " (sem código de barras)"} a ${brl(preco)} em ${lj.nomes!.join(", ")}${cat.nome ? `, categoria ${cat.nome}` : ""}${maior18 ? ", só para maiores de 18" : ""}`;
    const avisos = [!ncm ? "fica sem NCM: o contador precisa completar antes da nota fiscal desse produto" : "", "fica sem foto até você mandar uma por aqui"].filter(Boolean).join("; ");
    return { passo: { tipo, nome, ean, preco, lojas: lj.ids, categoria_id: cat.id ?? null, maior18, unidade, ncm: ncm || null, descricao: desc }, aviso: avisos };
  }

  if (tipo === "produto_alterar") {
    const pr = await produtoDe(c, x.produto ?? x.produto_id ?? x.codigo_barras); if (pr.erro) return { erro: pr.erro };
    const p = pr.p, campos: Record<string, unknown> = {}, frases: string[] = [];
    if (x.nome) { const n = String(x.nome).trim().replace(/\s+/g, " ").slice(0, 120); if (n.length < 3) return { erro: "Nome novo curto demais" }; campos.nome = n; frases.push(`nome para "${n}"`); }
    if (x.codigo_barras !== undefined || x.ean !== undefined) {
      const bruto = x.codigo_barras ?? x.ean;
      if (bruto === null || bruto === "") { campos.ean = ""; frases.push("tirar o código de barras"); }
      else { const e = eanOk(bruto); if (!e) return { erro: "Código de barras inválido (8 a 14 números)" }; const ocupado = await eanLivre(c, e, p.id); if (ocupado) return { erro: ocupado }; campos.ean = e; frases.push(`código de barras para ${e}`); }
    }
    if (x.categoria) { const cat = await categoriaDe(c, x.categoria); if (cat.erro) return { erro: cat.erro }; campos.categoria_id = cat.id; frases.push(`categoria para ${cat.nome}`); }
    if (x.ativo !== undefined) { const v = bool(x.ativo); if (v === null) return { erro: "ativo é true ou false" }; campos.ativo = v; frases.push(v ? "reativar o produto" : "inativar o produto (some de todos os caixas)"); }
    if (x.maior18 !== undefined) { const v = bool(x.maior18); if (v === null) return { erro: "maior18 é true ou false" }; campos.maior18 = v; frases.push(v ? "pedir confirmação de 18 anos" : "não pedir mais confirmação de 18 anos"); }
    if (x.esconder_lista !== undefined) { const v = bool(x.esconder_lista); if (v === null) return { erro: "esconder_lista é true ou false" }; campos.esconder_lista = v; frases.push(v ? "esconder da lista do caixa (só vende bipando)" : "mostrar na lista do caixa"); }
    if (!frases.length) return { erro: "Diga o que muda no produto (nome, codigo_barras, categoria, ativo, maior18, esconder_lista)" };
    return { passo: { tipo, produto_id: p.id, campos, descricao: `No produto "${p.nome}": mudar ${frases.join(", ")}` } };
  }

  if (tipo === "preco" || tipo === "vender_na_loja") {
    const pr = await produtoDe(c, x.produto ?? x.produto_id ?? x.codigo_barras); if (pr.erro) return { erro: pr.erro };
    const lj = await lojasDe(c, x.lojas ?? x.loja); if (lj.erro) return { erro: lj.erro };
    if (tipo === "preco") {
      const preco = centavos(x.preco); if (!preco) return { erro: "Falta o preço novo (em reais)" };
      const { data: atuais } = await c.db.from("precos_local").select("local_id, preco").eq("produto_id", pr.p.id).in("local_id", lj.ids!);
      const antes = [...new Set((atuais ?? []).map((a: any) => a.preco))];
      const de = antes.length === 1 ? ` (hoje ${brl(antes[0])})` : antes.length ? " (hoje com preços diferentes)" : " (hoje não está à venda nessas lojas)";
      return { passo: { tipo, produto_id: pr.p.id, preco, lojas: lj.ids, descricao: `Preço de "${pr.p.nome}" para ${brl(preco)} em ${lj.nomes!.join(", ")}${de}` } };
    }
    const v = bool(x.vender); if (v === null) return { erro: "vender é true (pôr no caixa) ou false (tirar do caixa)" };
    return { passo: { tipo, produto_id: pr.p.id, lojas: lj.ids, vender: v, descricao: `${v ? "Pôr" : "Tirar"} "${pr.p.nome}" ${v ? "no" : "do"} caixa de ${lj.nomes!.join(", ")}` } };
  }

  if (tipo === "funcionario_novo") {
    const nome = String(x.nome ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
    if (nome.length < 2) return { erro: "Falta o nome do funcionário" };
    const bruto = String(x.desconto ?? "").replace("%", "").replace(",", ".").trim();
    const desconto = Math.round(Number(bruto) * 100) / 100;
    if (!bruto) return { erro: "Falta o desconto no consumo, de 0 a 100%. Pergunte à pessoa (0 = sem desconto)" };
    if (!Number.isFinite(desconto) || desconto < 0 || desconto > 100) return { erro: "O desconto vai de 0 a 100%" };
    const { data: ja } = await c.db.from("colaboradores").select("nome").eq("empresa_id", c.emp).eq("ativo", true);
    if ((ja ?? []).some((p: any) => norm(p.nome) === norm(nome))) return { erro: `${nome} já está cadastrado em Cadastros › Equipe` };
    let loja: { id: string; nome: string } | null = null;
    const onde = Array.isArray(x.lojas) ? x.lojas[0] : x.lojas;
    if ((x.loja ?? onde) && !norm(x.loja ?? onde).startsWith("toda")) {
      const lj = await lojasDe(c, x.loja ?? x.lojas); if (lj.erro) return { erro: lj.erro };
      if (lj.ids!.length !== 1) return { erro: "O funcionário trabalha em uma loja ou em todas" };
      loja = { id: lj.ids![0], nome: lj.nomes![0] };
    }
    const funcao = String(x.funcao ?? "").trim().slice(0, 60), telefone = String(x.telefone ?? "").trim().slice(0, 30);
    const pct = String(desconto).replace(".", ",") + "%";
    return { passo: { tipo, nome, funcao: funcao || null, telefone: telefone || null, loja_id: loja?.id ?? null, desconto,
      descricao: `Cadastrar ${nome} como funcionário${funcao ? ` (${funcao})` : ""}, ${loja ? `loja ${loja.nome}` : "todas as lojas"}, com ${desconto ? `${pct} de desconto` : "0% de desconto"} no consumo` } };
  }

  if (tipo === "conferencia_nova") {
    const lj = await lojasDe(c, x.loja ?? x.lojas); if (lj.erro) return { erro: lj.erro };
    if (lj.ids!.length !== 1) return { erro: "A conferência é uma loja por passo" };
    const quantidade = x.quantidade == null || x.quantidade === "" ? 15 : Number(x.quantidade);
    if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 100) return { erro: "A amostra vai de 1 a 100 produtos" };
    const prazo = x.prazo_dias == null || x.prazo_dias === "" ? 1 : Number(x.prazo_dias);
    if (!Number.isInteger(prazo) || prazo < 0 || prazo > 30) return { erro: "O prazo vai de hoje (0) a 30 dias" };
    const criterio = norm(x.criterio).replace(/ /g, "_") || "risco";
    if (!(criterio in CRITERIOS)) return { erro: `Critério é ${Object.keys(CRITERIOS).join(", ")}` };
    const { count } = await c.db.from("conferencias_amostra").select("id", { count: "exact", head: true }).eq("local_id", lj.ids![0]).eq("status", "aberta");
    if ((count ?? 0) >= 5) return { erro: `${lj.nomes![0]} já tem 5 conferências esperando. Conclua ou cancele uma em Estoque › Conferências` };
    const observacao = String(x.observacao ?? "").trim().slice(0, 300);
    return { passo: { tipo, loja_id: lj.ids![0], criterio, quantidade, prazo_dias: prazo, observacao: observacao || null,
      descricao: `Pedir a conferência de ${quantidade} ${quantidade === 1 ? "produto" : "produtos"} em ${lj.nomes![0]} (${CRITERIOS[criterio]}), prazo ${prazo === 0 ? "hoje" : prazo === 1 ? "amanhã" : `em ${prazo} dias`}${observacao ? `, com o recado "${observacao}"` : ""}` },
      aviso: "aparece no app do abastecedor de quem atende essa loja; o estoque só muda se você tocar em Acertar estoque no Painel" };
  }

  if (tipo === "minmax") {
    const pr = await produtoDe(c, x.produto ?? x.produto_id ?? x.codigo_barras); if (pr.erro) return { erro: pr.erro };
    const lj = await lojasDe(c, x.loja ?? x.lojas); if (lj.erro) return { erro: lj.erro };
    if (lj.ids!.length !== 1) return { erro: "Mínimo e máximo é uma loja por passo" };
    // Veio só um dos dois: o outro continua como está na loja, sem perguntar ao cliente.
    const veio = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== "";
    let min = veio(x.min) ? Number(x.min) : NaN, max = veio(x.max) ? Number(x.max) : NaN;
    if (!veio(x.min) && !veio(x.max)) return { erro: "Diga o novo mínimo, o novo máximo ou os dois" };
    if (!veio(x.min) || !veio(x.max)) {
      const { data: h } = await c.db.from("precos_local").select("estoque_min, estoque_max").eq("empresa_id", c.emp).eq("produto_id", pr.p.id).eq("local_id", lj.ids![0]).maybeSingle();
      const falta = veio(x.min) ? "máximo" : "mínimo", atual = veio(x.min) ? h?.estoque_max : h?.estoque_min;
      if (atual == null) return { erro: `Em ${lj.nomes![0]} este produto ainda não tem ${falta}: pergunte só o ${falta}` };
      if (veio(x.min)) max = Number(atual); else min = Number(atual);
      if (max < min) return { erro: `Em ${lj.nomes![0]} o ${falta} atual é ${atual}, que não combina com o pedido: pergunte o novo ${falta}` };
    }
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < min || max > 100000) return { erro: "min e max são números inteiros, com max maior ou igual ao min" };
    return { passo: { tipo, produto_id: pr.p.id, loja_id: lj.ids![0], min, max, descricao: `Em ${lj.nomes![0]}, "${pr.p.nome}" com mínimo ${min} e máximo ${max} na prateleira` } };
  }

  if (tipo === "loja_nova") {
    const nome = String(x.nome ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
    if (nome.length < 3) return { erro: "Falta o nome da loja" };
    const { data: ja } = await c.db.from("locais").select("id, nome").eq("empresa_id", c.emp).eq("ativo", true);
    if ((ja ?? []).some((l: any) => norm(l.nome) === norm(nome))) return { erro: `Já existe a loja ${nome}` };
    const endereco = String(x.endereco ?? "").trim().slice(0, 200);
    return {
      passo: { tipo, nome, endereco, descricao: `Criar a loja "${nome}"${endereco ? ` (${endereco})` : ""}` },
      aviso: "a loja nasce vazia: produtos, preços e caixa vêm em seguida (pode ser no mesmo plano)",
    };
  }

  if (tipo === "codigo_caixa") return { passo: { tipo, descricao: "Gerar um código de ativação para um caixa novo (vale 72 horas)" }, aviso: "cada caixa ativado entra na assinatura" };

  // convite
  const papel = ["gerente"].includes(norm(x.papel)) ? "gerente" : ["abastecedor", "repositor"].includes(norm(x.papel)) ? "repositor" : null;
  // Acesso de dono(a) nunca sai pelo WhatsApp: quem já é dono(a) convida na tela, com o próprio login.
  if (/^(don|soci|proprietari)[oa]\b/.test(norm(x.papel)))
    return { erro: "O acesso de dono(a) é criado na tela, por quem já é dono(a): Painel › Cadastros › Equipe › Acesso ao Painel › Convidar dono(a) ou gerente. Ensine esse caminho; não precisa de chamado." };
  if (!papel) return { erro: "papel é 'gerente' ou 'abastecedor'" };
  if (papel === "gerente" && c.papel !== "dono") return { erro: "Só o(a) dono(a) pode convidar um gerente" };
  return { passo: { tipo, papel, descricao: papel === "gerente" ? "Criar um convite de acesso ao Painel como gerente (vale 7 dias)" : "Criar um convite para o app do abastecedor (vale 7 dias)" } };
}

const codigo4 = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 9000 + 1000);

export async function planejar(c: Ctx, base: Record<string, unknown>, b: any) {
  const lista = Array.isArray(b.passos) ? b.passos : b.passo ? [b.passo] : [];
  if (!lista.length) return { status: 400, r: { erro: "Mande passos: uma lista com o que fazer", passos_aceitos: PASSOS_ACEITOS } };
  if (lista.length > MAX_PASSOS) return { status: 400, r: { erro: `No máximo ${MAX_PASSOS} passos por plano. Divida em mais de um.` } };
  const { count } = await c.db.from("suporte_planos").select("id", { count: "exact", head: true }).eq("empresa_id", c.emp).eq("status", "aguardando").gte("expira_em", new Date().toISOString());
  if ((count ?? 0) >= 5) return { status: 429, r: { erro: "Já há 5 planos esperando autorização nesta empresa. Execute ou cancele antes." } };
  // Regra de Tom (26/12): o suporte cadastra UM produto de teste para mostrar como funciona; o catálogo é o cliente quem cadastra.
  const novos = lista.filter((x: any) => String(x?.tipo ?? "").trim() === "produto_novo").length;
  if (novos) {
    const { data: feitos } = await c.db.from("suporte_planos").select("passos").eq("empresa_id", c.emp).eq("status", "executado").gte("executado_em", new Date(Date.now() - 30 * 864e5).toISOString());
    const ja = (feitos ?? []).some((p: any) => (p.passos ?? []).some((x: any) => x.tipo === "produto_novo"));
    if (novos > 1 || ja) return { status: 409, r: { erro: ja ? "O produto de teste desta empresa já foi cadastrado." : "O suporte cadastra só um produto, de teste.", leia: "Diga isso em uma frase e ensine a pessoa a cadastrar os dela em Painel › Produtos › Novo produto, ou vários de uma vez em Importar e organizar." } };
  }
  const passos: any[] = [], avisos: string[] = [], erros: string[] = [];
  for (let i = 0; i < lista.length; i++) {
    const r = await passoDe(c, lista[i]);
    if (r.erro) erros.push(`Passo ${i + 1}: ${r.erro}`);
    else { passos.push(r.passo); if (r.aviso) avisos.push(`Passo ${i + 1}: ${r.aviso}`); }
  }
  if (erros.length) return { status: 422, r: { erro: "O plano não foi montado. Corrija e mande de novo.", erros, passos_aceitos: PASSOS_ACEITOS } };
  // O atendente não guarda o plano_id de uma mensagem para a outra e às vezes planeja de novo quando a pessoa já respondeu SIM:
  // o mesmo pedido, ainda esperando, volta como o plano que ela já recebeu, com o mesmo código.
  const { data: esperando } = await c.db.from("suporte_planos").select("id, passos, codigo, criado_em, expira_em").eq("empresa_id", c.emp).eq("tel_chave", base.tel_chave).eq("status", "aguardando")
    .gte("expira_em", new Date().toISOString()).order("criado_em", { ascending: false }).limit(5);
  const frases = (l: any[]) => (l ?? []).map((x: any) => x.descricao).join("|");
  const igual = (esperando ?? []).find((x: any) => frases(x.passos) === frases(passos));
  if (igual) return { status: 200, r: { ok: true, plano_id: igual.id, ja_enviado: true, expira_em: igual.expira_em,
    leia: `A pessoa já recebeu este plano. Se ela respondeu SIM ${igual.codigo}, chame executar agora, com este plano_id, sem escrever nada antes. Se ainda não respondeu, peça só: responda SIM ${igual.codigo}.` } };
  const cod = codigo4();
  const expira = new Date(Date.now() + VALIDADE_MIN * 60_000);
  const resumo = [`Plano para ${c.empresaNome}:`, ...passos.map((p, i) => `${i + 1}. ${p.descricao}`),
    ...(avisos.length ? ["", "Observações:", ...avisos.map((a) => "• " + a.replace(/^Passo \d+: /, ""))] : []),
    "", `Para autorizar, responda: SIM ${cod}`, `(vale por ${VALIDADE_MIN} minutos; depois de feito, dá para desfazer por 7 dias)`].join("\n");
  const { count: explicado } = await c.db.from("suporte_planos").select("id", { count: "exact", head: true }).eq("empresa_id", c.emp).eq("tel_chave", base.tel_chave)
    .in("status", ["executado", "desfeito"]).gte("criado_em", new Date(Date.now() - 864e5).toISOString());
  // no WhatsApp vai curto; o resumo completo fica guardado no plano (o Painel mostra)
  const texto = [passos.length === 1 ? `Vou fazer isto: ${passos[0].descricao}.` : ["Vou fazer isto:", ...passos.map((p, i) => `${i + 1}. ${p.descricao}`)].join("\n"),
    ...(avisos.length ? [[...new Set(avisos.map((a) => a.replace(/^Passo \d+: /, "")))].join("; ").replace(/^./, (l) => l.toUpperCase()) + "."] : []),
    // Tom (27/12): o cliente precisa saber para que serve o código. Explica no primeiro pedido do dia; depois vai curto.
    explicado ? "Para autorizar, é só copiar e colar aqui:" : "O código abaixo registra o seu pedido e é a sua segurança: nada muda no seu sistema sem você autorizar. Se estiver tudo certo, é só copiar e colar aqui:",
    `SIM ${cod}`].join("\n\n");
  const { data, error } = await c.db.from("suporte_planos").insert({ ...base, empresa_id: c.emp, pedido: String(b.pedido ?? "").slice(0, 500) || null, passos, resumo, codigo: cod, expira_em: expira.toISOString() }).select("id").single();
  if (error) return { status: 500, r: { erro: "Não consegui guardar o plano agora. Tente de novo em instantes." } };
  return { status: 200, r: { ok: true, plano_id: data.id, expira_em: expira.toISOString(), texto_para_cliente: texto,
    leia: "Sua resposta inteira é o texto_para_cliente, igual, sem nenhuma frase antes ou depois (nada de \"mande exatamente isto\"). Espere a resposta da pessoa. Só chame executar com a resposta que o cliente escreveu (SIM e o código). Nunca responda por ele." } };
}

/** O plano pedido pelo id ou, sem um id que exista, o mais recente desta pessoa nesta empresa (o do código que ela escreveu, se houver). */
async function acharPlano(c: Ctx, tel: string, b: any, status: string, resposta = "") {
  if (uuidOk(b.plano_id)) {
    const { data } = await c.db.from("suporte_planos").select("*").eq("id", b.plano_id).eq("empresa_id", c.emp).maybeSingle();
    if (data) return data;
  }
  const { data } = await c.db.from("suporte_planos").select("*").eq("empresa_id", c.emp).eq("tel_chave", tel).eq("status", status)
    .gte("criado_em", new Date(Date.now() - 8 * 864e5).toISOString()).order("criado_em", { ascending: false }).limit(5);
  const palavras = norm(resposta).split(" ");
  return (data ?? []).find((p: any) => palavras.includes(p.codigo)) ?? data?.[0] ?? null;
}

export async function executar(c: Ctx, tel: string, b: any, quem: string) {
  const p = await acharPlano(c, tel, b, "aguardando", String(b.autorizacao ?? b.resposta ?? "").slice(0, 300));
  if (!p) return { status: 404, r: { erro: "Não há plano esperando resposta desta pessoa. Se ela já confirmou, veja em planos se já foi feito." } };
  if (p.tel_chave !== tel) return { status: 403, r: { erro: "Só quem recebeu o plano pode autorizar. Monte um plano novo nesta conversa." } };
  if (p.status !== "aguardando") return { status: 409, r: { erro: `Este plano já está ${p.status}`, situacao: p.status } };
  if (Date.parse(p.expira_em) < Date.now()) { await c.db.from("suporte_planos").update({ status: "expirado" }).eq("id", p.id).eq("status", "aguardando"); return { status: 410, r: { erro: "O plano venceu (30 minutos). Monte de novo com planejar." } }; }
  if (Date.now() - Date.parse(p.criado_em) < ESPERA_MIN_S * 1000) return { status: 425, r: { erro: "Espere a resposta do cliente: o plano acabou de ser enviado." } };
  const resp = String(b.autorizacao ?? b.resposta ?? "").slice(0, 300);
  const palavras = norm(resp).split(" ");
  const autorizou = palavras.some((w) => ["sim", "s", "autorizo", "pode", "ok", "confirmo"].includes(w)) && palavras.includes(p.codigo) && !palavras.some((w) => ["nao", "cancela", "cancelar"].includes(w));
  if (!autorizou) {
    const t = (p.tentativas ?? 0) + 1;
    await c.db.from("suporte_planos").update({ tentativas: t, ...(t >= TENTATIVAS ? { status: "cancelado", erro: "autorização não confere" } : {}) }).eq("id", p.id);
    return { status: 403, r: { erro: t >= TENTATIVAS ? "Autorização errada 3 vezes: o plano foi cancelado. Monte de novo se o cliente quiser." : "A resposta do cliente não tem SIM e o código certo. Mande em autorizacao exatamente o que o cliente escreveu.", tentativas: t } };
  }
  const { data: claim } = await c.db.from("suporte_planos").update({ autorizacao: resp }).eq("id", p.id).eq("status", "aguardando").select("id");
  if (!claim?.length) return { status: 409, r: { erro: "Este plano acabou de mudar de situação. Veja em planos." } };
  const { data: feito, error } = await c.db.rpc("suporte_plano_executar", { p_id: p.id });
  if (error) {
    const msg = String(error.message ?? "erro").slice(0, 300);
    await c.db.from("suporte_planos").update({ status: "falhou", erro: msg }).eq("id", p.id);
    return { status: 422, r: { erro: `Nada foi alterado: ${msg}`, leia: "Explique ao cliente que nada mudou. Se for erro do sistema, use pedir_ajuda ou chamado tipo erro_sistema." } };
  }
  const itens = (feito ?? []) as any[];
  const linhas = itens.map((f, i) => `${i + 1}. ${f.feito}${f.codigo ? `\n   Código: ${f.codigo}${f.onde ? ` (usar em ${f.onde})` : ""}` : ""}`);
  return { status: 200, r: { ok: true, plano_id: p.id, feito: itens,
    texto_para_cliente: [...(linhas.length === 1 ? ["Pronto. " + linhas[0].replace(/^1\. /, "")] : ["Pronto, feito:", ...linhas]), "", "Se quiser voltar atrás, me avisa em até 7 dias."].join("\n"), por: quem } };
}

export async function desfazer(c: Ctx, tel: string, b: any, por: string) {
  const p = await acharPlano(c, tel, b, "executado");
  if (!p) return { status: 404, r: { erro: "Não achei mudança feita por aqui para desfazer" } };
  const { data, error } = await c.db.rpc("suporte_plano_desfazer", { p_id: p.id, p_por: por });
  if (error) return { status: 422, r: { erro: String(error.message ?? "não deu para desfazer").slice(0, 300) } };
  const avisos = (data?.avisos ?? []) as string[];
  return { status: 200, r: { ok: true, plano_id: p.id, ...data, texto_para_cliente: ["Pronto, desfeito: tudo voltou como estava antes desse plano.", ...avisos.map((a) => "Atenção: " + a)].join("\n") } };
}

export async function cancelar(c: Ctx, tel: string, b: any) {
  const p = await acharPlano(c, tel, b, "aguardando");
  if (!p) return { status: 409, r: { erro: "Não há plano esperando autorização" } };
  const { data } = await c.db.from("suporte_planos").update({ status: "cancelado" }).eq("id", p.id).eq("empresa_id", c.emp).eq("status", "aguardando").select("id");
  return data?.length ? { status: 200, r: { ok: true, mensagem: "Plano cancelado. Nada foi alterado." } } : { status: 409, r: { erro: "Esse plano não está esperando autorização" } };
}

export async function planos(c: Ctx, hora: (t: string | null) => string | null) {
  const { data } = await c.db.from("suporte_planos").select("id, atendente, contato_nome, resumo, status, criado_em, executado_em, desfeito_em, expira_em, erro").eq("empresa_id", c.emp).order("criado_em", { ascending: false }).limit(10);
  return { status: 200, r: { planos: (data ?? []).map((p: any) => ({
    plano_id: p.id, situacao: p.status === "aguardando" && Date.parse(p.expira_em) < Date.now() ? "expirado" : p.status,
    pedido_por: p.contato_nome, atendente: p.atendente, criado: hora(p.criado_em), feito: hora(p.executado_em), desfeito: hora(p.desfeito_em),
    plano: String(p.resumo ?? "").split("\n").filter((l) => /^\d+\. /.test(l)), erro: p.erro ?? undefined,
    pode_desfazer: p.status === "executado" && Date.now() - Date.parse(p.executado_em) < 7 * 864e5,
  })) } };
}
