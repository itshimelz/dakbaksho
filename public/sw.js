const CACHE_NAME = 'dakbaksho-v5';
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

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/')))
    );
    return;
  }

  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/_next/static/')
  ) {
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
    title: 'Dakbaksho · Mail Arrived',
    body: 'A letter is waiting in your Postbox on dakbaksho.org.',
    url: '/',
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
      ? [{ action: 'open', title: 'Track Mail' }]
      : kind === 'delivered'
        ? [{ action: 'open', title: 'View Route' }]
        : kind === 'contact'
          ? [{ action: 'open', title: 'View Contacts' }]
          : kind === 'test'
            ? [{ action: 'open', title: 'Open Settings' }]
            : [{ action: 'open', title: 'Open Postbox' }];

  event.waitUntil(
    (async () => {
      let count = Number(payload.count) > 0 ? Number(payload.count) : 1;
      let title = payload.title;
      let body = payload.body;

      if (kind !== 'test' && self.registration.getNotifications) {
        try {
          const existing = await self.registration.getNotifications({ tag });
          if (existing.length > 0) {
            const prevCount = existing.reduce((sum, n) => {
              const c = n.data && typeof n.data.count === 'number' ? n.data.count : 1;
              return sum + c;
            }, 0);
            count = prevCount + count;
            if (kind === 'dispatch') {
              title = `Dakbaksho · ${count} Letters In Transit`;
              body = `Latest: ${payload.body}`;
            } else if (kind === 'delivered') {
              title = `Dakbaksho · ${count} Letters Delivered`;
              body = 'Waiting in their Postboxes on dakbaksho.org.';
            } else if (kind === 'arrival') {
              title = `Dakbaksho · ${count} Letters Arrived`;
              body = 'Waiting in your Postbox on dakbaksho.org. Tap to collect.';
            } else if (kind === 'contact') {
              title = `Dakbaksho · ${count} Contact Updates`;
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
