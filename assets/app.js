"use strict";

const LANG_HLJS = { cpp: "cpp", java: "java", plaintext: "plaintext" };
const IS_LOCAL =
  location.protocol === "file:" ||
  ["localhost", "127.0.0.1", "[::1]", ""].includes(location.hostname) ||
  location.hostname.endsWith(".localhost");
const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const MOBILE = window.matchMedia("(max-width: 820px)");

const state = { data: null, activeId: null, codeCache: new Map(), activeTab: null };

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, props = {}, kids = []) => {
  const n = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    // data-*, aria-* and role must be real attributes (selectors and screen readers read those).
    if (key.includes("-") || key === "role") n.setAttribute(key, value);
    else n[key] = value;
  }
  for (const k of [].concat(kids)) if (k != null) n.append(k);
  return n;
};
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const stripLecture = (t) => t.replace(/^Lecture\s+\d+\s*[—-]\s*/, "");

/** Encode a repo-relative path (with spaces / "C++") into a safe URL path. */
function encodePath(p) {
  return p.split("/").map(encodeURIComponent).join("/");
}

/**
 * Where a repo file is loaded from. Locally: the file sitting next to the page.
 * Deployed: GitHub, through the jsDelivr CDN, pinned to the built commit — so
 * the notes never live on the site's host.
 */
function fileUrl(p) {
  const r = state.data && state.data.repo;
  if (IS_LOCAL || !r || !r.owner) return "/" + encodePath(p);
  return `https://cdn.jsdelivr.net/gh/${r.owner}/${r.repo}@${r.ref}/${encodePath(p)}`;
}
function githubUrl(p) {
  const r = state.data && state.data.repo;
  if (!r || !r.url) return fileUrl(p);
  return `${r.url}/blob/${r.ref || "main"}/${encodePath(p)}`;
}

/** Restart a CSS entrance animation on an element. */
function replay(node, cls) {
  node.classList.remove(cls);
  void node.offsetWidth; // force reflow so the animation runs again
  node.classList.add(cls);
}

/* ---------------- theme + nav ---------------- */
/** Set the site theme and the matching code-highlighting stylesheet. */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = $("#hljs-dark"), light = $("#hljs-light");
  if (dark) dark.disabled = theme === "light";
  if (light) light.disabled = theme !== "light";
}
function initTheme() {
  let saved;
  try { saved = localStorage.getItem("lld-theme"); } catch {}
  applyTheme(saved === "light" ? "light" : "dark");
  $("#themeBtn").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next);
    try { localStorage.setItem("lld-theme", next); } catch {}
  });
}
function closeNav() { document.body.classList.remove("nav-open"); endPeek(); syncNavButton(); }

/**
 * Slide the floating (hover) sidebar away. It stays out of the page layout
 * until it has fully slid off, so the content never shifts underneath it.
 */
let peekEndTimer = 0;
function endPeek() {
  const b = document.body.classList;
  if (!b.contains("sidebar-peek")) return;
  b.remove("sidebar-peek");
  b.add("sidebar-peek-closing");
  clearTimeout(peekEndTimer);
  peekEndTimer = setTimeout(() => b.remove("sidebar-peek-closing"), REDUCED_MOTION ? 0 : 350);
}

/** Is the lecture list showing right now (desktop: not collapsed; phone: slid open)? */
function sidebarVisible() {
  const b = document.body.classList;
  return MOBILE.matches ? b.contains("nav-open") : !b.contains("sidebar-collapsed");
}
function syncNavButton() {
  const btn = $("#menuBtn");
  const open = sidebarVisible();
  btn.setAttribute("aria-expanded", open);
  btn.setAttribute("aria-label", open ? "Hide lecture list" : "Show lecture list");
  btn.title = open ? "Hide sidebar ( [ )" : "Show sidebar ( [ )";
}
/** Desktop: collapse/expand the sidebar (remembered). Phone: slide the menu in/out. */
function toggleSidebar() {
  if (MOBILE.matches) {
    document.body.classList.toggle("nav-open");
  } else {
    clearTimeout(peekEndTimer);
    document.body.classList.remove("sidebar-peek", "sidebar-peek-closing");
    const collapsed = document.body.classList.toggle("sidebar-collapsed");
    try { localStorage.setItem("lld-sidebar", collapsed ? "collapsed" : "open"); } catch {}
  }
  syncNavButton();
}
function initNav() {
  let saved;
  try { saved = localStorage.getItem("lld-sidebar"); } catch {}
  if (saved === "collapsed") document.body.classList.add("sidebar-collapsed");
  $("#menuBtn").addEventListener("click", toggleSidebar);
  $("#overlay").addEventListener("click", closeNav);
  initSidebarPeek();
  MOBILE.addEventListener("change", syncNavButton);
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (e.key === "[" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) toggleSidebar();
  });
  syncNavButton();
}

/**
 * Desktop, sidebar collapsed: hovering the menu button slides the list out over
 * the page; it hides again once the pointer has left both the button and the list.
 */
function initSidebarPeek() {
  const canHover = window.matchMedia("(hover: hover) and (pointer: fine)");
  const btn = $("#menuBtn");
  const bar = $("#sidebar");
  const body = document.body;
  let openTimer = 0;
  let closeTimer = 0;
  const eligible = () => canHover.matches && !MOBILE.matches && body.classList.contains("sidebar-collapsed");
  const open = () => {
    clearTimeout(closeTimer);
    if (!eligible() || body.classList.contains("sidebar-peek")) return;
    clearTimeout(peekEndTimer);
    clearTimeout(openTimer);
    openTimer = setTimeout(() => {
      if (!eligible()) return;
      const top = Math.max(0, $(".topbar").getBoundingClientRect().bottom);
      body.style.setProperty("--topbar-h", `${Math.round(top)}px`);
      body.classList.remove("sidebar-peek-closing");
      body.classList.add("sidebar-peek");
    }, 120);
  };
  const close = () => {
    clearTimeout(openTimer);
    closeTimer = setTimeout(() => {
      // Keep it open while the search box has focus inside the list.
      if (bar.contains(document.activeElement) && document.activeElement.matches("input")) return;
      endPeek();
    }, 300);
  };
  btn.addEventListener("mouseenter", open);
  btn.addEventListener("mouseleave", close);
  bar.addEventListener("mouseenter", () => clearTimeout(closeTimer));
  bar.addEventListener("mouseleave", close);
  bar.addEventListener("focusout", () => { if (!bar.matches(":hover")) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") endPeek(); });
}

/* ---------------- data load ---------------- */
async function load() {
  initTheme();
  initNav();
  initLightbox();
  try {
    const res = await fetch("/assets/content.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`content.json → HTTP ${res.status}`);
    state.data = await res.json();
  } catch (err) {
    $("#view").replaceChildren(
      el("div", { className: "error" },
        `Could not load the content index (assets/content.json). Run "node scripts/generate-index.mjs" first. [${err.message}]`)
    );
    return;
  }
  const r = state.data.repo;
  if (r && r.url) $("#repoLink").href = r.url;
  renderSidebar();
  window.addEventListener("popstate", route);
  document.addEventListener("click", onLinkClick);
  window.addEventListener("resize", () => state.activeTab && moveIndicator(state.activeTab));
  route();
}

/* ---------------- sidebar ---------------- */
function allSections() {
  return [...state.data.lectures, ...state.data.extras];
}
function renderSidebar(filter = "") {
  const list = $("#lectureList");
  list.replaceChildren();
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
  const title = sec.num ? stripLecture(sec.title) : sec.title;
  const btn = el("button", {
    className: "lec-item" + (sec.id === state.activeId ? " active" : ""),
    onclick: () => { navigate(sectionPath(sec)); closeNav(); },
  });
  btn.dataset.id = sec.id;
  if (numLabel) btn.append(el("div", { className: "lec-num" }, numLabel));
  btn.append(el("div", {}, title || sec.id));
  return btn;
}
/** Move the active highlight without rebuilding the list, so it animates. */
function markActive() {
  let activeBtn = null;
  for (const b of document.querySelectorAll(".lec-item")) {
    const on = b.dataset.id === state.activeId;
    b.classList.toggle("active", on);
    if (on) activeBtn = b;
  }
  if (activeBtn) activeBtn.scrollIntoView({ block: "nearest", behavior: REDUCED_MOTION ? "auto" : "smooth" });
}

/* ---------------- routing ---------------- */
/** "PracticeProblems" / "Hackathon 01" -> "practice-problems" / "hackathon-01". */
function slugify(id) {
  return String(id)
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}
/** Lectures live at /course/lecture/<n>; other sections at /course/<slug>. */
function sectionPath(sec) {
  return sec.num ? `/course/lecture/${sec.num}` : `/course/${slugify(sec.id)}`;
}
function navigate(path) {
  if (path !== location.pathname) history.pushState(null, "", path);
  route();
}
/** Same-site links marked data-link change the route without a page reload. */
function onLinkClick(e) {
  const a = e.target.closest && e.target.closest("a[data-link]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  navigate(a.getAttribute("href"));
}
function findSection(path) {
  const lec = path.match(/^\/course\/lecture\/0*(\d+)\/?$/);
  if (lec) return state.data.lectures.find((l) => l.num === Number(lec[1]));
  const other = path.match(/^\/course\/([^/]+)\/?$/);
  if (other) return state.data.extras.find((x) => slugify(x.id) === other[1].toLowerCase());
  return null;
}
function route() {
  // Old links (#/s/Lecture%2016) move to the new path form.
  const old = location.hash.match(/^#\/s\/(.+)$/);
  if (old) {
    const sec = allSections().find((s) => s.id === decodeURIComponent(old[1]));
    history.replaceState(null, "", sec ? sectionPath(sec) : "/");
  }
  const sec = findSection(location.pathname);
  if (sec) {
    document.title = `${sec.title || sec.id} · LLD Notes`;
    return renderSection(sec);
  }
  if (location.pathname !== "/") history.replaceState(null, "", "/");
  document.title = "LLD Notes — Low Level Design Course";
  renderHome();
}
/** Swap the main view's content with an entrance animation. */
function mountView(children) {
  leaveFullscreen();
  const view = $("#view");
  state.activeTab = null;
  view.replaceChildren(...children);
  [...view.children].forEach((c, i) => c.style.setProperty("--i", i));
  replay(view, "enter");
  window.scrollTo(0, 0);
}

/* ---------------- home ---------------- */
function renderHome() {
  state.activeId = null;
  markActive();
  $("#crumbs").replaceChildren(el("b", {}, "Home"));
  const c = state.data.counts;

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

  const grid = el("div", { className: "card-grid" });
  let i = 0;
  for (const lec of state.data.lectures) grid.append(card(lec, `Lecture ${lec.num}`, i++));
  for (const ex of state.data.extras) grid.append(card(ex, "Section", i++));
  mountView([hero, grid]);
}
function stat(n, l) {
  const num = el("div", { className: "n" }, "0");
  countUp(num, n);
  return el("div", { className: "stat" }, [num, el("div", { className: "l" }, l)]);
}
function countUp(node, target) {
  if (REDUCED_MOTION) { node.textContent = String(target); return; }
  const start = performance.now();
  const dur = 900;
  const tick = (t) => {
    const p = Math.min(1, (t - start) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    node.textContent = String(Math.round(target * eased));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function card(sec, kicker, index) {
  const title = sec.num ? stripLecture(sec.title) : sec.title;
  const tags = el("div", { className: "c-tags" });
  if (sec.notes.length) tags.append(el("span", { className: "pill note" }, plural(sec.notes.length, "note")));
  if (sec.cpp.length) tags.append(el("span", { className: "pill cpp" }, "C++"));
  if (sec.java.length) tags.append(el("span", { className: "pill java" }, "Java"));
  const c = el("button", {
    className: "card",
    onclick: () => navigate(sectionPath(sec)),
  }, [
    el("div", { className: "c-num" }, kicker),
    el("div", { className: "c-title" }, title || sec.id),
    tags,
  ]);
  c.style.setProperty("--i", index);
  return c;
}

/* ---------------- section (lecture) view ---------------- */
function renderSection(sec) {
  state.activeId = sec.id;
  markActive();
  $("#crumbs").replaceChildren(
    el("a", { href: "/", className: "crumb-link", "data-link": "1" }, "Home"),
    document.createTextNode("  ›  "),
    el("b", {}, sec.id)
  );

  const head = el("div", { className: "lec-head" }, [
    el("h1", {}, sec.title || sec.id),
    el("div", { className: "sub" },
      `${plural(sec.notes.length, "note")} · ${sec.cpp.length} C++ · ${sec.java.length} Java`),
  ]);

  const tabsDef = [
    { key: "notes", label: "Notes & UML", items: sec.notes },
    { key: "cpp", label: "C++ Code", items: sec.cpp },
    { key: "java", label: "Java Code", items: sec.java },
  ].filter((t) => t.items.length);

  if (!tabsDef.length) {
    mountView([head, el("div", { className: "empty" }, "No files in this section yet.")]);
    return;
  }

  const tabBar = el("div", { className: "tabs", role: "tablist" });
  const indicator = el("span", { className: "tab-indicator" });
  const panel = el("div", { className: "panel" });

  const show = (def) => {
    for (const b of tabBar.querySelectorAll(".tab")) {
      const on = b._key === def.key;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on);
      if (on) { state.activeTab = b; moveIndicator(b); }
    }
    panel.replaceChildren();
    if (def.key === "notes") renderNotes(panel, def.items);
    else renderCodeBrowser(panel, def.items);
    replay(panel, "fade-in");
  };
  tabsDef.forEach((def) => {
    const b = el("button", { className: "tab", role: "tab" }, [
      document.createTextNode(def.label),
      el("span", { className: "badge" }, String(def.items.length)),
    ]);
    b._key = def.key;
    b.onclick = () => show(def);
    tabBar.append(b);
  });
  tabBar.append(indicator);

  mountView([head, tabBar, panel]);
  show(tabsDef[0]);
}

/** Slide the underline to sit under the given tab. */
function moveIndicator(tab) {
  const bar = tab.parentElement;
  const ind = bar && bar.querySelector(".tab-indicator");
  if (!ind) return;
  ind.style.width = `${tab.offsetWidth}px`;
  ind.style.transform = `translate(${tab.offsetLeft}px, ${tab.offsetTop + tab.offsetHeight - 2}px)`;
}

/* ---------------- notes ---------------- */
function renderNotes(panel, items) {
  for (const n of items) {
    const url = fileUrl(n.path);
    if (n.type === "pdf") {
      panel.append(el("div", { className: "file-block" }, [
        fileBar({ path: n.name, url, gh: githubUrl(n.path), pdf: true }),
        el("iframe", { className: "pdf-frame", src: url, title: n.name, loading: "lazy" }),
      ]));
    } else {
      const img = el("img", {
        className: "note-img", src: url, alt: n.name, loading: "lazy",
        onclick: () => openLightbox(url, n.name),
      });
      img.addEventListener("load", () => img.classList.add("loaded"));
      panel.append(el("div", { className: "file-block" }, [
        el("div", { className: "img-wrap" }, img),
        el("div", { className: "note-cap" }, n.name),
      ]));
    }
  }
}

/* ---------------- code browser: directory tree + viewer ---------------- */
const CODE_ROOT = /^(c\+\+|java)\s*code$/i;

/** Turn flat file entries into a nested folder tree. */
function buildTree(items) {
  const root = { name: "", dirs: new Map(), files: [] };
  for (const f of items) {
    const segs = f.name.split("/");
    if (segs.length > 1 && CODE_ROOT.test(segs[0])) segs.shift();
    let node = root;
    for (const dir of segs.slice(0, -1)) {
      if (!node.dirs.has(dir)) node.dirs.set(dir, { name: dir, dirs: new Map(), files: [] });
      node = node.dirs.get(dir);
    }
    node.files.push({ label: segs[segs.length - 1], file: f, rel: segs.join("/") });
  }
  return root;
}
function countFiles(node) {
  let n = node.files.length;
  for (const d of node.dirs.values()) n += countFiles(d);
  return n;
}
const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

function extTag(name) {
  const ext = (name.match(/\.([^.]+)$/) || [, ""])[1].toLowerCase();
  const kind = ext === "java" ? "java" : ["cpp", "cc", "cxx"].includes(ext) ? "cpp"
    : ["h", "hpp", "hh"].includes(ext) ? "hdr" : "txt";
  return el("span", { className: `ext ext-${kind}` }, ext || "txt");
}

function renderTreeNode(node, depth, onSelect) {
  const frag = document.createDocumentFragment();
  for (const name of [...node.dirs.keys()].sort(byName)) {
    const dir = node.dirs.get(name);
    const folder = el("div", { className: "tree-folder open" });
    const row = el("button", { className: "tree-row folder", "aria-expanded": "true" }, [
      el("span", { className: "chev" }, "▸"),
      el("span", { className: "folder-ico" }),
      el("span", { className: "tree-label" }, name),
      el("span", { className: "count" }, String(countFiles(dir))),
    ]);
    row.style.setProperty("--d", depth);
    row.onclick = () => {
      const open = folder.classList.toggle("open");
      row.setAttribute("aria-expanded", open);
    };
    const inner = el("div", { className: "tree-children-inner" });
    inner.append(renderTreeNode(dir, depth + 1, onSelect));
    folder.append(row, el("div", { className: "tree-children" }, inner));
    frag.append(folder);
  }
  for (const f of [...node.files].sort((a, b) => byName(a.label, b.label))) {
    const row = el("button", { className: "tree-row file", title: f.rel }, [
      extTag(f.label),
      el("span", { className: "tree-label" }, f.label),
    ]);
    row.style.setProperty("--d", depth);
    row.onclick = () => onSelect(f, row, true);
    f.row = row;
    frag.append(row);
  }
  return frag;
}
/** First file in display order (folders first, then files, alphabetical). */
function firstFile(node) {
  for (const name of [...node.dirs.keys()].sort(byName)) {
    const f = firstFile(node.dirs.get(name));
    if (f) return f;
  }
  return [...node.files].sort((a, b) => byName(a.label, b.label))[0] || null;
}

function renderCodeBrowser(panel, items) {
  const root = buildTree(items);
  const tree = el("nav", { className: "tree", "aria-label": "Files" }, [
    el("div", { className: "tree-head" }, plural(items.length, "file")),
  ]);
  const viewer = el("div", { className: "code-viewer" });
  let activeRow = null;
  let token = 0;

  const select = (entry, row, userClick) => {
    if (activeRow) activeRow.classList.remove("active");
    activeRow = row;
    row.classList.add("active");

    const f = entry.file;
    const url = fileUrl(f.path);
    const my = ++token;
    const skeleton = el("div", { className: "skeleton" },
      Array.from({ length: 9 }, (_, i) => el("span", { style: `width:${[62, 40, 78, 55, 30, 70, 48, 66, 36][i]}%` })));
    const bar = fileBar({ path: entry.rel, url, gh: githubUrl(f.path), pdf: false });
    viewer.replaceChildren(bar, skeleton);
    wireFullscreen(bar, viewer);
    replay(viewer, "fade-in");
    if (userClick && MOBILE.matches)
      viewer.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "start" });

    fetchCode(url).then((text) => {
      if (my !== token) return; // user picked another file meanwhile
      const code = el("code", { className: `hljs language-${LANG_HLJS[f.lang] || "plaintext"}` });
      code.textContent = text;
      try { window.hljs && window.hljs.highlightElement(code); } catch {}
      const pre = el("pre", { className: "code-pre" }, [lineNumbers(text), code]);
      skeleton.replaceWith(pre);
      wireCopy(bar, text);
    }).catch((e) => {
      if (my !== token) return;
      skeleton.replaceWith(el("div", { className: "error" }, `Failed to load ${f.path} — ${e.message}`));
    });
  };

  tree.append(renderTreeNode(root, 0, select));
  panel.append(el("div", { className: "code-layout" }, [tree, viewer]));
  const first = firstFile(root);
  if (first) select(first, first.row, false);
}

/**
 * Line-number gutter: a separate column beside the code, so highlighting is
 * untouched and selecting/copying code never picks up the numbers.
 */
function lineNumbers(text) {
  const count = text.replace(/\n$/, "").split("\n").length;
  return el("span", { className: "ln", "aria-hidden": "true" },
    Array.from({ length: count }, (_, i) => i + 1).join("\n"));
}

/* ---------------- shared file bar ---------------- */
function fileBar({ path, url, gh, pdf }) {
  const segs = path.split("/");
  const crumbs = el("span", { className: "fname", title: path });
  segs.forEach((s, i) => {
    if (i) crumbs.append(el("span", { className: "sep" }, "/"));
    crumbs.append(i === segs.length - 1 ? el("b", {}, s) : el("span", {}, s));
  });
  const actions = el("div", { className: "file-actions" });
  if (pdf) {
    actions.append(el("a", { className: "btn-min", href: url, target: "_blank", rel: "noopener" }, "Open ↗"));
    actions.append(el("a", { className: "btn-min", href: gh, target: "_blank", rel: "noopener" }, "GitHub ↗"));
  } else {
    actions.append(el("button", { className: "btn-min btn-fs", "data-fs": "1", type: "button" }));
    actions.append(el("button", { className: "btn-min", "data-copy": "1" }, "Copy"));
    actions.append(el("a", { className: "btn-min", href: url, target: "_blank", rel: "noopener" }, "Raw ↗"));
    actions.append(el("a", { className: "btn-min", href: gh, target: "_blank", rel: "noopener" }, "GitHub ↗"));
  }
  return el("div", { className: "file-bar" }, [crumbs, actions]);
}
/* ---------------- full-screen code ---------------- */
const ICON_EXPAND = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_SHRINK = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** True while this viewer is full screen (browser full screen or the in-window fallback). */
function codeIsFull(viewer) {
  return document.fullscreenElement === viewer || viewer.classList.contains("code-max");
}
function syncFullscreenButtons() {
  for (const btn of document.querySelectorAll("[data-fs]")) {
    const viewer = btn.closest(".code-viewer");
    const full = !!viewer && codeIsFull(viewer);
    btn.innerHTML = `${full ? ICON_SHRINK : ICON_EXPAND}<span>${full ? "Exit full screen" : "Full screen"}</span>`;
    btn.setAttribute("aria-pressed", full);
    btn.title = full ? "Exit full screen (Esc)" : "Show the code full screen";
  }
}
/** Leave the in-window fallback mode (browser full screen is left via exitFullscreen). */
function exitCodeMax() {
  document.querySelectorAll(".code-viewer.code-max").forEach((v) => v.classList.remove("code-max"));
  document.body.classList.remove("code-max-open");
  syncFullscreenButtons();
}
function toggleCodeFullscreen(viewer) {
  if (codeIsFull(viewer)) {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    exitCodeMax();
    return;
  }
  // Fallback where element full screen is unavailable (e.g. iPhone Safari): fill the window.
  const fillWindow = () => {
    viewer.classList.add("code-max");
    document.body.classList.add("code-max-open");
    syncFullscreenButtons();
  };
  if (!document.fullscreenEnabled || !viewer.requestFullscreen) return fillWindow();
  // Some embedded browsers never answer the request; don't leave the click doing nothing.
  let settled = false;
  viewer.requestFullscreen().then(
    () => { settled = true; exitCodeMax(); }, // real full screen won: drop any fallback
    () => { settled = true; fillWindow(); }
  );
  setTimeout(() => { if (!settled && document.fullscreenElement !== viewer) fillWindow(); }, 700);
}
function wireFullscreen(bar, viewer) {
  const btn = bar.querySelector("[data-fs]");
  if (btn) btn.onclick = () => toggleCodeFullscreen(viewer);
  syncFullscreenButtons();
}
/** Leaving a page (e.g. browser Back) while full screen: drop back to normal. */
function leaveFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  exitCodeMax();
}

function wireCopy(bar, text) {
  const btn = bar.querySelector("[data-copy]");
  if (!btn) return;
  btn.onclick = async () => {
    try { await navigator.clipboard.writeText(text); btn.textContent = "Copied!"; }
    catch { btn.textContent = "Press Ctrl+C"; }
    btn.classList.add("flash");
    setTimeout(() => { btn.textContent = "Copy"; btn.classList.remove("flash"); }, 1400);
  };
}
async function fetchCode(url) {
  if (state.codeCache.has(url)) return state.codeCache.get(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  state.codeCache.set(url, text);
  return text;
}

/* ---------------- lightbox ---------------- */
function initLightbox() {
  const lb = $("#lightbox");
  lb.addEventListener("click", closeLightbox);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeLightbox(); closeNav(); exitCodeMax(); }
  });
}
function openLightbox(url, alt) {
  const img = $("#lightboxImg");
  img.src = url;
  img.alt = alt || "";
  $("#lightbox").classList.add("open");
}
function closeLightbox() {
  $("#lightbox").classList.remove("open");
}

/* ---------------- boot ---------------- */
document.addEventListener("DOMContentLoaded", () => {
  $("#search").addEventListener("input", (e) => { renderSidebar(e.target.value); });
  document.addEventListener("fullscreenchange", syncFullscreenButtons);
  load();
});
