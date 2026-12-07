// Busca das notas de compra na SEFAZ (Ambiente Nacional), rodando no GitHub Actions quando o painel pede.
// Por que aqui e não no Supabase: o Ambiente Nacional pede o certificado por renegociação TLS,
// que o servidor do Supabase (Deno/rustls) não suporta; o Node (OpenSSL) suporta.
// Tudo numa ida só: busca as notas novas, dá ciência nas que vieram só com resumo e já baixa o XML
// pela chave, para o usuário conferir sem precisar de outra busca (a SEFAZ só deixa repetir depois de 1 hora).
// Fluxo: pede à função nfe-entrada o que fazer (ponte_inicio), conversa com a SEFAZ e devolve o resultado (ponte_resultado).
// O repositório é público: este script NÃO imprime certificado, chave, CNPJ, fornecedor nem conteúdo de nota. Só contagens.
// Rodar: BEEP_PONTE=... node --experimental-strip-types scripts/nfe-recebidas.ts
import https from "node:https";
import tls from "node:tls";
import { X509Certificate } from "node:crypto";
import forge from "node-forge";
import { agoraBR, assinar, campo, envEvento, soap } from "../supabase/functions/_shared/nfce.ts";
import { AN, distPorChave, distPorNsu, gunzipB64, infEventoCiencia, lerDist, lerDoc, soapDist } from "../supabase/functions/_shared/dfe.ts";

const FUNC = "https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/nfe-entrada";
const TOKEN = process.env.BEEP_PONTE ?? "";
if (!TOKEN) { console.error("Falta o segredo BEEP_PONTE no GitHub (Settings > Secrets and variables > Actions)."); process.exit(1); }

async function ponte(acao: string, corpo: Record<string, unknown> = {}) {
  const r = await fetch(FUNC, { method: "POST", headers: { "content-type": "application/json", "x-beep-ponte": TOKEN }, body: JSON.stringify({ acao, ...corpo }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`função respondeu ${r.status}: ${j.erro ?? ""}`);
  return j;
}

type Cred = { key: string; cert: string; keyObj: any; certB64: string };
function lerPfx(pfxB64: string, senha: string): Cred {
  const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.decode64(pfxB64)), false, senha);
  const keys = [
    ...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? []),
    ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? []),
  ];
  const key = keys[0]?.key;
  const certs = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
  const cert = certs.map((c: any) => c.cert).find((c: any) => c?.publicKey?.n?.equals?.(key?.n)) ?? certs[0]?.cert;
  if (!key || !cert) throw new Error("certificado incompleto");
  return {
    key: forge.pki.privateKeyToPem(key), cert: forge.pki.certificateToPem(cert), keyObj: key,
    certB64: forge.util.encode64(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()),
  };
}

// Alguns servidores da SEFAZ não mandam o certificado intermediário (o navegador busca sozinho; o Node não).
// Quando isso acontece, buscamos os intermediários pelo endereço que o próprio certificado indica (AIA "CA Issuers")
// e tentamos de novo. Segurança: só entram na lista certificados que NÃO são raiz (autoassinados); a cadeia
// continua tendo de terminar numa raiz que o Node já confia. Se a cadeia termina numa raiz nova que o Node ainda
// não conhece (ex.: Let's Encrypt "Root YR", de 2025), usamos a versão dela assinada pela raiz antiga (cross-sign),
// que também não é autoassinada e por isso não pode ser forjada.
const cadeiaExtra = new Map<string, string[]>();
const CROSS_SIGN: Record<string, string> = {
  "C=US\nO=ISRG\nCN=Root YR": "https://letsencrypt.org/certs/gen-y/root-yr-by-x1.der",
  "C=US\nO=ISRG\nCN=Root YE": "https://letsencrypt.org/certs/gen-y/root-ye-by-x2.der",
};
function aiaUrl(info: string | undefined) {
  return (info ?? "").split("\n").map((l) => l.match(/^CA Issuers - URI:(.+)$/)?.[1]?.trim()).find(Boolean);
}
const raizesNode = new Set(tls.rootCertificates.map((r) => new X509Certificate(r).subject));
async function baixarCert(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`certificado intermediário indisponível (${r.status})`);
  let buf = Buffer.from(await r.arrayBuffer());
  if (buf.toString("latin1").startsWith("-----BEGIN")) buf = Buffer.from(buf.toString("latin1").replace(/-----[^-]+-----|\s/g, ""), "base64");
  return new X509Certificate(buf);
}
async function buscarIntermediarios(host: string): Promise<string[]> {
  const folha: tls.PeerCertificate = await new Promise((ok, falha) => {
    const s = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false }, () => { ok(s.getPeerCertificate(false)); s.end(); });
    s.setTimeout(20_000, () => s.destroy(new Error("SEFAZ não respondeu em 20 s")));
    s.on("error", falha);
  });
  const pems: string[] = [];
  let url: string | undefined = (folha.infoAccess as Record<string, string[]> | undefined)?.["CA Issuers - URI"]?.[0];
  for (let i = 0; i < 4 && url; i++) {
    let x = await baixarCert(url);
    if (x.subject === x.issuer) { // raiz: nunca confiar numa raiz baixada; usar a cross-sign, se for conhecida
      const cross = CROSS_SIGN[x.subject];
      if (!cross || raizesNode.has(x.subject)) break;
      x = await baixarCert(cross);
      if (x.subject === x.issuer) break;
    }
    pems.push(x.toString());
    console.log(`cadeia de ${host}: "${x.subject.split("\n").find((l) => l.startsWith("CN="))}" (emitido por "${x.issuer.split("\n").find((l) => l.startsWith("CN="))}") buscado`);
    if (raizesNode.has(x.issuer)) break;
    url = aiaUrl(x.infoAccess);
  }
  return pems;
}

async function post(c: Cred, url: string, corpo: string, acao: string): Promise<string> {
  const host = new URL(url).hostname;
  try {
    return await postUma(c, url, corpo, acao);
  } catch (err) {
    const code = (err as any)?.code;
    if (cadeiaExtra.has(host) || !["UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "UNABLE_TO_VERIFY_LEAF_SIGNATURE"].includes(code)) throw err;
    cadeiaExtra.set(host, await buscarIntermediarios(host));
    return await postUma(c, url, corpo, acao);
  }
}

function postUma(c: Cred, url: string, corpo: string, acao: string): Promise<string> {
  const u = new URL(url);
  const extra = cadeiaExtra.get(u.hostname);
  return new Promise((ok, falha) => {
    const req = https.request({
      host: u.hostname, path: u.pathname, method: "POST", key: c.key, cert: c.cert, timeout: 30_000,
      ...(extra?.length ? { ca: [...tls.rootCertificates, ...extra] } : {}),
      headers: { "Content-Type": `application/soap+xml; charset=utf-8; action="${acao}"`, "Content-Length": Buffer.byteLength(corpo) },
    }, (res) => {
      let t = ""; res.setEncoding("utf8"); res.on("data", (d) => (t += d));
      res.on("end", () => (res.statusCode && res.statusCode < 500) || t.includes("cStat") ? ok(t) : falha(new Error(`SEFAZ HTTP ${res.statusCode}`)));
    });
    req.on("timeout", () => req.destroy(new Error("SEFAZ não respondeu em 30 s")));
    req.on("error", falha);
    req.end(corpo);
  });
}

const DIST = "http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe/nfeDistDFeInteresse";
const EVT = "http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4/nfeRecepcaoEvento";

async function ciencia(c: Cred, cnpj: string, chave: string) {
  const { xml, id } = infEventoCiencia({ tpAmb: 1, cnpj, chave, dh: agoraBR() });
  const signer = (s: string) => { const md = forge.md.sha1.create(); md.update(s, "utf8"); return forge.util.encode64(c.keyObj.sign(md)); };
  const corpo = envEvento(String(Date.now()).slice(-15), xml, await assinar(xml, id, signer, c.certB64));
  const r = await post(c, AN.producao.evento, soap("NFeRecepcaoEvento4", corpo), EVT);
  const ret = r.slice(Math.max(0, r.indexOf("<retEvento")));
  return { chave, cStat: Number(campo(ret, "cStat")), motivo: campo(ret, "xMotivo") ?? "" };
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MAX_POR_CHAVE = 20; // consultas pela chave por rodada (evita bloqueio por excesso)

async function empresa(e: any) {
  const c = lerPfx(e.pfx, e.senha);
  const out: any = { empresa_id: e.empresa_id, ult_nsu: e.ult_nsu, docs: [], ciencias: [], erro: null, espera_horas: 1 };
  const inicio = Date.now();
  const pegarPorChave = new Set<string>(e.consultar ?? []); // chaves cujo XML vamos baixar nesta rodada
  const temXml = new Set<string>();
  const darCiencia = async (chave: string) => {
    const r = await ciencia(c, e.cnpj, chave);
    out.ciencias.push(r);
    if ([135, 136, 573].includes(r.cStat)) pegarPorChave.add(chave); // 573 = ciência já registrada antes
  };
  const guardar = async (doc: { nsu: string | null; schema: string; b64: string }) => {
    const xml = await gunzipB64(doc.b64);
    out.docs.push({ nsu: doc.nsu, schema: doc.schema, xml });
    return { xml, info: lerDoc(doc.schema, xml) };
  };
  try {
    // 1) ciência das notas que ficaram só com resumo em rodadas anteriores
    for (const chave of e.ciencia ?? []) await darCiencia(chave);
    // 2) documentos novos por NSU (até 50 por vez)
    const resumosNovos: string[] = [];
    for (let volta = 0; volta < 30; volta++) {
      const d = lerDist(await post(c, AN.producao.dist, soapDist(distPorNsu({ tpAmb: 1, cUF: e.cUF, cnpj: e.cnpj, ultNsu: out.ult_nsu })), DIST));
      if (d.cStat === 656) { out.erro = "SEFAZ pediu para esperar 1 hora (consumo indevido)"; break; }
      if (d.cStat !== 137 && d.cStat !== 138) { out.erro = `SEFAZ ${d.cStat}: ${d.motivo}`; break; }
      if (d.ultNsu) out.ult_nsu = d.ultNsu;
      for (const doc of d.docs) {
        const { info } = await guardar(doc);
        if (info.tipo === "nota" && info.chave) temXml.add(info.chave);
        if (info.tipo === "resumo" && info.chave && info.situacao === "1") resumosNovos.push(info.chave);
      }
      if (d.cStat === 137 || !d.maxNsu || out.ult_nsu >= d.maxNsu) break;
      if (Date.now() - inicio > 4 * 60_000) { out.espera_horas = 0.02; break; } // continua na próxima rodada
    }
    // 3) ciência já nesta rodada para as notas novas que vieram só com resumo
    for (const chave of resumosNovos) if (!temXml.has(chave) && !pegarPorChave.has(chave)) await darCiencia(chave);
    // 4) baixa o XML completo pela chave, sem esperar outra busca
    let fila = [...pegarPorChave].filter((k) => !temXml.has(k)).slice(0, MAX_POR_CHAVE);
    for (let tentativa = 0; tentativa < 2 && fila.length; tentativa++) {
      await espera(tentativa === 0 ? 8_000 : 20_000); // a SEFAZ leva alguns segundos para liberar o XML depois da ciência
      const faltam: string[] = [];
      for (const chave of fila) {
        const d = lerDist(await post(c, AN.producao.dist, soapDist(distPorChave({ tpAmb: 1, cUF: e.cUF, cnpj: e.cnpj, chave })), DIST));
        if (d.cStat === 656) { out.erro = out.erro ?? "SEFAZ pediu para esperar antes de baixar mais XML"; fila = []; break; }
        let veio = false;
        for (const doc of d.docs) {
          const { info } = await guardar({ ...doc, nsu: null });
          if (info.tipo === "nota" && info.chave === chave) { veio = true; temXml.add(chave); }
        }
        if (!veio) faltam.push(chave);
      }
      fila = fila.length ? faltam : [];
    }
  } catch (err) {
    out.erro = String((err as Error).message).slice(0, 300);
    out.espera_horas = 0.25;
  }
  out.xml_pela_chave = temXml.size;
  return out;
}

const ini = await ponte("ponte_inicio");
for (const e of ini.empresas ?? []) {
  const res = await empresa(e);
  // manda em partes para não estourar o tamanho do pedido
  const docs = res.docs as unknown[];
  for (let i = 0; i < docs.length || i === 0; i += 40) {
    const parte = docs.slice(i, i + 40), ultima = i + 40 >= docs.length;
    const r = await ponte("ponte_resultado", { ...res, docs: parte, ciencias: i === 0 ? res.ciencias : [], final: ultima });
    if (ultima) console.log(`empresa ${String(e.empresa_id).slice(0, 8)}: ${docs.length} documentos, ${res.ciencias.length} ciências, ${r.xmls ?? 0} XML novos${res.erro ? ", aviso: " + (res.erro.startsWith("SEFAZ") ? res.erro : "falha de conexão (" + res.erro.slice(0, 80) + ")") : ""}`);
    if (ultima) break;
  }
}
if (!(ini.empresas ?? []).length) console.log("nada a fazer agora (fora do horário permitido pela SEFAZ ou sem certificado)");
