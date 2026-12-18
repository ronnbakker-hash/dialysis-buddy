/*
  Demo backend: answers the same actions as the Apps Script web app
  (BUILD-BRIEF section 5), but keeps the data in this browser's
  localStorage. Used for Milestone 1 and for ?demo=1 later.

  Every function returns the same shape the real API will, so screens
  don't need to know which backend they are talking to.
*/
import { makeDemoData } from './demo-data.js';
import { computeState } from '../logic/stock.js';

const KEY = 'db.demo.v1';

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && saved.items) return saved;
  } catch { /* fall through to fresh data */ }
  const fresh = makeDemoData();
  save(fresh);
  return fresh;
}

function save(data) {
  localStorage.setItem(KEY, JSON.stringify(data));
}

// A short pause so loading states can be seen and tested.
const pause = (ms = 150) => new Promise((r) => setTimeout(r, ms));

function newId(prefix) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function resetDemo() {
  localStorage.removeItem(KEY);
  load();
}

export async function getState() {
  await pause();
  return computeState(load());
}

export async function saveCount({ slotId, boxes, loose, clientId, countedAt }) {
  await pause();
  const data = load();
  // Idempotent on clientId: a retried request returns the same count.
  const existing = data.counts.find((c) => c.clientId && c.clientId === clientId);
  if (existing) return existing;
  const slot = data.slots.find((s) => s.slotId === slotId);
  if (!slot) throw new Error('That label is not set up yet.');
  const item = data.items.find((i) => i.itemId === slot.itemId);
  const per = item.unitsPerBox || 1;
  const count = {
    countId: newId('C'),
    clientId,
    slotId,
    itemId: slot.itemId,
    boxes,
    loose,
    total: boxes * per + loose,
    countedAt: countedAt || new Date().toISOString(),
    undone: false,
  };
  data.counts.push(count);
  save(data);
  return count;
}

export async function undoCount({ countId }) {
  await pause();
  const data = load();
  const count = data.counts.find((c) => c.countId === countId);
  if (count) count.undone = true;
  save(data);
  return { ok: true };
}

export async function previewSend() {
  const state = await getState();
  return { ...state.summary, settings: state.settings, lastSend: state.lastSend };
}

export async function sendReport({ note }) {
  await pause(900); // sending an email takes a moment; show "Sending…"
  const data = load();
  const state = computeState(data);
  const active = state.items.filter((i) => i.active && i.slotIds.length).sort((a, b) => a.formOrder - b.formOrder);
  const send = {
    sendId: newId('S'),
    sentAt: new Date().toISOString(),
    sentTo: data.settings.recipientEmail,
    note: note || '',
    itemsFresh: state.summary.freshItems,
    itemsCarried: state.summary.carried,
    lines: active.map((i) => ({
      itemId: i.itemId, total: i.total, boxes: i.boxes, loose: i.loose, lastCounted: i.lastCounted, fresh: i.fresh,
    })),
  };
  data.sends.push(send);
  save(data);
  return { sendId: send.sendId, sentAt: send.sentAt, sentTo: send.sentTo, items: send.lines.length };
}

export async function getHistory({ limit = 30 } = {}) {
  await pause();
  const data = load();
  const itemById = new Map(data.items.map((i) => [i.itemId, i]));
  const sends = [...data.sends].sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  const counts = [...data.counts]
    .sort((a, b) => b.countedAt.localeCompare(a.countedAt))
    .slice(0, limit)
    .map((c) => ({ ...c, item: itemById.get(c.itemId) }));
  return { sends, counts, items: data.items };
}

export async function resendReport({ sendId }) {
  await pause(900);
  const data = load();
  const send = data.sends.find((s) => s.sendId === sendId);
  if (!send) throw new Error('That report could not be found.');
  return { ok: true, sentTo: data.settings.recipientEmail };
}

export async function saveItem(item) {
  await pause();
  const data = load();
  if (item.itemId) {
    const i = data.items.findIndex((x) => x.itemId === item.itemId);
    data.items[i] = { ...data.items[i], ...item };
  } else {
    item.itemId = newId('I');
    item.formOrder = Math.max(0, ...data.items.map((x) => x.formOrder)) + 1;
    item.stockItem = true;
    data.items.push(item);
  }
  save(data);
  return item;
}

export async function saveSlot(slot) {
  await pause();
  const data = load();
  const i = data.slots.findIndex((s) => s.slotId === slot.slotId);
  if (i >= 0) {
    data.slots[i] = { ...data.slots[i], ...slot };
  } else {
    const loc = data.locations.find((l) => l.locationId === slot.locationId);
    const mine = data.slots.filter((s) => s.locationId === slot.locationId);
    const next = Math.max(0, ...mine.map((s) => Number(s.slotId.split('-')[1]) || 0)) + 1;
    slot.slotId = `${loc.prefix}-${String(next).padStart(2, '0')}`;
    slot.shelfOrder = Math.max(0, ...mine.map((s) => s.shelfOrder)) + 1;
    slot.active = true;
    data.slots.push(slot);
  }
  save(data);
  return slot;
}

export async function reorderSlots({ slotIds }) {
  await pause(50);
  const data = load();
  slotIds.forEach((id, idx) => {
    const s = data.slots.find((x) => x.slotId === id);
    if (s) s.shelfOrder = idx + 1;
  });
  save(data);
  return { ok: true };
}

export async function saveSettings(settings) {
  await pause();
  const data = load();
  data.settings = { ...data.settings, ...settings };
  save(data);
  return data.settings;
}
