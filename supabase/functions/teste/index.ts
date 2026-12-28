// Teste grátis de 30 dias do PagNow (página pública /teste/).
// - "cnpj": a Inteligência lê o CNPJ na Receita (BrasilAPI) e sugere nome, endereço, fuso e o tipo de negócio.
// - "criar": cria o login do dono, a empresa (licença 'teste' por 30 dias), a loja, o estoque central,
//   e os grupos fiscais do Simples. A loja de verdade nasce zerada (mix com fotos só se a pessoa pedir);
//   a demonstração vem com o mix e 21 dias de vendas de exemplo. Devolve o código para ligar o caixa no tablet/celular.
// Sem login (verify_jwt desligado): limita 3 cadastros por IP a cada 24 h e usa campo-isca contra robôs.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const ORIGENS = ["https://app.pagnow.com.br", "https://pagnow.com.br", "https://www.pagnow.com.br"];
const cors = (req: Request) => {
  const o = req.headers.get("origin") ?? "";
  return { "Access-Control-Allow-Origin": ORIGENS.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) ? o : ORIGENS[0], "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
};
let C: Record<string, string> = {};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...C, "Content-Type": "application/json" } });
const erro = (m: string, s = 400) => json({ erro: m }, s);

const DIAS = 30;
const soDig = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const texto = (v: unknown, n: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, n);
async function sha256(t: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function cnpjValido(c: string) {
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const calc = (n: number) => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +c[i] * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return calc(12) === +c[12] && calc(13) === +c[13];
}
// ambiente simulado sem CNPJ: número de 14 dígitos com dígito verificador ERRADO de propósito (nunca é um CNPJ real)
function cnpjDemo() {
  const base = "99" + [...crypto.getRandomValues(new Uint8Array(10))].map((n) => n % 10).join("");
  for (let d = 0; d < 100; d++) { const c = base + String(d).padStart(2, "0"); if (!cnpjValido(c)) return c; }
  return base + "00";
}
// fuso pela UF (nunca fixo em Fortaleza)
const FUSO: Record<string, string> = {
  AC: "America/Rio_Branco", AM: "America/Manaus", RR: "America/Boa_Vista", RO: "America/Porto_Velho", MT: "America/Cuiaba", MS: "America/Campo_Grande",
  PA: "America/Belem", AP: "America/Belem", TO: "America/Araguaina", MA: "America/Fortaleza", PI: "America/Fortaleza", CE: "America/Fortaleza",
  RN: "America/Fortaleza", PB: "America/Fortaleza", PE: "America/Recife", AL: "America/Maceio", SE: "America/Maceio", BA: "America/Bahia",
};
const SEGMENTOS = ["condominio", "conveniencia", "hotel", "empresa"];
// tipo de negócio pelo CNAE e pelo nome (regras, sem IA externa)
function segmentoDe(cnae: string, nome: string) {
  const n = nome.toLowerCase();
  if (/^55/.test(cnae) || /hotel|pousada|resort|hostel|flat/.test(n)) return "hotel";
  if (/condom|residencial|edif[ií]cio|villag|club/.test(n)) return "condominio";
  if (/^4729|^4711|^4712|^4721|^4723/.test(cnae) || /conveni|mercad|minimerc|empor/.test(n)) return "conveniencia";
  return "condominio";
}
const NOME_SEG: Record<string, string> = { condominio: "Mercadinho de condomínio", conveniencia: "Loja de conveniência", hotel: "Hotel ou pousada", empresa: "Empresa (copa e lanches)" };
const LIMITE_SEG: Record<string, number> = { condominio: 120, conveniencia: 144, hotel: 60, empresa: 50 };

// MEI sem nome fantasia: a razão social traz o número do CNPJ na frente ("52.110.438 FULANA") ou o CPF no fim.
// Esse número não pode virar o nome do negócio (aparece no caixa e no app do cliente).
function semNumero(razao: string) {
  const n = razao.replace(/^\d{2}\.?\d{3}\.?\d{3}\s+/, "").replace(/\s+\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/, "").trim();
  return n || razao;
}

async function receita(cnpj: string) {
  const r = await fetch("https://brasilapi.com.br/api/cnpj/v1/" + cnpj, { signal: AbortSignal.timeout(7000) });
  if (r.status === 404) return { naoExiste: true } as const;
  if (!r.ok) return null;
  const j = await r.json();
  const uf = texto(j.uf, 2).toUpperCase();
  const end = [texto(j.descricao_tipo_de_logradouro ? `${j.descricao_tipo_de_logradouro} ${j.logradouro}` : j.logradouro, 120), texto(j.numero, 10), texto(j.bairro, 60)].filter(Boolean).join(", ");
  const cidade = texto(j.municipio, 60);
  const razao = texto(j.razao_social, 120), fantasia = texto(j.nome_fantasia, 60) || semNumero(razao).slice(0, 60).trim();
  const cnae = String(j.cnae_fiscal ?? "");
  return {
    razao, fantasia, uf, cidade, cnae, cnae_nome: texto(j.cnae_fiscal_descricao, 120),
    endereco: [end, cidade && uf ? `${cidade}/${uf}` : cidade].filter(Boolean).join(" · ").slice(0, 200),
    situacao: texto(j.descricao_situacao_cadastral, 30),
    segmento: segmentoDe(cnae, `${razao} ${fantasia}`),
  };
}

Deno.serve(async (req) => {
  C = cors(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: C });
  if (req.method !== "POST") return erro("use POST", 405);
  let b: Record<string, any>;
  try { b = await req.json(); } catch { return erro("Pedido inválido"); }
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "sem-ip";
  const ipHash = await sha256("pagnow-teste:" + ip);

  // ---------- Inteligência: lê o CNPJ e sugere o cadastro ----------
  if (b.acao === "cnpj") {
    const cnpj = soDig(b.cnpj);
    if (!cnpjValido(cnpj)) return erro("CNPJ inválido. Confira os números.");
    let r;
    try { r = await receita(cnpj); } catch { r = null; }
    if (!r) return erro("A Receita não respondeu agora. Preencha os dados à mão ou tente de novo.", 503);
    if ("naoExiste" in r) return erro("CNPJ não encontrado na Receita.", 404);
    const { data: ja } = await db.from("empresas").select("id").eq("cnpj", cnpj).maybeSingle();
    const { count } = await db.from("catalogo_modelo").select("ean", { count: "exact", head: true });
    return json({ ...r, segmento_nome: NOME_SEG[r.segmento], ja_cliente: !!ja, mix: Math.min(LIMITE_SEG[r.segmento], count ?? 0), fuso: FUSO[r.uf] ?? "America/Sao_Paulo" });
  }

  // ---------- cria o teste ----------
  if (b.acao === "criar") {
    if (texto(b.site, 50)) return json({ ok: true }); // campo-isca: robô preencheu
    // sem escolha clara não cria nada: antes, qualquer falha virava demonstração sem a pessoa saber
    if (b.modo !== "loja" && b.modo !== "simulado") return erro("Escolha como você quer testar: na sua loja ou na demonstração");
    const modo: "loja" | "simulado" = b.modo;
    const nome = texto(b.nome, 80), email = texto(b.email, 120).toLowerCase(), senha = String(b.senha ?? "");
    const telDig = soDig(b.telefone), tel = (telDig.length > 11 && telDig.startsWith("55") ? telDig.slice(2) : telDig).slice(0, 11), cnpj = soDig(b.cnpj);
    const segmento = SEGMENTOS.includes(b.segmento) ? b.segmento : "condominio";
    const produtos = b.produtos === "inteligencia"; // loja de verdade nasce zerada, a não ser que a pessoa peça o mix
    if (nome.length < 3) return erro("Informe seu nome");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return erro("E-mail inválido");
    if (senha.length < 8) return erro("A senha precisa ter pelo menos 8 caracteres");
    if (tel.length < 10) return erro("Informe um WhatsApp com DDD");
    if (b.aceite !== true) return erro("Para continuar, aceite os termos de uso");
    if (modo === "loja" && !cnpjValido(cnpj)) return erro("Para usar na sua loja de verdade, informe o CNPJ");
    if (cnpj && !cnpjValido(cnpj)) return erro("CNPJ inválido");

    const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count: doIp } = await db.from("teste_cadastros").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("criado_em", desde);
    if ((doIp ?? 0) >= 3) return erro("Muitos cadastros a partir desta conexão hoje. Fale com a gente no WhatsApp.", 429);

    if (cnpj) {
      const { data: ja } = await db.from("empresas").select("id").eq("cnpj", cnpj).maybeSingle();
      if (ja) return erro("Este CNPJ já tem conta no PagNow. Entre pelo Painel com o login do dono.", 409);
    }
    // dados oficiais quando há CNPJ; senão, o que a pessoa digitou
    let razao = texto(b.razao, 120), fantasia = texto(b.empresa, 60), uf = texto(b.uf, 2).toUpperCase(), endereco = texto(b.endereco, 200);
    if (cnpj) {
      try { const r = await receita(cnpj); if (r && !("naoExiste" in r)) { razao = r.razao || razao; fantasia = fantasia || r.fantasia; uf = r.uf || uf; endereco = endereco || r.endereco; } } catch { /* segue */ }
    }
    fantasia = fantasia || semNumero(razao).slice(0, 60).trim();
    if (!fantasia) return erro("Informe o nome do seu negócio");
    if (!razao) razao = fantasia;
    const lojaNome = texto(b.loja, 60) || (modo === "simulado" ? "Loja de demonstração" : fantasia);
    if (!/^[A-Z]{2}$/.test(uf)) return erro("Escolha o estado da loja");
    const fuso = FUSO[uf] ?? "America/Sao_Paulo";

    const { data: novo, error: eu } = await db.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { nome, telefone: tel, origem: "teste_gratis" } });
    if (eu || !novo?.user) return erro(/already|registered|exists/i.test(eu?.message ?? "") ? "Este e-mail já tem login no PagNow. Entre pelo Painel ou use outro e-mail." : "Não foi possível criar o login", 409);
    const uid = novo.user.id;
    let empId: string | null = null;
    const desfaz = async () => {
      if (empId) {
        for (const t of ["pagamentos", "venda_itens", "vendas"]) await db.from(t).delete().eq("empresa_id", empId);
        await db.from("empresas").delete().eq("id", empId);
      }
      await db.auth.admin.deleteUser(uid);
    };
    try {
      const ate = new Date(Date.now() + DIAS * 24 * 3600 * 1000).toISOString();
      const { data: emp, error: ee } = await db.from("empresas").insert({
        razao_social: razao, cnpj: cnpj || cnpjDemo(),
        nome_exibicao: fantasia, uf, fuso, plano: "gestao_financeiro",
        licenca: "teste", teste_ate: ate, teste_modo: modo,
        agente: { onboarding: { responsavel: nome, telefone: tel, origem: "teste_gratis", segmento } },
      }).select("id").single();
      if (ee || !emp) throw new Error("empresa: " + (ee?.message ?? ""));
      empId = emp.id;
      const { error: em } = await db.from("membros").insert({ empresa_id: emp.id, user_id: uid, papel: "dono" });
      if (em) throw new Error("membro: " + em.message);
      const { data: loja, error: el } = await db.from("locais").insert({
        empresa_id: emp.id, tipo: "loja", nome: lojaNome, endereco: endereco || null, fuso,
        teste: modo === "simulado", sem_estoque: modo === "simulado" ? "apagado" : "so_estoque",
      }).select("id, nome").single();
      if (el || !loja) throw new Error("loja: " + (el?.message ?? ""));
      await db.from("locais").insert({ empresa_id: emp.id, tipo: "cd", nome: "Estoque central", fuso });
      await db.from("grupos_fiscais").insert([
        { empresa_id: emp.id, nome: "Com ST (CSOSN 500 · CFOP 5405) · PIS/COFINS 49", csosn: "500", cfop_saida: "5405", cst_pis_cofins: "49" },
        { empresa_id: emp.id, nome: "Com ST (CSOSN 500 · CFOP 5405) · PIS/COFINS 04 monofásico", csosn: "500", cfop_saida: "5405", cst_pis_cofins: "04" },
        { empresa_id: emp.id, nome: "Sem ST (CSOSN 102 · CFOP 5102) · PIS/COFINS 49", csosn: "102", cfop_saida: "5102", cst_pis_cofins: "49" },
      ]);

      // mix inicial (e vendas de demonstração no simulado)
      let nProd = 0;
      if (produtos || modo === "simulado") {
        const { data: fotos, error: es } = await db.rpc("teste_semear", { p_empresa: emp.id, p_loja: loja.id, p_segmento: segmento, p_demo: modo === "simulado", p_limite: LIMITE_SEG[segmento] });
        if (es) throw new Error("mix: " + es.message);
        const lista = (fotos ?? []) as { out_produto: string; out_foto: string }[];
        nProd = lista.length;
        // cópia das fotos padronizadas para a pasta da empresa nova (10 de cada vez)
        const linhas: any[] = [];
        for (let i = 0; i < lista.length; i += 10) {
          await Promise.all(lista.slice(i, i + 10).map(async (f) => {
            const destino = `${emp.id}/${f.out_produto}/padrao-${Date.now()}.jpg`;
            const { error } = await db.storage.from("produtos").copy(f.out_foto, destino);
            if (!error) linhas.push({ empresa_id: emp.id, produto_id: f.out_produto, path: destino, principal: true, ordem: 0, padrao: 1 });
          }));
        }
        if (linhas.length) await db.from("produto_fotos").insert(linhas);
      }

      // código para ligar o caixa (72 h, uso único)
      const ALF = "ACDEFHJKMNPRTUVWXY34679";
      const codigo = [...crypto.getRandomValues(new Uint32Array(8))].map((n) => ALF[n % ALF.length]).join("");
      await db.from("dispositivo_ativacoes").insert({ empresa_id: emp.id, codigo_hash: await sha256(codigo), expira_em: new Date(Date.now() + 72 * 3600 * 1000).toISOString() });

      await db.from("teste_cadastros").insert({ ip_hash: ipHash, email, nome, telefone: tel, empresa_id: emp.id, modo, segmento, origem: texto(b.origem, 80) || null });
      return json({ ok: true, email, modo, ate, loja, produtos: nProd, codigo_caixa: codigo.slice(0, 4) + "-" + codigo.slice(4) });
    } catch (e) {
      console.error("teste criar", String(e));
      await desfaz();
      return erro("Não foi possível montar o teste agora. Tente de novo em instantes.", 500);
    }
  }

  return erro("ação desconhecida");
});
