/*
  Live QR scanning with the phone's back camera.

  startScanner(video, onCode) starts the camera in <video>, looks for QR
  codes a few times a second and calls onCode(text) for each one it reads.
  It returns a handle with stop() and torch controls.

  Two ways to read a QR code:
  1. BarcodeDetector: built into Android Chrome. Fast and light. Used when
     the phone has it.
  2. jsQR (js/vendor/jsQR.js): a plain JavaScript reader, used only when (1)
     is missing. It runs in a Web Worker (qr-worker.js) so the screen stays
     smooth while it works, and it is only downloaded when needed.

  Why the camera is stopped when the app is hidden: Android shows a "camera
  in use" dot and drains battery otherwise. The Scan screen restarts it.
*/

const SCAN_EVERY_MS = 150;      // BarcodeDetector is quick; ~6 tries a second
const SCAN_EVERY_MS_JS = 250;   // jsQR is heavier; ~4 tries a second
const JS_SIZE = 480;            // jsQR reads a 480 px square from the middle

/** Friendly reasons the camera couldn't start. Shown to the user as-is. */
export const CameraProblem = {
  notAllowed: 'notAllowed',   // the user (or a setting) said no
  noCamera: 'noCamera',       // no camera found, or it's busy in another app
  notSecure: 'notSecure',     // page not on https / localhost
  unsupported: 'unsupported', // very old browser
};

export class CameraError extends Error {
  constructor(kind, cause) {
    super(kind);
    this.kind = kind;
    this.cause = cause;
  }
}

/** Pick the QR reader: built-in if it does QR codes, else the jsQR worker. */
async function makeReader() {
  if ('BarcodeDetector' in window) {
    try {
      const formats = await window.BarcodeDetector.getSupportedFormats();
      if (formats.includes('qr_code')) {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        return {
          kind: 'built-in',
          every: SCAN_EVERY_MS,
          async read(video) {
            const codes = await detector.detect(video);
            return codes.length ? codes[0].rawValue : null;
          },
          close() {},
        };
      }
    } catch { /* fall through to jsQR */ }
  }
  return makeJsReader();
}

/** jsQR in a worker. We copy a square from the middle of the picture. */
function makeJsReader() {
  const worker = new Worker(new URL('./qr-worker.js', import.meta.url));
  const canvas = document.createElement('canvas');
  canvas.width = JS_SIZE;
  canvas.height = JS_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let nextId = 0;
  const waiting = new Map();
  worker.onmessage = (e) => {
    const done = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    done?.(e.data.text);
  };

  return {
    kind: 'jsQR',
    every: SCAN_EVERY_MS_JS,
    read(video) {
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (!w || !h) return Promise.resolve(null);
      const side = Math.min(w, h);
      ctx.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, JS_SIZE, JS_SIZE);
      const img = ctx.getImageData(0, 0, JS_SIZE, JS_SIZE);
      const id = ++nextId;
      return new Promise((resolve) => {
        waiting.set(id, resolve);
        // Transfer the pixels instead of copying them.
        worker.postMessage({ id, data: img.data, width: JS_SIZE, height: JS_SIZE }, [img.data.buffer]);
      });
    },
    close() {
      worker.terminate();
      waiting.forEach((resolve) => resolve(null));
      waiting.clear();
    },
  };
}

async function openCamera() {
  if (!window.isSecureContext) throw new CameraError(CameraProblem.notSecure);
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError(CameraProblem.unsupported);
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' }, // back camera
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });
  } catch (err) {
    const name = err?.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new CameraError(CameraProblem.notAllowed, err);
    throw new CameraError(CameraProblem.noCamera, err);
  }
}

/**
 * Start the camera and scanning.
 * @param {HTMLVideoElement} video
 * @param {(text: string) => void} onCode  called for every code read
 * @returns {Promise<{stop(): void, torchSupported: boolean, setTorch(on: boolean): Promise<boolean>, reader: string}>}
 */
export async function startScanner(video, onCode) {
  const stream = await openCamera();
  const track = stream.getVideoTracks()[0];
  let stopped = false;
  let timer = null;
  let reader = null;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    reader?.close();
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };

  try {
    video.srcObject = stream;
    video.setAttribute('playsinline', ''); // stay inside the page on phones
    video.muted = true;
    await video.play();
    reader = await makeReader();
  } catch (err) {
    stop();
    throw err instanceof CameraError ? err : new CameraError(CameraProblem.noCamera, err);
  }

  // The loop waits for each read to finish before starting the next one,
  // so a slow phone never piles up work.
  const tick = async () => {
    if (stopped) return;
    try {
      if (video.readyState >= 2) {
        const text = await reader.read(video);
        if (text && !stopped) onCode(text);
      }
    } catch { /* a single bad frame: just try the next one */ }
    if (!stopped) timer = setTimeout(tick, reader.every);
  };
  tick();

  // Torch: only offered when the camera says it has one.
  const caps = track.getCapabilities?.() || {};
  const torchSupported = !!caps.torch;

  return {
    stop,
    reader: reader.kind,
    torchSupported,
    async setTorch(on) {
      if (!torchSupported || stopped) return false;
      try {
        await track.applyConstraints({ advanced: [{ torch: on }] });
        return true;
      } catch {
        return false;
      }
    },
  };
}
