/*
  Phone feedback: beep, buzz and keeping the screen awake.
  All of these are "nice to have": if the phone doesn't support one,
  we quietly carry on without it.
*/

let audio = null;

/** Short, clear beep for a good scan. */
export function beep(ok = true) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = ok ? 1046 : 330; // high = found, low = problem
    gain.gain.setValueAtTime(0.25, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.2);
  } catch { /* no sound available */ }
}

export function buzz(ok = true) {
  navigator.vibrate?.(ok ? 120 : [80, 60, 80]);
}

let lock = null;
let wantAwake = false; // true while on Scan or Count entry

/** Keep the screen on while scanning and counting. */
export async function keepAwake() {
  try {
    if ('wakeLock' in navigator && !lock) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    }
  } catch { /* not allowed (e.g. battery saver): fine */ }
}

export async function allowSleep() {
  try { await lock?.release(); } catch { /* already released */ }
  lock = null;
}

// The browser drops the lock when the app is hidden; get it back on return.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wantAwake) keepAwake();
});
export function setWantAwake(on) {
  wantAwake = on;
  if (on) keepAwake(); else allowSleep();
}
