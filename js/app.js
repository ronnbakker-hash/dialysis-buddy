/*
  Dialysis Buddy: app start-up.
  Applies display settings, lists the screens, starts the router and
  registers the service worker (so the app installs and opens fast).
*/
import { applyPrefs } from './prefs.js';
import { defineRoutes, startRouter } from './router.js';
import * as home from './screens/home.js';
import * as stockList from './screens/stock-list.js';
import * as scan from './screens/scan.js';
import * as countEntry from './screens/count-entry.js';
import * as sendConfirm from './screens/send-confirm.js';
import * as sendDone from './screens/send-done.js';
import * as history from './screens/history.js';
import * as items from './screens/items.js';
import * as settings from './screens/settings.js';

applyPrefs();

// awake: keep the screen on while on this screen (scanning and counting).
defineRoutes([
  { pattern: /^\/$/, screen: home },
  { pattern: /^\/stock$/, screen: stockList },
  { pattern: /^\/scan$/, screen: scan, awake: true },
  { pattern: /^\/count\/([^/]+)$/, screen: countEntry, awake: true },
  { pattern: /^\/send$/, screen: sendConfirm },
  { pattern: /^\/sent$/, screen: sendDone },
  { pattern: /^\/history$/, screen: history },
  { pattern: /^\/history\/([^/]+)$/, screen: history.detail },
  { pattern: /^\/items$/, screen: items },
  { pattern: /^\/items\/([^/]+)$/, screen: items.edit },
  { pattern: /^\/settings$/, screen: settings },
]);

startRouter();

// The service worker caches the app so it installs and opens quickly.
// A new version waits until the app is fully closed and reopened, so an
// update never changes things in the middle of a count (see sw.js).
// On localhost (development) it is skipped, so edits show on a plain reload;
// add ?sw=1 to the address to test it locally anyway.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
const wantSw = !isLocal || new URLSearchParams(location.search).has('sw');
if ('serviceWorker' in navigator) {
  if (wantSw) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker not registered', err));
    });
  } else {
    navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
  }
}
