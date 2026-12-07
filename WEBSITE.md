# LLD Notes — the website

A lightweight site that turns this course repo into a browsable notes website,
hosted on **Vercel**, with **no storage cost**: Vercel only stores the tiny site
(`index.html` + `assets/`, about 100 KB). Every note, UML diagram, PDF and code
file stays in this GitHub repo and is loaded through the free
[jsDelivr](https://www.jsdelivr.com/) CDN, pinned to the deployed commit.

## How it works

```
push to GitHub ──► Vercel build: node scripts/build.mjs
                     ├─ scans Lecture folders → assets/content.json
                     └─ copies index.html + assets/ → dist/   (only this is deployed)

browser ──► your-site.vercel.app            (page + index)
        └─► cdn.jsdelivr.net/gh/<owner>/<repo>@<commit>/Lecture NN/...   (the notes)
```

| File | Purpose |
|------|---------|
| `index.html` | The page. |
| `assets/style.css`, `assets/app.js` | Styling, animations and logic: sidebar, search, tabs, directory tree, code highlighting, PDF/image viewers. |
| `assets/content.json` | Generated index of every lecture and file. Don't edit it by hand. |
| `scripts/generate-index.mjs` | Scans the `Lecture NN/` folders and rewrites `assets/content.json`. |
| `scripts/build.mjs` | Vercel build: runs the generator, then copies the site into `dist/`. |
| `vercel.json` | Tells Vercel to run the build and deploy only `dist/`. |

## Adding a new lecture

Drop a `Lecture NN/` folder in, with the usual `Notes.pdf` / UML images /
`C++ Code/` / `Java Code/` layout, and push to `main`. Vercel rebuilds the index
and the lecture appears; no other step. Nested project folders show up as a
directory tree in the code tabs.

Lecture titles are derived from the code file names (see `deriveTitle()` in the
generator).

## Working on it locally

```bash
node scripts/generate-index.mjs      # refresh the index after adding files
node scripts/serve.mjs                # then open http://localhost:8099 (pages like /course/lecture/16 work too)
```

On localhost the site loads files from disk instead of the CDN, so unpushed
changes show up too. A server is required, because the page uses `fetch`,
which won't work over `file://`.

## Limits worth knowing

- jsDelivr serves GitHub repos up to about 50 MB and files up to 20 MB. This repo
  is about 37 MB. If it outgrows that, switch `fileUrl()` in `assets/app.js` to
  `raw.githubusercontent.com`.
- The repo must stay **public**, since the CDN can only read public repos.
