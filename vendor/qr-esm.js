// Gerador de QR da própria casa em formato de módulo: carrega vendor/qrcode.js (sem depender de CDN)
// e exporta a função, do mesmo jeito que o qrcode-generator@2.0.4 do jsdelivr exportava.
if (!window.qrcode) await new Promise((ok, er) => { const s = document.createElement('script'); s.src = new URL('./qrcode.js', import.meta.url).href; s.onload = ok; s.onerror = () => er(new Error('Não consegui carregar o gerador de QR')); document.head.appendChild(s); });
export default window.qrcode;
