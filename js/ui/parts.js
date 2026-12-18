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
    return html`<p class="help-line"><a href="tel:${settings.helperPhone.replace(/\s+/g, '')}">Need help? Call ${name}</a></p>`;
  }
  return html`<p class="help-line">Need help? Call ${name}</p>`;
}

export function loading(title) {
  return html`<div class="screen"><h1>${title}</h1><p class="muted">Loading…</p></div>`;
}
