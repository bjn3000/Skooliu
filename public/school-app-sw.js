'use strict';
// Cache only public offline screens and assets. Never cache API responses,
// login HTML, grades or write requests. Each school has its own origin/cache.
const CACHE_PREFIX = 'skooliu-school-install-';
const CACHE_NAME = CACHE_PREFIX + 'v5';
const PUBLIC_FILES = ['/class-labels.js', '/platform-branding.js', '/platform-branding.css', '/school-offline', '/school-app.css', '/school-offline.js', '/platform-symbol.png', '/school-workbench', '/school-workbench.js', '/school-workbench-store.js', '/school-workbench.css'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    for (const path of PUBLIC_FILES) {
      const response = await fetch(path, {cache: 'reload', credentials: 'omit', redirect: 'error'});
      if (!response.ok) throw new Error('Offline window unavailable');
      await cache.put(path, response);
    }
  })());
  // Activation changes only public fallbacks; it never reloads open entry screens.
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const {request} = event, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' && ['/', '/login', '/school-offline', '/school-workbench'].includes(url.pathname)) {
    event.respondWith((async () => {
      try { return await fetch(request); }
      catch { return (await caches.open(CACHE_NAME)).match(url.pathname === '/school-workbench' ? '/school-workbench' : '/school-offline'); }
    })());
  } else if (PUBLIC_FILES.includes(url.pathname) && !url.search) {
    event.respondWith((async () => {
      try { return await fetch(request); }
      catch { return (await caches.open(CACHE_NAME)).match(url.pathname); }
    })());
  }
});

self.addEventListener('message', event => { if (event.data?.type === 'OFFLINE_CAPABILITIES') event.ports[0]?.postMessage({workbench: 1}); });
