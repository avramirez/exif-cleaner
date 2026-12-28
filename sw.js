'use strict';
const APP = 'exif-cleaner-v1';
const SHARED = 'shared-photos';
const FILES = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(APP).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== APP && k !== SHARED).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Keeps shared photos on the device until the page picks them up. Nothing is sent to the server.
async function receiveShare(request) {
  const form = await request.formData();
  await caches.delete(SHARED);
  const cache = await caches.open(SHARED);
  await Promise.all(form.getAll('photos').map((file, i) => cache.put('shared/' + i,
    new Response(file, { headers: { 'content-type': file.type, 'x-name': encodeURIComponent(file.name) } }))));
  return Response.redirect('./', 303);
}

// Network first, so updates appear right away; the cached copy is used when offline.
async function fromNetwork(request) {
  const cache = await caches.open(APP);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;
  if (event.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(receiveShare(event.request));
  } else if (event.request.method === 'GET') {
    event.respondWith(fromNetwork(event.request));
  }
});
