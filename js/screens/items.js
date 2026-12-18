/*
  Screen 6: Items and locations (mostly for Ron).
  - List of cubby slots per location, in shelf order, with Up/Down buttons
    (buttons rather than drag: easier to hit and works with TalkBack).
  - Tap an item to edit it, add new items and labels, switch them off.
*/
import { html, render as toString, qs } from '../ui/dom.js';
import { icons } from '../ui/icons.js';
import { topbar } from '../ui/parts.js';
import { showToast } from '../ui/toast.js';
import { withBusy } from '../ui/busy.js';
import { navigate } from '../router.js';
import { PERIOD_WEEKS } from '../logic/stock.js';
import * as api from '../data/api.js';

export const title = 'Items and locations';

let state = null;
let tab = null;

export async function render() {
  state = await api.getState();
  if (!tab || !state.locations.some((l) => l.locationId === tab)) tab = state.locations[0]?.locationId;
  return html`
    <div class="screen">
      ${topbar('Items and places', '#/settings', 'Back to settings')}
      <p class="text-2 small">The order here is the order of the shelves, and of the stock list. Use the arrows to move a cubby.</p>
      <div id="items-body"></div>
      <a class="btn btn--primary" href="#/items/new">${icons.plus()} Add an item</a>
    </div>`;
}

function body() {
  const slots = state.slots.filter((s) => s.locationId === tab);
  return html`
    <div class="stack-lg">
      <div class="tabs" role="tablist" aria-label="Location">
        ${state.locations.map((l) => html`
          <button type="button" role="tab" class="tab" data-tab="${l.locationId}"
            aria-selected="${l.locationId === tab}" ${l.locationId === tab ? html`id="tab-current"` : html`tabindex="-1"`}>${l.name}</button>`)}
      </div>
      <ol class="rows" role="tabpanel" aria-labelledby="tab-current">
        ${slots.map((s, i) => html`
          <li class="order-row ${s.active && s.item.active ? '' : 'inactive'}">
            <span class="slot-code">${s.slotId}</span>
            <a class="order-row__main" href="#/items/${s.itemId}">
              <span class="order-row__name">${s.item.name}</span>
              <span class="muted small">${s.active && s.item.active ? `${s.item.unitsPerBox} per box` : 'Not in use'}</span>
            </a>
            <span class="order-row__moves">
              <button type="button" class="icon-btn" data-move="-1" data-slot="${s.slotId}" aria-label="Move ${s.item.name} up" ${i === 0 ? 'disabled' : ''}>${icons.up()}</button>
              <button type="button" class="icon-btn" data-move="1" data-slot="${s.slotId}" aria-label="Move ${s.item.name} down" ${i === slots.length - 1 ? 'disabled' : ''}>${icons.down()}</button>
            </span>
          </li>`)}
      </ol>
    </div>`;
}

export function mount(root) {
  const paint = () => { qs('#items-body', root).innerHTML = toString(body()); };
  paint();
  const onClick = async (e) => {
    const t = e.target.closest('[data-tab]');
    if (t) { tab = t.dataset.tab; paint(); qs('#tab-current', root)?.focus(); return; }
    const m = e.target.closest('[data-move]');
    if (!m || m.disabled) return;
    const ids = state.slots.filter((s) => s.locationId === tab).map((s) => s.slotId);
    const from = ids.indexOf(m.dataset.slot);
    const to = from + Number(m.dataset.move);
    [ids[from], ids[to]] = [ids[to], ids[from]];
    try {
      await withBusy(m, '', async () => {
        await api.reorderSlots({ slotIds: ids });
        state = await api.getState();
      });
    } catch (err) {
      showToast(err.message || 'Could not move it. Please try again.');
      return;
    }
    paint();
    // Keep focus on the same button so repeated taps keep moving it.
    const again = qs(`[data-slot="${m.dataset.slot}"][data-move="${m.dataset.move}"]`, root);
    (again && !again.disabled ? again : qs(`[data-slot="${m.dataset.slot}"]:not([disabled])`, root))?.focus();
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}

/* ---- Edit or add one item ---- */

export const edit = {
  title: 'Edit item',
  async render(itemId) {
    state = await api.getState();
    const isNew = itemId === 'new';
    const item = isNew
      ? { name: '', materialNo: '', section: 'Main', unitsPerBox: 1, scriptQty: '', scriptPeriod: 'Monthly', active: true, notes: '' }
      : state.items.find((i) => i.itemId === itemId);
    if (!item) return html`<div class="screen">${topbar('Item not found', '#/items', 'Back to items')}</div>`;
    const slots = isNew ? [] : state.slots.filter((s) => s.itemId === itemId);
    const opt = (v, cur) => html`<option value="${v}" ${v === cur ? 'selected' : ''}>${v}</option>`;

    return html`
      <div class="screen">
        ${topbar(isNew ? 'Add an item' : 'Edit item', '#/items', 'Back to items')}
        <form id="item-form" class="stack-lg" novalidate>
          <div class="field">
            <label class="field-label" for="name">Name</label>
            <input class="input" id="name" name="name" required value="${item.name}" autocomplete="off">
          </div>
          <div class="field">
            <label class="field-label" for="materialNo">Material number</label>
            <input class="input" id="materialNo" name="materialNo" value="${item.materialNo}" autocomplete="off">
          </div>
          <div class="field">
            <label class="field-label" for="section">Section on the form</label>
            <select class="select" id="section" name="section">${['Main', 'ZDO Process'].map((v) => opt(v, item.section))}</select>
          </div>
          <div class="field">
            <label class="field-label" for="unitsPerBox">Units per box</label>
            <input class="input" id="unitsPerBox" name="unitsPerBox" type="number" inputmode="numeric" min="1" value="${item.unitsPerBox}">
            <span class="hint">Use 1 for things that come one at a time.</span>
          </div>
          <div class="field">
            <label class="field-label" for="scriptQty">Script amount</label>
            <input class="input" id="scriptQty" name="scriptQty" type="number" inputmode="numeric" min="0" value="${item.scriptQty ?? ''}">
          </div>
          <div class="field">
            <label class="field-label" for="scriptPeriod">How often</label>
            <select class="select" id="scriptPeriod" name="scriptPeriod">${Object.keys(PERIOD_WEEKS).map((v) => opt(v, item.scriptPeriod))}</select>
          </div>
          <div class="field">
            <label class="field-label" for="notes">Notes</label>
            <textarea class="textarea" id="notes" name="notes">${item.notes}</textarea>
          </div>
          <label class="switch-row"><span class="field-label">In use</span>
            <input type="checkbox" name="active" ${item.active ? 'checked' : ''}></label>

          ${isNew ? '' : html`
            <fieldset>
              <legend>Cubby labels for this item</legend>
              ${slots.length ? slots.map((s) => html`
                <label class="switch-row"><span>${s.slotId} · ${s.location.name}</span>
                  <input type="checkbox" data-slot-active="${s.slotId}" ${s.active ? 'checked' : ''} aria-label="${s.slotId} in use"></label>`)
              : html`<p class="muted">No labels yet.</p>`}
              <div class="stack">
                ${state.locations.map((l) => html`
                  <button type="button" class="btn btn--small" data-add-slot="${l.locationId}">${icons.plus()} Add a label in the ${l.name}</button>`)}
              </div>
            </fieldset>`}

          <div id="form-error" role="alert"></div>
          <button type="submit" class="btn btn--primary" id="save-item">Save item</button>
        </form>
      </div>`;
  },
  mount(root, itemId) {
    const form = qs('#item-form', root);
    if (!form) return;
    form.addEventListener('click', async (e) => {
      const add = e.target.closest('[data-add-slot]');
      if (!add) return;
      await withBusy(add, 'Adding…', async () => {
        try {
          const slot = await api.saveSlot({ itemId, locationId: add.dataset.addSlot });
          showToast(`Added label ${slot.slotId}. Print it as DB:${slot.slotId}.`, { seconds: 10 });
          navigate(`/items/${itemId}`);
        } catch (err) {
          showToast(err.message || 'Could not add the label. Please try again.');
        }
      });
    });
    form.addEventListener('change', async (e) => {
      const box = e.target.closest('[data-slot-active]');
      if (!box) return;
      try {
        await api.saveSlot({ slotId: box.dataset.slotActive, active: box.checked });
      } catch (err) {
        box.checked = !box.checked; // put it back: it wasn't saved
        showToast(err.message || 'Could not save that. Please try again.');
      }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const name = String(f.get('name')).trim();
      if (!name) {
        qs('#form-error', root).innerHTML = toString(html`<p class="banner banner--warn">Please give the item a name.</p>`);
        qs('#name', root).focus();
        return;
      }
      const item = {
        name,
        materialNo: String(f.get('materialNo')).trim(),
        section: f.get('section'),
        unitsPerBox: Math.max(1, Number(f.get('unitsPerBox')) || 1),
        scriptQty: f.get('scriptQty') === '' ? null : Number(f.get('scriptQty')),
        scriptPeriod: f.get('scriptPeriod'),
        notes: String(f.get('notes')).trim(),
        active: f.get('active') === 'on',
      };
      if (itemId !== 'new') item.itemId = itemId;
      await withBusy(qs('#save-item', root), 'Saving…', async () => {
        try {
          const saved = await api.saveItem(item);
          showToast(`Saved ${saved.name || name}.`);
          navigate(itemId === 'new' ? `/items/${saved.itemId}` : '/items');
        } catch (err) {
          showToast(err.message || 'Could not save. Please try again.');
        }
      });
    });
  },
};
