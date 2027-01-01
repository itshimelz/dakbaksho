const CACHE_NAME = 'dakbaksho-v15';
const STATIC_ASSETS = [
  '/',
  '/about',
  '/privacy',
  '/manifest.webmanifest',
  '/icons/icon-192.png?v=2',
  '/icons/icon-512.png?v=2',
  '/icons/icon-maskable-192.png?v=2',
  '/icons/icon-maskable-512.png?v=2',
  '/icons/apple-touch-icon.png?v=2',
  '/icons/icon.svg',
  '/icons/icon-maskable.svg',
  '/icons/notification-badge.png',
  '/icons/notification-icon.png',
  '/icon.png',
  '/assets/images/brass-posthorn-crest.webp',
  '/assets/images/pillar-postbox.webp?v=2',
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
      // Let the browser handle protected navigations and redirects natively
      // so SW never intercepts redirects or falls back to cached '/'.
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

  const isHashedChunk = url.pathname.startsWith('/_next/static/');
  if (isHashedChunk) {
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
    return;
  }

  const isMutableAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/fonts/');

  if (isMutableAsset) {
    // Stale-while-revalidate: serve instantly, refresh in background on every deploy.
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'New letter in your Postbox',
    body: 'A sealed letter has arrived and is waiting to be collected.',
    url: '/letterbox',
    tag: 'dakbaksho-arrival',
    kind: 'arrival',
    count: 1,
    timestamp: Date.now(),
  };
  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const tag = payload.tag || `dakbaksho-${payload.kind || 'arrival'}`;
  const kind =
    payload.kind ||
    (tag.includes('delivered')
      ? 'delivered'
      : tag.includes('dispatch')
        ? 'dispatch'
        : tag.includes('contact')
          ? 'contact'
          : tag.includes('test')
            ? 'test'
            : 'arrival');
  const actions =
    kind === 'dispatch'
      ? [{ action: 'open', title: 'Track Letter' }]
      : kind === 'delivered'
        ? [{ action: 'open', title: 'View Atlas' }]
        : kind === 'contact'
          ? [{ action: 'open', title: 'View Contacts' }]
          : kind === 'announcement'
            ? [{ action: 'open', title: 'Open Dakbaksho' }]
            : kind === 'test'
              ? [{ action: 'open', title: 'Open Settings' }]
              : [{ action: 'open', title: 'Open Postbox' }];

  event.waitUntil(
    (async () => {
      let count = Number(payload.count) > 0 ? Number(payload.count) : 1;
      let title = payload.title;
      let body = payload.body;

      if (kind !== 'test' && kind !== 'announcement' && self.registration.getNotifications) {
        try {
          const existing = await self.registration.getNotifications({ tag });
          if (existing.length > 0) {
            const prevCount = existing.reduce((sum, n) => {
              const c = n.data && typeof n.data.count === 'number' ? n.data.count : 1;
              return sum + c;
            }, 0);
            count = prevCount + count;
            if (kind === 'dispatch') {
              title = `${count} letters on their way to you`;
              body = `Latest: ${payload.body}`;
            } else if (kind === 'delivered') {
              title = `${count} of your letters were delivered`;
              body = "They have reached their recipients' Postboxes.";
            } else if (kind === 'arrival') {
              title = `${count} letters arrived in your Postbox`;
              body = `${count} sealed letters are waiting to be collected.`;
            } else if (kind === 'contact') {
              title = `${count} new contact updates`;
              body = `Latest: ${payload.body}`;
            }
          }
        } catch {}
      }

      await self.registration.showNotification(title, {
        body,
        icon: '/icons/notification-icon.png',
        badge: '/icons/notification-badge.png',
        tag,
        renotify: true,
        timestamp: payload.timestamp || Date.now(),
        vibrate: [120, 60, 120],
        actions,
        data: { url: payload.url || '/', count, kind },
      });

      try {
        const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of windowClients) {
          client.postMessage({
            type: 'POSTAL_PUSH_RECEIVED',
            payload: { ...payload, title, body, count, kind },
          });
        }
      } catch {}
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl).catch(() => client);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
