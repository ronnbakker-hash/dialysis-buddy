/*
  Screen 1: Stock list (design: docs/screens/StockList.dc.html).
  Location tabs (opens on the last one used), "not counted only" filter,
  one row per cubby slot in shelf order. Send top right, Scan at the bottom.
*/
import { html, render as toString, qs } from '../ui/dom.js';
import { icons } from '../ui/icons.js';
import { slotStatus, statusText, syncNotice } from '../ui/parts.js';
import { shortDate, splitText } from '../logic/format.js';
import { getPrefs, setPref } from '../prefs.js';
import * as api from '../data/api.js';

export const title = 'Stock';

let state = null;
let notCountedOnly = false; // kept while the app is open, reset on restart

export async function render() {
  state = await api.getState();
  const { summary, lastSend } = state;
  return html`
    <div class="screen screen--flush">
      <div class="list-head">
        <header class="topbar">
          <a class="icon-btn" href="#/" aria-label="Back to home">${icons.back()}</a>
          <h1>Stock</h1>
          <a class="btn btn--send" href="#/send">${icons.send({ size: 20 })} Send</a>
        </header>
        <p class="muted small">${summary.freshItems} of ${summary.activeItems} counted since last report${lastSend ? ` (${shortDate(lastSend.sentAt)})` : ''}</p>
        ${syncNotice(state.sync)}
        <div id="list-controls"></div>
      </div>
      <div id="list-body" role="tabpanel" aria-labelledby="tab-current"></div>
      <div class="bottom-bar push-down">
        <a class="btn btn--primary btn--block" href="#/scan">${icons.scan({ size: 28 })} Scan a label</a>
      </div>
    </div>`;
}

function currentTab() {
  const tab = getPrefs().lastLocation;
  return state.locations.some((l) => l.locationId === tab) ? tab : 'all';
}

function visibleSlots(tab) {
  return state.slots.filter((s) => s.active && s.item.active && (tab === 'all' || s.locationId === tab));
}

function controls() {
  const tab = currentTab();
  const tabs = [{ id: 'all', name: 'All' }, ...state.locations.map((l) => ({ id: l.locationId, name: l.name }))];
  const todo = visibleSlots(tab).filter((s) => !s.fresh).length;
  return html`
    <div class="stack">
      <div class="tabs" role="tablist" aria-label="Location">
        ${tabs.map((t) => html`
          <button type="button" role="tab" class="tab" data-tab="${t.id}"
            ${t.id === tab ? html`id="tab-current" aria-selected="true"` : html`aria-selected="false" tabindex="-1"`}>${t.name}</button>`)}
      </div>
      <button type="button" class="chip" data-toggle-todo aria-pressed="${notCountedOnly}">
        Show not counted only (${todo})
      </button>
    </div>`;
}

function row(slot) {
  const s = slotStatus(slot);
  const c = slot.current;
  const total = c ? c.total : 0;
  return html`
    <li>
      <a class="row" href="#/count/${slot.slotId}">
        <span class="slot-code"><span class="sr-only">Label </span>${slot.slotId}</span>
        <span class="row__main">
          <span class="row__name">${slot.item.name}</span>
          <span class="row__status ${s.cls}">${statusText(s)}</span>
        </span>
        <span class="row__total">
          <span class="row__num">${c ? total : '–'}<span class="sr-only">${c ? ' in stock' : ' no count yet'}</span></span>
          ${c ? html`<span class="row__split">${splitText(c.boxes, c.loose, slot.item.unitsPerBox)}</span>` : ''}
        </span>
      </a>
    </li>`;
}

function body() {
  const tab = currentTab();
  let slots = visibleSlots(tab);
  if (notCountedOnly) slots = slots.filter((s) => !s.fresh);
  if (!slots.length) {
    return html`<p class="empty">${notCountedOnly ? '✓ Everything here has been counted since the last report.' : 'No items here yet.'}</p>`;
  }
  const groups = state.locations
    .map((loc) => ({ loc, slots: slots.filter((s) => s.locationId === loc.locationId) }))
    .filter((g) => g.slots.length);
  return groups.map((g) => html`
    <section class="stack" aria-label="${g.loc.name}" style="padding-bottom: 0.5rem">
      ${tab === 'all' ? html`<h2 class="section-title">${g.loc.name}</h2>` : ''}
      <ul class="rows">${g.slots.map(row)}</ul>
    </section>`);
}

function paint(root) {
  qs('#list-controls', root).innerHTML = toString(controls());
  qs('#list-body', root).innerHTML = toString(body());
}

export function mount(root) {
  paint(root);
  const onClick = (e) => {
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      setPref('lastLocation', tabBtn.dataset.tab);
      paint(root);
      qs('#tab-current', root)?.focus();
      return;
    }
    if (e.target.closest('[data-toggle-todo]')) {
      notCountedOnly = !notCountedOnly;
      paint(root);
      qs('[data-toggle-todo]', root)?.focus();
    }
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
