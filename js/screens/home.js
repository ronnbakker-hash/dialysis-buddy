/*
  Screen 0: Home (design: docs/screens/Main.dc.html).
  Status card, big Stocktake tile, "Coming soon" tiles, help line.
*/
import { html } from '../ui/dom.js';
import { icons } from '../ui/icons.js';
import { helpLine, syncNotice } from '../ui/parts.js';
import { shortDate, plural } from '../logic/format.js';
import * as api from '../data/api.js';

export const title = 'Home';

export async function render() {
  const state = await api.getState();
  const { summary, lastSend, settings } = state;
  const threshold = settings.lowWeeksThreshold;

  return html`
    <div class="screen">
      <header class="topbar">
        <div class="brand">
          <div class="brand__logo">${icons.logo()}</div>
          <h1>Dialysis Buddy</h1>
        </div>
        <a class="icon-btn" href="#/settings" aria-label="Settings">${icons.settings()}</a>
      </header>

      ${api.isDemo() ? html`<p class="banner banner--info small">Demo mode: made-up items and counts.</p>` : ''}
      ${syncNotice(state.sync)}

      <section class="card" aria-label="Stock status">
        <p class="muted small">${lastSend ? `Last report sent ${shortDate(lastSend.sentAt)}` : 'No report sent yet'}</p>
        ${summary.low.length ? html`
          <p class="status-line"><span class="warn">${icons.warn({ size: 22 })}</span>
            <span><b class="warn">${plural(summary.low.length, 'item')} low</b> · under ${plural(threshold, 'week')} left</span></p>` : html`
          <p class="status-line"><span class="ok">${icons.check({ size: 22 })}</span>
            <span>Nothing low</span></p>`}
        <p class="status-line"><span class="ok">${icons.check({ size: 22 })}</span>
          <span>${summary.freshItems} of ${summary.activeItems} counted since last report</span></p>
      </section>

      <a class="tile-main" href="#/stock">
        <span class="tile-main__icon">${icons.box({ size: 34 })}</span>
        <span>
          <span class="tile-main__title">Stocktake</span>
          <span class="tile-main__sub">Count and send stock</span>
        </span>
      </a>

      <div class="tile-grid">
        <button type="button" class="tile-soon" disabled aria-disabled="true">
          ${icons.session({ size: 30 })}
          <span class="tile-soon__title">Dialysis session</span>
          <span class="pill">Coming soon</span>
        </button>
        <button type="button" class="tile-soon" disabled aria-disabled="true">
          ${icons.calendar({ size: 30 })}
          <span class="tile-soon__title">Cleaning schedule</span>
          <span class="pill">Coming soon</span>
        </button>
      </div>

      <div class="push-down">${helpLine(settings)}</div>
    </div>`;
}
