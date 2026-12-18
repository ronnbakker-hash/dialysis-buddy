/*
  One toast at a time, at the bottom of the screen, e.g. "Saved. Undo".
  It lives outside the page area so it survives moving to another screen
  (save on Count entry → toast still showing on the Stock list).
  The region is aria-live so TalkBack reads it out.
*/
import { html, render } from './dom.js';

let timer = null;

function region() {
  return document.getElementById('toast-region');
}

export function hideToast() {
  clearTimeout(timer);
  region().innerHTML = '';
}

/**
 * showToast('Saved', { actionLabel: 'Undo', onAction: fn, seconds: 8 })
 * Long enough to read and reach the button without rushing.
 */
export function showToast(message, { actionLabel, onAction, seconds = 6 } = {}) {
  hideToast();
  region().innerHTML = render(html`
    <div class="toast">
      <span class="toast__msg">${message}</span>
      ${actionLabel ? html`<button type="button" class="toast__btn">${actionLabel}</button>` : ''}
    </div>`);
  const btn = region().querySelector('.toast__btn');
  if (btn) {
    btn.addEventListener('click', () => {
      hideToast();
      onAction?.();
    });
  }
  timer = setTimeout(hideToast, seconds * 1000);
}
