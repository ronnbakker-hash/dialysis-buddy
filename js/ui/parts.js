/*
  Small building blocks shared by several screens.
*/
import { html } from './dom.js';
import { icons } from './icons.js';
import { shortDate, weeksText } from '../logic/format.js';

/** Top bar with a big back button and the screen title. */
export function topbar(title, backHref, backLabel, extra = '') {
  return html`
    <header class="topbar">
      <a class="icon-btn" href="${backHref}" aria-label="${backLabel}">${icons.back()}</a>
      <h1>${title}</h1>
      ${extra}
    </header>`;
}

/**
 * Status of one slot in the stock list: always an icon AND words,
 * never colour alone (accessibility rule).
 */
export function slotStatus(slot) {
  const item = slot.itemStats;
  if (item.low) {
    return { cls: 'warn', icon: '▲', text: `Low · ${weeksText(item.weeksLeft)}` };
  }
  if (slot.fresh) {
    return { cls: 'ok', icon: '✓', text: `Counted ${shortDate(slot.current.countedAt)}` };
  }
  if (slot.current) {
    return { cls: '', icon: '○', text: `Not counted · ${shortDate(slot.current.countedAt)}` };
  }
  return { cls: '', icon: '○', text: 'Never counted' };
}

export function statusText(s) {
  return html`<span aria-hidden="true">${s.icon}</span> ${s.text}`;
}

export function helpLine(settings) {
  const name = settings.helperName || 'your helper';
  if (settings.helperPhone) {
    return html`<p class="help-line"><a href="tel:${String(settings.helperPhone).replace(/\s+/g, '')}">Need help? Call ${name}</a></p>`;
  }
  return html`<p class="help-line">Need help? Call ${name}</p>`;
}

/**
 * Shown when counts are on the phone but not yet in the Sheet.
 * Reassuring first: they are safe and will save by themselves.
 */
export function syncNotice(sync) {
  if (!sync) return '';
  if (sync.problems.length) {
    return html`<div class="banner banner--warn banner--stack" role="status">
      <p class="banner__head">${icons.warn({ size: 22 })}<strong>${sync.problems.length === 1 ? '1 count' : `${sync.problems.length} counts`} couldn't go into the Sheet.</strong></p>
      <p>${sync.problems[0]} The count is kept on this phone and will be tried again.</p>
    </div>`;
  }
  if (sync.pending) {
    const what = sync.pending === 1 ? '1 count is' : `${sync.pending} counts are`;
    return html`<p class="banner banner--info small" role="status">${icons.circle({ size: 20 })}<span>${what} saved on this phone and waiting for the Wi-Fi. ${sync.pending === 1 ? 'It' : 'They'} will go into the Sheet by ${sync.pending === 1 ? 'itself' : 'themselves'}.</span></p>`;
  }
  if (sync.offline) {
    return html`<p class="banner banner--info small" role="status">${icons.circle({ size: 20 })}<span>Can't reach the Sheet right now. Showing the last figures saved on this phone.</span></p>`;
  }
  return '';
}

export function loading(title) {
  return html`<div class="screen"><h1>${title}</h1><p class="muted">Loading…</p></div>`;
}
