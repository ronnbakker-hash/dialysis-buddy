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
  const { settings: s } = await api.getState();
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
        <button type="submit" class="btn btn--primary">Save report details</button>
      </form>

      <section class="settings-group" aria-labelledby="h-conn">
        <h2 id="h-conn">Connection</h2>
        <p class="banner banner--info">${api.isDemo()
          ? 'Not connected. The app is using made-up demo data. Connecting to your Google Sheet comes in a later version.'
          : 'Connected to your Google Sheet.'}</p>
        <button type="button" class="btn" disabled aria-disabled="true">${icons.scan()} Scan a connect code</button>
        ${api.isDemo() ? html`<button type="button" class="btn btn--danger" id="reset-demo">Reset demo data</button>` : ''}
      </section>
    </div>`;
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
    await api.saveSettings(data);
    showToast('Report details saved.');
  });

  qs('#reset-demo', root)?.addEventListener('click', async () => {
    if (!confirm('Put the demo data back to how it started? Demo counts you made will be cleared.')) return;
    api.resetDemo();
    showToast('Demo data reset.');
    refresh();
  });

  return () => root.removeEventListener('change', onChange);
}

