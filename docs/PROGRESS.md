# Progress log

Where the build stands, so work can pick up after a break.
Milestones are listed in `BUILD-BRIEF.md` section 11.

## Status on 20 Dec 2026

**Milestones 1 to 4 are done and working on Ron's phone against his own test Sheet.**

| Milestone | State |
|---|---|
| 1. Skeleton + design | Done. Installed as an app (PWA) on Ron's Android phone. |
| 2. Scanning | Done. Printed `DB:` labels scan at about 30 cm in poor light; torch, beep and vibrate work. Wrong codes show what they read. |
| 3. Sheet + Apps Script | Done. Counts reach the Sheet in seconds; a Wi-Fi drop loses nothing (queued on the phone). |
| 4. Send report | Done. The test email to Ron's own inbox matches the sample and the form's order, with the CSV attached. Resending from History works. |
| 5. Item management | **Next.** The screens exist; they need checking against a real Sheet. |
| 6. Trial and handover | Not started. |

Recent fixes from Ron's phone testing:
- Busy buttons: they show a spinner and "Saving…", and extra taps are ignored.
- Count entry fits the screen.
- Settings saved as numbers no longer crash the app.

## Live versions

- App: GitHub Pages, from `main`. Service worker cache `v1-m4-001` (`sw.js`).
- Script: `apps-script/Code.gs`, `APP_VERSION = 'm4-001'`, deployed in Ron's Sheet as a
  new version of the existing web app deployment.

## To do before handover

- [ ] **Make a new access key** (Sheet menu: Dialysis Buddy → Make a new access key), then
      reconnect the phone. The current key was shown in a screenshot during testing.
- [ ] Keep **RecipientEmail = Ron's own address** until Fresenius has agreed to receive the report.
      Ask them whether the HTML table and CSV suit them.
- [ ] Fill in the report details (patient name, customer number, phone) in the patient's own Sheet only.
      Never put them in the repo.
- [ ] Confirm the item rows marked "Check" in `Dialysis-Buddy-Starter-Item-List.csv`
      (Betadine has no script amount, for example).
- [ ] Check the emailed CSV opens cleanly in Excel and in Google Sheets.
- [ ] Copy the Sheet and script to the patient's Google account (see `SETUP-SHEET.md`), then
      connect her phone.

## Ideas noted, not started

- Make the "the Sheet's script may need updating" error say what to do:
  "deploy a new version of the web app".
- Items and places screen: test the busy states and error messages against the real Sheet (Milestone 5).

## How to resume

1. Read this file, then `BUILD-BRIEF.md` section 11.
2. App code changes: push to `main`; the phone updates after the app is fully closed and reopened.
   Bump `VERSION` in `sw.js` with every change.
3. Script changes: paste `Code.gs`, save, then **Deploy → Manage deployments → Edit →
   Version: New version → Deploy**. Saving alone does not change what the phone talks to.
4. Testing without Google: `node tools/fake-apps-script.mjs` (see the end of `SETUP-SHEET.md`).
