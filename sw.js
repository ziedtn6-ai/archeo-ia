// Archeo IA hors du navigateur : garde une copie de l'application sur le téléphone.
// À chaque ouverture, le téléphone demande si un fichier a changé et ne recharge que celui-là. Sans réseau, la copie sert.
const CACHE = 'archeo-ia', AILLEURS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || r.headers.has('range')) return;
  if (u.origin === location.origin) e.respondWith(frais(r, u)); else if (AILLEURS.includes(u.hostname)) e.respondWith(garde(r));
});
const cle = u => u.origin + u.pathname;
async function frais(r, u) {
  const c = await caches.open(CACHE), vieux = await c.match(cle(u));
  try {
    let n = await fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }); if (!n.ok) return n.status < 500 || !vieux ? n : vieux;
    if (n.redirected) n = new Response(n.body, { status: n.status, statusText: n.statusText, headers: n.headers }); // l'hébergeur raccourcit …/index.html en …/ ; une page n'accepte pas une réponse redirigée
    const tag = n.headers.get('etag'); if (!vieux || !tag || vieux.headers.get('etag') !== tag) c.put(cle(u), n.clone()).catch(() => {});
    return n;
  } catch (e) { if (vieux) return vieux; throw e; }
}
async function garde(r) {
  const c = await caches.open(CACHE), v = await c.match(r.url); if (v) return v;
  const n = await fetch(r); if (n.ok) c.put(r.url, n.clone()).catch(() => {}); return n;
}
