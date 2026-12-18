/*
  The link from this phone to the household's Google Sheet:
  the Apps Script web app URL and its access key.

  Set once in Settings, by scanning the "connect" QR code or pasting its
  text. The text looks like:  DBC1|https://script.google.com/macros/s/…/exec|<key>
  It is made in the Sheet: Dialysis Buddy menu > Show connect code.

  Stored on this phone only (never in the repo, never in the URL).
*/

const KEY = 'db.connection.v1';
const CONNECT_PREFIX = 'DBC1|';

export function getConnection() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY));
    return c && c.url && c.key ? c : null;
  } catch {
    return null;
  }
}

export function setConnection(conn) {
  localStorage.setItem(KEY, JSON.stringify({ url: conn.url, key: conn.key, sheetName: conn.sheetName || '' }));
}

export function clearConnection() {
  localStorage.removeItem(KEY);
}

export function isConnectCode(text) {
  return typeof text === 'string' && text.trim().toUpperCase().startsWith(CONNECT_PREFIX);
}

/**
 * Read a connect code. Returns { url, key } or throws with a plain message.
 * Only Google's Apps Script addresses are accepted, so a wrong QR code can't
 * point the app (and its key) somewhere else.
 */
export function parseConnectCode(text) {
  const parts = String(text || '').trim().split('|');
  if (parts.length !== 3 || parts[0].toUpperCase() !== 'DBC1') {
    throw new Error('That isn\'t a connect code. It should start with DBC1|');
  }
  const url = parts[1].trim();
  const key = parts[2].trim();
  let host = '';
  try { host = new URL(url).hostname; } catch { /* checked below */ }
  // Local testing only (tools/fake-apps-script.mjs): a localhost script
  // address is allowed when the app itself is running on localhost.
  const localTest = location.hostname === 'localhost' && /^http:\/\/localhost:\d+\//.test(url);
  if (!localTest && (!url.startsWith('https://') || host !== 'script.google.com')) {
    throw new Error('The address in that connect code isn\'t a Google Apps Script address.');
  }
  if (key.length < 20) throw new Error('The key in that connect code looks too short.');
  return { url, key };
}

/** ?demo=1 in the address shows the demo data even on a connected phone. */
export function demoForced() {
  const params = new URLSearchParams(location.search);
  if (params.has('demo')) sessionStorage.setItem('db.forceDemo', params.get('demo') === '0' ? '' : '1');
  return sessionStorage.getItem('db.forceDemo') === '1';
}
