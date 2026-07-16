// offline-toolkit service worker (ADR-0002).
//
// Caches BUILD ASSETS ONLY — never user files. User data (the File
// objects the user drops into the workbenches) never touches this
// cache; it stays in-memory or in OPFS (ADR-0007).
//
// Strategy: runtime cache-first for same-origin GET requests. On
// fetch, serve from cache; on miss, fetch from network, cache the
// response, and return it. On activate, evict stale cache entries
// from previous versions.
//
// This SW is intentionally simple — no precache manifest (which would
// require a build step to inject hashed filenames). The first visit
// populates the cache as the browser loads assets; subsequent visits
// (and offline loads) serve from cache.
//
// CSP: `worker-src 'self'` (ADR-0003) allows this SW to register.

const CACHE_NAME = 'offline-toolkit-v1';
// Never cache these patterns: they're user-data blobs or dynamic.
const NEVER_CACHE = [/^blob:/, /^data:/];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(() => {
      // Skip waiting so the new SW activates immediately on install.
      return self.skipWaiting();
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
      ),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Only cache same-origin GET requests.
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (NEVER_CACHE.some((re) => re.test(url.protocol))) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        // Only cache successful, basic-type responses.
        if (!res || res.status !== 200 || res.type !== 'basic') return res;
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        return res;
      }).catch(() => cached ?? new Response('Offline', { status: 503 }));
    }),
  );
});