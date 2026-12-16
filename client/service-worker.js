// The build replaces these defaults with a hash and the complete asset list.
const version = 'voidmark-static-dev';
const files = ['/', '/classic', '/styles.css', '/app.js', '/manifest.webmanifest', '/icon.svg'];
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(version)
      .then((cache) => cache.addAll(files))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('voidmark-static-') && k !== version).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const u = new URL(event.request.url);
  if (u.origin !== location.origin || event.request.method !== 'GET') return;
  const path = u.pathname === '/index.html' ? '/' : u.pathname;
  if (!files.includes(path)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(version);
      if (path === '/' || path === '/classic') {
        try {
          return await fetch(event.request);
        } catch {}
      }
      return (await cache.match(path)) || fetch(event.request);
    })(),
  );
});
