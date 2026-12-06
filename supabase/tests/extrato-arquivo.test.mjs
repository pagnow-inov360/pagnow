// Testes da leitura de extrato (OFX/CSV). Rodar: node --test supabase/tests/extrato-arquivo.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { comChaves, dataBR, decodificar, lerArquivo, valorBR } from "../../gestao/extrato-arquivo.js";

test("valores no formato brasileiro e no americano", () => {
  assert.equal(valorBR("1.234,56"), 123456);
  assert.equal(valorBR("-1.234,56"), -123456);
  assert.equal(valorBR("R$ -10,00"), -1000);
  assert.equal(valorBR("-R$ 10,00"), -1000);
  assert.equal(valorBR("(10,00)"), -1000);
  assert.equal(valorBR("10,00 D"), -1000);
  assert.equal(valorBR("1234.56"), 123456);
  assert.equal(valorBR("-25.9"), -2590);
  assert.equal(valorBR("1,234.56"), 123456);
  assert.equal(valorBR(""), null);
});

test("datas", () => {
  assert.equal(dataBR("05/12/2026"), "2026-12-05");
  assert.equal(dataBR("5/1/26"), "2026-01-05");
  assert.equal(dataBR("2026-12-05T10:00:00-03:00"), "2026-12-05");
  assert.equal(dataBR("20261205120000[-3:BRT]"), "2026-12-05");
  assert.equal(dataBR("31/02/2026"), null);
});

test("OFX", () => {
  const ofx = `OFXHEADER:100\nDATA:OFXSGML\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKACCTFROM><BANKID>290</BANKID></BANKACCTFROM><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261203100000[-3:BRT]<TRNAMT>-1599.27<FITID>abc1<MEMO>Pagamento boleto CRBS</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261204<TRNAMT>350.00<FITID>abc2<NAME>Pix recebido<MEMO>Fulano</STMTTRN>
</BANKTRANLIST><LEDGERBAL><BALAMT>1234.56<DTASOF>20261205</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
  const r = lerArquivo(ofx, "extrato.ofx");
  assert.equal(r.tipo, "ofx");
  assert.equal(r.lancamentos.length, 2);
  assert.deepEqual(r.lancamentos[0], { data: "2026-12-03", valor: -159927, descricao: "Pagamento boleto CRBS", fitid: "abc1" });
  assert.equal(r.lancamentos[1].descricao, "Pix recebido · Fulano");
  assert.equal(r.saldo, 123456);
});

test("CSV com título antes do cabeçalho, ponto e vírgula e valor com sinal", () => {
  const csv = `Extrato PagBank\nPeríodo: 01/12/2026 a 05/12/2026\n\nData;Descrição;Valor;Saldo\n01/12/2026;Pix enviado - Fornecedor X;-150,00;850,00\n02/12/2026;Venda maquininha;"1.200,50";2.050,50\n`;
  const r = lerArquivo(csv, "extrato.csv");
  assert.equal(r.lancamentos.length, 2);
  assert.equal(r.lancamentos[0].valor, -15000);
  assert.equal(r.lancamentos[1].valor, 120050);
  assert.equal(r.lancamentos[1].saldo, 205050);
});

test("CSV com colunas de entrada e saída separadas", () => {
  const csv = `Data,Histórico,Crédito,Débito\n03/12/2026,Tarifa,,"9,90"\n04/12/2026,Recebimento Stone,"500,00",\n`;
  const r = lerArquivo(csv);
  assert.deepEqual(r.lancamentos.map(l => l.valor), [-990, 50000]);
});

test("CSV com coluna Tipo e valor sem sinal", () => {
  const csv = `Data;Tipo;Descrição;Valor\n03/12/2026;Saída;Boleto energia;420,00\n04/12/2026;Entrada;Pix;10,00\n`;
  assert.deepEqual(lerArquivo(csv).lancamentos.map(l => l.valor), [-42000, 1000]);
});

test("arquivo sem colunas reconhecíveis", () => {
  assert.ok(lerArquivo("a;b\n1;2").erro);
});

test("chaves estáveis e lançamentos iguais no mesmo dia não se juntam", async () => {
  const l = [{ data: "2026-12-01", valor: -500, descricao: "Tarifa" }, { data: "2026-12-01", valor: -500, descricao: "Tarifa" }, { data: "2026-12-01", valor: 100, descricao: "X", fitid: "F1" }];
  const a = await comChaves(l), b = await comChaves(l);
  assert.deepEqual(a.map(x => x.chave), b.map(x => x.chave));
  assert.notEqual(a[0].chave, a[1].chave);
  assert.equal(a[2].chave, "id:F1");
});

test("decodifica Windows-1252", () => {
  assert.equal(decodificar(new Uint8Array([0x44, 0xe9, 0x62])), "Déb");
  assert.equal(decodificar(new TextEncoder().encode("Débito")), "Débito");
});
