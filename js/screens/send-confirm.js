/*
  Screen 4: Send confirmation (design: docs/screens/SendConfirm.dc.html).
  Summary with icons, show/hide the uncounted list, optional note,
  who it goes to, then Send report / Not yet.
*/
import { html, render as toString, qs } from '../ui/dom.js';
import { icons } from '../ui/icons.js';
import { topbar } from '../ui/parts.js';
import { shortDate } from '../logic/format.js';
import { navigate } from '../router.js';
import * as api from '../data/api.js';

export const title = 'Send stock report';

let preview = null;
// One ID per visit to this screen: if a slow answer makes her tap
// "Try sending again", the Sheet knows it's the same report.
let clientId = '';
const newClientId = () => (crypto.randomUUID ? crypto.randomUUID() : `s${Date.now()}${Math.random().toString(16).slice(2)}`);

export async function render() {
  preview = await api.previewSend();
  clientId = newClientId();
  const p = preview;
  const s = p.settings;
  const to = String(s.recipientEmail || '').trim();
  const lowLine = p.low.length
    ? html`<b class="warn">${p.low.length} low</b>`
    : html`<b>None low</b>`;
  const zeroLine = p.zero.length ? html`<b>${p.zero.length} at zero</b>` : 'none at zero';

  return html`
    <div class="screen">
      ${topbar('Send stock report?', '#/stock', 'Back to stock list')}

      <section class="card" aria-label="Summary" style="gap: 0.75rem">
        <p class="status-line"><span class="ok">${icons.check({ size: 22 })}</span>
          <span><b>${p.freshItems} of ${p.activeItems}</b> counted since last report</span></p>
        ${p.carried ? html`
          <p class="status-line"><span class="text-2">${icons.circle({ size: 22 })}</span>
            <span><b>${p.carried}</b> carried forward${p.oldestCarried ? ` (oldest ${shortDate(p.oldestCarried)})` : ''}</span></p>` : ''}
        <p class="status-line"><span class="${p.low.length ? 'warn' : 'ok'}">${p.low.length ? icons.warn({ size: 22 }) : icons.check({ size: 22 })}</span>
          <span>${lowLine}, ${zeroLine}</span></p>
      </section>

      ${p.carried ? html`
        <button type="button" class="btn btn--surface" id="toggle-list" aria-expanded="false" aria-controls="uncounted">Show uncounted items</button>
        <ul class="plain-list" id="uncounted" hidden>
          ${p.uncountedSlots.map((sl) => html`<li>${sl.item.name} · ${sl.location.name} · ${sl.current ? shortDate(sl.current.countedAt) : 'never counted'}</li>`)}
        </ul>` : ''}

      <form id="send-form" class="stack-lg" novalidate>
        <div class="field">
          <label for="note" class="field-label">Note (optional)</label>
          <input id="note" name="note" class="input" maxlength="300" placeholder="e.g. Count before January delivery" autocomplete="off">
        </div>

        ${to ? html`
          <div class="info-box">
            <p>Sends to <b>${s.recipientName || to}</b></p>
            ${s.recipientName ? html`<p class="small">${to}</p>` : ''}
            ${s.ccEmail ? html`<p class="small">Copy to ${s.ccEmail}</p>` : ''}
            <p class="small">From the Sheet owner's Gmail, with a CSV attached.</p>
          </div>` : html`
          <p class="banner banner--warn">${icons.warn({ size: 22 })}
            <span>There's no email address to send to yet. <a href="#/settings">Add it in Settings</a>.</span></p>`}
        <div id="send-error" role="alert"></div>

        <div class="stack push-down">
          <button type="submit" class="btn btn--primary" id="send-btn" ${to ? '' : 'disabled'}>${icons.send({ size: 22 })} Send report</button>
          <a class="btn" href="#/stock">Not yet, keep counting</a>
        </div>
      </form>
    </div>`;
}

export function mount(root) {
  const toggle = qs('#toggle-list', root);
  toggle?.addEventListener('click', () => {
    const list = qs('#uncounted', root);
    const open = list.hidden;
    list.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Hide uncounted items' : 'Show uncounted items';
  });

  let sending = false;
  qs('#send-form', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return; // one tap sends once
    sending = true;
    const btn = qs('#send-btn', root);
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.innerHTML = toString(html`<span class="spinner" aria-hidden="true"></span><span>Sending…</span>`);
    try {
      const result = await api.sendReport({ note: qs('#note', root).value.trim(), clientId });
      sessionStorage.setItem('db.lastSent', JSON.stringify(result));
      navigate('/sent');
    } catch (err) {
      sending = false;
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      btn.innerHTML = toString(html`${icons.send({ size: 22 })} Try sending again`);
      qs('#send-error', root).innerHTML = toString(html`
        <p class="banner banner--danger">${icons.warn({ size: 22 })}
          <span>The report didn't send. ${err.message || ''} Your counts are safe.</span></p>`);
    }
  });
}

