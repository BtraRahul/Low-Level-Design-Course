#!/usr/bin/env node
/**
 * Vercel build: regenerate the content index, then copy ONLY the site
 * (index.html + assets/) into dist/. The lecture folders are never deployed —
 * the live site loads them from GitHub through the jsDelivr CDN.
 */
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");

execFileSync(process.execPath, [path.join(ROOT, "scripts", "generate-index.mjs")], { stdio: "inherit" });

await fs.rm(DIST, { recursive: true, force: true });
await fs.mkdir(DIST, { recursive: true });
await fs.copyFile(path.join(ROOT, "index.html"), path.join(DIST, "index.html"));
await fs.cp(path.join(ROOT, "assets"), path.join(DIST, "assets"), { recursive: true });

const files = await fs.readdir(path.join(DIST, "assets"));
console.log(`Built dist/ — index.html + assets/ (${files.join(", ")})`);
