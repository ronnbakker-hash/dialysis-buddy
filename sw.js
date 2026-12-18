/*
  Service worker: caches the app shell so Dialysis Buddy installs to the
  home screen and opens fast.

  How updates work (BUILD-BRIEF: "updates apply on next open, never mid-count"):
  - Each release has its own cache, named by VERSION below.
  - A new version downloads in the background, then WAITS. The running app
    keeps using the old files until every Dialysis Buddy window is closed.
  - Next time the app is opened, the new version takes over.

  >>> When you change any file listed in SHELL, bump VERSION. <<<
*/
const VERSION = 'v1-m3-006';
const CACHE = `dialysis-buddy-${VERSION}`;

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css',
  './css/app.css',
  './fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  './fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  './fonts/atkinson-hyperlegible-latin-ext-400-normal.woff2',
  './fonts/atkinson-hyperlegible-latin-ext-700-normal.woff2',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './js/app.js',
  './js/router.js',
  './js/prefs.js',
  './js/data/api.js',
  './js/data/connection.js',
  './js/data/idb.js',
  './js/data/sheet-backend.js',
  './js/data/demo-backend.js',
  './js/data/demo-data.js',
  './js/logic/format.js',
  './js/logic/stock.js',
  './js/ui/busy.js',
  './js/ui/dom.js',
  './js/ui/feedback.js',
  './js/ui/icons.js',
  './js/ui/parts.js',
  './js/ui/toast.js',
  './js/screens/count-entry.js',
  './js/screens/history.js',
  './js/screens/home.js',
  './js/screens/items.js',
  './js/screens/scan.js',
  './js/screens/send-confirm.js',
  './js/screens/send-done.js',
  './js/screens/settings.js',
  './js/screens/stock-list.js',
  './js/scan/camera-scanner.js',
  './js/scan/qr-worker.js',
  './js/vendor/jsQR.js',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser's HTTP cache so we store fresh copies.
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))))
  );
  // No skipWaiting(): wait for the next open (see the note at the top).
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k.startsWith('dialysis-buddy-') && k !== CACHE).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Only our own files. Calls to Google (Milestone 3) always go to the network.
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req))
  );
});
