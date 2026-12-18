# Setting up a household's Google Sheet

This connects the app to a Google Sheet, so counts are saved there. It takes about 15 minutes.
Do it on a PC, signed in to the Google account that will own the Sheet: Ron's for the trial,
the patient's own account later.

## 1. Make the Sheet and add the script

1. Go to https://sheets.new to make a new, empty Google Sheet. Name it, e.g. "Dialysis Buddy stock".
2. In the Sheet: **Extensions → Apps Script**. A code editor opens.
3. Delete the few lines already in `Code.gs`. Open [`apps-script/Code.gs`](../apps-script/Code.gs)
   from this repo (in VS Code, or on GitHub with the **Copy raw file** button), select all of it
   (Ctrl+A), copy, and paste it into the editor. Paste the file's contents, not its name.
   Press **Save** (the disk icon).
4. Check the time zone: **gear icon (Project Settings) → Time zone** should be New Zealand
   (Auckland). Leave **Script Properties** empty: the setup makes the access key itself.
   (`apps-script/appsscript.json` is only needed if you use `clasp`; you can skip it here.)

## 2. Run the setup once

1. Back in `Code.gs`, choose **setUpSheet** in the function drop-down at the top, then **Run**.
2. Google asks for permission. Click **Review permissions**, pick the account, then
   **Advanced → Go to (project name) (unsafe) → Allow**. ("Unsafe" only means Google hasn't
   reviewed this script; it's your own and it only touches this Sheet.)
3. Switch back to the Sheet. It now has the tabs **Items, Locations, Slots, Counts, Sends,
   SendLines, Settings**, with the item list filled in.

## 3. Check the Sheet

- **Settings tab:** fill in `HelperName` and `HelperPhone`.
  Set `RecipientEmail` to **your own email while testing. Never Fresenius until the trial is done.**
  `PatientName` and `CustomerNumber` can wait until the real handover.
- **Slots tab:** one row per printed cubby label. The label `DB:B-04` is the row with SlotID `B-04`.
  The setup makes a starting layout; change ItemID and SlotID to match the labels you actually print.
  `Active = N` hides a slot without deleting it.
- **Items tab:** from the Fresenius form, in the form's order. Rows marked "Check" in Notes still
  need confirming.

## 4. Deploy it as a web app

1. In the Apps Script editor: **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. **Execute as: Me**. **Who has access: Anyone**. (The app has no Google sign-in, so "Anyone"
   is needed. The access key is what keeps strangers out.)
4. **Deploy**, and allow access again if asked.

## 5. Connect the phone

1. Reload the Sheet. A **Dialysis Buddy** menu appears at the top.
2. **Dialysis Buddy → Show connect code.** The first time, it asks for the web app address:
   in the Apps Script editor, **Deploy → Manage deployments**, copy the **Web app** URL
   (ends in `/exec`) and paste it in. It then shows a line of text starting `DBC1|`.
   Check it works: open the Web app URL in a browser. It should say
   "Dialysis Buddy is running". If it asks you to sign in or says "not found", check the
   deployment's **Who has access** is **Anyone**.
3. Put that text in a QR code with **Zebra Designer** (a QR barcode object, data = the whole
   line) and print it, or show it on your PC screen.
   Don't use a QR code website: the text contains the key.
4. On the phone: **Settings → Connection → Scan a connect code**, and scan it.
   (Or paste the text into the box under it and press **Connect**.)
5. The app says "Connected to …" and shows the Sheet's items. The "Demo mode" note disappears.

Keep the printed connect code somewhere private, like a drawer. Anyone with it can read
and change the counts.

## 6. Sending reports

The report is emailed from the Gmail account that owns the Sheet, with a CSV attached.

1. **Dialysis Buddy → Allow sending email.** Google asks for permission to "Send email as you":
   allow it. A message confirms how many emails the Sheet can send today.
2. In the **Settings** tab (or the app's Settings), check **RecipientEmail**.
   **While testing, this must be your own address, never Fresenius.** Change it only once
   everyone has agreed the report is ready to go to them.
3. In the app: **Send** (top right of the stock list) → check the "Sends to" address → **Send report**.
4. The report is recorded in the **Sends** and **SendLines** tabs, and shows in the app under
   **Settings → History**, where it can be sent again (marked as a copy).

Dates marked with * (and in orange) in the email were not counted again since the last report:
the figure shown is the last count.

## Day to day

- Each count appears in the **Counts** tab within a few seconds. Undo doesn't delete the row:
  it sets `Undone` to `Y`.
- If the Wi-Fi drops, counts wait on the phone. The app says so and sends them when it's back.
  Nothing is lost if the app is closed in the meantime.

## Changing the script later

1. Paste the new `Code.gs` and save.
2. **Deploy → Manage deployments → pencil (Edit) → Version: New version → Deploy.**
   Edit the existing deployment rather than making a new one: a new one gets a new address, and
   the phone would have to be connected again.
3. If the new version adds columns, run **Dialysis Buddy → Set up sheets** once. It adds them
   without touching existing rows.
4. If Google asks for new permissions (for example to send email), run the menu item the
   update notes mention, such as **Dialysis Buddy → Allow sending email**, and allow it.

## Lost phone

**Dialysis Buddy → Make a new access key.** The old phone stops working straight away.
Connect the new phone with the new connect code.

## Testing without Google

`node tools/fake-apps-script.mjs` runs the real `Code.gs` on your PC with a pretend Sheet
in memory and prints a connect code for http://localhost:5174. Paste it into the app running on
localhost. `http://localhost:5174/__offline?on=1` pretends the Wi-Fi is down (`on=0` to undo)
and `http://localhost:5174/__dump?tab=Counts` shows what's been saved.
Emails are never really sent: `http://localhost:5174/__mail` shows the last one
(`?part=text` or `?part=csv` for the other parts).
