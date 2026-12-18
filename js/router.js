/*
  Hash router: #/stock, #/count/B-01 and so on.
  Hash URLs work on GitHub Pages with no server setup, and the browser's
  Back button works as expected.

  A screen module exports:
    title                      – text for the browser tab / TalkBack
    render(params) → markup    – may be async (loads data first)
    mount(root, params)        – optional: wire up buttons; may return a
                                 cleanup function run when leaving
*/
import { render as toString, html } from './ui/dom.js';
import { setWantAwake } from './ui/feedback.js';

let routes = [];
let cleanup = null;
let renderId = 0;

export function defineRoutes(list) {
  routes = list;
}

export function navigate(path) {
  if (location.hash === `#${path}`) handle();
  else location.hash = path;
}

function match(path) {
  for (const r of routes) {
    const m = path.match(r.pattern);
    if (m) return { route: r, params: m.slice(1).map(decodeURIComponent) };
  }
  return null;
}

async function handle() {
  const path = location.hash.replace(/^#/, '') || '/';
  const found = match(path) || match('/');
  const { screen, awake } = found.route;
  const myId = ++renderId;
  const app = document.getElementById('app');

  if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
  setWantAwake(!!awake);

  let markup;
  try {
    markup = await screen.render(...found.params);
  } catch (err) {
    console.error(err);
    markup = html`
      <div class="screen">
        <h1 tabindex="-1">${err.kind === 'bad-key' ? 'Connect this phone again'
          : err.kind === 'offline' ? 'Can\'t reach the Sheet' : 'Something went wrong'}</h1>
        <p class="text-2">${err.message || 'Please try again.'}</p>
        <button type="button" class="btn btn--primary" onclick="location.reload()">Try again</button>
        <a class="btn" href="#/settings">Go to Settings</a>
      </div>`;
  }
  // If the user tapped somewhere else while this was loading, drop it.
  if (myId !== renderId) return;

  app.innerHTML = toString(markup);
  document.title = `${screen.title || ''}${screen.title ? ' · ' : ''}Dialysis Buddy`;
  window.scrollTo(0, 0);
  if (screen.mount) cleanup = screen.mount(app, ...found.params) || null;

  // Move focus to the heading so TalkBack announces the new screen.
  const h1 = app.querySelector('h1');
  if (h1) {
    h1.setAttribute('tabindex', '-1');
    h1.focus({ preventScroll: true });
  }
}

export function startRouter() {
  window.addEventListener('hashchange', handle);
  handle();
}

/** Re-render the current screen (e.g. after saving). */
export const refresh = handle;
