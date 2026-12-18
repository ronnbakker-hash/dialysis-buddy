/*
  Screen 2: Scan (design: docs/screens/Scan.dc.html).

  MILESTONE 1 = MOCK SCANNER. No camera yet: "Test scan" picks the
  next slot not counted since the last report, so the flow can be tried.
  Milestone 2 replaces the frame with the live camera (BarcodeDetector,
  JS fallback, torch) and feeds real codes into handleCode() below.
*/
import { html, render as toString, qs } from '../ui/dom.js';
import { icons } from '../ui/icons.js';
import { beep, buzz } from '../ui/feedback.js';
import { navigate } from '../router.js';
import * as api from '../data/api.js';

export const title = 'Scan a label';

let state = null;
let timer = null;

export async function render() {
  state = await api.getState();
  return html`
    <div class="screen screen--scanner">
      <header class="topbar">
        <a class="icon-btn" href="#/stock" aria-label="Close scanner">${icons.close()}</a>
        <h1>Scan a label</h1>
      </header>

      <div class="scan-body">
        <p class="scan-hint">Point the camera at the<br>label on the cubby</p>
        <div class="scan-frame" aria-hidden="true">
          <span class="scan-frame__corner scan-frame__corner--tl"></span>
          <span class="scan-frame__corner scan-frame__corner--tr"></span>
          <span class="scan-frame__corner scan-frame__corner--bl"></span>
          <span class="scan-frame__corner scan-frame__corner--br"></span>
          <div class="scan-frame__inner" id="frame-text">
            ${icons.scan({ size: 56, stroke: 1.6 })}
            <span>Camera comes in the next version</span>
          </div>
        </div>
        <div id="scan-result" role="status" aria-live="assertive"></div>
      </div>

      <div class="stack">
        <div class="scan-actions">
          <button type="button" class="btn btn--surface" id="torch" aria-pressed="false" style="min-height: var(--btn-main)">
            <span style="color: var(--torch)">${icons.torch()}</span> Torch
          </button>
          <button type="button" class="btn btn--primary" id="pretend">Test scan</button>
        </div>
        <button type="button" class="link-btn" id="pretend-bad">Try an unknown label</button>
      </div>
    </div>`;
}

/** Called with the text inside a QR code. Real scanning will call this too. */
function handleCode(root, text) {
  const result = qs('#scan-result', root);
  const show = (markup) => { result.innerHTML = toString(markup); };

  if (!text.startsWith('DB:')) {
    beep(false); buzz(false);
    show(html`<p class="banner banner--warn">${icons.warn({ size: 22 })}<span>That's not a Dialysis Buddy label. Try the label on the cubby.</span></p>`);
    return;
  }
  const slotId = text.slice(3).trim().toUpperCase();
  const slot = state.slots.find((s) => s.slotId === slotId && s.active);
  if (!slot) {
    beep(false); buzz(false);
    show(html`<p class="banner banner--warn">${icons.warn({ size: 22 })}<span>Label ${slotId} isn't set up yet. Ask ${state.settings.helperName || 'your helper'} to add it.</span></p>`);
    return;
  }
  beep(true); buzz(true);
  qs('#frame-text', root).innerHTML = toString(html`<span class="scan-frame__found">${slot.slotId} · ${slot.item.name}</span>`);
  show(html`<p class="banner banner--ok">${icons.check({ size: 22 })}<span>Found it: ${slot.item.name}</span></p>`);
  // A short pause so the "found" message can be seen and heard.
  timer = setTimeout(() => navigate(`/count/${slot.slotId}`), 900);
}

export function mount(root) {
  const torch = qs('#torch', root);
  torch.addEventListener('click', () => {
    const on = torch.getAttribute('aria-pressed') !== 'true';
    torch.setAttribute('aria-pressed', String(on));
  });
  qs('#pretend', root).addEventListener('click', () => {
    const active = state.slots.filter((s) => s.active && s.item.active);
    const next = active.find((s) => !s.fresh) || active[0];
    handleCode(root, `DB:${next.slotId}`);
  });
  qs('#pretend-bad', root).addEventListener('click', () => handleCode(root, 'https://example.com/product/123'));
  return () => clearTimeout(timer);
}
