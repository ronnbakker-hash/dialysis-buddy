/*
  Makes the app icons (PNG) with plain Node, no packages needed:
    node tools/make-icons.mjs

  The icon is the app logo from the designs: a house with a plus,
  dark lines on the teal accent. It is drawn as thick line segments
  (with smooth edges) on a 24×24 grid, the same as the SVG logo.

  Outputs: icons/icon-192.png, icons/icon-512.png (rounded square)
           icons/icon-maskable-512.png (full bleed, logo in the safe zone)
*/
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const ACCENT = [0x4f, 0xb3, 0xbf];
const INK = [0x0c, 0x1b, 0x1e];

// House outline and plus, in the logo's 24×24 coordinates.
const SEGMENTS = [
  [3, 9, 12, 3], [12, 3, 21, 9], [21, 9, 21, 19], [21, 19, 19, 21],
  [19, 21, 5, 21], [5, 21, 3, 19], [3, 19, 3, 9],
  [9, 14, 15, 14], [12, 11, 12, 17],
];
const STROKE = 2.2;

function distToSegment(px, py, [x1, y1, x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function insideRoundedRect(x, y, size, radius) {
  const cx = Math.min(Math.max(x, radius), size - radius);
  const cy = Math.min(Math.max(y, radius), size - radius);
  return Math.max(0, Math.min(1, radius - Math.hypot(x - cx, y - cy) + 0.5));
}

function draw(size, { maskable }) {
  // Logo area: 60% of the icon (maskable keeps it inside the 80% safe zone).
  const logo = size * (maskable ? 0.5 : 0.6);
  const offset = (size - logo) / 2;
  const scale = logo / 24;
  const radius = size * 0.22;
  const px = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const bg = maskable ? 1 : insideRoundedRect(x + 0.5, y + 0.5, size, radius);
      const gx = (x + 0.5 - offset) / scale;
      const gy = (y + 0.5 - offset) / scale;
      let d = Infinity;
      for (const s of SEGMENTS) d = Math.min(d, distToSegment(gx, gy, s));
      const ink = Math.max(0, Math.min(1, (STROKE / 2 - d) * scale + 0.5));
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) px[i + c] = Math.round(ACCENT[c] * (1 - ink) + INK[c] * ink);
      px[i + 3] = Math.round(255 * bg);
    }
  }
  return png(size, px);
}

// ---- Minimal PNG writer (RGBA, no filtering) ----
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../icons/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL('icon-192.png', out), draw(192, { maskable: false }));
writeFileSync(new URL('icon-512.png', out), draw(512, { maskable: false }));
writeFileSync(new URL('icon-maskable-512.png', out), draw(512, { maskable: true }));
console.log('Icons written to icons/');
