/*
  Screen 3: Count entry (design: docs/screens/CountEntry.dc.html).
  Big −/+ steppers for full boxes and loose; tap the number to type it.
  Live total and weeks left. Saved straight away, with Undo in a toast.
*/
import { html, render as toString, qs } from '../ui/dom.js';
import { topbar } from '../ui/parts.js';
import { icons } from '../ui/icons.js';
import { showToast } from '../ui/toast.js';
import { shortDate, splitText, weeksText } from '../logic/format.js';
import { weeksLeft } from '../logic/stock.js';
import { navigate, refresh } from '../router.js';
import * as api from '../data/api.js';

export const title = 'Count';

let ctx = null; // the slot being counted and the other numbers we need

export async function render(slotId) {
  const state = await api.getState();
  const slot = state.slots.find((s) => s.slotId === slotId);
  if (!slot) {
    return html`
      <div class="screen">
        ${topbar('Label not found', '#/stock', 'Back to stock list')}
        <p class="text-2">There is no cubby label ${slotId} set up. Ask ${state.settings.helperName || 'your helper'} to add it.</p>
      </div>`;
  }
  const item = slot.item;
  const per = item.unitsPerBox || 1;
  const single = per <= 1;
  // Stock in this item's OTHER places, so weeks left covers all of it.
  const otherTotal = state.slots
    .filter((s) => s.itemId === item.itemId && s.slotId !== slotId && s.active && s.current)
    .reduce((n, s) => n + s.current.total, 0);
  const last = slot.current;
  ctx = {
    slot, item, per, single, otherTotal,
    threshold: Number(state.settings.lowWeeksThreshold) || 2,
    multiPlace: slot.itemStats.slotIds.length > 1,
  };

  // Start from the last count: often only one number changes.
  const startBoxes = last ? last.boxes : 0;
  const startLoose = last ? last.loose : 0;

  const lastText = last
    ? html`Last count: ${single || !last.boxes ? "" : html`${splitText(last.boxes, last.loose, per)} = `}<b>${last.total}</b> · ${shortDate(last.countedAt)}`
    : 'Not counted before';

  return html`
    <div class="screen screen--flush screen--count">
      <header class="topbar">
        <a class="icon-btn" href="#/stock" aria-label="Back to stock list">${icons.back()}</a>
        <span class="topbar__sub">${slot.location.name} · ${slot.slotId}${single ? '' : ` · ${per} per box`}</span>
      </header>

      <h1 style="font-size: var(--fs-2xl)">${item.name}</h1>
      <p class="info-box">${lastText}</p>

      <form id="count-form" class="stack-lg" novalidate>
        ${stepper('boxes', single ? 'How many?' : 'Full boxes', startBoxes, single ? 'one less' : 'one less box', single ? 'one more' : 'one more box')}
        ${single ? '' : stepper('loose', 'Loose (not in a full box)', startLoose, 'one less loose', 'one more loose')}
        <p class="hint">Tap the number to type it instead</p>
        <p id="loose-warning" class="banner banner--warn" hidden></p>

        <div class="total-line" aria-live="polite">
          <span class="total-line__label">Total</span>
          <span class="total-line__num" id="total">0</span>
        </div>
        <p id="weeks" class="text-2"></p>

        <div class="stack bottom-bar">
          <button type="submit" class="btn btn--primary" data-next="scan">Save and scan next</button>
          <button type="submit" class="btn" data-next="list">Save and back to list</button>
        </div>
      </form>
    </div>`;
}


function stepper(name, label, value, lessLabel, moreLabel) {
  return html`
    <div class="stack">
      <label class="field-label" for="${name}">${label}</label>
      <div class="stepper">
        <button type="button" class="stepper__btn" data-step="${name}" data-delta="-1" aria-label="${lessLabel}">−</button>
        <input class="stepper__input" id="${name}" name="${name}" type="number" inputmode="numeric"
          pattern="[0-9]*" min="0" max="9999" step="1" value="${value}" autocomplete="off">
        <button type="button" class="stepper__btn" data-step="${name}" data-delta="1" aria-label="${moreLabel}">+</button>
      </div>
    </div>`;
}

function readNumber(input) {
  const n = Math.floor(Number(input?.value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 9999) : 0;
}

function update(root) {
  const boxes = readNumber(qs('#boxes', root));
  const loose = ctx.single ? 0 : readNumber(qs('#loose', root));
  const total = boxes * ctx.per + loose;
  qs('#total', root).textContent = total;

  const wl = weeksLeft(total + ctx.otherTotal, ctx.item);
  const weeksEl = qs('#weeks', root);
  if (wl === null) {
    weeksEl.textContent = '';
  } else {
    const low = wl < ctx.threshold;
    const where = ctx.multiPlace ? ' (all places)' : '';
    weeksEl.className = low ? 'warn' : 'text-2';
    // "none left" already says it; other wordings ("about 3 weeks") need "left" added.
    // Kept to one short line so the screen fits without scrolling.
    const words = weeksText(wl);
    const howLong = wl <= 0 ? `None in stock${where}` : `${words.charAt(0).toUpperCase()}${words.slice(1)} left${where}`;
    weeksEl.innerHTML = toString(html`${low ? html`<span aria-hidden="true">▲ </span>Low · ` : ''}${howLong}`);
  }

  // A gentle nudge, not a block: maybe a full box was counted as loose.
  const warn = qs('#loose-warning', root);
  const tooMany = !ctx.single && loose >= ctx.per;
  warn.hidden = !tooMany;
  if (tooMany) warn.textContent = `That's a full box or more (${ctx.per} per box). Fine if right, or add it to Full boxes.`;
  return { boxes, loose, total };
}

function newClientId() {
  return crypto.randomUUID ? crypto.randomUUID() : `c${Date.now()}${Math.random().toString(16).slice(2)}`;
}

export function mount(root) {
  if (!ctx || !qs('#count-form', root)) return null;
  update(root);
  const form = qs('#count-form', root);

  const onClick = (e) => {
    const btn = e.target.closest('[data-step]');
    if (!btn) return;
    const input = qs(`#${btn.dataset.step}`, root);
    input.value = Math.max(0, readNumber(input) + Number(btn.dataset.delta));
    update(root);
  };
  // Select the whole number on tap, so typing replaces it.
  const onFocus = (e) => { if (e.target.matches('.stepper__input')) e.target.select(); };
  const onInput = () => update(root);

  let saving = false;
  const onSubmit = async (e) => {
    e.preventDefault();
    if (saving) return; // ignore a double tap
    saving = true;
    const next = e.submitter?.dataset.next || 'list';
    const { boxes, loose, total } = update(root);
    const { slot, item } = ctx;
    try {
      const saved = await api.saveCount({
        slotId: slot.slotId, boxes, loose, clientId: newClientId(), countedAt: new Date().toISOString(),
      });
      showToast(`Saved ${item.name}: ${total}`, {
        actionLabel: 'Undo',
        seconds: 8,
        onAction: async () => {
          await api.undoCount({ countId: saved.countId });
          showToast(`Undone. ${item.name} is back to its last count.`);
          if (location.hash === '#/stock') refresh();
        },
      });
      navigate(next === 'scan' ? '/scan' : '/stock');
    } catch (err) {
      saving = false;
      showToast(err.message || 'Could not save. Please try again.');
    }
  };

  root.addEventListener('click', onClick);
  root.addEventListener('focusin', onFocus);
  form.addEventListener('input', onInput);
  form.addEventListener('submit', onSubmit);
  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('focusin', onFocus);
  };
}
