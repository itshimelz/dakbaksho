const CACHE_NAME = 'dakbaksho-v6';
const STATIC_ASSETS = [
  '/',
  '/about',
  '/privacy',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-maskable.svg',
  '/icons/notification-badge.png',
  '/icons/notification-icon.png',
  '/icon.png',
  '/assets/images/brass-posthorn-crest.webp',
  '/assets/images/pillar-postbox.webp',
  '/assets/images/mahogany-desk-surface.webp',
];

const NO_CACHE_NAV_PREFIXES = [
  '/login',
  '/signup',
  '/admin',
  '/profile',
  '/letterbox',
  '/transit',
  '/keepsakes',
  '/contacts',
  '/collection',
  '/settings',
];

function isPrivateNavigationPath(pathname) {
  return NO_CACHE_NAV_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_AUTH_CACHE') {
    event.waitUntil(
      caches.open(CACHE_NAME).then(async (cache) => {
        const keys = await cache.keys();
        await Promise.all(
          keys
            .filter((req) => {
              const u = new URL(req.url);
              return isPrivateNavigationPath(u.pathname) || u.pathname === '/';
            })
            .map((req) => cache.delete(req))
        );
      })
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    if (isPrivateNavigationPath(url.pathname)) {
      event.respondWith(
        fetch(request).catch(() => caches.match('/'))
      );
      return;
    }

    event.respondWith(
      fetch(request)
        .then((response) => {
          const cc = (response.headers.get('cache-control') || '').toLowerCase();
          if (response.ok && !cc.includes('no-store') && !cc.includes('private')) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/')))
    );
    return;
  }

  const isImmutableAsset =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/fonts/');

  if (isImmutableAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        });
      })
    );
  }
});
