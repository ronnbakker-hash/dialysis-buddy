/*
  Sheet backend: talks to the household's Apps Script web app
  (apps-script/Code.gs). Same functions and return shapes as the demo
  backend, so screens don't know which one they're using.

  How counts are kept safe (BUILD-BRIEF: "a Wi-Fi drop mid-count loses nothing"):
  1. Save puts the count in the IndexedDB queue on the phone and shows it
     as saved straight away.
  2. The queue is sent to the Sheet in the background, oldest first.
     A count leaves the queue only when the Sheet confirms it.
  3. If the Wi-Fi drops, the queue simply waits and tries again: every
     30 seconds, when the phone is back online, and when the app is opened.
  4. Each count carries a clientId; the Sheet ignores a second copy, so a
     retry after a half-finished send never saves the count twice.

  Speed: Apps Script takes a second or two to answer. To keep scanning
  quick, the Sheet's tables are kept in memory for a couple of minutes and
  this phone's own counts are added to them locally.
*/
import { computeState } from '../logic/stock.js';
import { getConnection } from './connection.js';
import * as idb from './idb.js';

const TIMEOUT_MS = 15000;
const FRESH_MS = 2 * 60 * 1000;   // re-read the Sheet after 2 minutes
const RETRY_MS = 30 * 1000;       // try the queue again every 30 seconds

/** Problems the screens can show in plain words. */
export class SheetError extends Error {
  constructor(message, kind) {
    super(message);
    this.kind = kind; // 'offline' | 'bad-key' | 'server'
  }
}

const OFFLINE_MSG = 'Can\'t reach the Google Sheet. Check the Wi-Fi, then try again.';

/** One request to the Apps Script web app. */
export async function call(action, fields = {}, conn = getConnection(), { timeoutMs = TIMEOUT_MS } = {}) {
  if (!conn) throw new SheetError('This phone isn\'t connected to a Sheet yet.', 'bad-key');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(conn.url, {
      method: 'POST',
      // text/plain avoids a CORS "preflight" request, which Apps Script can't answer.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...fields, action, key: conn.key }),
      redirect: 'follow',
      signal: ctrl.signal,
    });
  } catch {
    throw new SheetError(OFFLINE_MSG, 'offline');
  } finally {
    clearTimeout(timer);
  }
  let data;
  try {
    data = await res.json();
  } catch {
    // Usually a Google sign-in or error page: the deployment isn't set to "Anyone".
    throw new SheetError('The Sheet didn\'t answer properly. Ask your helper to check the script is deployed for "Anyone".', 'server');
  }
  if (!data.ok) throw new SheetError(data.message || 'The Sheet couldn\'t do that.', data.code === 'bad-key' ? 'bad-key' : 'server');
  return data;
}

/**
 * Settings come from a Sheet, which turns anything that looks like a number
 * into one (a phone number 021 555 becomes 21555). Treat them all as text,
 * except the low-stock threshold, which really is a number.
 */
function cleanSettings(settings = {}) {
  const out = {};
  for (const [k, v] of Object.entries(settings)) {
    out[k] = k === 'lowWeeksThreshold' ? Number(v) || 2 : (v === null || v === undefined ? '' : String(v));
  }
  return out;
}

// ---------------------------------------------------------------------
// The Sheet's tables, kept in memory and in IndexedDB
// ---------------------------------------------------------------------

let raw = null;          // { items, locations, slots, counts, sends, settings }
let rawAt = 0;           // when it was read from the Sheet
let offline = false;     // last attempt to reach the Sheet failed

async function loadRaw({ force = false } = {}) {
  if (!force && raw && Date.now() - rawAt < FRESH_MS) return raw;
  try {
    const data = await call('getState');
    raw = {
      items: data.items, locations: data.locations, slots: data.slots,
      counts: data.counts, sends: data.sends, settings: cleanSettings(data.settings),
    };
    rawAt = Date.now();
    offline = false;
    idb.cacheSet('state', raw).catch(() => {});
  } catch (err) {
    if (err.kind !== 'offline') throw err;
    offline = true;
    // No Wi-Fi: carry on with what we had, or the copy saved on the phone.
    if (!raw) raw = await idb.cacheGet('state').catch(() => null);
    if (!raw) throw err;
  }
  return raw;
}

/** Forget the in-memory copy so the next screen reads the Sheet again. */
export function invalidate() {
  rawAt = 0;
}

/** Sheet tables + this phone's counts that the Sheet hasn't confirmed yet. */
function withPending(base, queue) {
  const counts = base.counts.map((c) => ({ ...c }));
  const known = new Set(counts.map((c) => c.clientId).filter(Boolean));
  for (const op of queue) {
    if (op.type === 'save' && !known.has(op.clientId)) {
      counts.push(op.count);
      known.add(op.clientId);
    } else if (op.type === 'undo') {
      counts.forEach((c) => { if (c.clientId === op.clientId || c.countId === op.clientId) c.undone = true; });
    }
  }
  return { ...base, counts };
}

// ---------------------------------------------------------------------
// The queue of counts and undos waiting for the Sheet
// ---------------------------------------------------------------------

let seq = 0;
let flushing = null;     // the running flush, so only one runs at a time
let inFlight = null;     // opId being sent right now
let retryTimer = null;

function newOp(type, fields) {
  return { opId: `${type}:${fields.clientId}`, type, queuedAt: new Date().toISOString(), seq: ++seq, ...fields };
}

/** Send everything in the queue, oldest first. Safe to call any time. */
export function flush() {
  if (!flushing) {
    flushing = doFlush().finally(() => { flushing = null; scheduleRetry(); });
  }
  return flushing;
}

async function doFlush() {
  if (!getConnection()) return;
  const ops = await idb.queueAll();
  for (const op of ops) {
    inFlight = op.opId;
    try {
      if (op.type === 'save') {
        const { count } = await call('saveCount', {
          slotId: op.count.slotId, boxes: op.count.boxes, loose: op.count.loose,
          clientId: op.clientId, countedAt: op.count.countedAt,
        });
        // Keep showing it once it leaves the queue.
        if (raw && !raw.counts.some((c) => c.clientId === op.clientId)) raw.counts.push(count);
      } else {
        await call('undoCount', { clientId: op.clientId });
        raw?.counts.forEach((c) => { if (c.clientId === op.clientId) c.undone = true; });
      }
      // Update the phone's saved copy BEFORE leaving the queue, so the count
      // is always in one or the other, even if the app is closed right now.
      if (raw) await idb.cacheSet('state', raw).catch(() => {});
      await idb.queueDelete(op.opId);
      offline = false;
    } catch (err) {
      if (err.kind === 'offline' || err.kind === 'bad-key') {
        offline = err.kind === 'offline';
        return; // wait and try again later, in the same order
      }
      // The Sheet said no (e.g. that label isn't in the Slots tab yet).
      // Keep it, note why, and carry on with the rest. It's tried again next time.
      await idb.queuePut({ ...op, problem: err.message });
    } finally {
      inFlight = null;
    }
  }
}

async function scheduleRetry() {
  clearTimeout(retryTimer);
  const left = (await idb.queueAll().catch(() => [])).length;
  if (left) retryTimer = setTimeout(flush, RETRY_MS);
}

let started = false;
/** Start background syncing (called once when the Sheet backend is in use). */
export function startSync() {
  if (started) return;
  started = true;
  window.addEventListener('online', () => flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { invalidate(); flush(); }
  });
  flush();
}

/** For the home and stock screens: how many counts are still on the phone only. */
export async function syncStatus() {
  const ops = await idb.queueAll().catch(() => []);
  return {
    pending: ops.filter((o) => o.type === 'save').length,
    problems: ops.filter((o) => o.problem).map((o) => o.problem),
    offline,
  };
}

// ---------------------------------------------------------------------
// The actions (same as demo-backend.js)
// ---------------------------------------------------------------------

export async function getState() {
  // Give waiting counts a moment to reach the Sheet first, but never hold
  // the screen up for long: they are shown from the queue either way.
  await Promise.race([flush().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
  const base = await loadRaw();
  const queue = await idb.queueAll().catch(() => []);
  const state = computeState(withPending(base, queue));
  state.sync = await syncStatus();
  return state;
}

export async function saveCount({ slotId, boxes, loose, clientId, countedAt }) {
  const base = raw || (await loadRaw());
  const slot = base.slots.find((s) => s.slotId === slotId);
  if (!slot) throw new Error('That label is not set up yet.');
  const item = base.items.find((i) => i.itemId === slot.itemId);
  const per = Number(item?.unitsPerBox) || 1;
  const count = {
    countId: clientId, // the Sheet gives it its own CountID; we use clientId on the phone
    clientId, slotId, itemId: slot.itemId, boxes, loose,
    total: boxes * per + loose,
    countedAt: countedAt || new Date().toISOString(),
    undone: false,
  };
  await idb.queuePut(newOp('save', { clientId, count }));
  flush(); // in the background: don't make her wait for Google
  return count;
}

export async function undoCount({ countId }) {
  const clientId = countId;
  const queued = (await idb.queueAll()).find((o) => o.type === 'save' && o.clientId === clientId);
  if (queued && inFlight !== queued.opId) {
    // Not sent yet: just take it out of the queue.
    await idb.queueDelete(queued.opId);
  } else {
    await idb.queuePut(newOp('undo', { clientId }));
    raw?.counts.forEach((c) => { if (c.clientId === clientId) c.undone = true; });
    if (raw) idb.cacheSet('state', raw).catch(() => {});
    flush();
  }
  return { ok: true };
}

export async function previewSend() {
  const state = await getState();
  return { ...state.summary, settings: state.settings, lastSend: state.lastSend };
}

// Gmail can take a while; give sending more time than other requests.
const SEND_TIMEOUT_MS = 60000;

/**
 * Email the report. The figures are worked out here, from a fresh read of
 * the Sheet, exactly as the send screen showed them; the Sheet builds and
 * sends the email. clientId comes from the send screen, so tapping
 * "Try sending again" after a slow answer never sends two emails.
 */
export async function sendReport({ note = '', clientId } = {}) {
  // Every count must be in the Sheet first, or the report would be out of date.
  await flush().catch(() => {});
  const { pending } = await syncStatus();
  if (pending) {
    throw new SheetError('Some counts are still on this phone, waiting to reach the Sheet. Check the Wi-Fi, then try again.', 'offline');
  }
  const base = await loadRaw({ force: true });
  if (offline) throw new SheetError(OFFLINE_MSG, 'offline');

  const state = computeState(base);
  // An item kept in two places but counted in only one has no "last
  // counted" date on screen. The report still shows its figure, dated by
  // the count it has (and starred, as it isn't fresh).
  const oldestOf = (itemId) => state.slots
    .filter((sl) => sl.active && sl.itemId === itemId && sl.current)
    .map((sl) => sl.current.countedAt).sort()[0] || null;
  const lines = state.items
    .filter((i) => i.active && i.slotIds.length)
    .sort((a, b) => a.formOrder - b.formOrder)
    .map((i) => ({
      itemId: i.itemId, boxes: i.boxes, loose: i.loose, total: i.total, fresh: i.fresh,
      lastCounted: i.lastCounted || oldestOf(i.itemId),
    }));

  const r = await call('sendReport', { clientId, note, lines }, undefined, { timeoutMs: SEND_TIMEOUT_MS });
  // The new report is now "last send": everything shows as not counted again.
  if (raw && !raw.sends.some((x) => x.sendId === r.send.sendId)) {
    raw.sends = [r.send, ...raw.sends];
    idb.cacheSet('state', raw).catch(() => {});
  }
  return { sendId: r.send.sendId, sentAt: r.send.sentAt, sentTo: r.send.sentTo, items: lines.length };
}

export async function resendReport({ sendId }) {
  const r = await call('resendReport', { sendId }, undefined, { timeoutMs: SEND_TIMEOUT_MS });
  return { ok: true, sentTo: r.sentTo };
}

export async function getHistory({ limit = 30 } = {}) {
  await flush().catch(() => {});
  return call('getHistory', { limit });
}

export async function saveItem(item) {
  const r = await call('saveItem', { item });
  invalidate();
  return r.item;
}

export async function saveSlot(slot) {
  const r = await call('saveSlot', { slot });
  invalidate();
  return r.slot;
}

export async function reorderSlots({ slotIds }) {
  await call('reorderSlots', { slotIds });
  invalidate();
  return { ok: true };
}

export async function saveSettings(settings) {
  const r = await call('saveSettings', { settings });
  const saved = cleanSettings(r.settings);
  if (raw) raw.settings = saved;
  return saved;
}

/** Check a connect code works before saving it. */
export async function testConnection(conn) {
  const r = await call('ping', {}, conn);
  return { sheetName: r.sheetName, version: r.version };
}

/** After connecting or disconnecting: start again from the Sheet. */
export async function reset() {
  raw = null;
  rawAt = 0;
  await idb.cacheClear().catch(() => {});
}
