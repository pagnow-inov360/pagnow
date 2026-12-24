// Formatos usados em mais de uma tela.
export const so = v => String(v || '').replace(/\D/g, '');
export const reais = c => ((c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const quando = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const data = t => new Date(t).toLocaleDateString('pt-BR');
export const tel = t => { const d = so(t).replace(/^55(?=\d{10,11}$)/, ''); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : t || ''; };
export const zap = (t, msg = '') => { const d = so(t); return 'https://wa.me/' + (d.length <= 11 ? '55' : '') + d + (msg ? '?text=' + encodeURIComponent(msg) : ''); };
export const vezes = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
export const faltam = t => Math.ceil((new Date(t) - Date.now()) / 864e5);
