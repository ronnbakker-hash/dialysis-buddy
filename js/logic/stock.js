/*
  Stock calculations (BUILD-BRIEF section 4).

  The real Apps Script backend will do the same sums on the server; the demo
  backend uses this module so both give the app the same shape of data.

  Rules:
  - Current stock for a slot = its latest count that was not undone.
  - Item stock = sum over its active slots.
  - Weekly use comes from the script: ScriptQty / ScriptPeriod.
  - Weeks left = item stock ÷ weekly use. Below LowWeeksThreshold = Low.
  - "Fresh" = counted since the last report was sent.
*/

/** How many weeks each script period covers. */
export const PERIOD_WEEKS = {
  'Weekly': 1,
  'Monthly': 4.33,
  'Every 3 months': 13,
  'Every 6 months': 26,
};

export function weeklyUse(item) {
  const qty = Number(item.scriptQty);
  const weeks = PERIOD_WEEKS[item.scriptPeriod];
  if (!qty || !weeks) return null; // no script figure → we can't say
  return qty / weeks;
}

export function weeksLeft(total, item) {
  const use = weeklyUse(item);
  if (use === null) return null;
  return total / use;
}

/** Latest non-undone count for each slot, keyed by slotId. */
export function latestCounts(counts) {
  const latest = new Map();
  for (const c of counts) {
    if (c.undone) continue;
    const prev = latest.get(c.slotId);
    if (!prev || c.countedAt > prev.countedAt) latest.set(c.slotId, c);
  }
  return latest;
}

export function byShelfOrder(a, b) {
  return (a.location.routeOrder - b.location.routeOrder) || (a.shelfOrder - b.shelfOrder);
}

/**
 * Build everything the screens need from the raw tables.
 * raw = { items, locations, slots, counts, sends, settings }
 */
export function computeState(raw) {
  const settings = raw.settings;
  const threshold = Number(settings.lowWeeksThreshold) || 2;
  const lastSend = [...raw.sends].sort((a, b) => b.sentAt.localeCompare(a.sentAt))[0] || null;
  const since = lastSend ? lastSend.sentAt : '';

  const locations = [...raw.locations].sort((a, b) => a.routeOrder - b.routeOrder);
  const locById = new Map(locations.map((l) => [l.locationId, l]));
  // Freight and lid opener are order lines, not stock: never shown.
  const stockItems = raw.items.filter((i) => i.stockItem);
  const itemById = new Map(stockItems.map((i) => [i.itemId, i]));
  const latest = latestCounts(raw.counts);

  const slots = raw.slots
    .filter((s) => itemById.has(s.itemId) && locById.has(s.locationId))
    .map((s) => {
      const current = latest.get(s.slotId) || null;
      return {
        ...s,
        item: itemById.get(s.itemId),
        location: locById.get(s.locationId),
        current,
        fresh: !!current && current.countedAt > since,
      };
    })
    .sort(byShelfOrder);

  const activeSlots = slots.filter((s) => s.active);

  const items = stockItems.map((item) => {
    const mine = activeSlots.filter((s) => s.itemId === item.itemId);
    const boxes = mine.reduce((n, s) => n + (s.current ? s.current.boxes : 0), 0);
    const loose = mine.reduce((n, s) => n + (s.current ? s.current.loose : 0), 0);
    const total = mine.reduce((n, s) => n + (s.current ? s.current.total : 0), 0);
    const counted = mine.filter((s) => s.current);
    // The item is only "fresh" when every place it is kept has been counted
    // since the last report; otherwise part of its figure is carried forward.
    const fresh = mine.length > 0 && mine.every((s) => s.fresh);
    // Report the OLDEST of its slot dates: that is the honest "last counted".
    const lastCounted = counted.length === mine.length && counted.length
      ? counted.map((s) => s.current.countedAt).sort()[0]
      : null;
    const wl = item.active ? weeksLeft(total, item) : null;
    return {
      ...item,
      slotIds: mine.map((s) => s.slotId),
      boxes, loose, total,
      fresh, lastCounted,
      everCounted: counted.length > 0,
      weeklyUse: weeklyUse(item),
      weeksLeft: wl,
      // Never counted means "we don't know", not "none left": don't call it low.
      low: wl !== null && counted.length > 0 && wl < threshold,
    };
  });

  const itemStats = new Map(items.map((i) => [i.itemId, i]));
  for (const s of slots) s.itemStats = itemStats.get(s.itemId);

  const active = items
    .filter((i) => i.active && i.slotIds.length)
    .sort((a, b) => a.formOrder - b.formOrder);
  const carried = active.filter((i) => !i.fresh);
  const oldestCarried = carried
    .map((i) => i.lastCounted)
    .filter(Boolean)
    .sort()[0] || null;

  return {
    settings,
    locations,
    slots,
    items,
    lastSend,
    summary: {
      activeItems: active.length,
      freshItems: active.length - carried.length,
      carried: carried.length,
      oldestCarried,
      low: active.filter((i) => i.low),
      zero: active.filter((i) => i.everCounted && i.total === 0),
      uncounted: carried,
      uncountedSlots: activeSlots.filter((s) => s.item.active && !s.fresh),
    },
  };
}
