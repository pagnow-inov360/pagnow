// Onde a NFC-e do PagNow já foi provada com nota autorizada em produção. Um lugar só: a página /assinar/, o texto do contrato
// do site (cópia em supabase/functions/_shared/nfce-estados.js) e o Painel leem daqui. Só incluir um estado depois da primeira
// nota autorizada em produção nele.
export const NFCE_PROVADA = ['CE'];
export const nfceProvada = uf => NFCE_PROVADA.includes(String(uf || '').trim().toUpperCase());
// o que vai no Quadro do contrato, no item "Emissão de NFC-e pelo PagNow"
export const nfceContrato = uf => nfceProvada(uf) ? 'Incluída'
  : `Incluída. No estado da loja (${String(uf || '').trim().toUpperCase()}), a emissão só é ligada depois de uma nota de teste autorizada pela Secretaria da Fazenda. Até lá, o caixa vende sem emitir NFC-e`;
