/* Paragon Aftercare — offline service worker (relative paths for /paragon-aftercare/) */
var VERSION = 'pt-aftercare-v13';
var SCOPE_PATH = new URL(self.registration.scope).pathname;
var ASSETS = ['./', './index.html', './styles.css', './app.js', './vendor/qrcode.js', './manifest.webmanifest',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './fonts/plus-jakarta-sans-latin-400-normal.woff2', './fonts/plus-jakarta-sans-latin-500-normal.woff2',
  './fonts/plus-jakarta-sans-latin-600-normal.woff2', './fonts/plus-jakarta-sans-latin-700-normal.woff2',
  './fonts/fraunces-latin-500-normal.woff2', './fonts/fraunces-latin-600-normal.woff2', './fonts/fraunces-latin-700-normal.woff2',
  './privacy.html', './support.html', './parlor/index.html'];

function isParlorPath(pathname) {
  return pathname.indexOf('/parlor/') !== -1 || /\/parlor\/?$/.test(pathname);
}

function cacheParlor(cache) {
  return fetch('./parlor/precache.json').then(function (res) { return res.ok ? res.json() : { files: [] }; }).then(function (data) {
    var files = (data && data.files) || [];
    return Promise.all(files.map(function (f) { return cache.add(f).catch(function () {}); }));
  }).catch(function () {});
}

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(ASSETS).then(function () { return cacheParlor(c); });
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('pt-aftercare-') === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/aftercare') !== -1) return; // Never cache Paragon Ink messaging API responses.
  if (url.pathname.indexOf(SCOPE_PATH) !== 0) return;
  if (req.mode === 'navigate') {
    // Network first for pages so updates show up, cache fallback for offline (keeps ?shop= white-label URLs working offline).
    // Standalone pages (privacy policy, support, local Parlor) are cached under their own URL, never as the app shell.
    var page = /\/(privacy|support)\.html$/.exec(url.pathname);
    if (page) {
      var pageKey = './' + page[1] + '.html';
      e.respondWith(fetch(req).then(function (res) {
        if (res && res.ok) { var pc = res.clone(); caches.open(VERSION).then(function (c) { c.put(pageKey, pc); }); }
        return res;
      }).catch(function () { return caches.match(pageKey).then(function (r) { return r || caches.match('./index.html'); }); }));
      return;
    }
    if (isParlorPath(url.pathname)) {
      e.respondWith(fetch(req).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put('./parlor/index.html', copy); }); }
        return res;
      }).catch(function () { return caches.match('./parlor/index.html').then(function (r) { return r || caches.match('./parlor/'); }); }));
      return;
    }
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put('./index.html', copy); }); return res;
    }).catch(function () { return caches.match('./index.html').then(function (r) { return r || caches.match('./'); }); }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    var net = fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});
