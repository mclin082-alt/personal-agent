// Imported into the generated service worker (vite.config.ts, workbox.importScripts).
// Reminders by Web Push (ADR 0035): show the notification; a tap opens the task it names (B20).
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || '事务助理';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icon.svg',
      ...(data.tag ? { tag: data.tag } : {}),
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || '/';
  // Same origin only: a payload can never send the app to another site.
  const url = new URL(raw, self.location.origin);
  const target = url.origin === self.location.origin ? url.href : self.location.origin;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const client = list.find((c) => 'focus' in c);
      if (client) {
        // iOS ignores navigate() for a home-screen app (B20), so the app opens the task itself.
        client.postMessage({ type: 'open', url: target });
        return client.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
