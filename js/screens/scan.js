/*
  Screen 2: Scan (design: docs/screens/Scan.dc.html).

  Live camera inside the frame. A good label (DB:{SlotID}) beeps, buzzes,
  shows the item, then opens Count entry. Anything else shows a clear
  message and the scanner keeps going.

  The camera work itself is in js/scan/camera-scanner.js; this file only
  deals with what the user sees.
*/
import { html, render as toString, qs } from '../ui/dom.js';
import { icons } from '../ui/icons.js';
import { beep, buzz } from '../ui/feedback.js';
import { navigate } from '../router.js';
import * as api from '../data/api.js';
import { startScanner, CameraProblem } from '../scan/camera-scanner.js';
import { isConnectCode } from '../data/connection.js';

export const title = 'Scan a label';

const LABEL_PREFIX = /^DB:/i;
// After a wrong label, ignore that same label for a while so it doesn't
// beep again and again while the camera is still pointing at it.
const REPEAT_QUIET_MS = 3000;
// A short pause so the "found" message can be seen and heard before Count entry opens.
const OPEN_DELAY_MS = 900;

let state = null;

export async function render() {
  // The scanner must open even if the Sheet can't be reached, so a new
  // connect code can always be scanned.
  try {
    state = await api.getState();
  } catch {
    state = { slots: [], settings: {} };
  }
  return html`
    <div class="screen screen--scanner">
      <header class="topbar">
        <a class="icon-btn" href="#/stock" aria-label="Close scanner">${icons.close()}</a>
        <h1>Scan a label</h1>
      </header>

      <div class="scan-body">
        <p class="scan-hint">Point the camera at the<br>label on the cubby</p>
        <div class="scan-frame">
          <video class="scan-frame__video" id="video" muted playsinline aria-hidden="true"></video>
          <div class="scan-frame__inner" id="frame-text">
            <span>Starting the camera…</span>
          </div>
          <span class="scan-frame__corner scan-frame__corner--tl" aria-hidden="true"></span>
          <span class="scan-frame__corner scan-frame__corner--tr" aria-hidden="true"></span>
          <span class="scan-frame__corner scan-frame__corner--bl" aria-hidden="true"></span>
          <span class="scan-frame__corner scan-frame__corner--br" aria-hidden="true"></span>
        </div>
        <div id="scan-result" class="scan-result" role="status" aria-live="assertive"></div>
      </div>

      <div class="stack">
        <div class="scan-actions">
          <button type="button" class="btn btn--surface" id="torch" aria-pressed="false" hidden style="min-height: var(--btn-main)">
            <span style="color: var(--torch)">${icons.torch()}</span> <span id="torch-label">Torch</span>
          </button>
          <a class="btn btn--surface" href="#/stock" style="min-height: var(--btn-main)">${icons.list()} Choose from list</a>
        </div>
        <div id="test-tools" class="stack" hidden>
          <p class="small center" style="color: #C4CCD2">No camera here. For testing:</p>
          <div class="scan-actions">
            <button type="button" class="btn btn--surface" id="pretend">Test scan</button>
            <button type="button" class="btn btn--surface" id="pretend-bad">Unknown label</button>
          </div>
        </div>
      </div>
    </div>`;
}

/** What to say when the camera can't start. Plain words, with a next step. */
function cameraMessage(kind) {
  switch (kind) {
    case CameraProblem.notAllowed:
      return {
        title: 'The app isn\'t allowed to use the camera.',
        help: 'To allow it: open Chrome, tap ⋮, then Settings, Site settings, Camera. Then tap Try again.',
      };
    case CameraProblem.notSecure:
    case CameraProblem.unsupported:
      return {
        title: 'Scanning doesn\'t work here.',
        help: 'Please open Dialysis Buddy in Chrome. You can still choose the item from the list.',
      };
    default:
      return {
        title: 'The camera didn\'t start.',
        help: 'If another app is using the camera, close it. Then tap Try again.',
      };
  }
}

export function mount(root) {
  const video = qs('#video', root);
  const frameText = qs('#frame-text', root);
  const result = qs('#scan-result', root);
  const torchBtn = qs('#torch', root);
  const show = (markup) => { result.innerHTML = toString(markup); };

  let scanner = null;
  let starting = false;
  let found = false;       // a good label was read; we're about to leave
  let left = false;        // the user left this screen
  let openTimer = null;
  let lastBad = { text: '', at: 0 };

  function setTorchUi(on) {
    torchBtn.setAttribute('aria-pressed', String(on));
    qs('#torch-label', root).textContent = on ? 'Torch on' : 'Torch';
  }

  function stopCamera() {
    scanner?.stop();
    scanner = null;
    setTorchUi(false);
  }

  /** Called with the text inside every QR code the camera reads. */
  /** A "connect" QR code (DBC1|url|key): link this phone to the Sheet. */
  async function handleConnect(text) {
    found = true;
    beep(true); buzz(true);
    stopCamera();
    show(html`<p class="banner banner--info">${icons.circle({ size: 22 })}<span>Connect code found. Checking it with the Sheet…</span></p>`);
    try {
      const { sheetName } = await api.connect(text);
      show(html`<p class="banner banner--ok">${icons.check({ size: 22 })}<span>Connected to ${sheetName || 'your Google Sheet'}.</span></p>`);
      openTimer = setTimeout(() => navigate('/'), 1500);
    } catch (err) {
      beep(false); buzz(false);
      show(html`<p class="banner banner--warn">${icons.warn({ size: 22 })}<span>${err.message || 'That connect code didn\'t work.'}</span></p>`);
      found = false;
      lastBad = { text, at: Date.now() };
      startCamera();
    }
  }

  function handleCode(text) {
    if (found || left) return;
    const now = Date.now();
    if (isConnectCode(text)) {
      if (text === lastBad.text && now - lastBad.at < REPEAT_QUIET_MS * 3) return;
      handleConnect(text);
      return;
    }
    const isRepeat = text === lastBad.text && now - lastBad.at < REPEAT_QUIET_MS;

    if (!LABEL_PREFIX.test(text)) {
      if (isRepeat) return;
      lastBad = { text, at: now };
      beep(false); buzz(false);
      // Show what it did read (shortened): helps whoever is printing labels
      // spot a typo, e.g. a label made without the "DB:" at the start.
      const said = text.length > 40 ? `${text.slice(0, 40)}…` : text;
      show(html`<div class="banner banner--warn banner--stack">
        <p class="banner__head">${icons.warn({ size: 22 })}<span>That's not a Dialysis Buddy label. Try the label on the cubby.</span></p>
        <p class="small">It reads: “${said}”</p>
      </div>`);
      return;
    }
    const slotId = text.replace(LABEL_PREFIX, '').trim().toUpperCase();
    const slot = state.slots.find((s) => s.slotId === slotId && s.active);
    if (!slot) {
      if (isRepeat) return;
      lastBad = { text, at: now };
      beep(false); buzz(false);
      show(html`<p class="banner banner--warn">${icons.warn({ size: 22 })}<span>Label ${slotId} isn't set up yet. Ask ${state.settings.helperName || 'your helper'} to add it.</span></p>`);
      return;
    }

    found = true;
    beep(true); buzz(true);
    stopCamera();
    frameText.hidden = false;
    frameText.innerHTML = toString(html`<span class="scan-frame__found">${slot.slotId} · ${slot.item.name}</span>`);
    show(html`<p class="banner banner--ok">${icons.check({ size: 22 })}<span>Found it: ${slot.item.name}</span></p>`);
    openTimer = setTimeout(() => navigate(`/count/${slot.slotId}`), OPEN_DELAY_MS);
  }

  async function startCamera() {
    if (scanner || starting || found || left) return;
    starting = true;
    frameText.hidden = false;
    frameText.innerHTML = toString(html`<span>Starting the camera…</span>`);
    try {
      const s = await startScanner(video, handleCode);
      // The user may have left (or the app was hidden) while the camera was starting.
      if (left || found || document.visibilityState === 'hidden') { s.stop(); return; }
      scanner = s;
      frameText.hidden = true;
      torchBtn.hidden = !s.torchSupported;
      qs('#test-tools', root).hidden = true;
      result.innerHTML = '';
    } catch (err) {
      const msg = cameraMessage(err.kind);
      frameText.innerHTML = toString(html`${icons.scan({ size: 56, stroke: 1.6 })}<span>No camera picture</span>`);
      show(html`
        <div class="banner banner--warn banner--stack">
          <p class="banner__head">${icons.warn({ size: 22 })}<strong>${msg.title}</strong></p>
          <p>${msg.help}</p>
          ${err.kind === CameraProblem.notSecure || err.kind === CameraProblem.unsupported ? ''
            : html`<button type="button" class="btn btn--surface" id="retry">Try again</button>`}
        </div>`);
      qs('#retry', root)?.addEventListener('click', startCamera);
      // Testing helpers only appear with the demo data and no working camera.
      qs('#test-tools', root).hidden = !api.isDemo();
      if (err.cause) console.warn('Camera problem:', err.kind, err.cause);
    } finally {
      starting = false;
    }
  }

  torchBtn.addEventListener('click', async () => {
    const on = torchBtn.getAttribute('aria-pressed') !== 'true';
    if (await scanner?.setTorch(on)) setTorchUi(on);
  });

  // Testing helpers (demo only): pretend the camera read a label.
  qs('#pretend', root).addEventListener('click', () => {
    const active = state.slots.filter((s) => s.active && s.item.active);
    const next = active.find((s) => !s.fresh) || active[0];
    handleCode(`DB:${next.slotId}`);
  });
  qs('#pretend-bad', root).addEventListener('click', () => {
    lastBad = { text: '', at: 0 };
    handleCode('https://example.com/product/123');
  });

  // Stop the camera when the app goes into the background; restart on return.
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') stopCamera();
    else startCamera();
  };
  document.addEventListener('visibilitychange', onVisibility);

  startCamera();

  return () => {
    left = true;
    clearTimeout(openTimer);
    document.removeEventListener('visibilitychange', onVisibility);
    stopCamera();
  };
}
