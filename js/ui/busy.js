/*
  Buttons that wait for Google (Save, Connect, Send …).

  Google can take a couple of seconds to answer. Without a sign that
  something is happening, people tap again and again, and each tap would
  save again. withBusy() fixes both:
  - the button is disabled and says what it's doing ("Saving…") with a
    spinner, straight away;
  - further taps are ignored until the work is done;
  - afterwards the button goes back to how it was, even if it failed.
*/
import { html, render as toString } from './dom.js';

/**
 * @param {HTMLButtonElement} button
 * @param {string} busyText  e.g. "Saving…"
 * @param {() => Promise<any>} work
 * @returns the result of work(), or undefined if the button was already busy
 */
export async function withBusy(button, busyText, work) {
  if (!button || button.dataset.busy === '1') return undefined;
  const before = button.innerHTML;
  button.dataset.busy = '1';
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.innerHTML = toString(html`<span class="spinner" aria-hidden="true"></span><span>${busyText}</span>`);
  try {
    return await work();
  } finally {
    // The screen may have moved on; only restore a button that's still shown.
    if (button.isConnected) {
      button.innerHTML = before;
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
    delete button.dataset.busy;
  }
}
