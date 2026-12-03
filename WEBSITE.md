# LLD Notes — the website

A lightweight site that turns this course repo into a browsable notes website.
**No storage cost:** the notes, UML diagrams and C++/Java code are served
straight from this GitHub repo (via GitHub Pages) — nothing is copied or
re-hosted. The site is just an `index.html` + a small JSON index.

## What's here

| File | Purpose |
|------|---------|
| `index.html` | The page (loads at the site root). |
| `assets/style.css`, `assets/app.js` | Styling and logic — sidebar, search, tabs, code highlighting, PDF/image viewers. |
| `assets/content.json` | Auto-generated index of every lecture and file. **Do not edit by hand.** |
| `scripts/generate-index.mjs` | Scans the `Lecture NN/` folders and (re)writes `assets/content.json`. |
| `.github/workflows/pages.yml` | On every push to `main`: regenerates the index and deploys to GitHub Pages. |

## Deploy (one-time setup)

1. Push this repo to **your own** GitHub account:
   ```bash
   git remote set-url origin https://github.com/<your-username>/Low-Level-Design-Course.git
   git add -A && git commit -m "Add notes website" && git push -u origin main
   ```
2. On GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The `Deploy LLD Notes site` workflow runs automatically. When it finishes,
   your site is live at `https://<your-username>.github.io/Low-Level-Design-Course/`.

That's it. Every later push rebuilds the index and redeploys — new lectures
appear on the site with no manual step.

## Working on it locally

```bash
node scripts/generate-index.mjs      # refresh the index after adding files
python3 -m http.server 8099          # then open http://localhost:8099
```
(A server is required — the page uses `fetch`, which won't work over `file://`.)

## Adding a new lecture

Just drop a `Lecture NN/` folder in with the usual `Notes.pdf` / UML images /
`C++ Code/` / `Java Code/` layout and push. The workflow re-scans and the
lecture shows up automatically. Lecture titles are derived from the code file
names; to override one, edit the `title` field in `assets/content.json` after
generating (or adjust `deriveTitle()` in the script).
