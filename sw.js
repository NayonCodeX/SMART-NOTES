/* Smart Notes service worker: cache-first for offline use */
var CACHE = 'smart-notes-v2';
var FILES = ['index.html', 'styles.css', 'app.js', 'manifest.json', 'icon.svg'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(FILES); }).catch(function () {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    })
  );
  self.clients.claim();
});

function isNavigationRequest(request) {
  if (request.mode === 'navigate') return true;
  var accept = '';
  if (request.headers && typeof request.headers.get === 'function') {
    accept = request.headers.get('Accept') || '';
  }
  return accept.indexOf('text/html') !== -1;
}

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      return cached || fetch(event.request).then(function (res) {
        /* Only cache same-origin responses (never cross-origin). */
        var sameOrigin = false;
        try { sameOrigin = new URL(event.request.url).origin === self.location.origin; } catch (e) { sameOrigin = false; }
        if (sameOrigin && res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        /* Offline fallback: index.html only for navigations, so a failed
         * CSS/JS/image request never returns an HTML document. */
        if (isNavigationRequest(event.request)) return caches.match('index.html');
        return Promise.reject(new Error('offline'));
      });
    })
  );
});
