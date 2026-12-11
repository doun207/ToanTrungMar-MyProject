self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Toàn Trung CRM · Thông báo mới',
    body: 'Bạn có thông báo hoặc hồ sơ Lead mới cần kiểm tra.',
    url: '/sales?briefing=1',
    tag: 'toantrung-crm-push',
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: parsed.title || payload.title,
          body: parsed.body || payload.body,
          url: parsed.url || payload.url,
          tag: parsed.tag || payload.tag,
        };
      }
    }
  } catch {
    if (event.data) {
      try {
        payload.body = event.data.text() || payload.body;
      } catch {
        // keep default body
      }
    }
  }

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: '/brand/logo-toan-trung.png',
        badge: '/brand/logo-toan-trung.png',
        tag: payload.tag,
        renotify: true,
        requireInteraction: true,
        data: { url: payload.url },
      }),
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          for (const client of clientList) {
            client.postMessage({ type: 'TT_PUSH_RECEIVED', payload });
          }
        })
        .catch(() => null),
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification && event.notification.data && event.notification.data.url) || '/sales?briefing=1';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
