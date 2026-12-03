"use strict";

const LANG_LABEL = { cpp: "C++", java: "Java", plaintext: "Text" };
const LANG_HLJS = { cpp: "cpp", java: "java", plaintext: "plaintext" };

const state = { data: null, activeId: null, codeCache: new Map() };

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, props = {}, kids = []) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of [].concat(kids)) n.append(k);
  return n;
};

/** Encode a repo-relative path (with spaces / "C++") into a safe URL. */
function encodePath(p) {
  return p.split("/").map(encodeURIComponent).join("/");
}

/* ---------------- theme + nav ---------------- */
function initTheme() {
  let saved;
  try { saved = localStorage.getItem("lld-theme"); } catch {}
  if (saved) document.documentElement.dataset.theme = saved;
  $("#themeBtn").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("lld-theme", next); } catch {}
  });
}
function closeNav() { document.body.classList.remove("nav-open"); }
function initNav() {
  $("#menuBtn").addEventListener("click", () => document.body.classList.toggle("nav-open"));
  $("#overlay").addEventListener("click", closeNav);
}

/* ---------------- data load ---------------- */
async function load() {
  initTheme();
  initNav();
  initLightbox();
  try {
    const res = await fetch("assets/content.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`content.json → HTTP ${res.status}`);
    state.data = await res.json();
  } catch (err) {
    $("#view").innerHTML = "";
    $("#view").append(
      el("div", { className: "error" },
        `Could not load the content index (assets/content.json). Run "node scripts/generate-index.mjs" first. [${err.message}]`)
    );
    return;
  }
  const r = state.data.repo;
  if (r && r.url) $("#repoLink").href = r.url;
  renderSidebar();
  window.addEventListener("hashchange", route);
  route();
}

/* ---------------- sidebar ---------------- */
function allSections() {
  return [...state.data.lectures, ...state.data.extras];
}
function renderSidebar(filter = "") {
  const list = $("#lectureList");
  list.innerHTML = "";
  const q = filter.trim().toLowerCase();
  const match = (s) => !q || s.title.toLowerCase().includes(q) || String(s.id).toLowerCase().includes(q);

  const lectures = state.data.lectures.filter(match);
  const extras = state.data.extras.filter(match);

  if (lectures.length) list.append(el("div", { className: "lec-group" }, "Lectures"));
  for (const lec of lectures) list.append(navItem(lec, `Lecture ${lec.num}`));
  if (extras.length) list.append(el("div", { className: "lec-group" }, "More"));
  for (const ex of extras) list.append(navItem(ex, ""));
  if (!lectures.length && !extras.length)
    list.append(el("div", { className: "empty" }, "No matches"));
}
function navItem(sec, numLabel) {
  const title = sec.num ? sec.title.replace(/^Lecture\s+\d+\s*[—-]\s*/, "") : sec.title;
  const btn = el("button", {
    className: "lec-item" + (sec.id === state.activeId ? " active" : ""),
    onclick: () => { location.hash = `#/s/${encodeURIComponent(sec.id)}`; closeNav(); },
  });
  if (numLabel) btn.append(el("div", { className: "lec-num" }, numLabel));
  btn.append(el("div", {}, title || sec.id));
  return btn;
}

/* ---------------- routing ---------------- */
function route() {
  const m = location.hash.match(/^#\/s\/(.+)$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    const sec = allSections().find((s) => s.id === id);
    if (sec) return renderSection(sec);
  }
  renderHome();
}

/* ---------------- home ---------------- */
function renderHome() {
  state.activeId = null;
  renderSidebar($("#search").value);
  $("#crumbs").innerHTML = "<b>Home</b>";
  const c = state.data.counts;
  const view = $("#view");
  view.innerHTML = "";

  const hero = el("div", { className: "hero" }, [
    el("h1", {}, "Low Level Design — Notes & Code"),
    el("p", {}, "Every lecture's notes, UML diagrams and C++ / Java code from the Coder Army LLD course. Files are served straight from the GitHub repo — nothing is re-hosted."),
    el("div", { className: "stats" }, [
      stat(c.lectures, "Lectures"),
      stat(c.cpp, "C++ files"),
      stat(c.java, "Java files"),
      stat(c.notes, "Notes & UML"),
    ]),
  ]);
  view.append(hero);

  const grid = el("div", { className: "card-grid" });
  for (const lec of state.data.lectures) grid.append(card(lec, `Lecture ${lec.num}`));
  for (const ex of state.data.extras) grid.append(card(ex, "Section"));
  view.append(grid);
}
function stat(n, l) {
  return el("div", { className: "stat" }, [el("div", { className: "n" }, String(n)), el("div", { className: "l" }, l)]);
}
function card(sec, kicker) {
  const title = sec.num ? sec.title.replace(/^Lecture\s+\d+\s*[—-]\s*/, "") : sec.title;
  const tags = el("div", { className: "c-tags" });
  if (sec.notes.length) tags.append(el("span", { className: "pill note" }, `${sec.notes.length} notes`));
  if (sec.cpp.length) tags.append(el("span", { className: "pill cpp" }, "C++"));
  if (sec.java.length) tags.append(el("span", { className: "pill java" }, "Java"));
  return el("button", {
    className: "card",
    onclick: () => { location.hash = `#/s/${encodeURIComponent(sec.id)}`; },
  }, [
    el("div", { className: "c-num" }, kicker),
    el("div", { className: "c-title" }, title || sec.id),
    tags,
  ]);
}

/* ---------------- section (lecture) view ---------------- */
function renderSection(sec) {
  state.activeId = sec.id;
  renderSidebar($("#search").value);
  $("#crumbs").innerHTML = "";
  $("#crumbs").append(
    el("a", { href: "#/", style: "color:inherit;text-decoration:none" }, "Home"),
    document.createTextNode("  ›  "),
    el("b", {}, sec.id)
  );

  const view = $("#view");
  view.innerHTML = "";
  view.scrollTo?.(0, 0);
  window.scrollTo(0, 0);

  view.append(el("div", { className: "lec-head" }, [
    el("h1", {}, sec.title || sec.id),
    el("div", { className: "sub" }, `${sec.notes.length} notes · ${sec.cpp.length} C++ · ${sec.java.length} Java`),
  ]));

  const tabsDef = [
    { key: "notes", label: "Notes & UML", items: sec.notes },
    { key: "cpp", label: "C++ Code", items: sec.cpp },
    { key: "java", label: "Java Code", items: sec.java },
  ].filter((t) => t.items.length);

  if (!tabsDef.length) {
    view.append(el("div", { className: "empty" }, "No files in this section yet."));
    return;
  }

  const tabBar = el("div", { className: "tabs" });
  const panel = el("div", {});
  view.append(tabBar, panel);

  const show = (def) => {
    [...tabBar.children].forEach((b) => b.classList.toggle("active", b._key === def.key));
    panel.innerHTML = "";
    if (def.key === "notes") renderNotes(panel, def.items);
    else renderCode(panel, def.items);
  };
  tabsDef.forEach((def) => {
    const b = el("button", { className: "tab" }, [
      document.createTextNode(def.label),
      el("span", { className: "badge" }, String(def.items.length)),
    ]);
    b._key = def.key;
    b.onclick = () => show(def);
    tabBar.append(b);
  });
  show(tabsDef[0]);
}

function renderNotes(panel, items) {
  for (const n of items) {
    const url = encodePath(n.path);
    const label = n.name;
    if (n.type === "pdf") {
      panel.append(el("div", { className: "file-block" }, [
        fileBar(label, "note", url, true),
        el("iframe", { className: "pdf-frame", src: url, title: label, loading: "lazy" }),
      ]));
    } else {
      const img = el("img", {
        className: "note-img", src: url, alt: label, loading: "lazy",
        onclick: () => openLightbox(url),
      });
      panel.append(el("div", { className: "file-block" }, [img, el("div", { className: "note-cap" }, label)]));
    }
  }
}

function renderCode(panel, items) {
  for (const f of items) {
    const url = encodePath(f.path);
    const block = el("div", { className: "file-block" });
    const pre = el("pre");
    const code = el("code", { className: "hljs" }, "Loading…");
    pre.append(code);
    block.append(fileBar(f.name, f.lang === "java" ? "java" : "cpp", url, false), pre);
    panel.append(block);
    fetchCode(url).then((text) => {
      code.textContent = text;
      code.className = `hljs language-${LANG_HLJS[f.lang] || "plaintext"}`;
      try { window.hljs && window.hljs.highlightElement(code); } catch {}
      wireCopy(block, text);
    }).catch((e) => {
      code.textContent = `// Failed to load ${f.path}\n// ${e.message}`;
    });
  }
}

function fileBar(name, kind, url, isPdf) {
  const actions = el("div", { className: "file-actions" });
  if (isPdf) {
    actions.append(el("a", { className: "btn-min", href: url, target: "_blank", rel: "noopener" }, "Open ↗"));
    actions.append(el("a", { className: "btn-min", href: url, download: "" }, "Download"));
  } else {
    actions.append(el("button", { className: "btn-min", "data-copy": "1" }, "Copy"));
    actions.append(el("a", { className: "btn-min", href: url, target: "_blank", rel: "noopener" }, "Raw ↗"));
  }
  return el("div", { className: "file-bar" }, [el("span", { className: "fname" }, name), actions]);
}
function wireCopy(block, text) {
  const btn = block.querySelector('[data-copy]');
  if (!btn) return;
  btn.onclick = async () => {
    try { await navigator.clipboard.writeText(text); btn.textContent = "Copied!"; }
    catch { btn.textContent = "Press Ctrl+C"; }
    setTimeout(() => (btn.textContent = "Copy"), 1400);
  };
}
async function fetchCode(url) {
  if (state.codeCache.has(url)) return state.codeCache.get(url);
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  state.codeCache.set(url, text);
  return text;
}

/* ---------------- lightbox ---------------- */
function initLightbox() {
  const lb = $("#lightbox");
  lb.addEventListener("click", () => (lb.hidden = true));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") lb.hidden = true; });
}
function openLightbox(url) {
  $("#lightboxImg").src = url;
  $("#lightbox").hidden = false;
}

/* ---------------- search ---------------- */
document.addEventListener("DOMContentLoaded", () => {
  $("#search").addEventListener("input", (e) => renderSidebar(e.target.value));
  load();
});
