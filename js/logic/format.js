/*
  Plain-English wording for numbers and dates, kept in one place so the
  screens all say things the same way.
*/

const NZ = 'en-NZ';

/** "9 Dec", or "9 Dec 2025" when not this year. */
export function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const opts = { day: 'numeric', month: 'short' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString(NZ, opts);
}

/** "7:42 pm" */
export function time(iso) {
  return new Date(iso).toLocaleTimeString(NZ, { hour: 'numeric', minute: '2-digit' });
}

/** "Thursday 18 December 2026" for headings and the report. */
export function longDate(iso) {
  return new Date(iso).toLocaleDateString(NZ, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function plural(n, one, many = one + 's') {
  return `${n} ${n === 1 ? one : many}`;
}

/** "1 box + 15", "2 boxes", "9 loose"; empty for items sold singly. */
export function splitText(boxes, loose, unitsPerBox) {
  if (unitsPerBox <= 1) return '';
  if (boxes && loose) return `${plural(boxes, 'box', 'boxes')} + ${loose}`;
  if (boxes) return plural(boxes, 'box', 'boxes');
  return `${loose} loose`;
}

/** "about 7 weeks", "about 1 week", "less than a week", "none left". */
export function weeksText(weeks) {
  if (weeks === null || weeks === undefined) return '';
  if (weeks <= 0) return 'none left';
  if (weeks < 1) return 'less than a week';
  return `about ${plural(Math.round(weeks), 'week')}`;
}

const PERIOD_WORDS = {
  'Weekly': 'a week',
  'Monthly': 'a month',
  'Every 3 months': 'every 3 months',
  'Every 6 months': 'every 6 months',
};

/** "4 a week", "2 a month" — the script as written on the form. */
export function scriptText(item) {
  if (!item.scriptQty) return '';
  return `${item.scriptQty} ${PERIOD_WORDS[item.scriptPeriod] || ''}`.trim();
}
