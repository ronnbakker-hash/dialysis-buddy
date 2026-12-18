/*
  Screen 7: Settings.
  - Display (this phone): theme and text size. Applied the moment you tap.
  - Report details (stored in the household's Sheet): recipient, patient
    details, helper's name and phone, low-stock threshold.
  - Connection to the Sheet (Milestone 3; shown as not connected for now).
  - Links to History and Items and places.
*/
import { html, qs } from '../ui/dom.js';
import { icons } from '../ui/icons.js';
import { topbar } from '../ui/parts.js';
import { showToast } from '../ui/toast.js';
import { withBusy } from '../ui/busy.js';
import { getPrefs, setPref } from '../prefs.js';
import { refresh } from '../router.js';
import * as api from '../data/api.js';

export const title = 'Settings';

function seg(name, legend, options, current) {
  return html`
    <fieldset>
      <legend>${legend}</legend>
      <div class="seg">
        ${options.map(([value, label, style]) => html`
          <label${style ? html` style="${style}"` : ''}><input type="radio" name="${name}" value="${value}" ${value === current ? 'checked' : ''}>${label}</label>`)}
      </div>
    </fieldset>`;
}

function field(name, label, value, { type = 'text', hint = '', inputmode = '', autocomplete = 'off' } = {}) {
  return html`
    <div class="field">
      <label class="field-label" for="${name}">${label}</label>
      <input class="input" id="${name}" name="${name}" type="${type}" value="${value ?? ''}"
        ${inputmode ? html`inputmode="${inputmode}"` : ''} autocomplete="${autocomplete}">
      ${hint ? html`<span class="hint">${hint}</span>` : ''}
    </div>`;
}

export async function render() {
  // Settings must always open, even when the Sheet can't be reached:
  // it's where a broken connection gets fixed.
  let s = {};
  let problem = '';
  try {
    ({ settings: s } = await api.getState());
  } catch (err) {
    problem = err.message || 'Can\'t reach the Google Sheet.';
  }
  const prefs = getPrefs();
  return html`
    <div class="screen">
      ${topbar('Settings', '#/', 'Back to home')}

      <section class="settings-group" aria-labelledby="h-display">
        <h2 id="h-display">Display</h2>
        ${seg('theme', 'Theme', [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Auto']], prefs.theme)}
        <p class="hint" style="margin-top: -0.5rem">Auto follows the phone's own light or dark setting.</p>
        ${seg('textSize', 'Text size', [
          ['normal', 'Normal', 'font-size: 1rem'],
          ['large', 'Large', 'font-size: 1.125rem'],
          ['xlarge', 'Extra large', 'font-size: 1.25rem'],
        ], prefs.textSize)}
      </section>

      <section class="settings-group" aria-labelledby="h-more">
        <h2 id="h-more">More</h2>
        <a class="menu-link" href="#/history">${icons.history()}<span>History</span>${icons.chevron()}</a>
        <a class="menu-link" href="#/items">${icons.list()}<span>Items and places</span>${icons.chevron()}</a>
      </section>

      <form id="report-form" class="settings-group" aria-labelledby="h-report" novalidate>
        <h2 id="h-report">Report details</h2>
        ${field('recipientName', 'Send reports to (name)', s.recipientName, { hint: 'e.g. Fresenius Customer Care' })}
        ${field('recipientEmail', 'Their email', s.recipientEmail, { type: 'email', inputmode: 'email' })}
        ${field('ccEmail', 'Copy to (optional)', s.ccEmail, { type: 'email', inputmode: 'email' })}
        ${field('patientName', 'Patient name', s.patientName)}
        ${field('customerNumber', 'Customer number', s.customerNumber, { inputmode: 'numeric' })}
        ${field('phone', 'Patient phone', s.phone, { type: 'tel', inputmode: 'tel' })}
        ${field('helperName', 'Helper name', s.helperName, { hint: 'Shown as "Need help? Call …" on the home screen.' })}
        ${field('helperPhone', 'Helper phone', s.helperPhone, { type: 'tel', inputmode: 'tel' })}
        ${field('lowWeeksThreshold', 'Warn when stock is under (weeks)', s.lowWeeksThreshold, { type: 'number', inputmode: 'numeric' })}
        <button type="submit" class="btn btn--primary" id="save-report">Save report details</button>
      </form>

      ${connectionSection(problem)}
    </div>`;
}

function connectionSection(problem) {
  const conn = api.connectionInfo();
  if (conn) {
    return html`
      <section class="settings-group" aria-labelledby="h-conn">
        <h2 id="h-conn">Connection</h2>
        ${problem ? html`<p class="banner banner--warn">${icons.warn({ size: 22 })}<span>${problem}</span></p>`
          : html`<p class="banner banner--ok">${icons.check({ size: 22 })}<span>Connected to the Google Sheet${conn.sheetName ? html` “${conn.sheetName}”` : ''}.</span></p>`}
        <button type="button" class="btn" id="check-conn">Check the connection</button>
        <a class="btn" href="#/scan">${icons.scan()} Scan a new connect code</a>
        <button type="button" class="btn btn--danger" id="disconnect">Disconnect this phone</button>
      </section>`;
  }
  return html`
    <section class="settings-group" aria-labelledby="h-conn">
      <h2 id="h-conn">Connection</h2>
      <p class="banner banner--info">Not connected. The app is showing made-up demo data.</p>
      <a class="btn btn--primary" href="#/scan">${icons.scan()} Scan a connect code</a>
      <form id="connect-form" class="field" novalidate>
        <label class="field-label" for="connect-code">Or paste the connect code</label>
        <textarea class="input" id="connect-code" name="code" rows="3" autocomplete="off" spellcheck="false"
          placeholder="DBC1|https://script.google.com/…|…"></textarea>
        <span class="hint">Your helper gets this from the Sheet: Dialysis Buddy menu, Show connect code.</span>
        <button type="submit" class="btn" id="connect-btn">Connect</button>
      </form>
      <button type="button" class="btn btn--danger" id="reset-demo">Reset demo data</button>
    </section>`;
}

export function mount(root) {
  // Display choices apply straight away, no Save needed.
  const onChange = (e) => {
    if (e.target.name === 'theme' || e.target.name === 'textSize') {
      setPref(e.target.name, e.target.value);
    }
  };
  root.addEventListener('change', onChange);

  qs('#report-form', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    data.lowWeeksThreshold = Math.max(1, Number(data.lowWeeksThreshold) || 2);
    await withBusy(qs('#save-report', root), 'Saving…', async () => {
      try {
        await api.saveSettings(data);
        showToast('Report details saved.');
      } catch (err) {
        showToast(err.message || 'Could not save. Please try again.');
      }
    });
  });

  qs('#connect-form', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    let ok = false;
    await withBusy(qs('#connect-btn', root), 'Connecting…', async () => {
      try {
        const { sheetName } = await api.connect(qs('#connect-code', root).value);
        showToast(`Connected to ${sheetName || 'your Google Sheet'}.`);
        ok = true;
      } catch (err) {
        showToast(err.message || 'Could not connect. Please check the code.');
      }
    });
    if (ok) refresh();
  });

  qs('#check-conn', root)?.addEventListener('click', async (e) => {
    await withBusy(e.currentTarget, 'Checking…', async () => {
      try {
        const { sheetName } = await api.checkConnection();
        showToast(`All good: connected to ${sheetName}.`);
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  qs('#disconnect', root)?.addEventListener('click', async () => {
    const { pending } = (await api.getSyncStatus()) || {};
    const warning = pending
      ? `${pending} count(s) haven't reached the Sheet yet and would stay on this phone. Disconnect anyway?`
      : 'Disconnect this phone from the Google Sheet? The counts in the Sheet are kept. You can connect again with the connect code.';
    if (!confirm(warning)) return;
    await api.disconnect();
    showToast('Disconnected. The app is showing demo data.');
    refresh();
  });

  qs('#reset-demo', root)?.addEventListener('click', async () => {
    if (!confirm('Put the demo data back to how it started? Demo counts you made will be cleared.')) return;
    api.resetDemo();
    showToast('Demo data reset.');
    refresh();
  });

  return () => root.removeEventListener('change', onChange);
}

