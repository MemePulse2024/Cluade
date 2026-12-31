// Garage369 service worker: lets it install as an app and open (with the last-loaded page) when offline.
// Always tries the network first, so updates show up straight away; the cache is only a fallback.
// It only handles this site's own files: prices and data from other sites are never cached here.
const CACHE = 'pulsesignal-v4';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => /^pulsesignal-v[0-9]+$/.test(k) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
// Cache only the static app shell in this installation. Only the build version can be cached. Exclude
// wallet links, live records, historical datasets or other sites under this origin.
function shellRequest(req) {
  const url = new URL(req.url), scope = new URL(self.registration.scope);
  if (req.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return false;
  const path = url.pathname.slice(scope.pathname.length);
  if (url.search) return /^\?v=[0-9a-f]{7,40}$/.test(url.search) && /^(?:js\/[\w.-]+\.js|css\/[\w.-]+\.css)$/.test(path);
  return /^(?:index\.html|PulseSignal\.html|manifest\.webmanifest|(?:js|css|vendor|icons)\/[\w.-]+\.(?:js|css|png|svg|woff2))?$/.test(path);
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (!shellRequest(req)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE).catch(() => null);
    try {
      const res = await fetch(req, req.mode === 'navigate' ? { cache: 'no-cache' } : undefined);
      if (cache && res.ok && !res.redirected && res.status === 200) {
        e.waitUntil(cache.put(req, res.clone()).catch(() => {}));
      }
      return res;
    } catch {
      return (cache && (await cache.match(req) || (req.mode === 'navigate' && await cache.match('./')))) || Response.error();
    }
  })());
});

self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (_) { m = { title: 'Garage369', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Garage369', {
    body: m.body || '', tag: m.tag || undefined, renotify: !!m.tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
    data: { url: m.url || './' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    // already open: bring it forward AND tell it what was tapped (its own link part, e.g. #act=… for a trade), else it just sat there
    const app = (u) => u.startsWith(self.registration.scope) && /^(?:index\.html|PulseSignal\.html)?$/.test(new URL(u).pathname.slice(new URL(self.registration.scope).pathname.length));   // not the reading pages (about, stake/ ...): they can't open anything
    const mine = cs.filter((c) => app(c.url)), open = mine.find((c) => c.visibilityState === 'visible') || mine[0];
    if (!open) return self.clients.openWindow(url);
    const hash = url.startsWith(self.registration.scope) ? new URL(url).hash : '';
    if (hash.length > 1) open.postMessage({ psOpen: hash });
    return open.focus();
  }));
});
