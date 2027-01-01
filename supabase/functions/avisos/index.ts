// Avisos da inteligência no celular (notificação do Painel instalado).
// - "diario": chamado pelo banco todo dia às 8h de Fortaleza. Para cada empresa com aparelhos cadastrados,
//   manda o resumo da inteligência (última análise salva pelo Painel), compras e contas que vencem.
// - "teste": a própria pessoa logada pede um aviso de teste nos aparelhos dela.
// - "diario" inclui a conferência dos caixas (quiosque, bateria, maquininha, sinal).
// - "diario" inclui os 3 alarmes de vencimento dos produtos nas lojas (produto_validades): 1 semana antes,
//   48 horas antes e no dia do vencimento (vencido). Cada alarme se repete todo dia até o lote ser marcado
//   no Painel como "Vendido" ou "Retirado da loja".
// - "caixa": chamado pelo banco (caixas_alerta, a cada minuto) quando um caixa da loja fica 3 min sem sinal e quando volta;
//   também a bateria do tablet abaixo de 20% sem carregar (evento "bateria", chamado pela função caixa_bateria);
//   também o alarme antifurto e o bloqueio facial (evento "rosto"), chamados pela função pdv.
// - "sem_foto": chamado pelo banco a cada 30 min (8h às 20h). Procura pelo código de barras a foto dos produtos ativos
//   novos sem foto e grava se achar; depois avisa, num aviso só por empresa, quais continuam sem foto.
// - E-mail (segundo caminho, sem custo, pela conta da função "email"): caixa fora do ar há 15 min e quando volta ("caixa" com
//   canal "email", chamado por caixas_email), alarme do tablet quando nenhum celular recebeu, loja parada há dias e
//   cópia noturna do banco atrasada (estas duas no "diario"). O dono desliga em Configurações › Avisos (avisos.email).
// O dono decide em Configurações › Avisos se a empresa recebe, quem recebe (dono, gerente) e quais tipos.
// A chave privada das notificações fica só no servidor (segredo VAPID_PRIVATE ou cofre do banco).
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { emailOk, enviar as enviarCarta } from "../_shared/smtp.ts";
import { type AvisoEmail, backupAtrasado, cartaAviso, diaDeLembrar, diasParado, paradosDeVerdade } from "../_shared/aviso-email.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const PUBLICA = "BLzX5j5PkB1yyecilY6cujpbCFVzKLFvM2Cmqo96UZYwktpE8ZwpuImyMeLmdGS81hu8k6iBHDCJJ6p3Cd51vmg";
const URL_PAINEL = "https://app.pagnow.com.br/gestao/";
// empresa dona da plataforma (Beep): só ela recebe a conferência de segurança do sistema
const EMPRESA_PLATAFORMA = "2b4265fe-98e0-4725-9cbb-d612537f3e9d";
const PADRAO = { ativo: true, email: true, papeis: { dono: true, gerente: true }, tipos: { estrategico: true, vencimentos: true, validade: true, abastecimento: true, caixa: true, fotos: true } };

function igual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const hojeFortaleza = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
const somaDias = (d: string, n: number) => new Date(new Date(d + "T12:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);
const brlC = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

type Aviso = { chave: string; tipo: "estrategico" | "vencimentos" | "validade" | "abastecimento" | "caixa" | "fotos"; titulo: string; texto: string; tela: string };
type Assin = { id: string; empresa_id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

async function configurar() {
  // chave privada: segredo da função ou, se não houver, o cofre do banco (avisos_vapid)
  let priv = Deno.env.get("VAPID_PRIVATE") || "";
  if (!priv) { const { data } = await db.rpc("avisos_vapid"); priv = String(data || ""); }
  if (!priv) throw new Error("chave das notificações não cadastrada");
  webpush.setVapidDetails("https://app.pagnow.com.br", PUBLICA, priv);
}

async function enviar(a: Assin, av: { titulo: string; texto: string; tela: string; chave: string }) {
  try {
    await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
      JSON.stringify({ title: av.titulo, body: av.texto, url: URL_PAINEL + "#" + av.tela, tag: av.chave }), { TTL: 6 * 3600 });
    await db.from("push_assinaturas").update({ ultimo_envio: new Date().toISOString() }).eq("id", a.id);
    return true;
  } catch (e) {
    const st = (e as { statusCode?: number }).statusCode;
    // aparelho desinstalou ou recusou: tira da lista para não tentar de novo
    if (st === 404 || st === 410) await db.from("push_assinaturas").delete().eq("id", a.id);
    return false;
  }
}

// ---------------- e-mail ----------------
const PORQUE = "Você recebe este e-mail porque é dono(a) ou gerente no PagNow. Para parar, abra o Painel › Configurações › Avisos e IA e desmarque “Avisar também por e-mail”.";
async function contaEmail() {
  const { data, error } = await db.rpc("email_segredo");
  const c = Array.isArray(data) ? data[0] : data;
  if (error || !c?.senha) { console.error("avisos: e-mail de envio não está ligado"); return null; }
  return { host: "smtp.titan.email", porta: 465, usuario: String(c.usuario), senha: String(c.senha) };
}
async function mandarPara(userId: string, carta: ReturnType<typeof cartaAviso>, conta: NonNullable<Awaited<ReturnType<typeof contaEmail>>>) {
  const { data: u } = await db.auth.admin.getUserById(userId);
  const para = u?.user?.email;
  if (!emailOk(para)) return false;
  try { await enviarCarta(conta, { de: "PagNow", para, ...carta }); return true; }
  catch (e) { console.error("avisos e-mail", String((e as Error)?.message ?? e)); return false; }
}
// para dono e gerente da empresa, respeitando o que o dono marcou. chaveDia: no máximo um por pessoa por dia
async function emailDaEmpresa(empId: string, cfg: typeof PADRAO, av: AvisoEmail, chaveDia?: string) {
  if (!cfg.ativo || cfg.email === false || (cfg.tipos as Record<string, boolean>)?.caixa === false) return 0;
  const { data: membros } = await db.from("membros").select("user_id,papel").eq("empresa_id", empId).eq("ativo", true).in("papel", ["dono", "gerente"]);
  const quem = (membros || []).filter((m) => (cfg.papeis as Record<string, boolean>)?.[m.papel as string] !== false);
  if (!quem.length) return 0;
  const conta = await contaEmail();
  if (!conta) return 0;
  const carta = cartaAviso(av);
  let n = 0;
  for (const m of quem) {
    if (chaveDia) {
      const { error } = await db.from("avisos_enviados").insert({ empresa_id: empId, user_id: m.user_id, chave: chaveDia, dia: hojeFortaleza() });
      if (error) continue;
    }
    if (await mandarPara(m.user_id, carta, conta)) n++;
  }
  return n;
}
const cfgDa = (intel: unknown) => ({ ...PADRAO, ...((intel as Record<string, unknown>)?.avisos as object || {}) }) as typeof PADRAO;

// loja com todos os caixas sem sinal há mais de um dia: o aviso da hora já passou e ninguém agiu
async function lojasParadas() {
  const agora = Date.now();
  const { data } = await db.from("dispositivos").select("id,empresa_id,local_id,ultimo_sinal,locais!inner(nome,ativo,tipo,teste)")
    .eq("ativo", true).eq("vendedor", false).gt("ultimo_sinal", new Date(agora - 90 * 86400000).toISOString());
  const caixas = ((data || []) as any[]).filter((d) => d.locais?.ativo && d.locais?.tipo === "loja" && !d.locais?.teste);
  const parados = paradosDeVerdade(caixas, agora).map((d) => ({ ...d, dias: diasParado(d.ultimo_sinal, agora) }));
  let emails = 0;
  for (const empId of [...new Set(parados.map((d) => d.empresa_id as string))]) {
    const l = parados.filter((d) => d.empresa_id === empId);
    if (!l.some((d) => diaDeLembrar(d.dias))) continue;
    const { data: emp } = await db.from("empresas").select("inteligencia").eq("id", empId).maybeSingle();
    emails += await emailDaEmpresa(empId, cfgDa(emp?.inteligencia), {
      titulo: l.length === 1 ? `Caixa parado: ${l[0].locais.nome}` : `${l.length} lojas com o caixa parado`,
      texto: "O tablet não manda sinal há mais de um dia. Confira a energia, o Wi-Fi e se o PagNow está aberto na tela.",
      itens: l.map((d) => `${d.locais.nome}: sem sinal desde ${dia(d.ultimo_sinal)} às ${hora(d.ultimo_sinal)} (${d.dias} ${d.dias === 1 ? "dia" : "dias"})`),
      url: URL_PAINEL + "#cx", porque: "Se o tablet foi trocado, desative o antigo em Vender › Caixas e segurança. " + PORQUE,
    }, "email-parado");
  }
  return emails;
}

// cópia noturna do banco: o GitHub grava em backup_noturno quando termina bem. Sem registro novo, a equipe PagNow é avisada.
async function backupParado(horas = 24): Promise<string | null> {
  const { data, error } = await db.from("backup_noturno").select("feito_em").order("feito_em", { ascending: false }).limit(1).maybeSingle();
  if (error) return null; // tabela ainda não criada
  const ultima = (data?.feito_em as string) ?? null;
  return backupAtrasado(ultima, Date.now(), horas) ? (ultima ? `A última cópia boa do banco é de ${dia(ultima)} às ${hora(ultima)}.` : "Nenhuma cópia do banco foi registrada.") : null;
}
async function avisarBackup() {
  const falta = await backupParado();
  if (!falta) return 0;
  const conta = await contaEmail();
  if (!conta) return 0;
  const carta = cartaAviso({ titulo: "Cópia de segurança do PagNow atrasada", texto: `${falta} Abra o link, veja o motivo da última falha e toque em “Run workflow” para fazer outra.`,
    botao: "Ver as cópias", url: "https://github.com/pagnow-inov360/pagnow-backups/actions/workflows/backup.yml", porque: "Este aviso vai para a equipe PagNow todo dia, às 15h30, até a cópia voltar." });
  const { data: equipe } = await db.from("kit_admins").select("user_id");
  let n = 0;
  for (const { user_id } of equipe || []) if (await mandarPara(user_id, carta, conta)) n++;
  return n;
}

async function avisosDaEmpresa(emp: { id: string; inteligencia: Record<string, unknown> | null }): Promise<Aviso[]> {
  const hoje = hojeFortaleza(), out: Aviso[] = [];
  // contas a pagar vencidas, de hoje e de amanhã
  const { data: cp } = await db.from("contas_pagar").select("valor,vencimento").eq("empresa_id", emp.id).is("pago_em", null).lte("vencimento", somaDias(hoje, 1)).limit(1000);
  if (cp?.length) {
    const venc = cp.filter((c) => c.vencimento < hoje), hj = cp.filter((c) => c.vencimento === hoje), am = cp.filter((c) => c.vencimento > hoje);
    const s = (l: typeof cp) => l.reduce((t, c) => t + Number(c.valor || 0), 0);
    const partes = [];
    if (hj.length) partes.push(`${hj.length} ${hj.length === 1 ? "vence" : "vencem"} hoje (${brl(s(hj))})`);
    if (am.length) partes.push(`${am.length} amanhã (${brl(s(am))})`);
    if (venc.length) partes.push(`${venc.length} ${venc.length === 1 ? "vencida" : "vencidas"} (${brl(s(venc))})`);
    out.push({ chave: "vencimentos", tipo: "vencimentos", titulo: "Contas a pagar", texto: partes.join(" · "), tela: "cp" });
  }
  // alarmes de vencimento dos produtos nas lojas
  out.push(...await alarmesValidade(emp.id, hoje));
  // resumo da inteligência: a última análise que o Painel salvou (vale por 3 dias)
  const r = (emp.inteligencia?.resumo_avisos || null) as null | { em: string; falta: number; perdaDia: number; compraValor: number; compraItens: number; compraUrgente: number; abs: number; top: string[] };
  if (r && Date.now() - new Date(r.em).getTime() < 3 * 86400000) {
    if (r.falta > 0) out.push({ chave: "falta", tipo: "estrategico", titulo: `${r.falta} ${r.falta === 1 ? "produto em falta" : "produtos em falta"} nas lojas`, texto: (r.top?.[0] ? r.top[0] + ". " : "") + `Perda estimada de ${brl(Math.round(r.perdaDia || 0))} por dia.`, tela: "int" });
    if (r.abs > 0 || r.compraItens > 0) {
      const t = [];
      if (r.abs > 0) t.push(`${r.abs} produtos para levar às lojas`);
      if (r.compraItens > 0) t.push(`pedido de compra sugerido de ${brl(Math.round(r.compraValor || 0))}${r.compraUrgente ? ` (${r.compraUrgente} urgentes)` : ""}`);
      out.push({ chave: "abastecimento", tipo: "abastecimento", titulo: "Abastecimento e compras", texto: t.join(" e ") + ".", tela: "ini" });
    }
  }
  // produtos ativos ainda sem foto (o caixa mostra só o nome)
  const { data: sf } = await db.rpc("produtos_sem_foto");
  const meus = ((sf || []) as { empresa_id: string; nome: string }[]).filter((p) => p.empresa_id === emp.id);
  if (meus.length) out.push({ chave: "sem-foto", tipo: "fotos", titulo: meus.length === 1 ? `Produto sem foto: ${meus[0].nome}` : `${meus.length} produtos sem foto`, texto: (meus.length > 1 ? nomes(meus.map((p) => p.nome)) + ". " : "") + "No caixa eles aparecem sem imagem. Toque para pôr a foto.", tela: "ini" });
  // conferência diária dos caixas das lojas: está tudo ligado?
  const cx = await conferirCaixas(emp.id);
  if (cx) out.push(cx);
  // segurança do sistema (banco inteiro): só para a empresa dona da plataforma, nunca para clientes
  if (emp.id === EMPRESA_PLATAFORMA) {
    const bk = await backupParado(30);
    if (bk) out.push({ chave: "backup-noturno", tipo: "caixa", titulo: "Cópia de segurança do PagNow atrasada", texto: bk, tela: "cfg" });
    const { data: pend, error } = await db.rpc("seguranca_conferencia");
    if (!error) {
      const l = ((pend || []) as unknown[]).map((x) => String(typeof x === "string" ? x : Object.values(x as object)[0] ?? "")).filter(Boolean);
      out.push(l.length
        ? { chave: "seguranca", tipo: "caixa", titulo: `Segurança: ${l.length} ${l.length === 1 ? "pendência" : "pendências"}`, texto: l.slice(0, 6).join(" ") + (l.length > 6 ? ` E mais ${l.length - 6}.` : ""), tela: "cfg" }
        : { chave: "seguranca", tipo: "caixa", titulo: "Segurança: tudo certo", texto: "Conferência diária do banco sem pendências.", tela: "cfg" });
    }
  }
  return out;
}

// Alarmes de vencimento: cada lote aberto (sem "Vendido" ou "Retirado da loja") entra num dos 3 alarmes pela data.
// 1 semana: faltam de 3 a 7 dias · 48 horas: faltam 1 ou 2 dias · vencido: vence hoje ou já venceu.
// O aviso diário repete o alarme todo dia até o lote ser resolvido no Painel (Estoque › Vencimentos).
const ALARMES = [
  { k: "vencido", min: -99999, max: 0 },
  { k: "48h", min: 1, max: 2 },
  { k: "semana", min: 3, max: 7 },
] as const;
async function alarmesValidade(empId: string, hoje: string): Promise<Aviso[]> {
  const { data, error } = await db.from("produto_validades")
    .select("produto_id,local_id,validade,qtd,produtos(nome),locais(nome),movimentacoes(desfeita_em)")
    .eq("empresa_id", empId).is("resolvido_em", null).lte("validade", somaDias(hoje, 7)).order("validade").limit(2000);
  if (error || !data?.length) return [];
  const dias = (v: string) => Math.round((Date.parse(v + "T12:00:00Z") - Date.parse(hoje + "T12:00:00Z")) / 86400000);
  const lotes = (data as any[]).filter((x) => !x.movimentacoes?.desfeita_em).map((x) => ({ ...x, n: dias(x.validade) }));
  const out: Aviso[] = [];
  for (const a of ALARMES) {
    const l = lotes.filter((x) => x.n >= a.min && x.n <= a.max);
    if (!l.length) continue;
    const itens = l.map((x) => `${x.produtos?.nome || "Produto"} (${x.locais?.nome || "loja"}, ${x.n < 0 ? `venceu ${dataBR(x.validade)}` : x.n === 0 ? "vence hoje" : dataBR(x.validade)})`);
    const lista = itens.slice(0, 4).join(", ") + (itens.length > 4 ? ` e mais ${itens.length - 4}` : "") + ".";
    const qt = `${l.length} ${l.length === 1 ? "produto" : "produtos"}`;
    if (a.k === "vencido") out.push({ chave: "validade-vencido", tipo: "validade", titulo: `VENCIDO: ${qt} na loja`, texto: `${lista} Retire da loja agora e marque como Retirado no Painel.`, tela: "venc" });
    else if (a.k === "48h") out.push({ chave: "validade-48h", tipo: "validade", titulo: `Vence em 48 horas: ${qt}`, texto: `${lista} Venda ou retire antes de vencer.`, tela: "venc" });
    else out.push({ chave: "validade-semana", tipo: "validade", titulo: `Vence em 1 semana: ${qt}`, texto: `${lista} Vale promoção para girar.`, tela: "venc" });
  }
  return out;
}
const dataBR = (v: string) => { const [, m, d] = v.split("-"); return `${d}/${m}`; };

// versão mais nova do app Android (release android-teste) e do sistema do caixa (sw.js publicado)
async function versoesAtuais(): Promise<{ app: string | null; sw: number | null }> {
  const r = { app: null as string | null, sw: null as number | null };
  try {
    const g = await fetch("https://api.github.com/repos/pagnow-inov360/pagnow/releases/tags/android-teste", { headers: { "User-Agent": "pagnow-avisos" }, signal: AbortSignal.timeout(8000) });
    if (g.ok) { const j = await g.json(); const m = /Vers[aã]o (\d+\.\d+\.\d+)/.exec(String(j?.body || "")); if (m) r.app = m[1]; }
  } catch { /* sem resposta: não confere a versão do app hoje */ }
  try {
    const w = await fetch("https://app.pagnow.com.br/sw.js", { signal: AbortSignal.timeout(8000) });
    if (w.ok) { const m = /beep-caixa-v(\d+)/.exec(await w.text()); if (m) r.sw = Number(m[1]); }
  } catch { /* idem */ }
  return r;
}
function cmpVersao(a: string, b: string) {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}

// Conferência dos caixas (todo dia às 8h): sinal, modo quiosque, bateria do Android, maquininha e app atualizado.
async function conferirCaixas(empId: string): Promise<Aviso | null> {
  const { data: ds } = await db.from("dispositivos").select("id,nome,local_id,ultimo_sinal,mp_terminal_id,connecttef_smartpos,maquininha_principal,tela,locais!inner(nome,ativo,tipo,teste)")
    .eq("empresa_id", empId).eq("ativo", true).gt("ultimo_sinal", new Date(Date.now() - 90 * 86400000).toISOString());
  const todos = (ds || []).filter((d: any) => d.locais?.ativo && d.locais?.tipo === "loja" && !d.locais?.teste) as any[];
  // mais de 7 dias sem sinal: só entra se a loja inteira parou (tablet trocado que ficou ativo no cadastro não conta)
  const parados = new Set(paradosDeVerdade(todos, Date.now()).map((d) => d.id));
  const caixas = todos.filter((d) => parados.has(d.id) || Date.now() - Date.parse(d.ultimo_sinal) < 7 * 86400000);
  if (!caixas.length) return null;
  const desde = new Date(Date.now() - 86400000).toISOString();
  const { data: sinais } = await db.from("point_sinais").select("dispositivo_id,chegou").in("dispositivo_id", caixas.map((d: any) => d.id)).gte("criado_em", desde).not("mp_order_id", "is", null);
  const { data: semResp } = await db.from("cobrancas_cartao").select("dispositivo_id").in("dispositivo_id", caixas.map((d: any) => d.id)).gte("criado_em", desde).like("erro", "Maquininha não respondeu%");
  const { data: semConf } = await db.from("cobrancas_cartao").select("dispositivo_id,terminal_id,valor").eq("empresa_id", empId).gte("criado_em", desde).eq("status_detail", "sem_confirmacao");
  const ult = await versoesAtuais();
  const linhas: string[] = [];
  for (const d of caixas as any[]) {
    const p: string[] = [];
    const info = d.tela?.info || null;
    if (Date.now() - Date.parse(d.ultimo_sinal) > 3 * 60000) p.push(`sem sinal desde ${dia(d.ultimo_sinal)} ${hora(d.ultimo_sinal)}`);
    if (!info || !info.q) p.push("não informou o modo quiosque (atualize o app do PagNow)");
    else {
      if (!info.q.ligado) p.push("modo quiosque desligado");
      else if (info.q.protecao !== "total") p.push("quiosque só na proteção básica");
      if (info.q.pausa) p.push("quiosque pausado");
      // sem estes ajustes o caixa não volta sozinho quando o Android fecha o app (atualização do WebView de madrugada) ou reinicia
      if (info.q.pin_android === true) p.push("tablet com PIN do Android (para na tela do PIN se reiniciar)");
      if (info.q.protecao !== "total" && info.q.abre_sozinho === false && info.q.sem_sobrepor !== true) p.push("falta a permissão \"sobrepor a outros apps\" (não volta sozinho)");
      if (info.q.protecao !== "total" && info.q.inicio_padrao === false) p.push("PagNow não é o app de início do tablet");
    }
    if (info && info.bat === false) p.push("bateria do Android com restrição (pode fechar o app)");
    if (info?.v && ult.app && cmpVersao(info.v, ult.app) < 0) p.push(`app desatualizado (${info.v}, a atual é ${ult.app})`);
    if (info?.sw && ult.sw && info.sw < ult.sw && Date.now() - Date.parse(d.tela?.info_em || 0) < 2 * 3600000) p.push("sistema do caixa desatualizado (não recarregou a versão nova)");
    const temMaq = d.maquininha_principal === "connecttef" ? !!d.connecttef_smartpos : !!d.mp_terminal_id;
    if (!temMaq) p.push("sem maquininha ligada");
    const falhas = (sinais || []).filter((x: any) => x.dispositivo_id === d.id && !x.chegou).length;
    if (falhas) p.push(`maquininha não respondeu ${falhas} ${falhas === 1 ? "vez" : "vezes"} nas últimas 24 h`);
    const semR = (semResp || []).filter((x: any) => x.dispositivo_id === d.id).length;
    if (semR) p.push(`maquininha não pegou ${semR} ${semR === 1 ? "compra" : "compras"} a tempo nas últimas 24 h`);
    const conf = (semConf || []).filter((x: any) => x.dispositivo_id === d.id || (!x.dispositivo_id && x.terminal_id === d.connecttef_smartpos));
    if (conf.length) p.push(`${conf.length} ${conf.length === 1 ? "cobrança sem confirmação da maquininha" : "cobranças sem confirmação da maquininha"} (${(conf.reduce((s: number, x: any) => s + x.valor, 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}): confira no extrato`);
    if (p.length) linhas.push(`${d.locais.nome}: ${p.join(", ")}.`);
  }
  return linhas.length
    ? { chave: "conferencia-caixas", tipo: "caixa", titulo: `Conferência dos caixas: ${linhas.length} com pendência`, texto: linhas.join(" "), tela: "cx" }
    : { chave: "conferencia-caixas", tipo: "caixa", titulo: "Conferência dos caixas: tudo ligado", texto: `${caixas.length} ${caixas.length === 1 ? "caixa conferido" : "caixas conferidos"}: sinal, quiosque, bateria, maquininha e versão em ordem.`, tela: "cx" };
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Fortaleza", hour: "2-digit", minute: "2-digit" });
const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit" });
function duracao(ms: number) {
  const min = Math.max(1, Math.round(ms / 60000)), h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}

// caixa da loja: "Loja sem internet" (3 min sem sinal), "Sistema fora do ar" (o PagNow saiu da tela e o tablet ficou liberado)
// e o aviso de volta de cada um. Avisa na hora, sem limite por dia.
async function caixa(dispId: string, eventoIn: string, desde: string, tipoIn: string, reaberto: boolean, porEmail = false) {
  const evento = eventoIn === "fora" ? "internet" : eventoIn;
  const tipo = tipoIn === "sistema" ? "sistema" : "internet";
  if (!/^[0-9a-f-]{36}$/i.test(dispId) || !["internet", "sistema", "voltou", "maquininha", "alarme", "rosto", "bateria", "cartao"].includes(evento) || !Number.isFinite(Date.parse(desde))) return { erro: "dados inválidos" };
  const { data: d } = await db.from("dispositivos").select("id,nome,empresa_id,local_id").eq("id", dispId).maybeSingle();
  if (!d) return { enviados: 0 };
  const { data: emp } = await db.from("empresas").select("id,inteligencia").eq("id", d.empresa_id).maybeSingle();
  const cfg = cfgDa(emp?.inteligencia);
  if (!cfg.ativo || (cfg.tipos as Record<string, boolean>)?.caixa === false) return { enviados: 0 };
  const { data: loja } = await db.from("locais").select("nome").eq("id", d.local_id).maybeSingle();
  const nome = loja?.nome || d.nome || "Caixa";
  const quando = dia(desde) === dia(new Date().toISOString()) ? hora(desde) : `${dia(desde)} às ${hora(desde)}`;
  const chave = "caixa-" + d.id;
  let av: { titulo: string; texto: string; tela: string; chave: string };
  if (evento === "internet") av = { titulo: `Loja sem internet: ${nome}`, texto: `O caixa parou de mandar sinal às ${quando}. Confira a internet da loja e se o tablet está ligado.`, tela: "cx", chave };
  // a maquininha cancelou sozinha o teste de conexão (ação "acordar" da função cartao): do jeito que está, ela recusa as compras no cartão
  else if (evento === "maquininha" && tipoIn === "recusa") av = { titulo: `Maquininha recusando cartão: ${nome}`, texto: `Às ${quando} a maquininha da ${nome} cancelou sozinha o teste de conexão, como faz quando recusa as compras no cartão. Peça para alguém tocar em Atualizar na tela dela. Até lá, o caixa orienta o cliente a tocar em Atualizar ou pagar com Pix.`, tela: "cx", chave: "maquininha-recusa-" + d.id };
  // Moderninha pelo ConnectTEF: a cobrança não teve resposta em 30 s (app ConnectTEF fechado, sem Wi-Fi ou tela apagada)
  else if (evento === "maquininha" && tipoIn === "connecttef") av = { titulo: `Maquininha sem receber o cartão: ${nome}`, texto: `Uma compra no cartão às ${quando} ficou 30 s sem resposta da maquininha. O caixa ofereceu Pix ao cliente. Na maquininha: abra o app ConnectTEF e deixe ele na tela, confira o Wi-Fi e se ela está na tomada.`, tela: "cx", chave: "maquininha-" + d.id };
  else if (evento === "maquininha") av = { titulo: `Maquininha não respondeu: ${nome}`, texto: `Uma compra no cartão às ${quando} não chegou na maquininha em 20 s. O cliente foi orientado a apertar o botão do lado dela ou pagar com Pix. Confira se a maquininha está ligada, acesa e com internet.`, tela: "cx", chave: "maquininha-" + d.id };
  else if (evento === "alarme") {
    // trava antifurto do tablet: tipo = "fase:motivo"; reaberto = o aviso chegou atrasado (tablet estava sem internet)
    const [fase, motivo] = tipoIn.split(":");
    const atraso = reaberto ? " Este aviso chegou atrasado: o tablet estava sem internet." : "";
    const ch = "alarme-" + d.id + "-" + fase;
    if (fase === "desligando") av = { titulo: `Tablet desligado sem PIN: ${nome}`, texto: `Desligaram o tablet do caixa às ${quando} sem o PIN. Confira a câmera da loja. Se ele religar fora do carregador, a sirene toca e a câmera grava.${atraso}`, tela: "cx", chave: ch };
    else if (fase === "desarmado") av = { titulo: `Alarme desarmado: ${nome}`, texto: `O alarme do tablet foi desarmado com o PIN às ${hora(new Date().toISOString())}. A trava volta sozinha em 30 minutos.`, tela: "vid", chave: ch };
    else if (motivo === "teste") av = { titulo: `Teste do alarme: ${nome}`, texto: `O alarme antifurto foi testado às ${quando}. Se você recebeu este aviso, está funcionando. O vídeo do teste fica em Vídeos de segurança.`, tela: "vid", chave: ch };
    else if (motivo === "religou") av = { titulo: `ALARME: tablet religado sem PIN em ${nome}`, texto: `O tablet do caixa foi desligado sem o PIN e ligou de novo às ${quando}. A sirene está tocando e a câmera grava vídeo e áudio. Veja em Vídeos de segurança.${atraso}`, tela: "vid", chave: ch };
    else av = { titulo: `ALARME: tablet retirado em ${nome}`, texto: `O tablet do caixa saiu do carregador e foi mexido às ${quando}. A sirene está tocando e a câmera grava vídeo e áudio. Veja em Vídeos de segurança e confira a câmera da loja.${atraso}`, tela: "vid", chave: ch };
  }
  // bloqueio facial: o caixa reconheceu alguém da lista e não deixou comprar (o nome não vai no aviso: aparece na tela bloqueada do celular)
  else if (evento === "rosto") av = { titulo: `Bloqueio facial: ${nome}`, texto: `O caixa reconheceu uma pessoa da lista de bloqueio às ${quando} e não liberou a compra. Confira a foto em Prevenção › Bloqueio facial e marque se era a pessoa.`, tela: "rbl", chave: "rosto-" + d.id };
  // bateria do tablet abaixo de 20% e fora da tomada (função caixa_bateria do banco): tipo = "baixa:<pct>"
  else if (evento === "bateria") {
    const pct = Number(tipoIn.split(":")[1]);
    av = { titulo: `Tablet com bateria baixa: ${nome}`, texto: `O tablet do caixa está com ${Number.isFinite(pct) ? pct + "%" : "pouca bateria"} e não está carregando (${quando}). Confira o carregador e o hub: sem carga ele desliga e o caixa para.`, tela: "cx", chave: "bateria-" + d.id };
  }
  // falha do sistema no pagamento: a função cartao chama (avisarFalha), no máximo 1 por caixa a cada 30 min
  else if (evento === "cartao") {
    // falha do SISTEMA no pagamento (não é recusa do banco): forma:valor:provedor:cobrança:motivo
    const [forma, valor, prov, cob, ...resto] = tipoIn.split(":");
    const v = Number(valor), qual = forma === "pix" ? "Pix" : forma === "debito" ? "débito" : forma === "credito" ? "crédito" : "cartão";
    const onde = prov === "connecttef" ? "Na maquininha: abra o app ConnectTEF e deixe ele na tela, confira o Wi-Fi e a tomada." : prov === "mercadopago" && forma !== "pix" ? "Confira se a maquininha está ligada, acesa e com internet." : "Se repetir, confira a internet da loja e o Painel › Caixas.";
    if (resto.join(":").includes("cliente viu APROVADO")) av = { titulo: `Confira um cartão: ${nome}`, texto: `A maquininha não confirmou uma compra${Number.isFinite(v) && v > 0 ? ` de ${brlC(v)}` : ""} no ${qual} às ${quando}, mas o cliente disse que ela mostrou APROVADO e levou os produtos. Procure esse valor no extrato da maquininha. O vídeo está em Vendas › Conferir com vídeo.`, tela: "cx", chave: "cartao-" + (cob || d.id) };
    else av = { titulo: `Falha no pagamento: ${nome}`, texto: `Uma compra${Number.isFinite(v) && v > 0 ? ` de ${brlC(v)}` : ""} no ${qual} às ${quando} não foi concluída por falha do sistema: ${resto.join(":") || "erro sem detalhe"}. O caixa pediu ao cliente para tentar de novo. ${onde}`, tela: "cx", chave: "cartao-" + (cob || d.id) };
  }
  else if (evento === "sistema") av = { titulo: `Sistema fora do ar: ${nome}`, texto: `O PagNow saiu da tela às ${quando} e o tablet está liberado. Confira a câmera da loja e volte o PagNow para a tela.`, tela: "cx", chave };
  else av = {
    titulo: `${tipo === "sistema" ? "Sistema de volta" : reaberto ? "Sistema de volta" : "Internet de volta"}: ${nome}`,
    texto: `Voltou às ${hora(new Date().toISOString())}, depois de ${duracao(Date.now() - Date.parse(desde))} fora (desde ${quando}).` +
      (tipo === "internet" && reaberto ? " O PagNow foi aberto de novo: ele estava fechado ou o tablet reiniciou, não era a internet." : ""),
    tela: "cx", chave,
  };
  const carta = { titulo: av.titulo, texto: av.texto, url: URL_PAINEL + "#" + av.tela, porque: PORQUE };
  if (porEmail) return { emails: await emailDaEmpresa(d.empresa_id, cfg, carta) };
  await configurar();
  const { data: assins } = await db.from("push_assinaturas").select("id,empresa_id,user_id,endpoint,p256dh,auth").eq("empresa_id", d.empresa_id);
  const { data: membros } = await db.from("membros").select("user_id,papel").eq("empresa_id", d.empresa_id).eq("ativo", true);
  const papel = new Map((membros || []).map((m) => [m.user_id, m.papel as string]));
  let enviados = 0;
  for (const a of assins || []) {
    const p = papel.get(a.user_id);
    if (!p || !["dono", "gerente"].includes(p) || (cfg.papeis as Record<string, boolean>)?.[p] === false) continue;
    if (await enviar(a, av)) enviados++;
  }
  // tablet mexido, desligado ou religado sem PIN e nenhum celular avisado: vai por e-mail na hora
  const [fase, motivo] = tipoIn.split(":");
  const emails = evento === "alarme" && !enviados && fase !== "desarmado" && motivo !== "teste" ? await emailDaEmpresa(d.empresa_id, cfg, carta) : 0;
  return { enviados, emails };
}

async function diario() {
  // os e-mails não dependem de haver celular cadastrado; uma parte que falha não segura as outras
  const tenta = async (nome: string, f: () => Promise<number>) => { try { return await f(); } catch (e) { console.error(nome, String((e as Error)?.message ?? e)); return 0; } };
  const emails = await tenta("lojas paradas", lojasParadas);
  return { ...await diarioNoCelular(), emails };
}
async function diarioNoCelular() {
  await configurar();
  const { data: assins } = await db.from("push_assinaturas").select("id,empresa_id,user_id,endpoint,p256dh,auth");
  if (!assins?.length) return { enviados: 0 };
  const hoje = hojeFortaleza();
  let enviados = 0;
  for (const empId of [...new Set(assins.map((a) => a.empresa_id))]) {
    const { data: emp } = await db.from("empresas").select("id,inteligencia").eq("id", empId).maybeSingle();
    if (!emp) continue;
    const cfg = { ...PADRAO, ...((emp.inteligencia as Record<string, unknown>)?.avisos as object || {}) } as typeof PADRAO;
    if (!cfg.ativo) continue;
    const avisos = (await avisosDaEmpresa(emp)).filter((a) => cfg.tipos?.[a.tipo] !== false);
    if (!avisos.length) continue;
    const { data: membros } = await db.from("membros").select("user_id,papel").eq("empresa_id", empId).eq("ativo", true);
    const papel = new Map((membros || []).map((m) => [m.user_id, m.papel as string]));
    for (const a of assins.filter((x) => x.empresa_id === empId)) {
      const p = papel.get(a.user_id);
      if (!p || (cfg.papeis as Record<string, boolean>)?.[p] === false || !["dono", "gerente"].includes(p)) continue;
      for (const av of avisos) {
        // um aviso de cada tipo por pessoa por dia, mesmo com vários aparelhos
        const { error } = await db.from("avisos_enviados").insert({ empresa_id: empId, user_id: a.user_id, chave: av.chave + ":" + a.id, dia: hoje });
        if (error) continue;
        if (await enviar(a, av)) enviados++;
      }
    }
  }
  return { enviados };
}

// ---------------- produto sem foto ----------------
const UA = "Mozilla/5.0 PagNowGestao/1.0 (fotos de produtos)";
const nomes = (l: string[], n = 5) => l.slice(0, n).join(", ") + (l.length > n ? ` e mais ${l.length - n}` : "");
function tipoImagem(b: Uint8Array) {
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  return null;
}
async function baixar(url: string) {
  const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(12000) }).catch(() => null);
  if (!r?.ok) { await r?.body?.cancel(); return null; }
  const b = new Uint8Array(await r.arrayBuffer());
  const tipo = tipoImagem(b);
  if (!tipo || b.length < 4000 || b.length > 3_000_000) return null;
  return { b, tipo };
}
// código de barras de verdade: dígito verificador certo, sem código interno da loja (começa com 2) e sem
// código "de mentira" cheio de zeros (ex.: 7890000000017), que nas bases traz a foto de outro produto
function codigoValido(c: string) {
  if (c.length < 8 || c.length > 14 || /0{6,}/.test(c) || (c.length === 13 && c[0] === "2")) return false;
  const d = c.split("").map(Number), dv = d.pop()!;
  const soma = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (soma % 10)) % 10 === dv;
}
// pelo código de barras: base Cosmos (Bluesoft) e, se não tiver, Open Food Facts
async function fotoPeloCodigo(codigos: string[]) {
  for (const c0 of codigos) {
    const c = c0.replace(/\D/g, "").replace(/^0+/, "");
    if (!codigoValido(c)) continue;
    const a = await baixar(`https://cdn-cosmos.bluesoft.com.br/products/${c}`);
    if (a) return { ...a, fonte: "Cosmos" };
    const v = c.length < 13 ? c.padStart(13, "0") : c;
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${v}.json?fields=image_front_url`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10000) }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    const u: string | undefined = j?.product?.image_front_url;
    if (u) { const o = await baixar(u.replace(/\.(\d+)\.jpg$/, ".jpg")); if (o) return { ...o, fonte: "Open Food Facts" }; }
  }
  return null;
}
async function gravarFoto(emp: string, pid: string, f: { b: Uint8Array; tipo: string }) {
  const ext = f.tipo === "image/png" ? "png" : f.tipo === "image/webp" ? "webp" : "jpg";
  const path = `${emp}/${pid}/principal.${ext}`;
  const { error: e1 } = await db.storage.from("produtos").upload(path, f.b, { contentType: f.tipo, upsert: true });
  if (e1) return false;
  // só grava se o produto continua sem foto (alguém pode ter posto uma enquanto isso)
  const { data: ja } = await db.from("produto_fotos").select("id").eq("produto_id", pid).eq("principal", true).limit(1);
  if (ja?.length) return false;
  const { error: e2 } = await db.from("produto_fotos").insert({ empresa_id: emp, produto_id: pid, path, principal: true, ordem: 0 });
  return !e2;
}

async function semFoto() {
  const t0 = Date.now();
  const { data: lista, error } = await db.rpc("produtos_sem_foto");
  if (error) throw new Error(error.message);
  const sem = (lista || []) as { id: string; empresa_id: string; nome: string; ean: string | null; codigos: string[] }[];
  const { data: pend } = await db.from("fotos_pendentes").select("produto_id,empresa_id,busca_em,achou_em,avisado_em");
  const P = new Map((pend || []).map((p) => [p.produto_id, p]));
  // 1) procura a foto dos que ainda não foram procurados (no máximo 40 por vez, para caber no tempo)
  let procurados = 0, achados = 0;
  for (const p of sem) {
    if (P.get(p.id)?.busca_em || procurados >= 40 || Date.now() - t0 > 90_000) continue;
    procurados++;
    const f = await fotoPeloCodigo([p.ean || "", ...(p.codigos || [])].filter(Boolean));
    const ok = f ? await gravarFoto(p.empresa_id, p.id, f) : false;
    if (ok) achados++;
    const agora = new Date().toISOString();
    const row = { produto_id: p.id, empresa_id: p.empresa_id, busca_em: agora, achou_em: ok ? agora : null, avisado_em: null };
    await db.from("fotos_pendentes").upsert(row);
    P.set(p.id, row);
  }
  // 2) um aviso por empresa: os que continuam sem foto e os que ganharam foto sozinhos, cada produto uma vez só
  const novosSem = sem.filter((p) => { const x = P.get(p.id); return x?.busca_em && !x.achou_em && !x.avisado_em; });
  const novosAchados = [...P.values()].filter((x) => x.achou_em && !x.avisado_em);
  const empresas = [...new Set([...novosSem.map((p) => p.empresa_id), ...novosAchados.map((x) => x.empresa_id)])];
  if (!empresas.length) return { procurados, achados, enviados: 0 };
  const nomeDe = new Map<string, string>();
  if (novosAchados.length) {
    const { data: pr } = await db.from("produtos").select("id,nome").in("id", novosAchados.map((x) => x.produto_id));
    (pr || []).forEach((p) => nomeDe.set(p.id, p.nome));
  }
  await configurar();
  let enviados = 0;
  for (const empId of empresas) {
    const s = novosSem.filter((p) => p.empresa_id === empId), a = novosAchados.filter((x) => x.empresa_id === empId);
    const ids = [...s.map((p) => p.id), ...a.map((x) => x.produto_id)];
    const { data: emp } = await db.from("empresas").select("id,inteligencia").eq("id", empId).maybeSingle();
    const intel = (emp?.inteligencia || {}) as Record<string, unknown>;
    const cfg = { ...PADRAO, ...(intel.avisos as object || {}) } as typeof PADRAO;
    const comIA = !!(intel.ia as { ativo?: boolean } | undefined)?.ativo;
    if (cfg.ativo && (cfg.tipos as Record<string, boolean>)?.fotos !== false) {
      let titulo: string, texto: string;
      if (s.length) {
        titulo = s.length === 1 ? `Produto sem foto: ${s[0].nome}` : `${s.length} produtos sem foto`;
        texto = (s.length > 1 ? nomes(s.map((p) => p.nome)) + ". " : "") + (comIA ? "Toque e peça para a IA buscar a foto na internet e cadastrar." : "Não achei a foto pelo código de barras. Toque para pôr a foto.");
        if (a.length) texto += ` Ganharam foto sozinhos (confira): ${nomes(a.map((x) => nomeDe.get(x.produto_id) || "produto"), 3)}.`;
      } else {
        titulo = a.length === 1 ? `Foto colocada: ${nomeDe.get(a[0].produto_id) || "produto novo"}` : `${a.length} produtos novos ganharam foto`;
        texto = (a.length > 1 ? nomes(a.map((x) => nomeDe.get(x.produto_id) || "produto")) + ". " : "") + "Achei pelo código de barras e já coloquei. Confira se é a embalagem certa.";
      }
      const { data: assins } = await db.from("push_assinaturas").select("id,empresa_id,user_id,endpoint,p256dh,auth").eq("empresa_id", empId);
      const { data: membros } = await db.from("membros").select("user_id,papel").eq("empresa_id", empId).eq("ativo", true);
      const papel = new Map((membros || []).map((m) => [m.user_id, m.papel as string]));
      for (const x of assins || []) {
        const pp = papel.get(x.user_id);
        if (!pp || !["dono", "gerente"].includes(pp) || (cfg.papeis as Record<string, boolean>)?.[pp] === false) continue;
        if (await enviar(x, { titulo, texto, tela: "ini", chave: "sem-foto" })) enviados++;
      }
    }
    // marca como avisado mesmo sem aparelho cadastrado: a lista continua no Painel (Central de ações) e no resumo das 8h
    await db.from("fotos_pendentes").update({ avisado_em: new Date().toISOString() }).in("produto_id", ids);
  }
  return { procurados, achados, enviados };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);
  let corpo: { acao?: string; [k: string]: unknown } = {};
  try { corpo = await req.json(); } catch { /* corpo vazio */ }
  try {
    const interno = req.headers.get("x-beep-interno");
    if (interno) {
      const { data: chave } = await db.rpc("fiscal_chave_interna");
      if (!chave || !igual(interno, String(chave))) return json({ erro: "Não autorizado" }, 401);
      if (corpo.acao === "diario") return json(await diario());
      if (corpo.acao === "backup") return json({ emails: await avisarBackup() });
      if (corpo.acao === "sem_foto") return json(await semFoto());
      if (corpo.acao === "caixa") { const c = corpo as { dispositivo?: string; evento?: string; desde?: string; tipo?: string; reaberto?: boolean; canal?: string }; return json(await caixa(String(c.dispositivo || ""), String(c.evento || ""), String(c.desde || ""), String(c.tipo || ""), c.reaberto === true, c.canal === "email")); }
      return json({ erro: "Ação desconhecida" }, 400);
    }
    // pessoa logada: só o teste nos próprios aparelhos
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(tok);
    if (!u?.user) return json({ erro: "Entre no Painel de novo" }, 401);
    if (corpo.acao !== "teste") return json({ erro: "Ação desconhecida" }, 400);
    await configurar();
    const { data: assins } = await db.from("push_assinaturas").select("id,empresa_id,user_id,endpoint,p256dh,auth").eq("user_id", u.user.id);
    if (!assins?.length) return json({ erro: "Este aparelho ainda não está cadastrado" }, 400);
    let ok = 0;
    for (const a of assins) if (await enviar(a, { titulo: "PagNow", texto: "Avisos ligados. É assim que a inteligência vai falar com você.", tela: "int", chave: "teste" })) ok++;
    return json({ enviados: ok, aparelhos: assins.length });
  } catch (e) {
    return json({ erro: (e as Error).message }, 500);
  }
});
