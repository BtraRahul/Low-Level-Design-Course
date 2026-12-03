#!/usr/bin/env node
/**
 * Scans the course repo and writes site/content.json — the manifest the
 * website uses to list lectures and point at note/code files.
 *
 * Zero dependencies. Run from anywhere:  node scripts/generate-index.mjs
 *
 * "Notes stay on GitHub": every entry is just a relative path into this
 * same repo, served as-is by GitHub Pages. The site stores no file content.
 */
import { promises as fs } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "assets", "content.json");

// Directories/files we never surface.
const SKIP_DIRS = new Set([".git", ".vscode", ".cph", "node_modules", "assets", "scripts", ".github"]);
const CPP_EXT = new Set([".cpp", ".cc", ".cxx", ".hpp", ".hh", ".h"]);
const JAVA_EXT = new Set([".java"]);
const NOTE_IMG = new Set([".jpeg", ".jpg", ".png", ".gif", ".webp", ".svg"]);
const NOTE_DOC = new Set([".pdf"]);
const TEXT_EXT = new Set([".txt", ".md"]);

/** Recursively collect files under `dir`, returning paths relative to `base`. */
async function walk(dir, base) {
  const out = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith(".")) continue;
    if (SKIP_DIRS.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...(await walk(full, base)));
    } else if (e.isFile()) {
      out.push(path.relative(base, full));
    }
  }
  return out;
}

/** "PaymentGatewayApplication" / "factory_method" -> "Payment Gateway Application". */
function prettify(name) {
  return name
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Derive a readable lecture title from its code / note file names. */
function deriveTitle(num, cpp, java, notes) {
  const bases = [...new Set([...cpp, ...java].map((f) => prettify(path.basename(f.path))))]
    .filter((b) => b && !/^(main|app|application|demo|test|folder ?structure)$/i.test(b));
  if (bases.length) {
    const title = bases.slice(0, 3).join(" · ");
    return `Lecture ${num} — ${title}`;
  }
  const noteBase = notes
    .map((n) => prettify(path.basename(n.path)))
    .find((b) => b && !/^(notes?|standard uml|example uml|uml|requirements?)$/i.test(b));
  return noteBase ? `Lecture ${num} — ${noteBase}` : `Lecture ${num}`;
}

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function classify(prefix, rel) {
  const ext = path.extname(rel).toLowerCase();
  const entry = { name: toPosix(rel), path: toPosix(path.join(prefix, rel)) };
  if (CPP_EXT.has(ext)) return { bucket: "cpp", entry: { ...entry, lang: "cpp" } };
  if (JAVA_EXT.has(ext)) return { bucket: "java", entry: { ...entry, lang: "java" } };
  if (NOTE_DOC.has(ext)) return { bucket: "notes", entry: { ...entry, type: "pdf" } };
  if (NOTE_IMG.has(ext)) return { bucket: "notes", entry: { ...entry, type: "image" } };
  if (TEXT_EXT.has(ext)) {
    const bucket = /^java/i.test(toPosix(rel)) ? "java" : "cpp";
    return { bucket, entry: { ...entry, lang: "plaintext" } };
  }
  return null;
}

function git(cmd) {
  try {
    return execSync(`git ${cmd}`, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
}

/**
 * Where the site loads files from. On Vercel the build env names the exact
 * repo + commit; locally we read the git remote and HEAD.
 */
function repoInfo() {
  const env = process.env;
  let owner = env.VERCEL_GIT_REPO_OWNER || "";
  let repo = env.VERCEL_GIT_REPO_SLUG || "";
  if (!owner || !repo) {
    const m = git("remote get-url origin").match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/i);
    if (m) [owner, repo] = [m[1], m[2]];
  }
  const ref = env.VERCEL_GIT_COMMIT_SHA || git("rev-parse HEAD") || "main";
  const url = owner && repo ? `https://github.com/${owner}/${repo}` : "";
  return { owner, repo, ref, url };
}

async function main() {
  const topEntries = await fs.readdir(ROOT, { withFileTypes: true });
  const lectures = [];
  const extras = []; // PracticeProblems, Hackathon, etc.

  for (const e of topEntries) {
    if (!e.isDirectory() || SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
    const dir = path.join(ROOT, e.name);
    const files = await walk(dir, dir);

    const cpp = [];
    const java = [];
    const notes = [];
    for (const rel of files) {
      const c = classify(e.name, rel);
      if (!c) continue;
      if (c.bucket === "cpp") cpp.push(c.entry);
      else if (c.bucket === "java") java.push(c.entry);
      else notes.push(c.entry);
    }
    const sortByName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
    cpp.sort(sortByName);
    java.sort(sortByName);
    notes.sort(sortByName);

    const lecMatch = e.name.match(/^Lecture\s+(\d+)/i);
    if (lecMatch) {
      const num = parseInt(lecMatch[1], 10);
      lectures.push({
        id: e.name,
        num,
        title: deriveTitle(String(num).padStart(2, "0"), cpp, java, notes),
        folder: e.name,
        notes,
        cpp,
        java,
      });
    } else if (notes.length || cpp.length || java.length) {
      extras.push({ id: e.name, title: prettify(e.name), folder: e.name, notes, cpp, java });
    }
  }

  lectures.sort((a, b) => a.num - b.num);
  extras.sort((a, b) => a.title.localeCompare(b.title));

  const manifest = {
    generatedAt: new Date().toISOString(),
    repo: repoInfo(),
    counts: {
      lectures: lectures.length,
      cpp: lectures.reduce((n, l) => n + l.cpp.length, 0),
      java: lectures.reduce((n, l) => n + l.java.length, 0),
      notes: lectures.reduce((n, l) => n + l.notes.length, 0),
    },
    lectures,
    extras,
  };

  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(OUT, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(
    `Wrote ${path.relative(ROOT, OUT)} — ${lectures.length} lectures, ` +
      `${extras.length} extra sections, ${manifest.counts.cpp} C++ / ${manifest.counts.java} Java / ${manifest.counts.notes} note files.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
