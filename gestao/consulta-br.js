// Consultas públicas e grátis, sem chave: CEP (BrasilAPI, com ViaCEP de reserva) e CNPJ (BrasilAPI, dados da Receita).
// Rodam direto do navegador; nenhum dado da empresa vai junto, só o CEP ou o CNPJ consultado.

const so = v => String(v || '').replace(/\D/g, '');
const tempo = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
const tit = s => String(s || '').toLowerCase().replace(/(^|\s|-|\/)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, w => w.toLowerCase()).replace(/\b([IVX][ivx]*)\b/g, w => w.toUpperCase());

export const cepOk = v => so(v).length === 8;
export const cnpjOk = v => {
  const c = so(v); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +c[i] * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === +c[12] && dv(13) === +c[13];
};
export const fmtCnpj = v => so(v).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
export const fmtTel = v => { const d = so(v).replace(/^55(?=\d{10,11}$)/, ''); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4)}` : String(v || ''); };
export const fmtCep = v => so(v).replace(/^(\d{5})(\d{3})$/, '$1-$2');

// { rua, bairro, cidade, uf, cep, lat?, lng? }
export async function buscarCep(cep) {
  const c = so(cep); if (c.length !== 8) throw new Error('CEP precisa ter 8 números');
  try {
    const r = await fetch(`https://brasilapi.com.br/api/cep/v2/${c}`, { signal: tempo(8000) });
    if (r.ok) {
      const j = await r.json(), co = j.location && j.location.coordinates;
      const lat = co && +co.latitude, lng = co && +co.longitude;
      return { rua: j.street || '', bairro: j.neighborhood || '', cidade: j.city || '', uf: j.state || '', cep: fmtCep(c), ...(lat && lng ? { lat, lng } : {}) };
    }
    if (r.status === 404) throw new Error('CEP não encontrado');
  } catch (e) { if (e.message === 'CEP não encontrado') throw e; }
  const r = await fetch(`https://viacep.com.br/ws/${c}/json/`, { signal: tempo(8000) });
  if (!r.ok) throw new Error('consulta de CEP indisponível');
  const j = await r.json(); if (j.erro) throw new Error('CEP não encontrado');
  return { rua: j.logradouro || '', bairro: j.bairro || '', cidade: j.localidade || '', uf: j.uf || '', cep: fmtCep(c) };
}
export const enderecoTexto = (e, numero) => [e.rua && (e.rua + (numero ? ', ' + numero : '')), e.bairro, e.cidade && (e.cidade + (e.uf ? ' - ' + e.uf : '')), e.cep].filter(Boolean).join(', ');

// dados públicos do CNPJ: { cnpj, razao_social, nome_fantasia, telefone, email, situacao, endereco, cidade, uf, cep }
export async function buscarCnpj(cnpj) {
  const c = so(cnpj); if (!cnpjOk(c)) throw new Error('CNPJ inválido');
  let r;
  try { r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${c}`, { signal: tempo(12000) }); }
  catch (e) { throw new Error('consulta de CNPJ indisponível agora'); }
  if (r.status === 404) throw new Error('CNPJ não encontrado na Receita');
  if (r.status === 429) throw new Error('muitas consultas seguidas; tente em 1 minuto');
  if (!r.ok) throw new Error('consulta de CNPJ indisponível agora');
  const j = await r.json();
  const tel = so(j.ddd_telefone_1 || j.ddd_telefone_2 || '');
  const rua = [j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(' ');
  const e = { rua: tit(rua), bairro: tit(j.bairro), cidade: tit(j.municipio), uf: j.uf || '', cep: fmtCep(j.cep) };
  const num = String(j.numero || '').trim();
  return {
    cnpj: c, razao_social: String(j.razao_social || '').trim(), nome_fantasia: String(j.nome_fantasia || '').trim(),
    telefone: tel.length >= 10 ? tel : '', email: String(j.email || '').trim().toLowerCase(), situacao: tit(j.descricao_situacao_cadastral || ''),
    endereco: enderecoTexto(e, num && num !== 'S/N' ? num : (num ? 'S/N' : '')), cidade: e.cidade, uf: e.uf, cep: e.cep,
  };
}
