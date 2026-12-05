// SafeHer service worker (Team C).
// Pages: network first, cached copy only when offline. Only three public pages are cached,
// fetched without cookies, so a cached copy never shows that someone was logged in.
// /my-cases, /portal, /org, /admin, /api and the sign-in pages never go into the cache.
const CACHE = 'notes-v1';
const PRECACHE = ['/', '/services', '/offline'];
const NEVER = ['/my-cases', '/portal', '/org', '/admin', '/api', '/account', '/login', '/signup', '/mfa', '/t/', '/referral', '/auth'];

const isPrivate = (path) => NEVER.some((p) => path === p || path.startsWith(p.endsWith('/') ? p : p + '/') || path.startsWith(p + '?'));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { credentials: 'omit' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Build files (scripts, styles, fonts) never hold user data: cache them so the offline
  // copies still look right. Everything else that is not a page goes straight to the network.
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }
  if (req.mode !== 'navigate') return;

  if (isPrivate(url.pathname)) {
    // Private pages: network only. Offline → the offline page, never an old copy.
    event.respondWith(fetch(req).catch(() => caches.match('/offline')));
    return;
  }

  // Public pages: always the network; offline → the logged-out copy, or the offline page.
  event.respondWith(
    fetch(req).catch(() => caches.match(url.pathname, { ignoreSearch: true }).then((hit) => hit || caches.match('/offline'))),
  );
});
