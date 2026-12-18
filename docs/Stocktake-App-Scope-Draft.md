# Dialysis Buddy — Draft Scope (v1.4)

*Draft v1.4, 18 Dec 2026. Questions 1–22 mostly answered; still to find out: format confirmation with Fresenius, 24, 26–27. For discussion, not yet agreed. Open questions are in section 9.*

## 1. Purpose
A simple app for a home dialysis patient to count supply stock, keep a history of every stocktake, and email the current stock (CSV) to a set address when done.

## 2. Priorities
1. **A great app for one user** (family member), on phone and tablet.
2. **Reusable by other Waikato home dialysis patients**, each with their own private data, at little or no running cost.

## 3. Decisions made so far
- **Option B:** a custom web app installed to the home screen (PWA), with each household's data in its own Google Sheet (via Google Apps Script). No AppSheet.
- **Cubby labels, not product barcodes:** each cubby hole gets a waterproof Zebra label. The QR code holds only a short slot ID with a prefix, e.g. `DB:B-03` (`B-` Bedroom, `S-` Shed), so it carries item and location; the product name is printed as text under it. The Sheet maps slot → item, so a product change needs no new QR. The app ignores QR codes without the `DB:` prefix. Empty cubbies can still be scanned and counted as zero.
- **Counting in packs + loose:** each item has a pack size; the count screen asks for *full packs* and *loose*; the app calculates the total. Items sold singly have pack size 1 and hide the "loose" field.
- **Active flag:** items replaced by the supplier are marked inactive (kept for history), not deleted.
- **Shelf order:** the list shows items in the same order as the shelves, and the user can change that order.

## 4. Users
| User | Needs |
|---|---|
| Patient / family member (primary) | Count any item any time; big touch targets; send when ready |
| Helper (e.g. Ron) | Set up items, print labels, set up new households, fix problems |
| Recipient of the email (clinic / supplier / self?) | A CSV in a format they can use |

## 5. Features

### MVP (version 1)
- **Item list:** ID, name, pack size, unit, shelf order, active, notes.
- **Locations:** items can be stored in more than one place (e.g. Bedroom, Shed). Each location has its own cubby labels and its own shelf order.
- **Counting (any time, no "session"):**
  - Open the app → list grouped by location, in shelf order.
  - Scan a cubby QR → jumps to that item *in that location* (the label code carries the location, e.g. `B-` Bedroom, `S-` Shed); or tap it in the list.
  - **Location tabs** at the top of the list (All / Bedroom / Shed); the app opens on the location last used.
  - Enter full packs + loose; total calculated. Last count shown for reference.
  - Saved immediately; updates "last counted". Nothing to start, finish or resume.
  - **Colour by freshness:** counted since the last send (e.g. green tick) vs not yet counted since the last send (neutral/amber). Filter: "show only not counted since last send".
- **Send stock report (separate button):**
  - Confirm: "Send stock report? 35 of 56 items counted since last send. 21 carried forward (oldest 3 Dec). 2 at zero." → Yes / No / Show uncounted.
  - Optional note (e.g. "Count before March delivery").
  - Emails CSV of **all active items** with current count and **Last counted** date, plus the summary line in the email body.
  - Saves a snapshot of what was sent to the Sheet.
- **Weeks of stock left** per item, from the script usage; highlight items under the warning threshold.
- **Settings** hold the recipient email, patient name, phone and the supplier customer number to include in the email (from the form).
- **History:** list of past sends (snapshots) and a log of every count; view one; resend its CSV.
- **Manage items and locations:** add, edit, deactivate/reactivate items; add locations; set which locations hold each item; reorder each location (drag, or move up/down).

### Version 1.5: Session use ("scan out")
*Optional per household. Build after counting works, but design the data for it from the start.*
- **Session kit builder (setup):** a named list of items and quantities used every dialysis session, e.g. 2 × SN30 swabs, 1 × NY02 transfer tube. Possibly more than one kit (see questions 23–24).
- **"Log a session" button:** one tap subtracts the whole kit from stock. Shows "Session logged 7:42 pm" with **Undo**, to catch double taps.
- **Adjust before logging:** optional quick +/- for a one-off (e.g. used an extra swab).
- **Ad hoc use:** scan or tap a single item and take one out.
- **Low stock warning on log:** e.g. "Low: SN30 swabs, about 5 sessions left". Needs a minimum level per item, or better, works out *sessions remaining* from the kit.
- **Estimated vs counted:** with use logged, the app keeps an **estimated** stock between counts. When she counts, the app shows the difference ("expected 14, counted 11"), so drift is visible, not hidden. The count always wins.
- **Estimated stock (definition):** last counted total − everything logged as used since that count (+ deliveries, once that feature exists). Example: counted 20 swabs on 1 Dec; 6 sessions logged at 2 each since → estimated 8. It is only as good as the logging: a missed session makes it too high. The next count resets it.
- **CSV:** shows the last counted figure and date and, where session use is on, the estimated current figure, clearly labelled.

### Later (version 2+)
- Record a delivery (add received stock) and see stock between counts.
- Usual (par) levels and an "order this much" suggestion in the CSV.
- Optional expiry date for selected items.
- Simple trends (usage between stocktakes).
- Set-up kit for other households (template Sheet + step-by-step guide).
- Label sheet export (IDs + names) for Zebra Designer.

## 6. Proposed architecture (to confirm)
- **Front end:** a single web app (HTML/JS), installable to the home screen, hosted free (e.g. GitHub Pages).
- **Camera scanning:** in-browser QR scanning. Android Chrome has a built-in barcode detector, with a JS library as backup.
- **Data:** a Google Sheet per household, with an Apps Script web endpoint the app talks to. The Sheet lives in the household's own Google account.
- **Email:** sent by Apps Script from the household's Gmail account.
- **Offline:** not needed for v1 (home Wi-Fi). Counts auto-save on the phone and sync to the Sheet.

## 7. Data (Google Sheet tabs, draft v0.2)
- **Items:** ItemID, MaterialNo (supplier code), Name, Section (e.g. Main / ZDO Process), UnitsPerBox, ScriptQty, ScriptPeriod (weekly / monthly / every 3 or 6 months), StockItem (yes/no), FormOrder, Active, Notes
- **Locations:** LocationID, Name (Bedroom, Shed), RouteOrder
- **Slots** (one per cubby label): SlotID (the code on the label, e.g. `B-01`, `S-04`), ItemID, LocationID, ShelfOrder, Active
- **Counts** (log, one row per count): CountID, SlotID, ItemID, FullPacks, Loose, Total, CountedAt
- **Sends** (one row per report sent): SendID, SentAt, SentTo, Note, ItemsFresh, ItemsCarried
- **SendLines** (snapshot of what was sent): SendID, ItemID, Total, LastCounted
- **Kits:** KitID, Name, Active
- **KitLines:** KitID, ItemID, Qty (in singles)
- **Usage** (log): UsageID, DateTime, KitID (blank for ad hoc), ItemID, Qty, LocationID, Undone
- **Items** also get MinLevel (or MinSessions) and DefaultUseLocation for v1.5.
- **Settings:** EmailTo, EmailCC, HouseholdName, CSV format options

*Current stock = latest count per slot, added up per item. With session use (v1.5): estimated stock = last count − use logged since then (+ deliveries later). Labels belong to a slot (item + location), not just an item, so the same product in the Bedroom and the Shed has two labels.*

## 8. Screens (draft v1.2)
0. **Home:** three large tiles: **Stocktake**, **Dialysis session** (v1.5), **Cleaning schedule** (future). Tiles not yet available are shown with a "Coming soon" label (decided, question 28). Each household can switch features on/off in Settings. Home also shows a status line, e.g. "Last report sent 9 Dec · 2 items under 2 weeks".
1. Stocktake list: grouped by location, shelf order, freshness markers, scan button, Send button
2. Count entry: item name, location, units per box, boxes + eaches (+/- steppers and number pad), last count, Save / Next
3. Send confirm: summary, show uncounted, note, Send
4. History: past sends → detail; count log
5. Items and locations: drag to reorder per location, edit/add item, assign to locations
6. Settings: recipient email, patient name/number/phone, connection to the Sheet, theme, text size, features on/off

## 8b. Accessibility and comfort (v1, not optional)
*The patient has compromised eyesight and finds bright screens hard to focus on.*
- **Dark mode**, on by default for her, following the phone's setting with a manual override (Dark / Light / Auto).
- Dark grey background with off-white text, not pure black and white (less glare and halo for low vision). High contrast throughout.
- **Text size** setting (e.g. Normal / Large / Extra large) and respect Android's own font size.
- **Never rely on colour alone:** freshness and warnings also use icons and words (✓ Counted, ⚠ Low), since green/amber can be hard to tell apart, especially in dark mode.
- Large touch targets; no small icon-only buttons.
- Works with Android TalkBack (screen reader) in case eyesight worsens.
- **Scan feedback:** beep and/or vibrate on a good scan; clear message for an unknown code.
- **Torch button** on the scan screen (the shed may be dim).
- Screen stays awake while counting.
- **Undo / edit last count** for mis-taps.

## 9. Open questions

### About the user and devices (answered 18 Dec)
1. ~~iPhone/iPad or Android?~~ **Android** (phone and tablet).
2. ~~Main counting device?~~ **Phone.** Design phone-first; the tablet is a bonus.
3. ~~Accessibility needs?~~ **Bigger text and buttons than usual, but not extreme.**
4. ~~Connectivity?~~ **Home Wi-Fi, stocktake done at home.** Full offline mode not needed for v1; keep auto-save on the phone so a dropout loses nothing.
5. ~~Who counts?~~ **The patient.** No need to record who counted in v1.

### About the stocktake (answered 18 Dec)
6. ~~How often?~~ **Weekly and monthly.** 6a. **Normally a full count monthly. Restock comes every 2nd or 3rd month, and the dialysis unit may ask for a count just before new stock is dispatched.** Partial counts are ad hoc. **Decision: counting and sending are separate.** She can count any item at any time (e.g. while in the shed for something else); each count is saved straight away and updates that item's "last counted" date. Sending is a separate step that emails the current stock, with every item's last-counted date. Optional note on send (e.g. "Count before March delivery").
7. ~~Full or partial?~~ **Sometimes just a few items.** Handled by counting any time plus last-counted dates (see 6a).
8. ~~Packs vs singles; locations?~~ **About 50/50 packs and singles. More than one location: Bedroom and Shed.** Counts are per location; the app adds them up.
9. ~~What is a "pack"?~~ **Answered by the supplier form:** it records *Stock on Hand (Boxes)* and *Stock on Hand (Eaches)*, with *Units per Box* per item. This matches "full packs + loose" exactly.

### About the email / CSV (partly answered 18 Dec)
10. ~~Who receives it?~~ **The home dialysis unit.** *Check: the paper form is Fresenius' "Home Patient Script & Stocktake Form" and lists Fresenius ANZ Customer Care's email. Confirm whether counts go to Fresenius directly, the unit, or both.* **Update: believed to go to the Fresenius ANZ Customer Care email on the form. Recipient is a setting, so it can change.**
11. Format? **Partly answered:** match the Fresenius form: Material #, Description, Units per Box, SOH Boxes, SOH Eaches, in the form's order and sections. **Decision for v1: an HTML table in the email body** laid out like the form (Material #, Description, Units per Box, SOH Boxes, SOH Eaches, plus Last counted and Script/usage), with a CSV attached as a bonus. Header block: patient name, customer number, date, summary line, optional note. Patient name/number stored in Settings in her own account. Mock-up: `02_Designs/Sample-Stock-Report-Email.html`. Format to be confirmed with Fresenius when possible.
12. ~~Summary in body?~~ **Yes: the whole report is in the body (see 11).**
13. ~~Sending account?~~ **The patient's own Gmail account.**

### About items and ordering (answered 18 Dec)
14. ~~Starting list?~~ **Yes: the Fresenius Home Patient Script & Stocktake Form.** 21 lines, 19 stock items + freight and lid opener (order lines, not stock). Extracted to `Dialysis-Buddy-Starter-Item-List.csv` (patient details left out). Some figures were hard to read in the photo and are marked "Check".
15. ~~Par levels?~~ **Use the form's SCRIPT/USAGE column** (e.g. dialyser 4 weekly). The office fills in "Stock Required", so the app does not need to calculate orders. Instead it shows **weeks of stock left** per item (stock ÷ script usage) and warns when an item runs below a threshold (e.g. under 2 weeks, before the next monthly delivery). No par levels to set by hand.
16. ~~Expiry?~~ **Not needed for now.** Most items have a 2-year shelf life and the patient keeps an eye on it.

### About other patients (answered 18 Dec)
17. ~~Who supports them?~~ **Probably Ron.** Setup can be assisted; it does not need to be fully self-service.
18. ~~Involve the unit?~~ **Depending on how the app goes.**
19. ~~Similar lists?~~ **Yes.** Ship the starter item list (Fresenius form items) with the template; each household edits it.
20. ~~Data in each household's Google account?~~ **Yes.** No central database.

### About session use (v1.5)
*Draft kit from the script (4 sessions/week): per session 1 dialyser, 2 fistula needles, 1 fistula pack, 1 bloodlines, 1 Bi Bag, 1 Smartbag, 2 saline 1L. To confirm with the patient.*

23. ~~One kit or several?~~ **Several, limited to a maximum of 3 kits.**
24. "Choose one of" lines within a kit, or just separate kits? *Probably not needed with up to 3 kits; confirm.*
25. ~~Which location?~~ **Bedroom.** Use is taken from the Bedroom; the Shed is reserve. Counts correct the per-location figures.
26. Low warning: a set minimum per item, or "sessions remaining" worked out from the kit (or both)?
27. Should the estimated figure go to the unit, or only the counted figure? *Definition agreed (see below); decision waits on the unit.*

### About the build (answered 18 Dec)
21. ~~GitHub?~~ **Yes, Ron has an account.**
22. ~~Name?~~ **Dialysis Buddy.** *Note: similar names exist (CSIRO's "PD-BUDDy", "PeriBuddy"). Fine for private use; check before any public listing.*

## 9b. Future ideas (after the stock app is mostly complete)
*Noted from the patient, 18 Dec. Not in scope for v1 or v1.5.*
- **Machine cleaning schedule:** reminders when cleaning is due, a "done" confirm button, a log of completed cleans, and the SOP (step-by-step) viewable in the app.
- **Session observations:** blood pressure, weight (before and after), temperature for every session, logged and stored, and sent with or alongside reports.
- **Current situation (18 Dec):** readings are written in a paper book at home; not known whether the clinic transcribes them. The machine is about 15 years old, so probably no remote monitoring (to confirm). No blood pressure alerts planned. The SOP is likely a printed folder for now.
- **Things to settle before building these:**
  - This is health information, more sensitive than stock counts. Check with the unit what they want, and privacy obligations (NZ Health Information Privacy Code).
  - The unit or machine may already collect some of this (e.g. a remote monitoring system on the dialysis machine). Avoid duplicating it.
  - The app records and sends readings only. Any alerts or "out of range" thresholds must come from the clinical team, not from us.
  - SOPs should be the unit's own approved documents, kept up to date.
  - Possible tie-in: "Log a session" could become one session record: kit used + observations + checklist.

## 10. Risks and notes
- **Camera scanning:** test early on her actual Android phone. Other households may have iPhones, so check those before rolling out wider.
- **Google Apps Script quotas** (emails per day, etc.) are far above what this needs, but should be checked.
- **Maintenance:** a custom app needs an owner to fix things if a phone or Google update breaks something.
- **Not a medical device:** the app records counts only and gives no clinical advice; ordering decisions stay with the patient and clinic.

## 9c. Other items added 18 Dec
- **Stocktake due reminder:** the form has a "Next Stocktake Due Date". Optional reminder (phone notification) a few days before.
- **Remote help:** because data lives in her Google Sheet, she can share it with Ron (edit access) so he can fix the item list or check problems without touching her phone.
- **Lost or replaced phone:** reinstall the app and reconnect to the same Sheet; nothing is lost. The connection link should be revocable.
- **App updates:** updates arrive automatically; avoid changing things under her mid-count (update on next open).
- **Simple help page** in the app: how to count, how to send, who to call (Ron).
- 28. ~~Coming soon or hidden?~~ **Show "Coming soon" tiles.** They may prompt the patient to suggest what she'd like added.

## 10b. Trial plan
- **Trial on Ron's own Gmail first.** The Google Sheet, the Apps Script and the emails all run under Ron's account during testing.
- During the trial, send test emails to Ron (or a test address), not the unit, unless the unit has agreed to receive test reports.
- **Handover to the patient:** her own copy of the Sheet and script under her Gmail (so reports come from her and her data sits in her account). The app must make this a simple "connect to a new Sheet" step in Settings. Moving to her account is also the dry run for setting up other households.

## 11. Suggested phases
1. **Answer the open questions** and agree this scope.
2. **UI sketches** for the key screens (count entry, list, review).
3. **Prototype:** item list + scanning + counting on the real phone, with data stored on the phone only.
4. **Connect to Google Sheets + email.**
5. **Trial** with the family member through a few real stocktakes; adjust.
6. **Package for other households** (template Sheet, setup guide).
