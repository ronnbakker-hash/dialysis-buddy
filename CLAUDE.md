# Dialysis Buddy

A small web app (installable PWA) that helps a home haemodialysis patient in Hamilton, NZ count her supply stock and email a stock report to Fresenius ANZ Customer Care. Built by Ron Bakker (Data Clarity) for a family member; may later be offered to other Waikato home dialysis patients.

## Read first
- `docs/BUILD-BRIEF.md`: what to build, architecture, API, milestones. **Start here.**
- `docs/Stocktake-App-Scope-Draft.md`: full agreed scope and decisions (the "why").
- `docs/Dialysis-Buddy-Starter-Item-List.csv`: the real item list from the Fresenius form (rows marked "Check" need confirming with Ron).
- `docs/Sample-Stock-Report-Email.html`: target layout of the report email.
- `docs/screens/*.dc.html` and `docs/screens/*.png`: the agreed screen designs. The `.dc.html` files are from a design tool: read them for layout, sizes, colours and copy; `{{ }}` holes and `<sc-for>`/`<sc-if>` are template syntax, not code to copy.

## Stack (keep it simple; Ron must be able to maintain it)
- Front end: plain HTML, CSS and JavaScript (ES modules). No framework, no build step. Hosted on GitHub Pages.
- Back end: Google Apps Script web app bound to each household's own Google Sheet. The app talks to it with `fetch` POST.
- Storage on the phone: IndexedDB for pending counts and a cached copy of items.

## Rules
- **Accessibility is a requirement, not polish.** The patient has compromised eyesight. Follow the "Design tokens" and "Accessibility" sections of the brief. Dark mode is the default. Never rely on colour alone.
- **Plain, friendly UI copy.** Short sentences, no jargon, no "error code" messages.
- **No personal data in the repo.** Patient name, customer number, phone, emails and Sheet URLs live only in the household's Sheet / app Settings. Use placeholders in code, tests and docs.
- **Never send test emails to Fresenius.** During development the recipient is Ron's own address. The recipient is a Setting; don't hard-code it.
- **The app records and sends counts only.** No clinical advice or alerts.
- Phone-first: design for an Android phone in Chrome at 360–412 px wide.
- Prefer small, readable modules over clever code. Comment the "why".

## Commands
- Local preview: `npx serve .` (or any static server), then open on the phone over the LAN or via a tunnel; camera needs HTTPS or localhost.
- Apps Script: code lives in `apps-script/`; deploy with `clasp` (`npx @google/clasp push`) or paste into the Sheet's Apps Script editor.
