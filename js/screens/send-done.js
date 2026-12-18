/*
  Screen 4b: Report sent. Shown after Send report succeeds.
*/
import { html } from '../ui/dom.js';
import { icons } from '../ui/icons.js';
import { shortDate, time } from '../logic/format.js';

export const title = 'Report sent';

export function render() {
  let r = null;
  try { r = JSON.parse(sessionStorage.getItem('db.lastSent')); } catch { /* none */ }
  return html`
    <div class="screen">
      <div class="stack-lg push-down" style="margin-top: 2rem; text-align: center">
        <div class="big-tick">${icons.check({ size: 56, stroke: 3 })}</div>
        <h1 style="font-size: var(--fs-2xl)">Report sent</h1>
        ${r ? html`<p class="text-2">${r.items} items sent to ${r.sentTo} at ${time(r.sentAt)}, ${shortDate(r.sentAt)}.</p>` : ''}
        <p class="text-2">Everything now shows as "not counted" again, ready for next time.</p>
      </div>
      <div class="stack push-down">
        <a class="btn btn--primary" href="#/">Back to home</a>
        <a class="btn" href="#/history">See past reports</a>
      </div>
    </div>`;
}
