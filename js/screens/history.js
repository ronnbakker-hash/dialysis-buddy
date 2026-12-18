/*
  Screen 5: History. Past reports (tap to view / send again) and
  recent counts, newest first.
*/
import { html, qs } from '../ui/dom.js';
import { icons } from '../ui/icons.js';
import { topbar } from '../ui/parts.js';
import { shortDate, time, splitText } from '../logic/format.js';
import { showToast } from '../ui/toast.js';
import { withBusy } from '../ui/busy.js';
import * as api from '../data/api.js';

export const title = 'History';

export async function render() {
  const { sends, counts } = await api.getHistory({ limit: 30 });
  return html`
    <div class="screen">
      ${topbar('History', '#/settings', 'Back to settings')}

      <section class="stack">
        <h2>Past reports</h2>
        ${sends.length ? html`
          <ul class="rows">
            ${sends.map((s) => html`
              <li><a class="row" href="#/history/${s.sendId}">
                <span class="row__main">
                  <span class="row__name">${shortDate(s.sentAt)} at ${time(s.sentAt)}</span>
                  <span class="row__status">${s.itemsFresh} counted fresh · ${s.itemsCarried} carried forward</span>
                  ${s.note ? html`<span class="row__status">Note: ${s.note}</span>` : ''}
                </span>
                ${icons.chevron()}
              </a></li>`)}
          </ul>` : html`<p class="empty">No reports sent yet.</p>`}
      </section>

      <section class="stack">
        <h2>Recent counts</h2>
        <ul class="rows">
          ${counts.map((c) => html`
            <li class="row ${c.undone ? 'inactive' : ''}">
              <span class="slot-code">${c.slotId}</span>
              <span class="row__main">
                <span class="row__name">${c.item ? c.item.name : c.itemId}</span>
                <span class="row__status">${shortDate(c.countedAt)} at ${time(c.countedAt)}${c.undone ? ' · Undone' : ''}</span>
              </span>
              <span class="row__total">
                <span class="row__num">${c.undone ? html`<s>${c.total}</s>` : c.total}</span>
                <span class="row__split">${splitText(c.boxes, c.loose, c.item?.unitsPerBox || 1)}</span>
              </span>
            </li>`)}
        </ul>
      </section>
    </div>`;
}

/* ---- One past report ---- */

export const detail = {
  title: 'Past report',
  async render(sendId) {
    const { sends, items } = await api.getHistory({ limit: 1 });
    const send = sends.find((s) => s.sendId === sendId);
    if (!send) {
      return html`<div class="screen">${topbar('Report not found', '#/history', 'Back to history')}</div>`;
    }
    const itemById = new Map(items.map((i) => [i.itemId, i]));
    return html`
      <div class="screen">
        ${topbar(`Report ${shortDate(send.sentAt)}`, '#/history', 'Back to history')}
        <p class="text-2">Sent ${shortDate(send.sentAt)} at ${time(send.sentAt)} to ${send.sentTo}.
          ${send.itemsFresh} counted fresh, ${send.itemsCarried} carried forward.</p>
        ${send.note ? html`<p class="info-box">Note: ${send.note}</p>` : ''}
        <div class="table-wrap">
          <table class="lines">
            <caption class="sr-only">Items in this report</caption>
            <thead><tr><th scope="col">Item</th><th scope="col" class="num">Stock</th><th scope="col">Counted</th></tr></thead>
            <tbody>
              ${send.lines.map((l) => {
                const it = itemById.get(l.itemId);
                return html`<tr>
                  <td>${it ? it.name : l.itemId}</td>
                  <td class="num">${l.lastCounted ? l.total : '–'}</td>
                  <td>${l.lastCounted ? shortDate(l.lastCounted) : 'Not counted'}${l.fresh === false ? ' *' : ''}</td>
                </tr>`;
              })}
            </tbody>
          </table>
        </div>
        ${send.lines.some((l) => l.fresh === false) ? html`<p class="hint">* Not counted again before this report: it showed the last count.</p>` : ''}
        <button type="button" class="btn btn--primary" id="resend">${icons.send({ size: 22 })} Send this report again</button>
      </div>`;
  },
  mount(root, sendId) {
    const btn = qs('#resend', root);
    btn?.addEventListener('click', async () => {
      if (btn.dataset.busy) return;
      if (!confirm('Send a copy of this report again? It goes to the address in Settings, marked as a copy.')) return;
      await withBusy(btn, 'Sending…', async () => {
        try {
          const r = await api.resendReport({ sendId });
          showToast(`Sent again to ${r.sentTo}.`);
        } catch (err) {
          showToast(err.message || 'It did not send. Please try again.');
        }
      });
    });
  },
};
