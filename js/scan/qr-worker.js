/*
  Back-up QR reader, used only on phones without the built-in BarcodeDetector.
  Runs jsQR off the main thread so the camera picture stays smooth.

  Message in:  { id, data (RGBA pixels), width, height }
  Message out: { id, text }   text is null when no QR code was found
*/
/* global jsQR */
importScripts('../vendor/jsQR.js');

self.onmessage = (e) => {
  const { id, data, width, height } = e.data;
  let text = null;
  try {
    // 'attemptBoth' also reads light-on-dark codes; labels are dark-on-light,
    // but a glossy label under a lamp can look inverted to the camera.
    const found = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
    text = found ? found.data : null;
  } catch { /* unreadable frame */ }
  self.postMessage({ id, text });
};
