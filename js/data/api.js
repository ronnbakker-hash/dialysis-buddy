/*
  The one place screens get data from.

  Milestone 1: everything goes to the demo backend (fake data kept on the
  phone). Milestone 3 adds the Apps Script backend here: when Settings holds
  a script URL + key (and the page is not opened with ?demo=1), calls will
  go to Google instead. Screens won't need to change.
*/
import * as demo from './demo-backend.js';

const backend = demo;

export const isDemo = () => backend === demo;

export const getState = () => backend.getState();
export const saveCount = (args) => backend.saveCount(args);
export const undoCount = (args) => backend.undoCount(args);
export const previewSend = () => backend.previewSend();
export const sendReport = (args) => backend.sendReport(args);
export const resendReport = (args) => backend.resendReport(args);
export const getHistory = (args) => backend.getHistory(args);
export const saveItem = (item) => backend.saveItem(item);
export const saveSlot = (slot) => backend.saveSlot(slot);
export const reorderSlots = (args) => backend.reorderSlots(args);
export const saveSettings = (s) => backend.saveSettings(s);
export const resetDemo = () => demo.resetDemo();
