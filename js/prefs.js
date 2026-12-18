/*
  Display preferences for THIS phone: theme and text size.
  They live in localStorage (not the Sheet) because they belong to the
  device and must apply instantly on open, before any data loads.
  Report settings (recipient, patient details…) live in the Sheet instead.
*/

const KEY = 'db.prefs.v1';
const DEFAULTS = { theme: 'dark', textSize: 'normal', lastLocation: 'all' };

export function getPrefs() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function setPref(name, value) {
  const prefs = { ...getPrefs(), [name]: value };
  localStorage.setItem(KEY, JSON.stringify(prefs));
  if (name === 'theme' || name === 'textSize') applyPrefs();
  return prefs;
}

const lightQuery = window.matchMedia('(prefers-color-scheme: light)');

/** Put the theme and text size on <html> so the CSS tokens switch. */
export function applyPrefs() {
  const { theme, textSize } = getPrefs();
  const resolved = theme === 'auto' ? (lightQuery.matches ? 'light' : 'dark') : theme;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.text = textSize;
  // Match the phone's status bar to the app background.
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = resolved === 'light' ? '#F1F4F5' : '#15191C';
}

// "Auto" follows the phone if it switches between light and dark.
lightQuery.addEventListener('change', () => {
  if (getPrefs().theme === 'auto') applyPrefs();
});
