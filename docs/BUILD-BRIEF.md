# Dialysis Buddy: Build Brief for Version 1

*18 Dec 2026. Companion to `Stocktake-App-Scope-Draft.md` (v1.4), which holds the full scope and the reasons behind each decision. This brief is what to build first and how.*

## 1. What version 1 does
1. The patient counts supply items any time, by scanning a QR label on a cubby hole or tapping the item in a list.
2. Each count is saved straight away (boxes + loose units) with its date.
3. When asked, she sends a stock report: every active item with its current count and last-counted date, as an HTML table in an email from her own Gmail to Fresenius, with a CSV attached.
4. Everything is stored in her own Google Sheet, so history is kept.

**Not in version 1** (design the data so they fit later): session kit / "log a session" (v1.5), delivery recording, cleaning schedule, health readings, expiry dates, multiple households' setup kit.

## 2. Users and devices
- Patient: Android phone, Chrome, home Wi-Fi. Compromised eyesight. Tablet is a bonus, not a target.
- Ron: sets up items, prints labels, supports remotely by having edit access to her Sheet.
- Trial runs first on **Ron's** Google account; then moves to the patient's account (a new copy of the Sheet + script, reconnected in Settings).

## 3. Architecture
```
Android Chrome (PWA, GitHub Pages)
   │  fetch POST (JSON as text/plain)
   ▼
Google Apps Script web app  ──►  Household Google Sheet (tabs below)
   │
   └─► MailApp: HTML email + CSV to the recipient in Settings
```
- **PWA:** `manifest.webmanifest` + service worker caching the app shell, so it opens fast and installs to the home screen. Updates apply on next open, never mid-count.
- **Apps Script web app:** deployed "Execute as: me", "Who has access: Anyone". Single `doPost(e)` endpoint with an `action` field.
  - Send the body as `Content-Type: text/plain` to avoid a CORS preflight (Apps Script can't answer OPTIONS). Return JSON with `ContentService`.
- **Connection / security:** each household's script has a random **access key** in Script Properties. The app stores `{scriptUrl, key}` (entered once in Settings, ideally by scanning a "connect" QR code Ron prints). Every request includes the key; the script rejects requests without it. The key can be changed to revoke a lost phone.
- **Local storage:** IndexedDB holds the cached item list and a queue of counts not yet confirmed by the server. Counts show as saved immediately; the queue syncs in the background and on next open. (Full offline mode is not needed; this just means a Wi-Fi blip loses nothing.)

## 4. Google Sheet tabs (template)
| Tab | Columns |
|---|---|
| **Items** | ItemID, MaterialNo, Name, Section (Main / ZDO Process), UnitsPerBox, ScriptQty, ScriptPeriod (Weekly / Monthly / Every 3 months / Every 6 months), StockItem (Y/N), FormOrder, Active (Y/N), Notes |
| **Locations** | LocationID, Name, Prefix (B, S), RouteOrder |
| **Slots** | SlotID (e.g. `B-03`), ItemID, LocationID, ShelfOrder, Active |
| **Counts** | CountID, SlotID, ItemID, Boxes, Loose, Total, CountedAt, Undone (Y/N) |
| **Sends** | SendID, SentAt, SentTo, Note, ItemsFresh, ItemsCarried |
| **SendLines** | SendID, ItemID, Total, Boxes, Loose, LastCounted |
| **Settings** | Key, Value: RecipientEmail, CcEmail, PatientName, CustomerNumber, Phone, LowWeeksThreshold (default 2), DeliveryFrequency |
| *(v1.5)* Kits, KitLines, Usage | see scope doc §7 |

- **Current stock** for a slot = its latest non-undone count. Item stock = sum over its active slots.
- **Weeks left** = item stock ÷ weekly usage, where weekly usage comes from ScriptQty/ScriptPeriod (monthly ÷ 4.33, 3-monthly ÷ 13, 6-monthly ÷ 26). Below `LowWeeksThreshold` = Low.
- **"Fresh"** = counted since the last send.
- Seed **Items** from `Dialysis-Buddy-Starter-Item-List.csv` (19 stock items; freight and lid opener are `StockItem = N` and never appear in the app or report).

## 5. API (Apps Script `doPost`, `action` field)
| action | in | out |
|---|---|---|
| `getState` | — | items, locations, slots (with current counts, last counted, fresh flag, weeks left), settings (safe subset), lastSend |
| `saveCount` | slotId, boxes, loose, clientId, countedAt | saved count (idempotent on `clientId`, so retries don't double-save) |
| `undoCount` | countId | ok |
| `previewSend` | — | summary: counted since last send, carried forward, oldest date, low items, zero items, uncounted list |
| `sendReport` | note | sendId; sends email; writes Sends + SendLines |
| `getHistory` | limit | past sends, recent counts |
| `saveItem` / `saveSlot` / `reorderSlots` | item / slot fields / ordered SlotIDs | ok (item management screens) |

Errors come back as `{ok:false, message:"plain-English message"}`.

## 6. The report email
- Match `Sample-Stock-Report-Email.html`: header block (patient name, customer number, date, summary line, note), then a table in the Fresenius form's order and sections: Material #, Description, Units per box, Stock on hand (boxes), Stock on hand (eaches), Last counted (highlighted if not fresh), Script/usage. CSV attached with the same columns.
- Inline CSS only (email clients strip `<style>`). Include a plain-text fallback body.
- Subject: `Home Patient Stocktake – {PatientName} – Customer {CustomerNumber} – {date}`.
- Use `MailApp.sendEmail({to, cc, subject, htmlBody, body, attachments})`. Check the remaining daily quota and show a friendly message if exceeded.

## 7. Screens (see `screens/`)
0. **Home:** status card (last report date, low items, fresh count), big **Stocktake** tile, **Dialysis session** and **Cleaning schedule** tiles as disabled "Coming soon". Settings button. "Need help? Call Ron." *(Ron has noted an "Amend Session list" idea on Home for v1.5; not in v1.)*
1. **Stock list:** location tabs All / Bedroom / Shed (open on last used), "Show not counted only" toggle, rows with slot code, name (wraps, never truncates), status (✓ Counted {date} / ○ Not counted · {date} / ▲ Low · about N weeks), total + box/loose split. Send button top right, big Scan button bottom.
2. **Scan:** live camera with frame, hint text, Torch button, beep + vibrate on a good read, then open Count entry for that slot. Unknown or non-`DB:` code → clear message, stay on the scanner.
3. **Count entry:** item name, location · slot · units per box, last count, big −/+ steppers for full boxes and loose (tap the number to type), live total and weeks left. **Save and scan next** / **Save and back to list**. Undo toast after saving.
4. **Send confirmation:** summary with icons, show/hide uncounted list, optional note, recipient line, **Send report** / **Not yet, keep counting**. Then a success screen.
5. **History:** past sends (tap to view / resend), recent counts.
6. **Items and locations:** list per location, drag (or up/down buttons) to reorder, edit item, add item/slot, deactivate.
7. **Settings:** connection (scan connect QR or paste URL + key), theme (Dark / Light / Auto), text size (Normal / Large / Extra large), recipient, patient details, low threshold.

## 8. QR labels
- Payload: `DB:{SlotID}`, e.g. `DB:B-03`. Prefix letter = location. Product name printed as text under the code on the Zebra label (made in Zebra Designer Essentials).
- Scanning: use the browser **BarcodeDetector** API (supported in Android Chrome); fall back to a bundled JS QR library if unavailable. Torch via `track.applyConstraints({advanced:[{torch:true}]})` where supported; hide the button if not.
- Screen Wake Lock while scanning and counting.

## 9. Design tokens (from the agreed screens)
| Token | Dark (default) |
|---|---|
| Background | `#15191C` (scanner `#0B0E10`) |
| Surface / surface 2 | `#1F252A` / `#283037` |
| Border | `#3A444C` |
| Text / secondary / muted | `#ECEFF1` / `#C4CCD2` / `#A9B4BC` |
| Accent (primary buttons) | `#4FB3BF`, text on accent `#0C1B1E`; accent text `#A6DEE5` |
| Counted | `#7FD1A8` + ✓ |
| Low | `#F2B45C` + ▲ |
| Font | Atkinson Hyperlegible 400/700 (self-host the files; don't depend on Google Fonts at runtime) |
| Sizes | body 18px, secondary 15–17px, titles 24–28px, steppers 40px numbers |
| Targets | min 48px; main buttons 64px tall; radius 12–20px |

Light theme: derive equivalents with the same contrast rules. Text size setting scales all type (CSS `rem`), and respect Android font scaling.

## 10. Accessibility checklist (must pass)
- Contrast ≥ 4.5:1 for all text (3:1 for 24px+). Off-white on dark grey, never pure #FFF on #000.
- Status always icon + word, never colour alone.
- Real `<button>`/`<a>`/`<input>` + `<label>`; `aria-label` on icon-only buttons; works with TalkBack.
- No text truncation on item names.
- Respects `prefers-reduced-motion`.

## 11. Milestones
1. **Skeleton + design:** repo, PWA shell, design tokens, all screens with mock data, theme + text size. *Done when:* Ron can install it on the phone and tap through every screen.
2. **Scanning:** real camera scanning of printed test labels, torch, beep/vibrate, unknown-code handling. *Done when:* the 19 labels scan reliably in the bedroom and the shed.
3. **Sheet + Apps Script:** template Sheet seeded from the CSV, API, connection screen, live counts with IndexedDB queue and Undo. *Done when:* counts made on the phone appear in the Sheet; a Wi-Fi drop mid-count loses nothing.
4. **Send report:** preview, HTML email + CSV, Sends/SendLines, History. *Done when:* a report to Ron's inbox matches the sample and the paper form's order.
5. **Item management:** reorder per location, add/edit/deactivate items and slots.
6. **Trial and handover:** a few real stocktakes with the patient; fixes; copy Sheet + script to her account; write a one-page setup guide (the start of the "other households" kit).

## 12. Testing notes
- Test on a real Android phone early (camera, torch, install, text scaling).
- Email recipient during development = Ron. Never Fresenius.
- Keep a small fake-data mode (`?demo=1`) for showing the app without a Sheet.

## 13. Still open (don't block the build)
- Fresenius: is the HTML table + CSV acceptable, or do they want something else?
- Item list rows marked "Check" in the CSV.
- v1.5 questions 24, 26, 27 in the scope doc (session kits).
