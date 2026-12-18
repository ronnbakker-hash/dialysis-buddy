/*
  Local stand-in for Google, for testing the app without a real Sheet.

  Runs the REAL apps-script/Code.gs in Node, with small fake versions of
  SpreadsheetApp, PropertiesService and friends. The "Sheet" lives in memory
  and is lost when you stop this.

    node tools/fake-apps-script.mjs            (listens on http://localhost:5174)

  Then open the app on localhost, go to Settings > Connection and paste the
  connect code it prints.

  Test helpers:
    GET /__dump?tab=Counts      the rows of a tab, as JSON
    GET /__offline?on=1         pretend the Wi-Fi is down (requests fail)
    GET /__offline?on=0         back online
*/
import http from 'node:http';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';

const PORT = Number(process.env.PORT) || 5174;
const URL_BASE = `http://localhost:${PORT}/exec`;
const TEST_KEY = 'test-key-0123456789abcdef0123456789';

// ---------- Fake Sheet ----------
class FakeRange {
  constructor(sheet, row, col, rows = 1, cols = 1) { Object.assign(this, { sheet, row, col, rows, cols }); }
  getValues() {
    const out = [];
    for (let r = 0; r < this.rows; r++) {
      const line = [];
      for (let c = 0; c < this.cols; c++) {
        const v = this.sheet.data[this.row - 1 + r]?.[this.col - 1 + c];
        line.push(v === undefined ? '' : v);
      }
      out.push(line);
    }
    return out;
  }
  setValues(values) {
    values.forEach((line, r) => line.forEach((v, c) => this.sheet.set(this.row + r, this.col + c, v)));
    return this;
  }
  setValue(v) { this.sheet.set(this.row, this.col, v); return this; }
  setFontWeight() { return this; }
  setNumberFormat() { return this; }
}

class FakeSheet {
  constructor(name) { this.name = name; this.data = []; }
  set(row, col, v) {
    while (this.data.length < row) this.data.push([]);
    this.data[row - 1][col - 1] = v;
  }
  getName() { return this.name; }
  getLastRow() {
    for (let r = this.data.length; r > 0; r--) if ((this.data[r - 1] || []).some((v) => v !== '' && v !== undefined)) return r;
    return 0;
  }
  getLastColumn() { return Math.max(0, ...this.data.map((r) => r.length)); }
  getMaxRows() { return 1000; }
  getRange(row, col, rows, cols) { return new FakeRange(this, row, col, rows, cols); }
  getDataRange() { return new FakeRange(this, 1, 1, this.getLastRow(), this.getLastColumn()); }
  appendRow(values) { const r = this.getLastRow() + 1; values.forEach((v, c) => this.set(r, c + 1, v)); }
  setFrozenRows() {}
  rows() { return this.getDataRange().getValues(); }
}

const sheets = new Map();
const spreadsheet = {
  getName: () => 'Test stock sheet',
  getSheetByName: (n) => sheets.get(n) || null,
  insertSheet: (n) => { const s = new FakeSheet(n); sheets.set(n, s); return s; },
  getSheets: () => [...sheets.values()],
  deleteSheet: (s) => sheets.delete(s.name),
};

const props = new Map();
const pad = (n, w = 2) => String(n).padStart(w, '0');
const context = vm.createContext({
  console,
  SpreadsheetApp: {
    getActive: () => spreadsheet,
    getUi: () => { throw new Error('No UI in the fake'); },
  },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: (k) => (props.has(k) ? props.get(k) : null),
      setProperty: (k, v) => props.set(k, v),
      deleteProperty: (k) => props.delete(k),
    }),
  },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: {
    getUuid: () => crypto.randomUUID(),
    formatDate: (d) => `${pad(d.getUTCFullYear() % 100)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`,
  },
  ContentService: {
    MimeType: { JSON: 'application/json' },
    createTextOutput: (text) => ({ text, setMimeType() { return this; } }),
  },
  ScriptApp: { getService: () => ({ getUrl: () => URL_BASE }) },
  HtmlService: {},
});

const code = fs.readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
vm.runInContext(code, context, { filename: 'Code.gs' });
props.set('ACCESS_KEY', TEST_KEY);
context.setUpSheet();

// ---------- HTTP ----------
let offline = false;
const cors = { 'Access-Control-Allow-Origin': '*' };

http.createServer((req, res) => {
  const url = new URL(req.url, URL_BASE);
  if (url.pathname === '/__offline') {
    offline = url.searchParams.get('on') === '1';
    res.writeHead(200, cors).end(`offline=${offline}`);
    return;
  }
  if (url.pathname === '/__dump') {
    const s = sheets.get(url.searchParams.get('tab') || 'Counts');
    res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify(s ? s.rows() : null, null, 1));
    return;
  }
  if (offline) { req.socket.destroy(); return; } // like a Wi-Fi drop
  if (req.method === 'GET') {
    res.writeHead(200, cors).end(context.doGet().text);
    return;
  }
  if (req.method !== 'POST') { res.writeHead(405).end(); return; } // Apps Script can't answer OPTIONS
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    // Apps Script takes a second or so; a short delay keeps the test honest.
    setTimeout(() => {
      const out = context.doPost({ postData: { contents: body } });
      res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }).end(out.text);
    }, 400);
  });
}).listen(PORT, () => {
  console.log(`Fake Apps Script on ${URL_BASE}`);
  console.log(`Connect code:  DBC1|${URL_BASE}|${TEST_KEY}`);
});
