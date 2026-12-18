/*
  The one place screens get data from.

  - Connected to a Google Sheet (Settings > Connection): the Sheet backend.
  - Not connected, or opened with ?demo=1: the demo backend (made-up data
    kept on this phone).
  Both answer the same functions with the same shapes, so screens don't
  need to know which one they're talking to.
*/
import * as demo from './demo-backend.js';
import * as sheet from './sheet-backend.js';
import { getConnection, setConnection, clearConnection, parseConnectCode, demoForced } from './connection.js';

function backend() {
  return getConnection() && !demoForced() ? sheet : demo;
}

export const isDemo = () => backend() === demo;
export const isConnected = () => !!getConnection();
export const connectionInfo = () => getConnection();

export async function getState() {
  const b = backend();
  if (b === sheet) sheet.startSync();
  const state = await b.getState();
  state.sync = state.sync || { pending: 0, problems: [], offline: false };
  return state;
}
export const saveCount = (args) => backend().saveCount(args);
export const undoCount = (args) => backend().undoCount(args);
export const previewSend = () => backend().previewSend();
export const sendReport = (args) => backend().sendReport(args);
export const resendReport = (args) => backend().resendReport(args);
export const getHistory = (args) => backend().getHistory(args);
export const saveItem = (item) => backend().saveItem(item);
export const saveSlot = (slot) => backend().saveSlot(slot);
export const reorderSlots = (args) => backend().reorderSlots(args);
export const saveSettings = (s) => backend().saveSettings(s);
export const resetDemo = () => demo.resetDemo();
export const syncNow = () => sheet.flush();

/**
 * Connect this phone using the text of a connect code (DBC1|url|key).
 * Checks it with the Sheet first; throws a plain message if it doesn't work.
 */
export async function connect(codeText) {
  const conn = parseConnectCode(codeText);
  const { sheetName } = await sheet.testConnection(conn);
  setConnection({ ...conn, sheetName });
  await sheet.reset();
  sheet.startSync();
  return { sheetName };
}

export async function checkConnection() {
  const conn = getConnection();
  if (!conn) throw new Error('This phone isn\'t connected to a Sheet.');
  return sheet.testConnection(conn);
}

export const getSyncStatus = () => sheet.syncStatus();

export async function disconnect() {
  clearConnection();
  await sheet.reset();
}
