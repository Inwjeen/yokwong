// เก็บไฟล์ไว้เล่นตอนเน็ตหลุด: ไฟล์ของเว็บเอาของใหม่ก่อน ไลบรารีกับฟอนต์ใช้ที่เก็บไว้
const C = 'yokwong-1';
const OWN = ['./', 'info.html', 'css/app.css', 'icon.svg', 'icon.png', 'icon-512.png', 'manifest.webmanifest', ...['main', 'ui', 'games', 'stage', 'draw', 'audio', 'store', 'three'].map(f => `js/${f}.js`), ...['config', 'games', 'cards', 'never', 'likely', 'truthdare', 'dare', 'penalties', 'prompts'].map(f => `data/${f}.json`)];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll([...OWN, 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js']))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data?.keep) e.waitUntil(caches.open(C).then(c => Promise.all(e.data.keep.map(async u => { if (!await c.match(u, { ignoreVary: true })) { const r = await fetch(u, { mode: u.includes('googleapis') ? 'no-cors' : 'cors' }); await c.put(u, r); } }))).catch(() => {})); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const own = new URL(e.request.url).origin === location.origin;
  const net = () => fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; });
  e.respondWith(own ? net().catch(() => caches.match(e.request, { ignoreSearch: true, ignoreVary: true })) : caches.match(e.request, { ignoreVary: true }).then(r => r || net()));
});
