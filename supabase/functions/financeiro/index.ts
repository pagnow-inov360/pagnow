// Financeiro › Recebíveis: busca na adquirente cada pagamento recebido (valor, taxa real, líquido, quando cai,
// se já caiu) e confere com as vendas do PagNow. Grava em "recebiveis"; o Painel só lê.
// Chamadas:
//  - Painel (dono ou gerente): { acao: "sincronizar", dias?: número }  → sincroniza a própria empresa
//  - Banco, de 2 em 2 horas (recebiveis_chamar, cabeçalho x-beep-interno): { acao: "sincronizar_empresa", empresa }
// Mercado Pago: GET /v1/payments/search (do mais novo ao início da janela) e /v1/payments/{id} para o que estava a receber.
// Stone e outras adquirentes entram aqui com o mesmo formato de linha (etapa 5).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { casaPeloNsu, conferir, inicioBusca, lerPagamentoMp, type Recebivel } from "../_shared/recebiveis.ts";
import { segredosPagamento } from "../_shared/segredos.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (m: string, s = 400) => json({ erro: m }, s);
function igual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const pedacos = <T>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

async function mp(token: string, caminho: string) {
  const r = await fetch("https://api.mercadopago.com" + caminho, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "O Mercado Pago recusou a credencial. Confira o Access Token em Aparelhos › Pagamento." : `Mercado Pago respondeu ${r.status}`);
  return j;
}

const STATUS_VALEM = new Set(["approved", "refunded", "charged_back", "in_mediation"]);
type Cob = { id: string; empresa_id: string; local_id: string | null; venda_id: string | null; status: string; valor: number; forma: string; criado_em: string };

async function sincronizarMp(emp: string, dias: number | null) {
  const agora = Date.now();
  const cred = await segredosPagamento(db, emp, "mercadopago");
  if (!cred?.access_token) return { ok: false, erro: "Mercado Pago não cadastrado" };
  const { data: sync } = await db.from("recebiveis_sync").select("ultima_em").eq("empresa_id", emp).eq("provedor", "mercadopago").maybeSingle();
  await db.from("recebiveis_sync").upsert({ empresa_id: emp, provedor: "mercadopago", ultima_em: sync?.ultima_em ?? null, tentativa_em: new Date(agora).toISOString() }, { onConflict: "empresa_id,provedor" });
  const inicio = inicioBusca(sync?.ultima_em ?? null, dias, agora);
  // conta do Mercado Pago usada por mais de uma empresa do PagNow (ex.: cliente em teste com a conta de outra):
  // o que não tem venda ligada pertence só à empresa mais antiga, para uma não ver o movimento da outra.
  // Na dúvida (consulta falhou), não grava o que está sem venda: a próxima rodada tenta de novo.
  let donaDaConta = false;
  const { data: minha, error: e1 } = await db.from("integracoes_pagamento_dados").select("conta_id").eq("empresa_id", emp).eq("provedor", "mercadopago").maybeSingle();
  if (!e1 && !minha?.conta_id) donaDaConta = true;
  else if (!e1) {
    const { data: donas, error: e2 } = await db.from("integracoes_pagamento_dados").select("empresa_id").eq("provedor", "mercadopago").eq("conta_id", minha!.conta_id);
    const { data: antiga, error: e3 } = await db.from("empresas").select("id").in("id", (donas ?? []).map((d) => d.empresa_id)).order("criado_em").limit(1);
    donaDaConta = !e2 && !e3 && antiga?.[0]?.id === emp;
  }
  try {
    // 1) pagamentos criados desde o início da janela, do mais novo para o mais velho.
    // Não usa o filtro "range" do Mercado Pago: com ele a busca deixa de fora os pagamentos da Point (testado em 06/12/2026).
    const lidos: Recebivel[] = [];
    const referencia = new Map<string, string | null>();
    const inicioMs = Date.parse(inicio);
    let offset = 0, total = 0, chegou = false;
    do {
      const q = new URLSearchParams({ sort: "date_created", criteria: "desc", limit: "100", offset: String(offset) });
      const j = await mp(cred.access_token, "/v1/payments/search?" + q);
      total = Number(j?.paging?.total) || 0;
      const res = j?.results ?? [];
      for (const p of res) {
        if (Date.parse(p?.date_created ?? "") < inicioMs) { chegou = true; continue; }
        const r = lerPagamentoMp(p, agora); if (r) { lidos.push(r); referencia.set(r.id_externo, p.external_reference ?? null); }
      }
      offset += 100;
      if (res.length < 100) break; // fim da lista (o "total" do Mercado Pago muda de uma página para outra)
    } while (!chegou && offset < 10_000 && Date.now() - agora < 45_000);
    // a busca é só um atalho: o que ela deixar de fora o passo 3 procura uma a uma
    chegou = true;

    // 2) liga cada pagamento à cobrança do PagNow (pela referência "beep<id>" que o PagNow manda ao cobrar)
    const ids = [...new Set(lidos.map((r) => r.cobranca_id).filter(Boolean))] as string[];
    const cobs = new Map<string, Cob>();
    for (const p of pedacos(ids, 200)) {
      const { data } = await db.from("cobrancas_cartao").select("id,empresa_id,local_id,venda_id,status,valor,forma,criado_em").in("id", p);
      for (const c of (data ?? []) as Cob[]) cobs.set(c.id, c);
    }
    // sem referência: procura a cobrança pelo número do pagamento (Point Pro 3)
    const semRef = lidos.filter((r) => !r.cobranca_id && !referencia.get(r.id_externo));
    for (const p of pedacos(semRef, 200)) {
      const { data } = await db.from("cobrancas_cartao").select("id,empresa_id,local_id,venda_id,status,valor,forma,criado_em,nsu").eq("provedor", "mercadopago").in("nsu", p.map((r) => r.id_externo));
      for (const c of (data ?? []) as (Cob & { nsu: string | null })[]) {
        const r = p.find((x) => casaPeloNsu(x, referencia.get(x.id_externo), c));
        if (r) { r.cobranca_id = c.id; cobs.set(c.id, c); }
      }
    }
    const linhas = [];
    for (const r of lidos) {
      const c = r.cobranca_id ? cobs.get(r.cobranca_id) ?? null : null;
      if (c && c.empresa_id !== emp) continue; // conta do Mercado Pago usada por outra empresa do PagNow
      if (!c && !donaDaConta) continue;
      linhas.push({ ...r, cobranca_id: c?.id ?? null, empresa_id: emp, local_id: c?.local_id ?? null, venda_id: c?.venda_id ?? null, conferencia: conferir(r, c), atualizado_em: new Date().toISOString() });
    }
    for (const p of pedacos(linhas, 500)) {
      const { error } = await db.from("recebiveis").upsert(p, { onConflict: "empresa_id,provedor,id_externo" });
      if (error) throw new Error("gravar: " + error.message);
    }
    const achadas = linhas.map((l) => l.cobranca_id).filter(Boolean) as string[];
    for (const p of pedacos(achadas, 200)) await db.from("recebiveis").delete().eq("empresa_id", emp).in("id_externo", p.map((i) => "cob:" + i));

    // 3) vendas do PagNow que a busca não trouxe: a busca do Mercado Pago não é confiável para listar tudo
    // (em 06/12/2026 a mesma busca respondeu ora 127, ora 234 pagamentos). Cada cobrança da janela que ficou
    // de fora é procurada uma a uma (pelo id do pagamento ou pela referência "beep<id>").
    // Aprovada no PagNow e não achada depois de 2 h = "não achada na adquirente".
    // Cancelada no PagNow mas paga no Mercado Pago = "pago sem venda" (o cliente pagou e levou sem a venda valer).
    const { data: cands } = await db.from("cobrancas_cartao").select("id,empresa_id,local_id,venda_id,status,valor,forma,criado_em,nsu")
      .eq("empresa_id", emp).eq("provedor", "mercadopago").in("status", ["aprovado", "estornado", "cancelado", "expirado", "recusado"])
      .gte("criado_em", inicio).lte("criado_em", new Date(agora - 10 * 60_000).toISOString()).order("criado_em", { ascending: false }).limit(5000);
    const vistos = new Set(achadas);
    const faltam: (Cob & { nsu: string | null })[] = [];
    for (const p of pedacos(((cands ?? []) as (Cob & { nsu: string | null })[]).filter((c) => !vistos.has(c.id)), 200)) {
      const { data: tem } = await db.from("recebiveis").select("cobranca_id").eq("empresa_id", emp).in("cobranca_id", p.map((c) => c.id)).not("id_externo", "like", "cob:%");
      const ja = new Set((tem ?? []).map((t) => t.cobranca_id));
      faltam.push(...p.filter((c) => !ja.has(c.id)));
    }
    const semPar: Cob[] = [];
    let procurados = 0, acabouTempo = false;
    for (const c of faltam) {
      if (Date.now() - agora > 75_000 || procurados >= 250) { acabouTempo = true; break; }
      procurados++;
      const ref = "beep" + c.id.replace(/-/g, "");
      let pag: any = null;
      try {
        if (c.nsu && /^\d{6,}$/.test(c.nsu)) {
          const p = await mp(cred.access_token, "/v1/payments/" + c.nsu);
          const lido = lerPagamentoMp(p, agora);
          if (p?.external_reference === ref || (lido && casaPeloNsu(lido, p?.external_reference, c))) pag = p;
        }
        if (!pag) {
          const j = await mp(cred.access_token, "/v1/payments/search?external_reference=" + encodeURIComponent(ref));
          const res = (j?.results ?? []) as any[];
          pag = res.find((p) => p?.status === "approved") ?? res.find((p) => STATUS_VALEM.has(p?.status)) ?? null;
        }
      } catch (_) { pag = null; }
      const r = pag ? lerPagamentoMp(pag, agora) : null;
      if (r) {
        const { error } = await db.from("recebiveis").upsert({ ...r, cobranca_id: c.id, empresa_id: emp, local_id: c.local_id, venda_id: c.venda_id, conferencia: conferir(r, c), atualizado_em: new Date().toISOString() }, { onConflict: "empresa_id,provedor,id_externo" });
        if (!error) await db.from("recebiveis").delete().eq("empresa_id", emp).eq("id_externo", "cob:" + c.id);
      } else if (c.status === "aprovado" && Date.parse(c.criado_em) < agora - 2 * 3600_000) semPar.push(c);
    }
    if (semPar.length) {
      await db.from("recebiveis").upsert(semPar.map((c) => ({
        empresa_id: emp, provedor: "mercadopago", id_externo: "cob:" + c.id, cobranca_id: c.id, local_id: c.local_id, venda_id: c.venda_id,
        forma: c.forma === "pix" || c.forma === "debito" || c.forma === "credito" ? c.forma : "outro", data_venda: c.criado_em,
        valor_bruto: c.valor, taxa: 0, liquido: 0, status: "nao_encontrado", status_origem: null, conferencia: "nao_achado_na_adquirente", atualizado_em: new Date().toISOString(),
      })), { onConflict: "empresa_id,provedor,id_externo" });
    }
    if (acabouTempo) chegou = false; // termina de procurar na próxima rodada, com a mesma janela

    // 4) o que estava para cair e já passou da data: confere um a um
    const { data: vencidos } = await db.from("recebiveis").select("id_externo").eq("empresa_id", emp).eq("provedor", "mercadopago").eq("status", "a_receber")
      .lt("previsto_para", new Date(agora - 3600_000).toISOString()).limit(60);
    let conferidos = 0;
    for (const v of vencidos ?? []) {
      if (Date.now() - agora > 100_000 || !/^\d+$/.test(v.id_externo)) continue;
      const r = lerPagamentoMp(await mp(cred.access_token, "/v1/payments/" + v.id_externo), Date.now());
      if (!r) continue;
      await db.from("recebiveis").update({ status: r.status, liberado_em: r.liberado_em, previsto_para: r.previsto_para, taxa: r.taxa, liquido: r.liquido, status_origem: r.status_origem, atualizado_em: new Date().toISOString() })
        .eq("empresa_id", emp).eq("provedor", "mercadopago").eq("id_externo", v.id_externo);
      conferidos++;
    }

    const completo = chegou;
    await db.from("recebiveis_sync").upsert({ empresa_id: emp, provedor: "mercadopago", ultima_em: completo ? new Date(agora).toISOString() : sync?.ultima_em ?? null, tentativa_em: new Date(agora).toISOString(), erro: completo ? null : "Busca parcial: muitos pagamentos, continua na próxima", lidos: lidos.length }, { onConflict: "empresa_id,provedor" });
    return { ok: true, lidos: lidos.length, gravados: linhas.length, procurados, sem_par: semPar.length, conferidos, desde: inicio, completo };
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).slice(0, 300);
    await db.from("recebiveis_sync").upsert({ empresa_id: emp, provedor: "mercadopago", ultima_em: sync?.ultima_em ?? null, tentativa_em: new Date(agora).toISOString(), erro: msg }, { onConflict: "empresa_id,provedor" });
    return { ok: false, erro: msg };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return erro("use POST", 405);
  let b: Record<string, any> = {};
  try { b = await req.json(); } catch { /* vazio */ }

  const interno = req.headers.get("x-beep-interno") || "";
  if (interno) {
    const { data: chave } = await db.rpc("fiscal_chave_interna");
    if (!chave || !igual(interno, String(chave))) return erro("Não autorizado", 401);
    // o banco chama uma vez por empresa (cada uma pode levar até ~100 s)
    if (b.acao !== "sincronizar_empresa" || typeof b.empresa !== "string" || !/^[0-9a-f-]{36}$/i.test(b.empresa)) return erro("Ação desconhecida");
    return json(await sincronizarMp(b.empresa, null));
  }

  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = tok ? await db.auth.getUser(tok) : { data: { user: null } };
  if (!u?.user) return erro("Entre no painel de gestão de novo", 401);
  // quem tem mais de uma empresa manda a que está aberta no Painel; só vale se for membro dela
  let qm = db.from("membros").select("empresa_id").eq("user_id", u.user.id).eq("ativo", true).in("papel", ["dono", "gerente"]);
  if (typeof b.empresa === "string" && /^[0-9a-f-]{36}$/i.test(b.empresa)) qm = qm.eq("empresa_id", b.empresa);
  const { data: m } = await qm.limit(1);
  const emp = m?.[0]?.empresa_id;
  if (!emp) return erro("Sem permissão", 403);

  if (b.acao === "sincronizar") {
    const { data: s } = await db.from("recebiveis_sync").select("tentativa_em").eq("empresa_id", emp).eq("provedor", "mercadopago").maybeSingle();
    if (s?.tentativa_em && Date.now() - Date.parse(s.tentativa_em) < 60_000) return erro("Já está atualizando. Tente de novo em um minuto.", 429);
    const dias = Number.isFinite(Number(b.dias)) && Number(b.dias) > 0 ? Math.min(120, Math.round(Number(b.dias))) : null;
    const r = await sincronizarMp(emp, dias);
    return r.ok ? json(r) : erro(r.erro ?? "Não foi possível atualizar", 502);
  }
  return erro("Ação desconhecida");
});
