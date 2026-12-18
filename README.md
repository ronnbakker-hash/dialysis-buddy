# Dialysis Buddy

A small installable web app (PWA) for counting home dialysis supplies and emailing a stock report.
Plain HTML, CSS and JavaScript: no framework, no build step.

**Status: Milestone 1** (app shell, design and every screen with made-up demo data). There is no
camera scanning yet and no Google Sheet connection. Nothing is emailed: "Send report" only pretends.

## Run it on your PC

```powershell
npx serve . -l 5173
```

Then open http://localhost:5173. On localhost the service worker is switched off so edits show on
a plain reload. Add `?sw=1` to the address to test offline caching locally.

## Put it on the phone (GitHub Pages)

1. Push this repo to GitHub.
2. In the repo on GitHub, go to **Settings → Pages**. Set **Source** to "Deploy from a branch",
   **Branch** to `main` and the folder to `/ (root)`, then press **Save**.
3. After a minute the site is at `https://<your-user>.github.io/<repo-name>/`.
4. On the Android phone, open that address in Chrome, then **⋮ menu → Add to home screen → Install**.

## Releasing a change

Bump `VERSION` in [sw.js](sw.js) whenever you change any app file. Installed phones pick up the new
version the next time the app is fully closed and reopened, never in the middle of a count.
If you add a new file, also add it to the `SHELL` list in `sw.js`.

## Where things are

| Path | What |
|---|---|
| `index.html` | The page shell |
| `css/tokens.css` | Colours, type sizes, dark/light theme, text size setting |
| `css/app.css` | Buttons, cards, lists and other components |
| `js/app.js` | Start-up: list of screens (routes), service worker |
| `js/router.js` | Moves between screens (`#/stock`, `#/count/B-01`…) |
| `js/screens/` | One file per screen |
| `js/data/api.js` | The one place screens get data from |
| `js/data/demo-*.js` | Made-up data and a pretend backend (kept in the browser) |
| `js/logic/` | Stock sums (weeks left, fresh, low) and wording |
| `tools/make-icons.mjs` | Remakes the app icons: `node tools/make-icons.mjs` |
| `docs/` | Brief, scope, item list and agreed screen designs |

Demo data can be reset in the app under **Settings → Reset demo data**.
