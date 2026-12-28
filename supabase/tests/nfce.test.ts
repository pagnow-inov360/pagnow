// Testes da montagem da NFC-e (sem rede). Rodar: node --experimental-strip-types --test supabase/tests/nfce.test.ts
// Com NFE_XSD apontando para a pasta do esquema oficial (ex.: PL_010i), cada XML também é validado com xmllint.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPairSync, sign } from "node:crypto";
import { CSC_TESTE_PROPRIO, UF_CODIGO, WS, assinar, ibsCbsItem, ibsCbsItemRegular, qrCodeV2, montarInfNFe, montarNFe, tributoCentavos, type Item, type Nota } from "../functions/_shared/nfce.ts";

const emit = {
  cnpj: "12345678000195", razao: "EMPRESA TESTE LTDA", fantasia: "Loja Teste", ie: "071893202", crt: 1,
  logradouro: "Rua Teste", numero: "100", bairro: "Centro", cod_municipio: "2304285", municipio: "Eusebio", uf: "CE", cep: "61760000",
};
const item = (x: Partial<Item> = {}): Item => ({
  codigo: "1", ean: "7894900011517", nome: "Refrigerante 350ml", ncm: "22021000", cest: "0300700", cfop: "5405",
  unidade: "UN", quantidade: 2, preco_unit: 450, origem: 0, csosn: "500", cst_pis_cofins: "04", ...x,
});
const nota = (x: Partial<Nota> = {}): Nota => ({
  emit, itens: [item(), item({ codigo: "2", ean: null, nome: "Pao de queijo", ncm: "19059090", cest: null, cfop: "5102", csosn: "102", cst_pis_cofins: "49", quantidade: 1, preco_unit: 1000, desconto: 100 })],
  pagamentos: [{ forma: "pix", valor: 1800 }], serie: 2, numero: 10, tpAmb: 2, dhEmi: "2027-03-02T10:00:00-03:00", cNF: "12345678", ...x,
});
const SN = { cAtivSN: "01", pIBSSN: 0.015, pCBSSN: 1.3529 };

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 1024 });
async function nfeAssinada(n: Nota) {
  const { xml, chave } = montarInfNFe(n);
  const sig = await assinar(xml, "NFe" + chave, (s) => sign("sha1", Buffer.from(s), privateKey).toString("base64"), "TUlJQ0VSVA==");
  const qr = await qrCodeV2("http://nfceh.sefaz.ce.gov.br/pages/ShowNFCe.html", chave, 2, "1", "CSC-DE-TESTE-0000000000");
  return montarNFe(xml, qr, "http://www.sefaz.ce.gov.br/nfce/consulta", sig);
}
const XSD = process.env.NFE_XSD;
function validarXsd(nfe: string) {
  if (!XSD) return;
  assert.ok(existsSync(join(XSD, "nfe_v4.00.xsd")), "esquema não encontrado em " + XSD);
  const f = join(mkdtempSync(join(tmpdir(), "nfce-")), "nfe.xml");
  writeFileSync(f, `<?xml version="1.0" encoding="UTF-8"?>${nfe}`);
  execFileSync("xmllint", ["--noout", "--schema", join(XSD, "nfe_v4.00.xsd"), f], { stdio: "pipe" });
}

test("sem IBS/CBS a nota sai como antes", async () => {
  const nfe = await nfeAssinada(nota());
  assert.ok(!nfe.includes("IBSCBS"));
  assert.ok(!nfe.includes("cAtivSN"));
  validarXsd(nfe);
});

test("Simples sem regime regular: cAtivSN, CST 000/000001 e gTribSN por item, sem gIBSCBS", async () => {
  const nfe = await nfeAssinada(nota({ ibscbs: SN }));
  assert.match(nfe, /<indTot>1<\/indTot><cAtivSN>01<\/cAtivSN><\/prod>/);
  assert.ok(!nfe.includes("<gIBSCBS>"), "CRT 1 sem regime regular não leva gIBSCBS");
  assert.ok(!nfe.includes("tpRegimeIBSCBS"));
  // item 1: 2 x 4,50 = 9,00 -> IBS 0,015% = 0,00 ; CBS 1,3529% = 0,12
  assert.match(nfe, /<COFINSNT><CST>04<\/CST><\/COFINSNT><\/COFINS><IBSCBS><CST>000<\/CST><cClassTrib>000001<\/cClassTrib><gTribSN><gIBSSN><pIBSSN>0.0150<\/pIBSSN><vIBSSN>0.00<\/vIBSSN><\/gIBSSN><gCBSSN><pCBSSN>1.3529<\/pCBSSN><vCBSSN>0.12<\/vCBSSN><\/gCBSSN><\/gTribSN><\/IBSCBS><\/imposto>/);
  // item 2: 10,00 - 1,00 de desconto = 9,00 -> CBS 0,12
  // totais = soma dos itens (W59i-10 / W59j-10)
  assert.match(nfe, /<\/ICMSTot><IBSCBSTot><vBCIBSCBS>0.00<\/vBCIBSCBS><gTribSN><vIBSSN>0.00<\/vIBSSN><vCBSSN>0.24<\/vCBSSN><\/gTribSN><\/IBSCBSTot><\/total>/);
  // o tributo do Simples já está no preço: o valor da nota não muda
  assert.match(nfe, /<vNF>18.00<\/vNF>/);
  validarXsd(nfe);
});

test("sem alíquota de IBS, o item leva só o gCBSSN", async () => {
  const nfe = await nfeAssinada(nota({ ibscbs: { cAtivSN: "01", pIBSSN: 0, pCBSSN: 0.9 } }));
  assert.ok(!nfe.includes("gIBSSN"));
  assert.match(nfe, /<gTribSN><gCBSSN><pCBSSN>0.9000<\/pCBSSN><vCBSSN>0.08<\/vCBSSN><\/gCBSSN><\/gTribSN>/);
  validarXsd(nfe);
});

test("CST de isenção/imunidade: sem gTribSN no item e sem total do Simples quando nenhum item tem", async () => {
  const n = nota({ ibscbs: SN });
  n.itens = n.itens.map((i) => ({ ...i, cst_ibscbs: "410", cclasstrib: "410999" }));
  const nfe = await nfeAssinada(n);
  assert.ok(!nfe.includes("gTribSN"), "W59h-20: total não pode vir sem gTribSN nos itens");
  assert.match(nfe, /<IBSCBS><CST>410<\/CST><cClassTrib>410999<\/cClassTrib><\/IBSCBS>/);
  assert.match(nfe, /<IBSCBSTot><vBCIBSCBS>0.00<\/vBCIBSCBS><\/IBSCBSTot>/);
  validarXsd(nfe);
});

test("valor por item arredonda ao centavo e o total é a soma dos itens", () => {
  assert.equal(tributoCentavos(900, 1.3529), 12);
  assert.equal(tributoCentavos(100000, 1.3529), 1353);
  assert.equal(tributoCentavos(333, 0.9), 3);
  const r = ibsCbsItem(item(), 900, SN);
  assert.equal(r.vCBS, 12);
  assert.equal(r.vIBS, 0);
});

test("recusa código de atividade e alíquota inválidos", () => {
  assert.throws(() => montarInfNFe(nota({ ibscbs: { ...SN, cAtivSN: "05" } })), /atividade/);
  assert.throws(() => montarInfNFe(nota({ ibscbs: { ...SN, pCBSSN: 150 } })), /Alíquota/);
  assert.throws(() => montarInfNFe(nota({ ibscbs: SN, itens: [item({ cst_ibscbs: "00" })] })), /CST/);
});

const REG = { regime: "regular" as const, cAtivSN: "01", pIBSUF: 0.05, pIBSMun: 0.05, pCBS: 8.7 };

test("Simples com regime regular: tpRegimeIBSCBS 1, gIBSCBS com alíquotas cheias e sem gTribSN", async () => {
  const nfe = await nfeAssinada(nota({ ibscbs: REG }));
  assert.match(nfe, /<CRT>1<\/CRT><tpRegimeIBSCBS>1<\/tpRegimeIBSCBS><\/emit>/);
  assert.ok(!nfe.includes("gTribSN"), "regime regular não leva gTribSN");
  // item 1: base 9,00 -> IBS UF 0,05% = 0,00 ; IBS mun 0,00 ; CBS 8,7% = 0,78
  assert.match(nfe, /<IBSCBS><CST>000<\/CST><cClassTrib>000001<\/cClassTrib><gIBSCBS><vBC>9.00<\/vBC><gIBSUF><pIBSUF>0.0500<\/pIBSUF><vIBSUF>0.00<\/vIBSUF><\/gIBSUF><gIBSMun><pIBSMun>0.0500<\/pIBSMun><vIBSMun>0.00<\/vIBSMun><\/gIBSMun><vIBS>0.00<\/vIBS><gCBS><pCBS>8.7000<\/pCBS><vCBS>0.78<\/vCBS><\/gCBS><\/gIBSCBS><\/IBSCBS>/);
  assert.match(nfe, /<IBSCBSTot><vBCIBSCBS>18.00<\/vBCIBSCBS><gIBS><gIBSUF><vDif>0.00<\/vDif><vDevTrib>0.00<\/vDevTrib><vIBSUF>0.00<\/vIBSUF><\/gIBSUF>/);
  assert.match(nfe, /<gCBS><vDif>0.00<\/vDif><vDevTrib>0.00<\/vDevTrib><vCBS>1.56<\/vCBS>/);
  assert.match(nfe, /<vNF>18.00<\/vNF>/);
  validarXsd(nfe);
});

test("regime regular: CST sem grupo pronto é recusado; isento sai sem gIBSCBS", async () => {
  assert.throws(() => ibsCbsItemRegular(item({ cst_ibscbs: "200" }), 900, REG), /ainda não é emitido/);
  const n = nota({ ibscbs: REG });
  n.itens = n.itens.map((i) => ({ ...i, cst_ibscbs: "410", cclasstrib: "410999" }));
  const nfe = await nfeAssinada(n);
  assert.ok(!nfe.includes("<gIBSCBS>"));
  assert.match(nfe, /<vBCIBSCBS>0.00<\/vBCIBSCBS>/);
  validarXsd(nfe);
});

// ---------------- etapa 2: outros estados e regime normal ----------------
test("os 27 estados têm código e endereços (autorização, status, consulta, evento, QR e consulta por chave)", () => {
  assert.equal(Object.keys(UF_CODIGO).length, 27);
  for (const uf of Object.keys(UF_CODIGO)) for (const amb of ["homologacao", "producao"]) {
    const w = WS[uf]?.[amb];
    assert.ok(w, `${uf} ${amb}`);
    for (const k of ["autorizacao", "status", "consulta", "evento"]) assert.match(w[k], /^https:\/\//, `${uf} ${amb} ${k}`);
    assert.match(w.qrcode, /^https?:\/\//, `${uf} ${amb} qrcode`);
    assert.ok(w.urlChave.length >= 21 && /^https?:\/\//.test(w.urlChave), `${uf} ${amb} urlChave`);
  }
  // o Ceará continua exatamente como em produção
  assert.equal(WS.CE.producao.autorizacao, "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx");
  assert.equal(WS.CE.producao.qrcode, "http://nfce.sefaz.ce.gov.br/pages/ShowNFCe.html");
  assert.equal(WS.CE.producao.urlChave, "http://www.sefaz.ce.gov.br/nfce/consulta");
  assert.match(WS.SP.producao.autorizacao, /fazenda\.sp\.gov\.br/);
});

test("nota de outro estado leva o código da UF na chave e no ide", async () => {
  const n = nota({ emit: { ...emit, uf: "SP", cod_municipio: "3550308", municipio: "Sao Paulo", cep: "01310100" } });
  const { xml, chave } = montarInfNFe(n);
  assert.ok(chave.startsWith("35"));
  assert.ok(xml.includes("<cUF>35</cUF>") && xml.includes("<UF>SP</UF>"));
  validarXsd(await nfeAssinada(n));
});

const emitNormal = { ...emit, crt: 3, uf: "RJ", cod_municipio: "3304557", municipio: "Rio de Janeiro", cep: "20040002" };
const normal = (x: Partial<Item> = {}) => item({ csosn: "", cst_pis_cofins: "01", p_pis: 0.65, p_cofins: 3, ...x });

test("regime normal (CRT 3): ICMS pelo CST, FCP, redução de base e PIS/COFINS com alíquota", async () => {
  const n = nota({
    emit: emitNormal,
    itens: [
      normal({ cst_icms: "00", p_icms: 20, p_fcp: 2, quantidade: 1, preco_unit: 1000 }), // base 10,00 → ICMS 2,00, FCP 0,20
      normal({ codigo: "2", cst_icms: "20", p_icms: 20, p_red_bc: 50, quantidade: 1, preco_unit: 1000, desconto: 200 }), // base 8,00 → 4,00 → ICMS 0,80
      normal({ codigo: "3", cst_icms: "60", cst_pis_cofins: "04", quantidade: 1, preco_unit: 500 }),
      normal({ codigo: "4", cst_icms: "40", cst_pis_cofins: "06", quantidade: 1, preco_unit: 300 }),
    ],
    pagamentos: [{ forma: "pix", valor: 2600 }],
  });
  const { xml } = montarInfNFe(n);
  assert.ok(xml.includes("<CRT>3</CRT></emit>") && !xml.includes("CSOSN") && !xml.includes("cAtivSN"));
  assert.ok(xml.includes("<ICMS00><orig>0</orig><CST>00</CST><modBC>3</modBC><vBC>10.00</vBC><pICMS>20.0000</pICMS><vICMS>2.00</vICMS><pFCP>2.0000</pFCP><vFCP>0.20</vFCP></ICMS00>"));
  assert.ok(xml.includes("<pRedBC>50.0000</pRedBC><vBC>4.00</vBC><pICMS>20.0000</pICMS><vICMS>0.80</vICMS>"));
  assert.ok(xml.includes("<ICMS60><orig>0</orig><CST>60</CST></ICMS60>") && xml.includes("<ICMS40><orig>0</orig><CST>40</CST></ICMS40>"));
  // PIS 0,65% e COFINS 3% sobre 10,00 e 8,00
  assert.ok(xml.includes("<PISAliq><CST>01</CST><vBC>10.00</vBC><pPIS>0.6500</pPIS><vPIS>0.07</vPIS></PISAliq>"));
  assert.ok(xml.includes("<ICMSTot><vBC>14.00</vBC><vICMS>2.80</vICMS><vICMSDeson>0.00</vICMSDeson><vFCP>0.20</vFCP>"));
  assert.ok(xml.includes("<vPIS>0.12</vPIS><vCOFINS>0.54</vCOFINS>") && xml.includes("<vNF>26.00</vNF>"));
  validarXsd(await nfeAssinada(n));
});

test("regime normal com IBS/CBS: gIBSCBS sem cAtivSN e sem tpRegimeIBSCBS", async () => {
  const n = nota({ emit: emitNormal, itens: [normal({ cst_icms: "00", p_icms: 18 })], pagamentos: [{ forma: "pix", valor: 900 }],
    ibscbs: { regime: "regular", pIBSUF: 0.1, pIBSMun: 0, pCBS: 0.9 } });
  const { xml } = montarInfNFe(n);
  assert.ok(xml.includes("<gIBSCBS>") && !xml.includes("cAtivSN") && !xml.includes("tpRegimeIBSCBS"));
  validarXsd(await nfeAssinada(n));
});

test("regime normal recusa o que ainda não emite certo", () => {
  const base = { emit: emitNormal, pagamentos: [{ forma: "pix", valor: 900 }] };
  assert.throws(() => montarInfNFe(nota({ ...base, itens: [normal({ cst_icms: null })] })), /falta o CST do ICMS/);
  assert.throws(() => montarInfNFe(nota({ ...base, itens: [normal({ cst_icms: "10" })] })), /CST 10 do ICMS ainda não/);
  assert.throws(() => montarInfNFe(nota({ ...base, itens: [normal({ cst_icms: "00" })] })), /falta a alíquota do ICMS/);
  assert.throws(() => montarInfNFe(nota({ ...base, itens: [normal({ cst_icms: "00", p_icms: 18 })], ibscbs: SN })), /só para o Simples/);
  assert.throws(() => montarInfNFe(nota({ emit: { ...emit, crt: 4 } })), /CRT 4/);
});

// Endereços publicados pela SEFAZ-SP em portal.fazenda.sp.gov.br/servicos/nfce/Paginas/WebServices.aspx (conferidos em 28/12/2026)
test("São Paulo: endereços oficiais, chave começando em 35, QR Code e XML válidos nos dois ambientes", async () => {
  const emitSp = { ...emit, ie: "110042490114", cod_municipio: "3550308", municipio: "Sao Paulo", uf: "SP", cep: "01001000" };
  assert.ok(CSC_TESTE_PROPRIO.has("SP"));
  for (const [amb, tpAmb, h, site] of [["homologacao", 2, "homologacao.nfce", "www.homologacao.nfce"], ["producao", 1, "nfce", "www.nfce"]] as const) {
    const w = WS.SP[amb], base = `https://${h}.fazenda.sp.gov.br/ws/`;
    assert.deepEqual(w, {
      autorizacao: base + "NFeAutorizacao4.asmx", status: base + "NFeStatusServico4.asmx", consulta: base + "NFeConsultaProtocolo4.asmx",
      evento: base + "NFeRecepcaoEvento4.asmx", qrcode: `https://${site}.fazenda.sp.gov.br/qrcode`, urlChave: `https://${site}.fazenda.sp.gov.br/NFCeConsultaPublica`,
    });
    const { xml, chave } = montarInfNFe(nota({ emit: emitSp, tpAmb }));
    assert.match(chave, /^35\d{42}$/);
    assert.ok(xml.includes("<cUF>35</cUF>") && xml.includes("<UF>SP</UF>"));
    const sig = await assinar(xml, "NFe" + chave, (s) => sign("sha1", Buffer.from(s), privateKey).toString("base64"), "TUlJQ0VSVA==");
    // o ID do CSC vai sem zeros à esquerda (a SEFAZ-SP mostra 000001)
    const qr = await qrCodeV2(w.qrcode, chave, tpAmb, "000001", "CSC-DE-TESTE-0000000000");
    assert.match(qr, new RegExp(`qrcode\\?p=${chave}\\|2\\|${tpAmb}\\|1\\|[0-9A-F]{40}$`));
    validarXsd(montarNFe(xml, qr, w.urlChave, sig));
  }
});
