/* Service worker: funciona offline e verifica lembretes em segundo plano. */
importScripts('db.js', 'core.js');

var VERSION = 'mochila-v1';
var ASSETS = [
  './', 'index.html', 'styles.css', 'app.js', 'core.js', 'db.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* Responde do cache na hora e atualiza em segundo plano quando houver internet. */
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(function (cache) {
    return cache.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(function () { return null; });
      if (hit) { e.waitUntil(net); return hit; }
      return net.then(function (res) {
        if (res) return res;
        if (req.mode === 'navigate') return cache.match('index.html');
        return Response.error();
      });
    });
  }));
});

function show(msg, tag) {
  return self.registration.showNotification(msg.title, {
    body: msg.body, tag: tag, icon: 'icon-192.png', badge: 'icon-192.png', data: { url: './' }
  });
}

function check() { return runDueReminders(show).catch(function () {}); }

self.addEventListener('periodicsync', function (e) { if (e.tag === 'lembretes') e.waitUntil(check()); });
self.addEventListener('sync', function (e) { if (e.tag === 'lembretes') e.waitUntil(check()); });
self.addEventListener('message', function (e) { if (e.data === 'check') e.waitUntil(check()); });

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) if ('focus' in list[i]) return list[i].focus();
    return self.clients.openWindow('./');
  }));
});
