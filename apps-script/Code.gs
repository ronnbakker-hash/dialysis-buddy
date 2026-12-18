/*
  Dialysis Buddy: Apps Script back end (BUILD-BRIEF sections 3 to 5).

  Lives inside the household's own Google Sheet (Extensions > Apps Script).
  The phone app talks to it with fetch POST; every request carries the
  household's access key.

  First-time setup (see docs/SETUP-SHEET.md):
    1. Paste this file into the Sheet's Apps Script editor and save.
    2. Run setUpSheet() once. It makes the tabs, fills in the item list
       and creates an access key.
    3. Deploy > New deployment > Web app: Execute as "Me",
       Who has access "Anyone". Copy the web app URL.
    4. In the Sheet: Dialysis Buddy menu > Show connect code.

  Design notes:
  - The Sheet is the record. The app works out stock levels itself from
    these tables (js/logic/stock.js), so the rules live in one place.
  - Counts are never deleted: Undo marks a row Undone = Y.
  - saveCount is "idempotent" on ClientID: if the phone retries after a
    Wi-Fi drop, the same count is not saved twice.
*/

const APP_VERSION = 'm4-001';

// ---------- Tabs and their columns ----------
// Changing a column name here also changes what the app receives
// (the header is turned into camelCase: "UnitsPerBox" -> unitsPerBox).
const TABS = {
  Items: ['ItemID', 'MaterialNo', 'Name', 'Section', 'UnitsPerBox', 'ScriptQty', 'ScriptPeriod', 'StockItem', 'FormOrder', 'Active', 'Notes'],
  Locations: ['LocationID', 'Name', 'Prefix', 'RouteOrder'],
  Slots: ['SlotID', 'ItemID', 'LocationID', 'ShelfOrder', 'Active'],
  Counts: ['CountID', 'SlotID', 'ItemID', 'Boxes', 'Loose', 'Total', 'CountedAt', 'Undone', 'ClientID'],
  Sends: ['SendID', 'SentAt', 'SentTo', 'Note', 'ItemsFresh', 'ItemsCarried', 'ClientID'],
  SendLines: ['SendID', 'ItemID', 'Total', 'Boxes', 'Loose', 'LastCounted', 'Fresh'],
  Settings: ['Key', 'Value'],
};

// Columns that hold Y/N in the Sheet and true/false in the app.
const YES_NO = ['StockItem', 'Active', 'Undone', 'Fresh'];
// Columns that hold a date and time.
const DATES = ['CountedAt', 'SentAt', 'LastCounted'];

// Starting values for the Settings tab. Personal details are left blank on
// purpose: fill them in the Sheet or in the app's Settings screen.
const DEFAULT_SETTINGS = [
  ['RecipientName', 'Fresenius Customer Care'],
  ['RecipientEmail', ''],   // during testing: your own address, never Fresenius
  ['CcEmail', ''],
  ['PatientName', ''],
  ['CustomerNumber', ''],
  ['Phone', ''],
  ['HelperName', ''],
  ['HelperPhone', ''],
  ['LowWeeksThreshold', 2],
  ['DeliveryFrequency', ''],
];

// From docs/Dialysis-Buddy-Starter-Item-List.csv (the Fresenius form, in its order).
// ItemID, MaterialNo, Name, Section, UnitsPerBox, ScriptQty, ScriptPeriod, StockItem, Notes
const SEED_ITEMS = [
  ['I01', 'F00005652', 'FX CorDiax 80 Dialyser', 'Main', 24, 4, 'Weekly', 'Y', ''],
  ['I02', '7502765000', 'Fistula Needle 15G 40cm Tubing', 'Main', 50, 8, 'Weekly', 'Y', ''],
  ['I03', 'AU850082', 'Fistula Pack 82', 'Main', 24, 4, 'Weekly', 'Y', ''],
  ['I04', 'F00007120', 'Bloodlines', 'Main', 20, 4, 'Weekly', 'Y', ''],
  ['I05', '5060801', 'Bi Bag 900g (5008) for 4008S instrument', 'Main', 12, 4, 'Weekly', 'Y', ''],
  ['I06', 'AP00277', 'Smartbag 211.25', 'Main', 2, 4, 'Weekly', 'Y', 'Check units per box'],
  ['I07', 'AP0005157', '5 LTR Citrosteril', 'Main', 1, 2, 'Monthly', 'Y', ''],
  ['I08', '7502790008', 'Saline 1L Bags', 'Main', 12, 8, 'Weekly', 'Y', ''],
  ['I09', 'F00005662', 'Diasafe Plus Filter', 'Main', 1, 1, 'Every 3 months', 'Y', ''],
  ['I10', 'F00007580', 'Transducer protector (Monitor Filter)', 'ZDO Process', 10, 5, 'Monthly', 'Y', 'Check'],
  ['I11', 'VAR172', 'Sharps Bin 7.6L BD303506', 'ZDO Process', 1, 1, 'Monthly', 'Y', ''],
  ['I12', 'BAN288', 'Transpore tape 25mm', 'ZDO Process', 12, 12, 'Monthly', 'Y', 'Script is 1 box (12)'],
  ['I13', 'NZ205', 'USL Exam Glove Latex Powder Free LARGE (L)', 'ZDO Process', 100, 1, 'Monthly', 'Y', 'Check script qty'],
  ['I14', 'CLN001', 'Bleach 2L Container', 'ZDO Process', 1, 1, 'Monthly', 'Y', ''],
  ['I15', 'NZ123', 'Betadine', 'ZDO Process', 1, '', 'Monthly', 'Y', 'Script qty blank on form'],
  ['I16', 'BAG018', 'White Plastic Bag 530mm x 990mm', 'ZDO Process', 50, 50, 'Monthly', 'Y', ''],
  ['I17', 'NZ092', '5 Micron 10in Particle Filter', 'ZDO Process', 1, 2, 'Monthly', 'Y', ''],
  ['I18', 'NZ095', 'Carbon Filter (order 2 for every 1 x NZ092)', 'ZDO Process', 1, 4, 'Monthly', 'Y', ''],
  ['I19', '7502691011', 'SERIM HiSense Ultra 0.1 Chlor. 5167IN 50/Bottle', 'ZDO Process', 1, 1, 'Every 6 months', 'Y', ''],
  ['I20', '7590000001', 'Delivery Freight Charge ($40 per delivery)', 'ZDO Process', '', 1, 'Monthly', 'N', 'Not stock - order line only'],
  ['I21', 'M305191', '5LTR Citrosteril lid opener (initial delivery only)', 'ZDO Process', '', '', '', 'N', 'Not stock - free of charge'],
];

const SEED_LOCATIONS = [
  ['L1', 'Bedroom', 'B', 1],
  ['L2', 'Shed', 'S', 2],
];

// A starting layout of cubby labels: change it in the Slots tab (or the
// app's "Items and places" screen) to match the labels actually printed.
const SEED_SLOTS = [
  ['B-01', 'I01'], ['B-02', 'I02'], ['B-03', 'I03'], ['B-04', 'I04'], ['B-05', 'I06'],
  ['B-06', 'I10'], ['B-07', 'I12'], ['B-08', 'I13'], ['B-09', 'I15'], ['B-10', 'I11'],
  ['S-01', 'I01'], ['S-02', 'I04'], ['S-03', 'I05'], ['S-04', 'I08'], ['S-05', 'I07'],
  ['S-06', 'I09'], ['S-07', 'I14'], ['S-08', 'I16'], ['S-09', 'I17'], ['S-10', 'I18'],
  ['S-11', 'I19'],
];

// ======================================================================
// Sheet menu and one-time setup (run by Ron from the Sheet)
// ======================================================================

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Dialysis Buddy')
    .addItem('Set up sheets', 'setUpSheet')
    .addItem('Show connect code', 'showConnectCode')
    .addItem('Change web app address', 'changeWebAppUrl')
    .addItem('Allow sending email', 'allowEmail')
    .addSeparator()
    .addItem('Make a new access key (disconnects phones)', 'makeNewAccessKey')
    .addToUi();
}

/**
 * Creates any missing tabs with their headings and fills empty ones with the
 * starting data. Safe to run again: it never overwrites rows that exist.
 */
function setUpSheet() {
  const ss = SpreadsheetApp.getActive();
  const seeds = {
    Items: SEED_ITEMS.map((r, i) => [r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], i + 1, 'Y', r[8]]),
    Locations: SEED_LOCATIONS,
    Slots: SEED_SLOTS.map(([slotId, itemId]) => [slotId, itemId, slotId[0] === 'B' ? 'L1' : 'L2', Number(slotId.slice(2)), 'Y']),
    Settings: DEFAULT_SETTINGS,
  };

  Object.keys(TABS).forEach((name) => {
    const headers = TABS[name];
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      sheet.setFrozenRows(1);
    } else {
      // Add any column that is missing (e.g. after an update to this script).
      const have = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      headers.filter((h) => have.indexOf(h) === -1).forEach((h) => {
        sheet.getRange(1, sheet.getLastColumn() + 1).setValue(h).setFontWeight('bold');
      });
    }
    // Text columns that look like numbers (material numbers, slot codes)
    // stay as typed, so "7502765000" doesn't turn into 7.5E+09
    // and a phone number keeps its leading 0.
    ['MaterialNo', 'SlotID', 'CountID', 'ClientID', 'SendID', 'Value'].forEach((h) => {
      const col = headers.indexOf(h);
      if (col >= 0) sheet.getRange(2, col + 1, sheet.getMaxRows() - 1, 1).setNumberFormat('@');
    });
    DATES.forEach((h) => {
      const col = headers.indexOf(h);
      if (col >= 0) sheet.getRange(2, col + 1, sheet.getMaxRows() - 1, 1).setNumberFormat('d mmm yyyy h:mm');
    });
    // Formats first, then the starting rows, so the rows keep those formats.
    const rows = seeds[name];
    if (rows && sheet.getLastRow() === 1) {
      sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
    }
  });

  // Remove the empty "Sheet1" a new spreadsheet starts with.
  const blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(blank);

  getAccessKey_(); // makes one if there isn't one yet
  try {
    SpreadsheetApp.getUi().alert('Dialysis Buddy', 'The sheets are ready.\n\nNext: Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone). Then use Dialysis Buddy > Show connect code.', SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) { /* run from the editor: no dialog */ }
}

function getAccessKey_() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('ACCESS_KEY');
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    props.setProperty('ACCESS_KEY', key);
  }
  return key;
}

/** Lost phone? A new key stops the old one working. Reconnect the phone afterwards. */
function makeNewAccessKey() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.alert('Make a new access key?', 'Phones connected now will stop working until they are connected again with the new connect code.', ui.ButtonSet.OK_CANCEL);
  if (answer !== ui.Button.OK) return;
  PropertiesService.getScriptProperties().deleteProperty('ACCESS_KEY');
  getAccessKey_();
  showConnectCode();
}

/**
 * The web app's address, pasted once by Ron from Deploy > Manage deployments.
 * Why not ScriptApp.getService().getUrl()? With the newer deployments it can
 * return an address that doesn't match the real one (it gives "not found").
 */
function getWebAppUrl_(askAgain) {
  const props = PropertiesService.getScriptProperties();
  let url = askAgain ? '' : props.getProperty('WEB_APP_URL');
  if (url) return url;
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt('Web app address',
    'In the Apps Script editor: Deploy > Manage deployments. Copy the "Web app" URL (it ends in /exec) and paste it here.',
    ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return '';
  url = answer.getResponseText().trim();
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) {
    ui.alert('That doesn\'t look right', 'The address should start with https://script.google.com/ and end with /exec.', ui.ButtonSet.OK);
    return '';
  }
  props.setProperty('WEB_APP_URL', url);
  return url;
}

function changeWebAppUrl() {
  if (getWebAppUrl_(true)) showConnectCode();
}

/**
 * Shows the text to put in the "connect" QR code (or to paste into the app).
 * Format: DBC1|<web app URL>|<access key>
 */
/**
 * Run once (from the menu) after pasting a script that sends email:
 * Google asks the Sheet's owner to allow "Send email as you".
 */
function allowEmail() {
  const left = MailApp.getRemainingDailyQuota();
  const msg = 'Email is ready. Gmail will let this Sheet send ' + left + ' more emails today.\n\n' +
    'Reports go to: ' + (readSettings_().recipientEmail || '(no address yet: fill in RecipientEmail in the Settings tab)');
  try {
    SpreadsheetApp.getUi().alert('Dialysis Buddy', msg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) { console.log(msg); }
}

function showConnectCode() {
  const url = getWebAppUrl_(false);
  const ui = SpreadsheetApp.getUi();
  if (!url) return;
  const code = 'DBC1|' + url + '|' + getAccessKey_();
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:sans-serif;font-size:14px">' +
    '<p>Put this text in a QR code (e.g. in Zebra Designer), or copy it into the app: Settings &gt; Connection.</p>' +
    '<p style="color:#555">Web app address: ' + url + '<br>Wrong? Use Dialysis Buddy &gt; Change web app address.</p>' +
    '<textarea readonly style="width:100%;height:120px;font-size:13px" onclick="this.select()">' + code + '</textarea>' +
    '<p style="color:#a33">Keep it private: anyone with this code can read and change the stock counts.</p></div>'
  ).setWidth(460).setHeight(260);
  ui.showModalDialog(html, 'Dialysis Buddy connect code');
}

// ======================================================================
// Web app entry points
// ======================================================================

/** Opening the URL in a browser just shows that it is running. */
function doGet() {
  return ContentService.createTextOutput('Dialysis Buddy is running (' + APP_VERSION + ').');
}

/**
 * Every request from the app: { key, action, ...fields }.
 * The body is sent as text/plain to avoid a CORS "preflight", which
 * Apps Script can't answer.
 */
function doPost(e) {
  let result;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!keyMatches_(req.key)) {
      result = { ok: false, code: 'bad-key', message: 'This phone is not connected to the Sheet any more. Please scan the connect code again.' };
    } else {
      const handler = ACTIONS[req.action];
      if (!handler) {
        result = { ok: false, message: 'The app asked for something the Sheet doesn\'t know about. The Sheet\'s script may need updating.' };
      } else {
        result = Object.assign({ ok: true }, withLock_(req.action, () => handler(req)));
      }
    }
  } catch (err) {
    console.error(err && err.stack || err);
    result = { ok: false, message: (err && err.userMessage) || 'Something went wrong in the Sheet. Please try again.' };
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function keyMatches_(given) {
  const key = PropertiesService.getScriptProperties().getProperty('ACCESS_KEY');
  if (!key || typeof given !== 'string' || given.length !== key.length) return false;
  // Compare every character, so the time taken doesn't hint at the key.
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

// Two saves at the same moment (e.g. a retry racing the original) must not
// both append a row. Reads don't need the lock.
const READ_ONLY = ['ping', 'getState', 'getHistory'];
function withLock_(action, fn) {
  if (READ_ONLY.indexOf(action) >= 0) return fn();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function userError_(message) {
  const err = new Error(message);
  err.userMessage = message;
  return err;
}

// ======================================================================
// Actions (BUILD-BRIEF section 5)
// ======================================================================

const ACTIONS = {
  /** Used by the app's Connect button to check the URL and key. */
  ping() {
    return { version: APP_VERSION, sheetName: SpreadsheetApp.getActive().getName() };
  },

  /**
   * The tables the app needs to work out stock. Only the two latest counts
   * of each slot are sent: the sums use the latest, and the one before it
   * lets the phone show the right figure straight away after an Undo.
   */
  getState() {
    const counts = readTable_('Counts').rows
      .filter((c) => !c.undone)
      .sort((a, b) => (b.countedAt > a.countedAt ? 1 : -1));
    const perSlot = {};
    const recent = counts.filter((c) => {
      perSlot[c.slotId] = (perSlot[c.slotId] || 0) + 1;
      return perSlot[c.slotId] <= 2;
    });
    const sends = readTable_('Sends').rows.sort((a, b) => (b.sentAt > a.sentAt ? 1 : -1));
    return {
      items: readTable_('Items').rows,
      locations: readTable_('Locations').rows,
      slots: readTable_('Slots').rows,
      counts: recent,
      sends: sends.slice(0, 1),
      settings: readSettings_(),
    };
  },

  saveCount(req) {
    const slotId = String(req.slotId || '').toUpperCase();
    const clientId = String(req.clientId || '');
    if (!clientId) throw userError_('That count was missing its ID. Please count it again.');
    const table = readTable_('Counts');
    const existing = table.rows.filter((c) => c.clientId === clientId)[0];
    if (existing) return { count: existing }; // a retry: already saved

    const slot = readTable_('Slots').rows.filter((s) => s.slotId === slotId)[0];
    if (!slot) throw userError_('Label ' + slotId + ' isn\'t in the Sheet. Add it in the Slots tab.');
    const item = readTable_('Items').rows.filter((i) => i.itemId === slot.itemId)[0];
    const per = Number(item && item.unitsPerBox) || 1;
    const boxes = wholeNumber_(req.boxes);
    const loose = wholeNumber_(req.loose);
    const count = {
      countId: 'C' + Utilities.formatDate(new Date(), 'UTC', 'yyMMddHHmmss') + Math.floor(Math.random() * 1000),
      slotId: slotId,
      itemId: slot.itemId,
      boxes: boxes,
      loose: loose,
      total: boxes * per + loose,
      // The phone's time: the moment she counted, even if it synced later.
      countedAt: validDate_(req.countedAt) || new Date().toISOString(),
      undone: false,
      clientId: clientId,
    };
    appendRow_('Counts', count);
    return { count: count };
  },

  /** Undo by the phone's clientId (or the Sheet's CountID). */
  undoCount(req) {
    const id = String(req.clientId || req.countId || '');
    const table = readTable_('Counts');
    const row = table.rows.filter((c) => c.clientId === id || c.countId === id)[0];
    if (row) setCell_(table, row, 'Undone', 'Y');
    // Undoing a count the Sheet never got is fine: nothing to do.
    return { found: !!row };
  },

  getHistory(req) {
    const limit = Math.min(Number(req.limit) || 30, 200);
    const items = readTable_('Items').rows;
    const itemById = {};
    items.forEach((i) => { itemById[i.itemId] = i; });
    const lines = readTable_('SendLines').rows;
    const sends = readTable_('Sends').rows
      .sort((a, b) => (b.sentAt > a.sentAt ? 1 : -1))
      .map((s) => Object.assign({}, s, { lines: lines.filter((l) => l.sendId === s.sendId) }));
    const counts = readTable_('Counts').rows
      .sort((a, b) => (b.countedAt > a.countedAt ? 1 : -1))
      .slice(0, limit)
      .map((c) => Object.assign({}, c, { item: itemById[c.itemId] || null }));
    return { sends: sends, counts: counts, items: items };
  },

  /**
   * Emails the stock report and records it in Sends + SendLines.
   * The phone works out the figures (js/logic/stock.js) and sends one line
   * per item; this builds the email from them and the Items tab.
   * Idempotent on clientId: if the phone retries after a slow answer,
   * the email is not sent twice.
   */
  sendReport(req) {
    const clientId = String(req.clientId || '');
    if (!clientId) throw userError_('The report was missing its ID. Please try again.');
    const done = readTable_('Sends').rows.filter((s) => s.clientId === clientId)[0];
    if (done) return { send: done, again: true };

    const settings = readSettings_();
    const send = {
      sendId: 'S' + Utilities.formatDate(new Date(), 'UTC', 'yyMMddHHmmss') + Math.floor(Math.random() * 1000),
      sentAt: new Date().toISOString(),
      sentTo: recipients_(settings).to,
      note: String(req.note || '').slice(0, 300),
      clientId: clientId,
    };
    const lines = (req.lines || []).map((l) => ({
      sendId: send.sendId,
      itemId: String(l.itemId),
      boxes: wholeNumber_(l.boxes),
      loose: wholeNumber_(l.loose),
      total: wholeNumber_(l.total),
      lastCounted: l.lastCounted ? validDate_(l.lastCounted) || '' : '',
      fresh: !!l.fresh,
    }));
    if (!lines.length) throw userError_('There are no items to send.');
    send.itemsFresh = lines.filter((l) => l.fresh).length;
    send.itemsCarried = lines.length - send.itemsFresh;

    // Email first: if it fails, nothing is recorded and she can try again.
    sendReportEmail_(send, lines, settings, null);
    appendRow_('Sends', send);
    appendRows_('SendLines', lines);
    return { send: send };
  },

  /** Sends a past report again, to today's recipient, marked as a copy. */
  resendReport(req) {
    const send = readTable_('Sends').rows.filter((s) => s.sendId === req.sendId)[0];
    if (!send) throw userError_('That report could not be found in the Sheet.');
    const lines = readTable_('SendLines').rows.filter((l) => l.sendId === send.sendId);
    const settings = readSettings_();
    sendReportEmail_(send, lines, settings, { copy: true });
    return { sentTo: recipients_(settings).to };
  },

  saveSettings(req) {
    const s = req.settings || {};
    const sheet = getSheet_('Settings');
    const values = sheet.getDataRange().getValues();
    Object.keys(s).forEach((camel) => {
      const key = camel.charAt(0).toUpperCase() + camel.slice(1);
      let r = -1;
      for (let i = 1; i < values.length; i++) if (values[i][0] === key) r = i;
      if (r >= 0) {
        sheet.getRange(r + 1, 2).setValue(s[camel]);
      } else {
        sheet.appendRow([key, s[camel]]);
        values.push([key, s[camel]]);
      }
    });
    return { settings: readSettings_() };
  },

  saveItem(req) {
    const item = req.item || {};
    const table = readTable_('Items');
    if (item.itemId) {
      const row = table.rows.filter((i) => i.itemId === item.itemId)[0];
      if (!row) throw userError_('That item isn\'t in the Sheet any more.');
      updateRow_(table, row, item);
      return { item: Object.assign({}, row, item) };
    }
    const n = table.rows.reduce((m, i) => Math.max(m, Number(String(i.itemId).replace(/\D/g, '')) || 0), 0) + 1;
    const created = Object.assign({ stockItem: true, active: true }, item, {
      itemId: 'I' + (n < 10 ? '0' : '') + n,
      formOrder: table.rows.reduce((m, i) => Math.max(m, Number(i.formOrder) || 0), 0) + 1,
    });
    appendRow_('Items', created);
    return { item: created };
  },

  saveSlot(req) {
    const slot = req.slot || {};
    const table = readTable_('Slots');
    const existing = slot.slotId && table.rows.filter((s) => s.slotId === slot.slotId)[0];
    if (existing) {
      updateRow_(table, existing, slot);
      return { slot: Object.assign({}, existing, slot) };
    }
    const loc = readTable_('Locations').rows.filter((l) => l.locationId === slot.locationId)[0];
    if (!loc) throw userError_('That place isn\'t in the Sheet.');
    const mine = table.rows.filter((s) => s.locationId === slot.locationId);
    const next = mine.reduce((m, s) => Math.max(m, Number(String(s.slotId).split('-')[1]) || 0), 0) + 1;
    const created = Object.assign({}, slot, {
      slotId: loc.prefix + '-' + (next < 10 ? '0' : '') + next,
      shelfOrder: mine.reduce((m, s) => Math.max(m, Number(s.shelfOrder) || 0), 0) + 1,
      active: true,
    });
    appendRow_('Slots', created);
    return { slot: created };
  },

  reorderSlots(req) {
    const ids = req.slotIds || [];
    const table = readTable_('Slots');
    const col = table.headers.indexOf('ShelfOrder');
    // Write the whole column at once: one call instead of one per row.
    const values = table.rows.map((s) => {
      const at = ids.indexOf(s.slotId);
      return [at >= 0 ? at + 1 : s.shelfOrder];
    });
    if (values.length) table.sheet.getRange(2, col + 1, values.length, 1).setValues(values);
    return {};
  },
};

// ======================================================================
// Reading and writing tabs
// ======================================================================

function getSheet_(name) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sheet) throw userError_('The Sheet is missing its "' + name + '" tab. Run Dialysis Buddy > Set up sheets.');
  return sheet;
}

/** "UnitsPerBox" -> "unitsPerBox", "ItemID" -> "itemId". */
function camel_(header) {
  const h = String(header).replace(/ID$/, 'Id');
  return h.charAt(0).toLowerCase() + h.slice(1);
}

function fromCell_(header, value) {
  if (YES_NO.indexOf(header) >= 0) return String(value).trim().toUpperCase().charAt(0) === 'Y';
  if (DATES.indexOf(header) >= 0) {
    if (value instanceof Date) return value.toISOString();
    return value ? String(value) : '';
  }
  if (value instanceof Date) return value.toISOString();
  return value;
}

function toCell_(header, value) {
  if (YES_NO.indexOf(header) >= 0) return value ? 'Y' : 'N';
  if (DATES.indexOf(header) >= 0) return value ? new Date(value) : '';
  return value === undefined || value === null ? '' : value;
}

/** A tab as { sheet, headers, rows }. Each row object remembers its sheet row number. */
function readTable_(name) {
  const sheet = getSheet_(name);
  const values = sheet.getDataRange().getValues();
  const headers = values[0] || [];
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    if (values[r].every((v) => v === '' || v === null)) continue; // skip blank rows
    const obj = {};
    headers.forEach((h, c) => { if (h) obj[camel_(h)] = fromCell_(h, values[r][c]); });
    Object.defineProperty(obj, '_row', { value: r + 1, enumerable: false });
    rows.push(obj);
  }
  return { sheet: sheet, headers: headers, rows: rows };
}

function appendRow_(name, obj) {
  appendRows_(name, [obj]);
}

/** Adds rows in one go. Adds any column the tab is missing first
 *  (e.g. ClientID after an update), so nothing is silently dropped. */
function appendRows_(name, objs) {
  if (!objs.length) return;
  const sheet = getSheet_(name);
  let headers = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
  (TABS[name] || []).filter((h) => headers.indexOf(h) === -1).forEach((h) => {
    sheet.getRange(1, headers.length + 1).setValue(h).setFontWeight('bold');
    headers = headers.concat([h]);
  });
  const values = objs.map((obj) => headers.map((h) => toCell_(h, obj[camel_(h)])));
  sheet.getRange(sheet.getLastRow() + 1, 1, values.length, headers.length).setValues(values);
}

function updateRow_(table, row, changes) {
  const values = table.headers.map((h) => {
    const k = camel_(h);
    return toCell_(h, Object.prototype.hasOwnProperty.call(changes, k) ? changes[k] : row[k]);
  });
  table.sheet.getRange(row._row, 1, 1, values.length).setValues([values]);
}

function setCell_(table, row, header, value) {
  table.sheet.getRange(row._row, table.headers.indexOf(header) + 1).setValue(value);
}

/** Settings tab as { recipientEmail: ..., lowWeeksThreshold: ... }. */
function readSettings_() {
  const out = {};
  readTable_('Settings').rows.forEach((r) => {
    if (r.key) out[camel_(r.key)] = r.value;
  });
  return out;
}

function wholeNumber_(v) {
  const n = Math.floor(Number(v));
  return isFinite(n) && n > 0 ? Math.min(n, 99999) : 0;
}

function validDate_(v) {
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

// ======================================================================
// The report email (BUILD-BRIEF section 6, docs/Sample-Stock-Report-Email.html)
// ======================================================================

function recipients_(settings) {
  const to = String(settings.recipientEmail || '').trim();
  const cc = String(settings.ccEmail || '').trim();
  const looksOk = (a) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(a);
  if (!to) throw userError_('There is no email address to send to yet. Add it in Settings, under "Their email".');
  if (!looksOk(to)) throw userError_('The email address in Settings doesn\'t look right: ' + to);
  if (cc && !looksOk(cc)) throw userError_('The "Copy to" address in Settings doesn\'t look right: ' + cc);
  return { to: to, cc: cc };
}

function sendReportEmail_(send, lines, settings, opts) {
  const copy = !!(opts && opts.copy);
  const who = recipients_(settings);
  if (MailApp.getRemainingDailyQuota() < 1) {
    throw userError_('Gmail\'s limit for today has been reached. Please try again tomorrow.');
  }
  const report = buildReport_(send, lines, settings, copy);
  const message = {
    to: who.to,
    subject: report.subject,
    body: report.text,
    htmlBody: report.html,
    name: String(settings.patientName || 'Dialysis Buddy'),
    attachments: [Utilities.newBlob(report.csv, 'text/csv', report.csvName)],
  };
  if (who.cc) message.cc = who.cc;
  try {
    MailApp.sendEmail(message);
  } catch (err) {
    console.error(err && err.stack || err);
    throw userError_('The email couldn\'t be sent. Ask your helper to open the Sheet and choose Dialysis Buddy > Allow sending email.');
  }
}

/** Subject, HTML body, plain-text body and CSV for one report. */
function buildReport_(send, lines, settings, copy) {
  const tz = Session.getScriptTimeZone();
  const day = (iso) => (iso ? Utilities.formatDate(new Date(iso), tz, 'd MMM yyyy') : '');
  const shortDay = (iso) => (iso ? Utilities.formatDate(new Date(iso), tz, 'd MMM') : '');
  const patient = String(settings.patientName || '');
  const customer = String(settings.customerNumber || '');
  const phone = String(settings.phone || '');
  const sentDay = day(send.sentAt);

  // Items in the form's order, grouped by section (Main, then ZDO Process).
  const itemById = {};
  readTable_('Items').rows.forEach((i) => { itemById[i.itemId] = i; });
  const rows = lines
    .map((l) => ({ line: l, item: itemById[l.itemId] || { name: l.itemId, section: 'Main', unitsPerBox: 1, formOrder: 9999 } }))
    .sort((a, b) => (Number(a.item.formOrder) || 0) - (Number(b.item.formOrder) || 0));
  const sections = [];
  rows.forEach((r) => {
    const name = String(r.item.section || 'Main');
    let sec = sections.filter((x) => x.name === name)[0];
    if (!sec) { sec = { name: name, rows: [] }; sections.push(sec); }
    sec.rows.push(r);
  });

  // One row's cells, shared by the table, the text and the CSV.
  const cells = (r) => {
    const per = Number(r.item.unitsPerBox) || 1;
    const counted = !!r.line.lastCounted;
    return {
      material: String(r.item.materialNo || ''),
      name: String(r.item.name || ''),
      per: per,
      // Items that come singly have no "boxes" figure, like the paper form.
      boxes: counted && per > 1 ? String(r.line.boxes) : '',
      eaches: counted ? String(per > 1 ? r.line.loose : r.line.total) : '',
      last: counted ? shortDay(r.line.lastCounted) : 'Not counted',
      lastFull: counted ? day(r.line.lastCounted) : '',
      fresh: !!r.line.fresh,
      script: [r.item.scriptQty, r.item.scriptPeriod].filter((v) => v !== '' && v !== null && v !== undefined).join(' '),
    };
  };

  const fresh = lines.filter((l) => l.fresh).length;
  const carried = lines.filter((l) => !l.fresh);
  const oldest = carried.map((l) => l.lastCounted).filter(String).sort()[0];
  const summary = fresh + ' of ' + lines.length + ' items counted since last report.' +
    (carried.length ? ' ' + carried.length + ' carried forward' + (oldest ? ' (oldest ' + shortDay(oldest) + ')' : '') + '.' : '');

  const subject = ['Home Patient Stocktake', patient, customer ? 'Customer ' + customer : '', sentDay]
    .filter(String).join(' - ') + (copy ? ' (copy)' : '');

  // ---- HTML: inline styles only, email apps drop <style> blocks ----
  const td = 'border:1px solid #bbb;padding:6px 8px;font-size:14px;';
  const th = 'border:1px solid #bbb;padding:6px 8px;font-size:13px;background:#f3f3f3;text-align:left;';
  const heads = ['Material #', 'Description', 'Units per box', 'Stock on hand (boxes)', 'Stock on hand (eaches)', 'Last counted', 'Script / usage'];
  const info = [['Patient', patient], ['Customer number', customer], ['Date sent', sentDay], ['Summary', summary]];
  if (send.note) info.push(['Note', send.note]);
  let html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#222;">';
  if (copy) html += '<p style="font-size:13px;color:#555;">This is a copy of the report first sent on ' + esc_(sentDay) + '.</p>';
  html += '<p>Hello,</p><p>Please find my current stock on hand below.</p>';
  html += '<table style="border-collapse:collapse;font-size:14px;margin-bottom:12px;">' +
    info.filter((r) => r[1]).map((r) => '<tr><td style="padding:2px 12px 2px 0;color:#555;">' + esc_(r[0]) + '</td><td>' + esc_(r[1]) + '</td></tr>').join('') +
    '</table>';
  html += '<table style="border-collapse:collapse;"><tr>' + heads.map((h) => '<th style="' + th + '">' + esc_(h) + '</th>').join('') + '</tr>';
  sections.forEach((sec) => {
    html += '<tr><td colspan="7" style="padding:6px 8px;background:#1f4e9c;color:#fff;font-weight:bold;font-size:13px;">' + esc_(sec.name) + '</td></tr>';
    sec.rows.forEach((r) => {
      const c = cells(r);
      // Not recounted since the last report: orange AND a star, so it
      // doesn't rely on colour alone.
      const last = c.fresh
        ? '<td style="' + td + '">' + esc_(c.last) + '</td>'
        : '<td style="' + td + 'color:#b06000;font-weight:bold;">' + esc_(c.last) + ' *</td>';
      html += '<tr><td style="' + td + '">' + esc_(c.material) + '</td><td style="' + td + '">' + esc_(c.name) + '</td>' +
        '<td style="' + td + '" align="right">' + c.per + '</td><td style="' + td + '" align="right">' + esc_(c.boxes) + '</td>' +
        '<td style="' + td + '" align="right">' + esc_(c.eaches) + '</td>' + last + '<td style="' + td + '">' + esc_(c.script) + '</td></tr>';
    });
  });
  html += '</table>';
  html += '<p style="font-size:13px;color:#555;">' +
    (carried.length ? '* Not counted since the last report: the figure shown is the last count.<br>' : '') +
    'A CSV copy is attached.</p>';
  html += '<p>Thanks,<br>' + [patient, phone].filter(String).map(esc_).join('<br>') + '</p>';
  html += '<p style="font-size:11px;color:#999;">Sent from Dialysis Buddy</p></div>';

  // ---- Plain text, for email apps that don't show HTML ----
  const text = [];
  if (copy) text.push('This is a copy of the report first sent on ' + sentDay + '.', '');
  text.push('Hello,', '', 'Please find my current stock on hand below.', '');
  info.filter((r) => r[1]).forEach((r) => text.push(r[0] + ': ' + r[1]));
  sections.forEach((sec) => {
    text.push('', sec.name.toUpperCase());
    sec.rows.forEach((r) => {
      const c = cells(r);
      const boxes = c.boxes === '1' ? '1 box' : c.boxes + ' boxes';
      const stock = c.eaches === '' ? 'not counted'
        : c.boxes !== '' ? boxes + ' + ' + c.eaches + ' (' + c.per + ' per box), counted ' + c.last
        : c.eaches + ', counted ' + c.last;
      text.push(c.material + '  ' + c.name + ': ' + stock + (c.fresh ? '' : ' *'));
    });
  });
  text.push('');
  if (carried.length) text.push('* Not counted since the last report: the figure shown is the last count.');
  text.push('A CSV copy is attached.', '', 'Thanks,');
  [patient, phone].filter(String).forEach((v) => text.push(v));

  // ---- CSV: the same columns, plus the section and a Yes/No for "fresh" ----
  const csvRows = [['Section'].concat(heads.slice(0, 6), ['Counted since last report', 'Script / usage'])];
  sections.forEach((sec) => sec.rows.forEach((r) => {
    const c = cells(r);
    csvRows.push([sec.name, c.material, c.name, c.per, c.boxes, c.eaches, c.lastFull, c.fresh ? 'Yes' : 'No', c.script]);
  }));
  // The BOM at the start helps Excel read it as UTF-8.
  const csv = '\ufeff' + csvRows.map((r) => r.map(csvCell_).join(',')).join('\r\n') + '\r\n';
  const csvName = 'Stocktake ' + Utilities.formatDate(new Date(send.sentAt), tz, 'yyyy-MM-dd') + '.csv';

  return { subject: subject, html: html, text: text.join('\n'), csv: csv, csvName: csvName };
}

function esc_(v) {
  return String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function csvCell_(v) {
  const s = String(v === null || v === undefined ? '' : v);
  return '"' + s.replace(/"/g, '""') + '"';
}
