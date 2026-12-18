/*
  Tiny HTML helpers. Screens build their markup with the `html` tag below.

  Why: plain template strings are easy to read and edit, but inserting
  item names or notes straight into innerHTML could break the page if they
  contain "<" or "&". The `html` tag escapes every inserted value unless it
  is already safe markup (made by `html` itself or wrapped in `raw`).
*/

const SAFE = Symbol('safe-html');

/** Mark a string as trusted markup (use only for our own icons/markup). */
export function raw(str) {
  return { [SAFE]: true, value: String(str) };
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function toHtml(value) {
  if (value === null || value === undefined || value === false) return '';
  if (Array.isArray(value)) return value.map(toHtml).join('');
  if (typeof value === 'object' && value[SAFE]) return value.value;
  return escapeHtml(value);
}

/** Tagged template: html`<p>${name}</p>` → safe markup object. */
export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => { out += toHtml(v) + strings[i + 1]; });
  return raw(out);
}

/** Turn a safe-markup object into a string for innerHTML. */
export function render(markup) {
  return toHtml(markup);
}

export const qs = (sel, root = document) => root.querySelector(sel);
export const qsa = (sel, root = document) => [...root.querySelectorAll(sel)];
