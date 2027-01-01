// Regras puras da NFC-e (modelo 65, leiaute 4.00): chave de acesso, XML, QR Code e leitura das respostas da SEFAZ.
// Sem banco e sem rede: dá para testar fora do Supabase (ver supabase/tests/nfce.test.ts).
// O XML é montado já na forma canônica (C14N): atributos em ordem, sem tags vazias abreviadas, sem espaços,
// e é essa mesma forma que é assinada.

export const NS = "http://www.portalfiscal.inf.br/nfe";
export const UF_CODIGO: Record<string, string> = {
  RO: "11", AC: "12", AM: "13", RR: "14", PA: "15", AP: "16", TO: "17", MA: "21", PI: "22", CE: "23", RN: "24", PB: "25", PE: "26", AL: "27",
  SE: "28", BA: "29", MG: "31", ES: "32", RJ: "33", SP: "35", PR: "41", SC: "42", RS: "43", MS: "50", MT: "51", GO: "52", DF: "53",
};

// Endereços dos 27 estados (NFC-e, leiaute 4.00). Quem autoriza: SVRS para a maioria (CE inclusive, desde 07/2025);
// AM, GO, MG, MS, MT, PR, RS e SP têm servidor próprio. qrcode e urlChave são sempre do portal do próprio estado
// (tabela nacional de URLs de consulta da NFC-e). Fonte: arquivos wsnfe_4.00_mod65.xml, autorizadores.json e
// uri_consulta_nfce.json do projeto nfephp-org/sped-nfe (12/12/2026); o CE confere com o que já emite em produção.
export const WS: Record<string, Record<string, Record<string, string>>> = {
  AC: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.hml.sefaznet.ac.gov.br/nfce/qrcode", urlChave: "http://www.sefaznet.ac.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.sefaznet.ac.gov.br/nfce/qrcode", urlChave: "http://www.sefaznet.ac.gov.br/nfce/consulta" },
  },
  AL: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://nfce.sefaz.al.gov.br/QRCode/consultarNFCe.jsp", urlChave: "http://www.sefaz.al.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://nfce.sefaz.al.gov.br/QRCode/consultarNFCe.jsp", urlChave: "http://www.sefaz.al.gov.br/nfce/consulta" },
  },
  AM: {
    homologacao: { autorizacao: "https://homnfce.sefaz.am.gov.br/nfce-services/services/NfeAutorizacao4", status: "https://homnfce.sefaz.am.gov.br/nfce-services/services/NfeStatusServico4", consulta: "https://homnfce.sefaz.am.gov.br/nfce-services/services/NfeConsulta4", evento: "https://homnfce.sefaz.am.gov.br/nfce-services/services/RecepcaoEvento4", qrcode: "https://sistemas.sefaz.am.gov.br/nfceweb-hom/consultarNFCe.jsp", urlChave: "http://www.sefaz.am.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.sefaz.am.gov.br/nfce-services/services/NfeAutorizacao4", status: "https://nfce.sefaz.am.gov.br/nfce-services/services/NfeStatusServico4", consulta: "https://nfce.sefaz.am.gov.br/nfce-services/services/NfeConsulta4", evento: "https://nfce.sefaz.am.gov.br/nfce-services/services/RecepcaoEvento4", qrcode: "https://sistemas.sefaz.am.gov.br/nfceweb/consultarNFCe.jsp", urlChave: "http://www.sefaz.am.gov.br/nfce/consulta" },
  },
  AP: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "https://www.sefaz.ap.gov.br/nfcehml/nfce.php", urlChave: "http://www.sefaz.ap.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "https://www.sefaz.ap.gov.br/nfce/nfcep.php", urlChave: "http://www.sefaz.ap.gov.br/nfce/consulta" },
  },
  BA: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://hnfe.sefaz.ba.gov.br/servicos/nfce/qrcode.aspx", urlChave: "http://hinternet.sefaz.ba.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://nfe.sefaz.ba.gov.br/servicos/nfce/qrcode.aspx", urlChave: "http://www.sefaz.ba.gov.br/nfce/consulta" },
  },
  CE: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://nfceh.sefaz.ce.gov.br/pages/ShowNFCe.html", urlChave: "http://www.sefaz.ce.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://nfce.sefaz.ce.gov.br/pages/ShowNFCe.html", urlChave: "http://www.sefaz.ce.gov.br/nfce/consulta" },
  },
  DF: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://dec.fazenda.df.gov.br/ConsultarNFCe.aspx", urlChave: "http://www.fazenda.df.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.fazenda.df.gov.br/nfce/qrcode", urlChave: "http://www.fazenda.df.gov.br/nfce/consulta" },
  },
  ES: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://homologacao.sefaz.es.gov.br/ConsultaNFCe/qrcode.aspx", urlChave: "http://www.sefaz.es.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://app.sefaz.es.gov.br/ConsultaNFCe/qrcode.aspx", urlChave: "http://www.sefaz.es.gov.br/nfce/consulta" },
  },
  GO: {
    homologacao: { autorizacao: "https://homolog.sefaz.go.gov.br/nfe/services/NFeAutorizacao4", status: "https://homolog.sefaz.go.gov.br/nfe/services/NFeStatusServico4", consulta: "https://homolog.sefaz.go.gov.br/nfe/services/NFeConsultaProtocolo4", evento: "https://homolog.sefaz.go.gov.br/nfe/services/NFeRecepcaoEvento4", qrcode: "https://nfewebhomolog.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe", urlChave: "http://www.nfce.go.gov.br/post/ver/214413/consulta-nfc-e-homologacao" },
    producao: { autorizacao: "https://nfe.sefaz.go.gov.br/nfe/services/NFeAutorizacao4", status: "https://nfe.sefaz.go.gov.br/nfe/services/NFeStatusServico4", consulta: "https://nfe.sefaz.go.gov.br/nfe/services/NFeConsultaProtocolo4", evento: "https://nfe.sefaz.go.gov.br/nfe/services/NFeRecepcaoEvento4", qrcode: "https://nfeweb.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe", urlChave: "http://www.sefaz.go.gov.br/nfce/consulta" },
  },
  MA: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.hom.nfce.sefaz.ma.gov.br/portal/consultarNFCe.jsp", urlChave: "http://www.sefaz.ma.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.nfce.sefaz.ma.gov.br/portal/consultarNFCe.jsp", urlChave: "http://www.sefaz.ma.gov.br/nfce/consulta" },
  },
  MG: {
    homologacao: { autorizacao: "https://hnfce.fazenda.mg.gov.br/nfce/services/NFeAutorizacao4", status: "https://hnfce.fazenda.mg.gov.br/nfce/services/NFeStatusServico4", consulta: "https://hnfce.fazenda.mg.gov.br/nfce/services/NFeConsultaProtocolo4", evento: "https://hnfce.fazenda.mg.gov.br/nfce/services/NFeRecepcaoEvento4", qrcode: "https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml", urlChave: "https://hportalsped.fazenda.mg.gov.br/portalnfce" },
    producao: { autorizacao: "https://nfce.fazenda.mg.gov.br/nfce/services/NFeAutorizacao4", status: "https://nfce.fazenda.mg.gov.br/nfce/services/NFeStatusServico4", consulta: "https://nfce.fazenda.mg.gov.br/nfce/services/NFeConsultaProtocolo4", evento: "https://nfce.fazenda.mg.gov.br/nfce/services/NFeRecepcaoEvento4", qrcode: "https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml", urlChave: "https://portalsped.fazenda.mg.gov.br/portalnfce" },
  },
  MS: {
    homologacao: { autorizacao: "https://hom.nfce.sefaz.ms.gov.br/ws/NFeAutorizacao4", status: "https://hom.nfce.sefaz.ms.gov.br/ws/NFeStatusServico4", consulta: "https://hom.nfce.sefaz.ms.gov.br/ws/NFeConsultaProtocolo4", evento: "https://hom.nfce.sefaz.ms.gov.br/ws/NFeRecepcaoEvento4", qrcode: "http://www.dfe.ms.gov.br/nfce/qrcode", urlChave: "http://www.dfe.ms.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.sefaz.ms.gov.br/ws/NFeAutorizacao4", status: "https://nfce.sefaz.ms.gov.br/ws/NFeStatusServico4", consulta: "https://nfce.sefaz.ms.gov.br/ws/NFeConsultaProtocolo4", evento: "https://nfce.sefaz.ms.gov.br/ws/NFeRecepcaoEvento4", qrcode: "http://www.dfe.ms.gov.br/nfce/qrcode", urlChave: "http://www.dfe.ms.gov.br/nfce/consulta" },
  },
  MT: {
    homologacao: { autorizacao: "https://homologacao.sefaz.mt.gov.br/nfcews/services/NfeAutorizacao4", status: "https://homologacao.sefaz.mt.gov.br/nfcews/services/NfeStatusServico4", consulta: "https://homologacao.sefaz.mt.gov.br/nfcews/services/NfeConsulta4", evento: "https://homologacao.sefaz.mt.gov.br/nfcews/services/RecepcaoEvento4", qrcode: "http://homologacao.sefaz.mt.gov.br/nfce/consultanfce", urlChave: "http://homologacao.sefaz.mt.gov.br/nfce/consultanfce" },
    producao: { autorizacao: "https://nfce.sefaz.mt.gov.br/nfcews/services/NfeAutorizacao4", status: "https://nfce.sefaz.mt.gov.br/nfcews/services/NfeStatusServico4", consulta: "https://nfce.sefaz.mt.gov.br/nfcews/services/NfeConsulta4", evento: "https://nfce.sefaz.mt.gov.br/nfcews/services/RecepcaoEvento4", qrcode: "http://www.sefaz.mt.gov.br/nfce/consultanfce", urlChave: "http://www.sefaz.mt.gov.br/nfce/consultanfce" },
  },
  PA: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "https://appnfc.sefa.pa.gov.br/portal-homologacao/view/consultas/nfce/nfceForm.seam", urlChave: "http://www.sefa.pa.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "https://appnfc.sefa.pa.gov.br/portal/view/consultas/nfce/nfceForm.seam", urlChave: "http://www.sefa.pa.gov.br/nfce/consulta" },
  },
  PB: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.sefaz.pb.gov.br/nfcehom", urlChave: "http://www.sefaz.pb.gov.br/nfcehom" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.sefaz.pb.gov.br/nfce", urlChave: "http://www.sefaz.pb.gov.br/nfce/consulta" },
  },
  PE: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://nfcehomolog.sefaz.pe.gov.br/nfce/consulta", urlChave: "http://nfce.sefaz.pe.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://nfce.sefaz.pe.gov.br/nfce/consulta", urlChave: "http://nfce.sefaz.pe.gov.br/nfce/consulta" },
  },
  PI: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.sefaz.pi.gov.br/nfce/qrcode", urlChave: "http://www.sefaz.pi.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.sefaz.pi.gov.br/nfce/qrcode", urlChave: "http://www.sefaz.pi.gov.br/nfce/consulta" },
  },
  PR: {
    homologacao: { autorizacao: "https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeAutorizacao4", status: "https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeStatusServico4", consulta: "https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeConsultaProtocolo4", evento: "https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeRecepcaoEvento4", qrcode: "http://www.fazenda.pr.gov.br/nfce/qrcode", urlChave: "http://www.fazenda.pr.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.sefa.pr.gov.br/nfce/NFeAutorizacao4", status: "https://nfce.sefa.pr.gov.br/nfce/NFeStatusServico4", consulta: "https://nfce.sefa.pr.gov.br/nfce/NFeConsultaProtocolo4", evento: "https://nfce.sefa.pr.gov.br/nfce/NFeRecepcaoEvento4", qrcode: "http://www.fazenda.pr.gov.br/nfce/qrcode", urlChave: "http://www.fazenda.pr.gov.br/nfce/consulta" },
  },
  RJ: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www4.fazenda.rj.gov.br/consultaNFCe/QRCode", urlChave: "http://www.fazenda.rj.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "https://consultadfe.fazenda.rj.gov.br/consultaNFCe/QRCode", urlChave: "http://www.fazenda.rj.gov.br/nfce/consulta" },
  },
  RN: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://hom.nfce.set.rn.gov.br/consultarNFCe.aspx", urlChave: "http://www.set.rn.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://nfce.set.rn.gov.br/consultarNFCe.aspx", urlChave: "http://www.set.rn.gov.br/nfce/consulta" },
  },
  RO: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.nfce.sefin.ro.gov.br/consultanfce/consulta.jsp", urlChave: "http://www.sefin.ro.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.nfce.sefin.ro.gov.br/consultanfce/consulta.jsp", urlChave: "http://www.sefin.ro.gov.br/nfce/consulta" },
  },
  RR: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://200.174.88.103:8080/nfce/servlet/qrcode", urlChave: "http://www.sefaz.rr.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "https://www.sefaz.rr.gov.br/servlet/qrcode", urlChave: "http://www.sefaz.rr.gov.br/nfce/consulta" },
  },
  RS: {
    homologacao: { autorizacao: "https://nfce-homologacao.sefazrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.sefazrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.sefazrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.sefazrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx", urlChave: "http://www.sefaz.rs.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.sefazrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.sefazrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.sefazrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.sefazrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx", urlChave: "http://www.sefaz.rs.gov.br/nfce/consulta" },
  },
  SC: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "https://hom.sat.sef.sc.gov.br/nfce/consulta", urlChave: "https://hom.sat.sef.sc.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "https://sat.sef.sc.gov.br/nfce/consulta", urlChave: "https://sat.sef.sc.gov.br/nfce/consulta" },
  },
  SE: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.hom.nfe.se.gov.br/nfce/qrcode", urlChave: "http://www.hom.nfe.se.gov.br/nfce/consulta" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.nfce.se.gov.br/nfce/qrcode", urlChave: "http://www.nfce.se.gov.br/nfce/consulta" },
  },
  SP: {
    homologacao: { autorizacao: "https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeAutorizacao4.asmx", status: "https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeStatusServico4.asmx", consulta: "https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeConsultaProtocolo4.asmx", evento: "https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeRecepcaoEvento4.asmx", qrcode: "https://www.homologacao.nfce.fazenda.sp.gov.br/qrcode", urlChave: "https://www.homologacao.nfce.fazenda.sp.gov.br/NFCeConsultaPublica" },
    producao: { autorizacao: "https://nfce.fazenda.sp.gov.br/ws/NFeAutorizacao4.asmx", status: "https://nfce.fazenda.sp.gov.br/ws/NFeStatusServico4.asmx", consulta: "https://nfce.fazenda.sp.gov.br/ws/NFeConsultaProtocolo4.asmx", evento: "https://nfce.fazenda.sp.gov.br/ws/NFeRecepcaoEvento4.asmx", qrcode: "https://www.nfce.fazenda.sp.gov.br/qrcode", urlChave: "https://www.nfce.fazenda.sp.gov.br/NFCeConsultaPublica" },
  },
  TO: {
    homologacao: { autorizacao: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://homologacao.sefaz.to.gov.br/nfce/qrcode", urlChave: "http://homologacao.sefaz.to.gov.br/nfce/consulta.jsf" },
    producao: { autorizacao: "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx", status: "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx", consulta: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx", evento: "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx", qrcode: "http://www.sefaz.to.gov.br/nfce/qrcode", urlChave: "http://www.sefaz.to.gov.br/nfce/consulta" },
  },
};

// Estados em que o ambiente de testes tem CSC próprio, diferente do de produção.
// SP: portal.fazenda.sp.gov.br/servicos/nfce > Serviços > "Gerenciar Código de Segurança (ambiente de testes)".
export const CSC_TESTE_PROPRIO = new Set(["SP"]);

export const so = (v: unknown) => String(v ?? "").replace(/\D/g, "");

// texto dentro do XML (C14N escapa &, < e >; também tiramos acentos problemáticos de controle)
export function esc(v: unknown, max = 120) {
  return String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const tag = (n: string, v: unknown, max?: number) => `<${n}>${esc(v, max)}</${n}>`;
const opt = (n: string, v: unknown, max?: number) => (v == null || String(v).trim() === "" ? "" : tag(n, v, max));
export const dec = (centavos: number) => (centavos / 100).toFixed(2);

// dígito verificador da chave (módulo 11, pesos 2 a 9 da direita para a esquerda)
export function dvChave(c43: string) {
  let soma = 0, peso = 2;
  for (let i = c43.length - 1; i >= 0; i--) {
    soma += Number(c43[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const r = soma % 11;
  return r < 2 ? 0 : 11 - r;
}

export function montarChave(p: { cUF: string; dhEmi: string; cnpj: string; serie: number; numero: number; tpEmis: number; cNF: string }) {
  const aamm = p.dhEmi.slice(2, 4) + p.dhEmi.slice(5, 7);
  const c43 = p.cUF + aamm + so(p.cnpj).padStart(14, "0") + "65" + String(p.serie).padStart(3, "0") + String(p.numero).padStart(9, "0") + String(p.tpEmis) + p.cNF;
  return c43 + dvChave(c43);
}

// código numérico aleatório de 8 dígitos, diferente do número da nota
export function codigoNumerico(numero: number) {
  let c = "";
  do c = String(crypto.getRandomValues(new Uint32Array(1))[0] % 100000000).padStart(8, "0");
  while (Number(c) === numero || /^(\d)\1{7}$/.test(c));
  return c;
}

// data/hora de Brasília (sem horário de verão)
export function agoraBR(d = new Date()) {
  const t = new Date(d.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 19);
  return t + "-03:00";
}

// GTIN válido de circulação nacional; código interno (começa com 2 ou zeros) vira "SEM GTIN"
export function gtin(c: unknown) {
  const v = so(c);
  if (![8, 12, 13, 14].includes(v.length)) return "SEM GTIN";
  const g = v.padStart(14, "0");
  if (/^0{6}/.test(v.padStart(13, "0")) || /^2/.test(v.length === 13 ? v : g.slice(1))) return "SEM GTIN";
  let s = 0;
  for (let i = 0; i < 13; i++) s += Number(g[i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (s % 10)) % 10 === Number(g[13]) ? v : "SEM GTIN";
}

// bandeira do cartão (texto do Mercado Pago/PagBank) -> código da tabela tBand
export function bandeira(b: unknown) {
  const x = String(b ?? "").toLowerCase();
  if (x.includes("visa")) return "01";
  if (x.includes("master")) return "02";
  if (x.includes("amex") || x.includes("american")) return "03";
  if (x.includes("diners")) return "05";
  if (x.includes("elo")) return "06";
  if (x.includes("hiper")) return "07";
  if (x.includes("cabal")) return "09";
  return x ? "99" : null;
}

export const TPAG: Record<string, string> = { credito: "03", debito: "04", pix: "17" };
export const CNPJ_MERCADO_PAGO = "10573521000191";
export const CNPJ_PAGBANK = "08561701000101";

export type Emitente = {
  cnpj: string; razao: string; fantasia?: string | null; ie: string; crt: number;
  logradouro: string; numero: string; complemento?: string | null; bairro: string;
  cod_municipio: string; municipio: string; uf: string; cep: string; fone?: string | null;
};
export type Item = {
  codigo: string; ean?: string | null; nome: string; ncm: string; cest?: string | null; cfop: string;
  unidade: string; quantidade: number; preco_unit: number; origem: number; csosn: string; cst_pis_cofins: string;
  desconto?: number; // centavos de desconto do cupom nesta linha (vDesc)
  cst_ibscbs?: string | null; // CST do IBS/CBS (padrão 000 = tributação integral)
  cclasstrib?: string | null; // classificação tributária do IBS/CBS (padrão 000001)
  // Regime normal (CRT 2 ou 3): ICMS pelo CST em vez do CSOSN, e PIS/COFINS com alíquota
  cst_icms?: string | null; // 00, 20, 40, 41 ou 60
  p_icms?: number | null; // alíquota do ICMS em % (ex.: 18)
  p_red_bc?: number | null; // redução da base em % (só CST 20)
  p_fcp?: number | null; // Fundo de Combate à Pobreza em % (só nos estados que cobram)
  p_pis?: number | null; // alíquota do PIS em % (ex.: 0,65 cumulativo ou 1,65 não cumulativo)
  p_cofins?: number | null; // alíquota da COFINS em % (ex.: 3 cumulativo ou 7,6 não cumulativo)
};
// Reforma tributária (LC 214/2025): IBS e CBS do Simples Nacional sem opção pelo regime regular (NT 2026.005).
// A empresa recolhe IBS e CBS dentro do DAS; a nota só informa a alíquota efetiva do mês e o valor de cada item (gTribSN).
// pIBSSN e pCBSSN são percentuais (ex.: 1.3529 = 1,3529%), calculados pelo contador a partir da faixa do Simples.
export type IbsCbsSimples = { regime?: "sn"; cAtivSN: string; pIBSSN: number; pCBSSN: number };
// Simples Nacional COM opção pelo regime regular do IBS/CBS (tpRegimeIBSCBS = 1): o IBS e a CBS saem destacados
// em gIBSCBS com as alíquotas cheias do ano (UF, município e CBS), como nas empresas do regime normal, e geram crédito a quem compra.
export type IbsCbsRegular = { regime: "regular"; cAtivSN?: string | null; pIBSUF: number; pIBSMun: number; pCBS: number };
export type IbsCbs = IbsCbsSimples | IbsCbsRegular;
export type Pagamento = { forma: string; valor: number; bandeira?: string | null; autorizacao?: string | null; nsu?: string | null; provedor?: string | null; terminal?: string | null };
export type Nota = {
  emit: Emitente; itens: Item[]; pagamentos: Pagamento[];
  serie: number; numero: number; tpAmb: 1 | 2; dhEmi: string; cNF: string; tpEmis?: number;
  infCpl?: string | null;
  ibscbs?: IbsCbs | null; // sem isso a nota sai como antes (sem os grupos do IBS/CBS)
};

function icms(i: Item) {
  const orig = `<orig>${Number(i.origem) || 0}</orig>`;
  switch (i.csosn) {
    case "500":
      return `<ICMSSN500>${orig}<CSOSN>500</CSOSN></ICMSSN500>`;
    case "201":
      // sem base e alíquota de ST no cadastro: vai zerado (só aceito em homologação, ver index.ts)
      return `<ICMSSN201>${orig}<CSOSN>201</CSOSN><modBCST>4</modBCST><vBCST>0.00</vBCST><pICMSST>0.0000</pICMSST><vICMSST>0.00</vICMSST></ICMSSN201>`;
    case "101":
      return `<ICMSSN101>${orig}<CSOSN>101</CSOSN><pCredSN>0.0000</pCredSN><vCredICMSSN>0.00</vCredICMSSN></ICMSSN101>`;
    case "900":
      return `<ICMSSN900>${orig}<CSOSN>900</CSOSN></ICMSSN900>`;
    default: // 102, 103, 300, 400
      return `<ICMSSN102>${orig}<CSOSN>${["102", "103", "300", "400"].includes(i.csosn) ? i.csosn : "102"}</CSOSN></ICMSSN102>`;
  }
}

// ICMS do regime normal (CRT 2 e 3). Base = valor do item menos o desconto (modBC 3 = valor da operação).
// Só os CSTs comuns no varejo; os outros são recusados com mensagem clara, em vez de sair uma nota errada.
export function icmsNormal(i: Item, base: number) {
  const orig = `<orig>${Number(i.origem) || 0}</orig>`, cst = so(i.cst_icms) ? so(i.cst_icms).padStart(2, "0") : "";
  const zero = { vBC: 0, vICMS: 0, vFCP: 0 };
  const pIcms = Number(i.p_icms ?? 0), pFcp = Number(i.p_fcp ?? 0), pRed = Number(i.p_red_bc ?? 0);
  if (!(pIcms >= 0 && pIcms < 100) || !(pFcp >= 0 && pFcp < 100) || !(pRed >= 0 && pRed < 100)) throw new Error(`${i.nome}: alíquota de ICMS inválida`);
  switch (cst) {
    case "00": case "20": {
      if (!(pIcms > 0)) throw new Error(`${i.nome}: falta a alíquota do ICMS no grupo fiscal (CST ${cst})`);
      if (cst === "20" && !(pRed > 0)) throw new Error(`${i.nome}: falta o percentual de redução da base (CST 20)`);
      const vBC = cst === "20" ? Math.round(base * (1 - Math.round(pRed * 10000) / 1000000)) : base;
      const vICMS = tributoCentavos(vBC, pIcms), vFCP = pFcp > 0 ? tributoCentavos(vBC, pFcp) : 0;
      const fcp = pFcp > 0 ? `${cst === "20" ? `<vBCFCP>${dec(vBC)}</vBCFCP>` : ""}<pFCP>${pct4(pFcp)}</pFCP><vFCP>${dec(vFCP)}</vFCP>` : "";
      const red = cst === "20" ? `<pRedBC>${pct4(pRed)}</pRedBC>` : "";
      return { xml: `<ICMS${cst}>${orig}<CST>${cst}</CST><modBC>3</modBC>${red}<vBC>${dec(vBC)}</vBC><pICMS>${pct4(pIcms)}</pICMS><vICMS>${dec(vICMS)}</vICMS>${fcp}</ICMS${cst}>`, vBC, vICMS, vFCP };
    }
    case "40": case "41":
      return { xml: `<ICMS40>${orig}<CST>${cst}</CST></ICMS40>`, ...zero };
    case "60":
      return { xml: `<ICMS60>${orig}<CST>60</CST></ICMS60>`, ...zero };
    default:
      throw new Error(`${i.nome}: ${cst ? `CST ${cst} do ICMS ainda não é emitido pelo PagNow` : "falta o CST do ICMS no grupo fiscal (empresa do regime normal)"}. Fale com o suporte.`);
  }
}

// PIS/COFINS com alíquota (regime normal): CST 01/02 calculam sobre a base; os demais seguem a regra de antes
function pisCofinsNormal(i: Item, base: number) {
  const c = String(i.cst_pis_cofins || "01").padStart(2, "0");
  const pP = Number(i.p_pis ?? 0), pC = Number(i.p_cofins ?? 0);
  if (c !== "01" && c !== "02") return { xml: pisCofins(c, dec(base)), vPIS: 0, vCOFINS: 0 };
  if (!(pP >= 0 && pP < 100) || !(pC >= 0 && pC < 100)) throw new Error(`${i.nome}: alíquota de PIS/COFINS inválida`);
  const vPIS = tributoCentavos(base, pP), vCOFINS = tributoCentavos(base, pC);
  const xml = `<PIS><PISAliq><CST>${c}</CST><vBC>${dec(base)}</vBC><pPIS>${pct4(pP)}</pPIS><vPIS>${dec(vPIS)}</vPIS></PISAliq></PIS>`
    + `<COFINS><COFINSAliq><CST>${c}</CST><vBC>${dec(base)}</vBC><pCOFINS>${pct4(pC)}</pCOFINS><vCOFINS>${dec(vCOFINS)}</vCOFINS></COFINSAliq></COFINS>`;
  return { xml, vPIS, vCOFINS };
}

function pisCofins(cst: string, vProd: string) {
  const c = String(cst || "49").padStart(2, "0");
  if (["04", "05", "06", "07", "08", "09"].includes(c))
    return `<PIS><PISNT><CST>${c}</CST></PISNT></PIS><COFINS><COFINSNT><CST>${c}</CST></COFINSNT></COFINS>`;
  if (c === "01" || c === "02")
    return `<PIS><PISAliq><CST>${c}</CST><vBC>${vProd}</vBC><pPIS>0.0000</pPIS><vPIS>0.00</vPIS></PISAliq></PIS><COFINS><COFINSAliq><CST>${c}</CST><vBC>${vProd}</vBC><pCOFINS>0.0000</pCOFINS><vCOFINS>0.00</vCOFINS></COFINSAliq></COFINS>`;
  return `<PIS><PISOutr><CST>${c}</CST><vBC>0.00</vBC><pPIS>0.0000</pPIS><vPIS>0.00</vPIS></PISOutr></PIS><COFINS><COFINSOutr><CST>${c}</CST><vBC>0.00</vBC><pCOFINS>0.0000</pCOFINS><vCOFINS>0.00</vCOFINS></COFINSOutr></COFINS>`;
}

// CST do IBS/CBS sem tributo a destacar (isenção, imunidade, não incidência, suspensão): o item não leva gTribSN
const CST_SEM_TRIBUTO = /^(4|5)/;
const pct4 = (p: number) => (Math.round(p * 10000) / 10000).toFixed(4);
// valor do tributo em centavos, arredondado por item (o total da nota é a soma dos itens, regras W59i-10 e W59j-10)
export const tributoCentavos = (baseCentavos: number, pct: number) => Math.round((baseCentavos * Math.round(pct * 10000)) / 1000000);

// grupo IBSCBS do item para o Simples sem regime regular: CST + cClassTrib + gTribSN (sem gIBSCBS, conforme item 2.3 da NT 2026.005)
export function ibsCbsItem(i: Item, base: number, t: IbsCbsSimples) {
  const cst = so(i.cst_ibscbs) || "000", cct = so(i.cclasstrib) || "000001";
  if (!/^\d{3}$/.test(cst)) throw new Error(`${i.nome}: CST do IBS/CBS inválido (${i.cst_ibscbs})`);
  if (!/^\d{6}$/.test(cct)) throw new Error(`${i.nome}: classificação tributária do IBS/CBS inválida (${i.cclasstrib})`);
  if (CST_SEM_TRIBUTO.test(cst)) return { xml: `<IBSCBS><CST>${cst}</CST><cClassTrib>${cct}</cClassTrib></IBSCBS>`, vIBS: 0, vCBS: 0, sn: false };
  const vIBS = tributoCentavos(base, t.pIBSSN), vCBS = tributoCentavos(base, t.pCBSSN);
  const gIBS = t.pIBSSN > 0 ? `<gIBSSN><pIBSSN>${pct4(t.pIBSSN)}</pIBSSN><vIBSSN>${dec(vIBS)}</vIBSSN></gIBSSN>` : "";
  const xml = `<IBSCBS><CST>${cst}</CST><cClassTrib>${cct}</cClassTrib><gTribSN>${gIBS}<gCBSSN><pCBSSN>${pct4(t.pCBSSN)}</pCBSSN><vCBSSN>${dec(vCBS)}</vCBSSN></gCBSSN></gTribSN></IBSCBS>`;
  return { xml, vIBS: t.pIBSSN > 0 ? vIBS : 0, vCBS, sn: true };
}

// grupo IBSCBS do item no regime regular: gIBSCBS com base, alíquotas e valores (sem gTribSN)
export function ibsCbsItemRegular(i: Item, base: number, t: IbsCbsRegular) {
  const cst = so(i.cst_ibscbs) || "000", cct = so(i.cclasstrib) || "000001";
  if (!/^\d{3}$/.test(cst)) throw new Error(`${i.nome}: CST do IBS/CBS inválido (${i.cst_ibscbs})`);
  if (!/^\d{6}$/.test(cct)) throw new Error(`${i.nome}: classificação tributária do IBS/CBS inválida (${i.cclasstrib})`);
  const zero = { vBC: 0, vUF: 0, vMun: 0, vCBS: 0 };
  if (CST_SEM_TRIBUTO.test(cst)) return { xml: `<IBSCBS><CST>${cst}</CST><cClassTrib>${cct}</cClassTrib></IBSCBS>`, ...zero };
  // redução de alíquota, diferimento etc. pedem grupos que este emissor ainda não monta: melhor recusar do que errar
  if (cst !== "000") throw new Error(`${i.nome}: CST ${cst} do IBS/CBS ainda não é emitido pelo PagNow no regime regular. Fale com o suporte.`);
  const vUF = tributoCentavos(base, t.pIBSUF), vMun = tributoCentavos(base, t.pIBSMun), vCBS = tributoCentavos(base, t.pCBS);
  const xml = `<IBSCBS><CST>${cst}</CST><cClassTrib>${cct}</cClassTrib><gIBSCBS><vBC>${dec(base)}</vBC>`
    + `<gIBSUF><pIBSUF>${pct4(t.pIBSUF)}</pIBSUF><vIBSUF>${dec(vUF)}</vIBSUF></gIBSUF>`
    + `<gIBSMun><pIBSMun>${pct4(t.pIBSMun)}</pIBSMun><vIBSMun>${dec(vMun)}</vIBSMun></gIBSMun>`
    + `<vIBS>${dec(vUF + vMun)}</vIBS><gCBS><pCBS>${pct4(t.pCBS)}</pCBS><vCBS>${dec(vCBS)}</vCBS></gCBS></gIBSCBS></IBSCBS>`;
  return { xml, vBC: base, vUF, vMun, vCBS };
}

const HOMOLOG = "NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL";

// <infNFe> já canônico, com o xmlns herdado do <NFe> (é assim que a C14N enxerga o elemento assinado)
export function montarInfNFe(n: Nota) {
  const e = n.emit, cUF = UF_CODIGO[e.uf];
  if (!cUF) throw new Error(`UF ${e.uf} ainda não configurada para NFC-e`);
  const tpEmis = n.tpEmis ?? 1;
  const chave = montarChave({ cUF, dhEmi: n.dhEmi, cnpj: e.cnpj, serie: n.serie, numero: n.numero, tpEmis, cNF: n.cNF });
  const t = n.ibscbs ?? null;
  const reg = t?.regime === "regular" ? t : null, sn = t && t.regime !== "regular" ? t as IbsCbsSimples : null;
  // CRT 1 = Simples (CSOSN); CRT 2 e 3 = ICMS pelo CST (regime normal). CRT 4 (MEI) não emite por aqui.
  const crt = Number(e.crt || 1), normal = crt === 2 || crt === 3;
  if (crt !== 1 && !normal) throw new Error(`CRT ${e.crt} ainda não é emitido pelo PagNow`);
  if (normal && sn) throw new Error("IBS/CBS dentro do DAS vale só para o Simples (CRT 1)");
  if (crt === 2 && t) throw new Error("IBS/CBS para CRT 2 ainda não é emitido pelo PagNow. Fale com o suporte.");
  // cAtivSN (atividade no Simples) e tpRegimeIBSCBS só existem para quem está no Simples
  const cAtiv = crt === 1 && t ? String(t.cAtivSN ?? "") : "";
  if (t) {
    if (crt === 1 && !/^(01|02|03|04|90)$/.test(cAtiv)) throw new Error(`Código de atividade do Simples inválido (${t.cAtivSN})`);
    const ps = reg ? [reg.pIBSUF, reg.pIBSMun, reg.pCBS] : [sn!.pIBSSN, sn!.pCBSSN];
    for (const p of ps) if (!(p >= 0 && p < 100)) throw new Error("Alíquota do IBS/CBS inválida");
  }
  let vProdTot = 0, vDescTot = 0, vIBSSNTot = 0, vCBSSNTot = 0, temSN = false;
  let vBCRegTot = 0, vUFTot = 0, vMunTot = 0, vCBSTot = 0;
  let vBCIcmsTot = 0, vIcmsTot = 0, vFcpTot = 0, vPisTot = 0, vCofinsTot = 0;
  const dets = n.itens.map((i, k) => {
    const vProd = i.quantidade * i.preco_unit;
    const vDesc = Math.max(0, Math.min(vProd, Math.round(Number(i.desconto) || 0)));
    vProdTot += vProd;
    vDescTot += vDesc;
    // IBS/CBS: base = valor do item menos o desconto (o tributo do Simples está dentro do preço, não soma na nota)
    let rtc = "";
    if (sn) {
      const r = ibsCbsItem(i, vProd - vDesc, sn);
      rtc = r.xml; vIBSSNTot += r.vIBS; vCBSSNTot += r.vCBS; temSN ||= r.sn;
    } else if (reg) {
      const r = ibsCbsItemRegular(i, vProd - vDesc, reg);
      rtc = r.xml; vBCRegTot += r.vBC; vUFTot += r.vUF; vMunTot += r.vMun; vCBSTot += r.vCBS;
    }
    // ICMS e PIS/COFINS: no Simples sai exatamente como antes; no regime normal com CST e alíquotas
    let icmsXml: string, pcXml: string;
    if (normal) {
      const ic = icmsNormal(i, vProd - vDesc), pc = pisCofinsNormal(i, vProd - vDesc);
      icmsXml = ic.xml; pcXml = pc.xml;
      vBCIcmsTot += ic.vBC; vIcmsTot += ic.vICMS; vFcpTot += ic.vFCP; vPisTot += pc.vPIS; vCofinsTot += pc.vCOFINS;
    } else {
      icmsXml = icms(i); pcXml = pisCofins(i.cst_pis_cofins, dec(vProd));
    }
    const g = gtin(i.ean), q = i.quantidade.toFixed(4), vu = (i.preco_unit / 100).toFixed(10), un = esc(i.unidade || "UN", 6);
    const nome = n.tpAmb === 2 && k === 0 ? HOMOLOG : i.nome;
    return `<det nItem="${k + 1}"><prod>${tag("cProd", i.codigo, 60)}<cEAN>${g}</cEAN>${tag("xProd", nome, 120)}<NCM>${so(i.ncm)}</NCM>${opt("CEST", so(i.cest))}<CFOP>${so(i.cfop)}</CFOP><uCom>${un}</uCom><qCom>${q}</qCom><vUnCom>${vu}</vUnCom><vProd>${dec(vProd)}</vProd><cEANTrib>${g}</cEANTrib><uTrib>${un}</uTrib><qTrib>${q}</qTrib><vUnTrib>${vu}</vUnTrib>${vDesc > 0 ? `<vDesc>${dec(vDesc)}</vDesc>` : ""}<indTot>1</indTot>${cAtiv ? `<cAtivSN>${cAtiv}</cAtivSN>` : ""}</prod>`
      + `<imposto><ICMS>${icmsXml}</ICMS>${pcXml}${rtc}</imposto></det>`;
  }).join("");
  // valor da nota = produtos menos o desconto do cupom
  const vNFc = vProdTot - vDescTot;
  const vNF = dec(vNFc);
  const pagTot = n.pagamentos.reduce((a, p) => a + p.valor, 0);
  const pags = n.pagamentos.map((p) => {
    const tPag = TPAG[p.forma] ?? "99";
    const cnpjCred = p.provedor === "pagbank" ? CNPJ_PAGBANK : CNPJ_MERCADO_PAGO;
    const tBand = p.forma === "pix" ? null : bandeira(p.bandeira);
    const card = tPag === "03" || tPag === "04" || tPag === "17"
      ? `<card><tpIntegra>1</tpIntegra><CNPJ>${cnpjCred}</CNPJ>${tBand ? `<tBand>${tBand}</tBand>` : ""}${opt("cAut", p.autorizacao || p.nsu, 128)}${opt("idTermPag", p.terminal, 40)}</card>`
      : "";
    return `<detPag><indPag>0</indPag><tPag>${tPag}</tPag>${tPag === "99" ? "<xPag>Outros</xPag>" : ""}<vPag>${dec(p.valor)}</vPag>${card}</detPag>`;
  }).join("");
  const troco = pagTot > vNFc ? `<vTroco>${dec(pagTot - vNFc)}</vTroco>` : "";
  const ender = `<enderEmit>${tag("xLgr", e.logradouro, 60)}${tag("nro", e.numero || "S/N", 60)}${opt("xCpl", e.complemento, 60)}${tag("xBairro", e.bairro, 60)}<cMun>${so(e.cod_municipio)}</cMun>${tag("xMun", e.municipio, 60)}<UF>${e.uf}</UF><CEP>${so(e.cep)}</CEP><cPais>1058</cPais><xPais>BRASIL</xPais>${opt("fone", so(e.fone))}</enderEmit>`;
  const xml = `<infNFe xmlns="${NS}" Id="NFe${chave}" versao="4.00">`
    + `<ide><cUF>${cUF}</cUF><cNF>${n.cNF}</cNF><natOp>VENDA</natOp><mod>65</mod><serie>${n.serie}</serie><nNF>${n.numero}</nNF><dhEmi>${n.dhEmi}</dhEmi><tpNF>1</tpNF><idDest>1</idDest><cMunFG>${so(e.cod_municipio)}</cMunFG><tpImp>4</tpImp><tpEmis>${tpEmis}</tpEmis><cDV>${chave.slice(-1)}</cDV><tpAmb>${n.tpAmb}</tpAmb><finNFe>1</finNFe><indFinal>1</indFinal><indPres>1</indPres><procEmi>0</procEmi><verProc>Beep 1.0</verProc></ide>`
    + `<emit><CNPJ>${so(e.cnpj)}</CNPJ>${tag("xNome", e.razao, 60)}${opt("xFant", e.fantasia, 60)}${ender}<IE>${so(e.ie)}</IE><CRT>${crt}</CRT>${reg && crt === 1 ? "<tpRegimeIBSCBS>1</tpRegimeIBSCBS>" : ""}</emit>`
    + dets
    + `<total><ICMSTot><vBC>${dec(vBCIcmsTot)}</vBC><vICMS>${dec(vIcmsTot)}</vICMS><vICMSDeson>0.00</vICMSDeson><vFCP>${dec(vFcpTot)}</vFCP><vBCST>0.00</vBCST><vST>0.00</vST><vFCPST>0.00</vFCPST><vFCPSTRet>0.00</vFCPSTRet><vProd>${dec(vProdTot)}</vProd><vFrete>0.00</vFrete><vSeg>0.00</vSeg><vDesc>${dec(vDescTot)}</vDesc><vII>0.00</vII><vIPI>0.00</vIPI><vIPIDevol>0.00</vIPIDevol><vPIS>${dec(vPisTot)}</vPIS><vCOFINS>${dec(vCofinsTot)}</vCOFINS><vOutro>0.00</vOutro><vNF>${vNF}</vNF></ICMSTot>`
    + (sn ? `<IBSCBSTot><vBCIBSCBS>0.00</vBCIBSCBS>${temSN ? `<gTribSN><vIBSSN>${dec(vIBSSNTot)}</vIBSSN><vCBSSN>${dec(vCBSSNTot)}</vCBSSN></gTribSN>` : ""}</IBSCBSTot>` : "")
    + (reg ? `<IBSCBSTot><vBCIBSCBS>${dec(vBCRegTot)}</vBCIBSCBS>`
      + `<gIBS><gIBSUF><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSUF>${dec(vUFTot)}</vIBSUF></gIBSUF>`
      + `<gIBSMun><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSMun>${dec(vMunTot)}</vIBSMun></gIBSMun>`
      + `<vIBS>${dec(vUFTot + vMunTot)}</vIBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gIBS>`
      + `<gCBS><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vCBS>${dec(vCBSTot)}</vCBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gCBS></IBSCBSTot>` : "")
    + `</total>`
    + `<transp><modFrete>9</modFrete></transp>`
    + `<pag>${pags}${troco}</pag>`
    + (n.infCpl ? `<infAdic>${tag("infCpl", n.infCpl, 2000)}</infAdic>` : "")
    + `</infNFe>`;
  return { xml, chave, vNF, vIBSSN: vIBSSNTot, vCBSSN: vCBSSNTot, vIBS: vUFTot + vMunTot, vCBS: vCBSTot };
}

// QR Code versão 2 (emissão normal): hash SHA-1 de "chave|2|tpAmb|idCSC" + CSC
export async function qrCodeV2(base: string, chave: string, tpAmb: number, cscId: string, csc: string) {
  const idToken = String(Number(cscId));
  const p = `${chave}|2|${tpAmb}|${idToken}`;
  const h = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(p + csc));
  const hex = [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `${base}?p=${p}|${hex}`;
}

const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
export async function sha1b64(s: string) {
  return b64(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s)));
}

// <SignedInfo> canônico (com o xmlns do <Signature>, como a C14N enxerga ao assinar)
export function signedInfo(uri: string, digest: string) {
  return `<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#"><CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"></CanonicalizationMethod><SignatureMethod Algorithm="http://www.w3.org/2000/09/xmldsig#rsa-sha1"></SignatureMethod><Reference URI="#${uri}"><Transforms><Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"></Transform><Transform Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"></Transform></Transforms><DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"></DigestMethod><DigestValue>${digest}</DigestValue></Reference></SignedInfo>`;
}

// assina um elemento canônico (infNFe ou infEvento): devolve o bloco <Signature>
export async function assinar(elementoC14n: string, id: string, assinarRsaSha1: (s: string) => Promise<string> | string, certB64: string) {
  const digest = await sha1b64(elementoC14n);
  const si = signedInfo(id, digest);
  const sig = await assinarRsaSha1(si);
  const siDoc = si.replace(' xmlns="http://www.w3.org/2000/09/xmldsig#"', "");
  return `<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">${siDoc}<SignatureValue>${sig}</SignatureValue><KeyInfo><X509Data><X509Certificate>${certB64}</X509Certificate></X509Data></KeyInfo></Signature>`;
}

// NFe completa: infNFe + infNFeSupl (QR) + Signature
export function montarNFe(infNFeC14n: string, qrCode: string, urlChave: string, assinatura: string) {
  const inf = infNFeC14n.replace(`<infNFe xmlns="${NS}" `, "<infNFe ");
  return `<NFe xmlns="${NS}">${inf}<infNFeSupl><qrCode><![CDATA[${qrCode}]]></qrCode><urlChave>${urlChave}</urlChave></infNFeSupl>${assinatura}</NFe>`;
}

export function soap(servico: string, corpo: string) {
  return `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/${servico}">${corpo}</nfeDadosMsg></soap12:Body></soap12:Envelope>`;
}

export const loteAutorizacao = (idLote: string, nfe: string) => `<enviNFe xmlns="${NS}" versao="4.00"><idLote>${idLote}</idLote><indSinc>1</indSinc>${nfe}</enviNFe>`;
export const consStatServ = (tpAmb: number, cUF: string) => `<consStatServ xmlns="${NS}" versao="4.00"><tpAmb>${tpAmb}</tpAmb><cUF>${cUF}</cUF><xServ>STATUS</xServ></consStatServ>`;
export const consSitNFe = (tpAmb: number, chave: string) => `<consSitNFe xmlns="${NS}" versao="4.00"><tpAmb>${tpAmb}</tpAmb><xServ>CONSULTAR</xServ><chNFe>${chave}</chNFe></consSitNFe>`;

// evento de cancelamento (110111): <infEvento> canônico para assinar
export function infEventoCancelamento(p: { cUF: string; tpAmb: number; cnpj: string; chave: string; dh: string; protocolo: string; justificativa: string }) {
  const id = `ID110111${p.chave}01`;
  const xml = `<infEvento xmlns="${NS}" Id="${id}"><cOrgao>${p.cUF}</cOrgao><tpAmb>${p.tpAmb}</tpAmb><CNPJ>${so(p.cnpj)}</CNPJ><chNFe>${p.chave}</chNFe><dhEvento>${p.dh}</dhEvento><tpEvento>110111</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>Cancelamento</descEvento><nProt>${p.protocolo}</nProt>${tag("xJust", p.justificativa, 255)}</detEvento></infEvento>`;
  return { xml, id };
}
export function envEvento(idLote: string, infEventoC14n: string, assinatura: string) {
  const inf = infEventoC14n.replace(`<infEvento xmlns="${NS}" `, "<infEvento ");
  return `<envEvento xmlns="${NS}" versao="1.00"><idLote>${idLote}</idLote><evento xmlns="${NS}" versao="1.00">${inf}${assinatura}</evento></envEvento>`;
}

// leitura simples das respostas (texto do primeiro elemento com esse nome)
export function campo(xml: string, nome: string, depoisDe?: string) {
  let s = xml;
  if (depoisDe) { const i = s.indexOf(`<${depoisDe}`); if (i >= 0) s = s.slice(i); }
  const m = s.match(new RegExp(`<(?:\\w+:)?${nome}(?:\\s[^>]*)?>([^<]*)</(?:\\w+:)?${nome}>`));
  return m ? m[1] : null;
}
export function bloco(xml: string, nome: string) {
  const m = xml.match(new RegExp(`<${nome}[\\s>][\\s\\S]*?</${nome}>`));
  return m ? m[0] : null;
}

// resultado da autorização
export function lerRetorno(xml: string) {
  const lote = campo(xml, "cStat");
  const prot = bloco(xml, "protNFe");
  if (prot) {
    return {
      cStat: Number(campo(prot, "cStat")), motivo: campo(prot, "xMotivo") ?? "", protocolo: campo(prot, "nProt"),
      chave: campo(prot, "chNFe"), recebido: campo(prot, "dhRecbto"), protXml: prot, lote: Number(lote),
    };
  }
  return { cStat: Number(lote), motivo: campo(xml, "xMotivo") ?? "", protocolo: null, chave: null, recebido: null, protXml: null, lote: Number(lote) };
}

// 100 autorizada, 150 autorizada fora do prazo; 110/301/302 denegada (número usado, não reenviar)
export const AUTORIZADA = new Set([100, 150]);
export const DENEGADA = new Set([110, 301, 302, 303]);
// erros que não são do conteúdo da nota: tentar de novo depois
export const TEMPORARIO = new Set([105, 108, 109, 999]);
