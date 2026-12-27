// App do abastecedor: guarda as telas no aparelho para abrir com a internet oscilando.
// Sempre tenta a rede primeiro; sem rede, usa a cópia guardada. Chamadas ao Supabase nunca são cacheadas.
const V = 'pagnow-abastecedor-v24';
const ARQ = ['./', './index.html', './manifest.webmanifest', '../logo-claro.png', 'icone.svg', 'icone-192.png', 'apple-touch-icon.png', '../cliente/camera.js?v=1', './ditado.js?v=1', './amostra.js?v=1', '../vendor/supabase-2.120.0.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(ARQ)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pagnow-abastecedor-') && k !== V).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const local = u.origin === location.origin, cdn = u.hostname === 'cdn.jsdelivr.net' || u.hostname.endsWith('fonts.googleapis.com') || u.hostname.endsWith('fonts.gstatic.com');
  if (!local && !cdn) return;
  e.respondWith(fetch(e.request, local ? { cache: 'no-cache' } : {}).then((r) => { if (r.ok) { const c = r.clone(); caches.open(V).then((k) => k.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request).then((r) => r || (local && e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
