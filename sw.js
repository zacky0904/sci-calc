// Service worker: makes the app installable and usable offline.
// Bump VERSION whenever the cached files change so clients pick up the update.
const VERSION = 'v8';
const CACHE = `calc-${VERSION}`;
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './img/ttr-logo.svg',
  './js/main.js',
  './js/calc.js',
  './js/editor.js',
  './js/parser.js',
  './js/engine.js',
  './js/exact.js',
  './js/format.js',
  './js/tables.js',
  './js/lcd.js',
  './js/panel.js',
  './numbat/fx991.nbt',
  './vendor/numbat/numbat_wasm.js',
  './vendor/numbat/numbat_wasm_bg.wasm',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon.svg'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('calc-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Pages: network first so updates show up, cached copy when offline.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Same-origin assets: cache first, refresh in the background.
  if (url.origin === location.origin) {
    e.respondWith(
      caches.match(req).then(hit => {
        const net = fetch(req).then(res => {
          if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
  }
});
