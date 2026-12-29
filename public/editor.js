import { $, call, downloadWord, esc, leaveEditor, note, signIn, signOut } from "./app.js";

// The boxes to fill in for each kind of section: [name, label, big box?]
const FORM = {
  cards: [["title", "Title"], ["text", "Text (each new line becomes a bullet in Word)", 1]],
  timeline: [["when", "Date"], ["title", "Title"], ["place", "Place or organization"], ["text", "Details", 1]],
  papers: [["title", "Title", 1], ["authors", "Authors", 1], ["year", "Year"], ["journal", "Journal, publisher or conference"], ["details", "Volume, pages, or date and country"], ["tag", "Index (such as SSCI or Scopus)"], ["link", "Web link (such as https://doi.org/…)"]],
};
const KIND = { timeline: "Dates and places", papers: "Publications", cards: "Short texts" };

export function openEditor(full, photoChanged) {
  let cv = full.content, etag = full.etag, saved = JSON.stringify(cv), tab = "profile", open = -1, busy = false;
  const ed = $("editor"), dirty = () => JSON.stringify(cv) !== saved;
  const warn = (e) => { if (dirty()) e.preventDefault(); };
  addEventListener("beforeunload", warn);

  const field = (path, label, big, value, extra = "") => `<div class="f"><label for="f-${path}">${label}</label>${big ? `<textarea id="f-${path}" data-path="${path}">${esc(value)}</textarea>` : `<input id="f-${path}" data-path="${path}" value="${esc(value)}" ${extra}>`}</div>`;
  const at = (path) => { const k = path.split("."), last = k.pop(); return [k.reduce((o, x) => o[x], cv), last]; };
  const status = () => { $("e-status").textContent = busy ? "Saving…" : dirty() ? "You have changes that aren't saved yet" : "Everything is saved"; $("e-save").disabled = busy || !dirty(); };

  ed.innerHTML = `<header class="ehead"><h1>Edit your website</h1><p>Choose a part, change the words, then press Save. Your website and your Word file both change right away.</p></header>
<div class="epage"><nav class="tabs" aria-label="Parts of your website"></nav><div class="pane"></div></div>
<div class="bar"><div class="row"><span id="e-status" role="status"></span><button type="button" id="e-word">Download Word</button><button type="button" id="e-close">View website</button><button type="button" class="main" id="e-save">Save</button></div></div>`;
  const tabs = ed.querySelector(".tabs"), pane = ed.querySelector(".pane");

  const panes = {
    profile: () => {
      const p = cv.profile;
      return `<h2>Name and introduction</h2><p class="hint">This is the first thing people see.</p>
${field("profile.name", "Name", 0, p.name)}${field("profile.tagline", "Line under your name", 0, p.tagline)}${field("profile.affiliation", "Where you work", 1, p.affiliation)}${field("profile.email", "Email (shown to everyone)", 0, p.email, 'type="email"')}${field("profile.summary", "Introduction", 1, p.summary)}
${field("profile.bold", "How your name is written in publications, to show it in bold. Put ; between spellings", 0, p.bold)}
<h2>Links</h2><p class="hint">For example ORCID, Google Scholar or LinkedIn. Start each address with https://</p>
${p.links.map((l, i) => `<div class="box"><div class="two">${field(`profile.links.${i}.label`, "Name", 0, l.label)}${field(`profile.links.${i}.url`, "Address", 0, l.url, 'type="url"')}</div><button type="button" class="danger" data-do="unlink" data-i="${i}">Remove link</button></div>`).join("")}<button type="button" data-do="link">Add a link</button>`;
    },
    photo: () => `<h2>Photo</h2><p class="hint">Used on the website and in the Word file. It changes as soon as you choose it.</p><img class="pic" src="${window.demoPhoto || "/api/photo?" + Date.now()}" alt="Your current photo"><label for="e-photo">Choose a new photo</label><input type="file" id="e-photo" accept="image/*">`,
    private: () => `<h2>Private details</h2><p class="hint">These appear only in the Word file. Visitors to your website never receive them.</p>${field("private.phone", "Phone", 0, cv.private.phone)}${field("private.address", "Address", 0, cv.private.address)}${field("private.visa", "Visa status", 0, cv.private.visa)}${field("private.notes", "Anything else for the Word file", 1, cv.private.notes)}`,
    versions: () => `<h2>Earlier versions</h2><p class="hint">Your last 30 saves are kept. Bring one back if you made a mistake. Nothing changes on the website until you press Save.</p><div id="e-versions">Loading…</div>`,
    add: () => `<h2>Add a section</h2><p class="hint">For example Teaching, Service or Students.</p><div class="f"><label for="e-new">Name of the section</label><input id="e-new"></div><div class="f"><label for="e-kind">What goes in it</label><select id="e-kind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div><button type="button" class="main" data-do="newsection">Add section</button>`,
  };
  const section = (n) => {
    const s = cv.sections[n], b = `sections.${n}`;
    return `<h2>${esc(s.title)}</h2><p class="hint">Press an entry to open and change it. Put the newest first.</p>
<div class="row" style="margin-bottom:14px"><button type="button" class="main" data-do="additem">Add new entry</button></div>
${s.items.map((x, i) => `<details data-i="${i}" ${i === open ? "open" : ""}><summary>${esc(x.title || "New entry")}<small>${esc([x.when, x.place, x.year, x.journal].filter(Boolean).join(", "))}</small></summary><div>${FORM[s.type].map(([k, l, big]) => field(`${b}.items.${i}.${k}`, l, big, x[k])).join("")}<div class="row"><button type="button" data-do="up" ${i ? "" : "disabled"}>Move up</button><button type="button" data-do="down" ${i < s.items.length - 1 ? "" : "disabled"}>Move down</button><button type="button" class="danger" data-do="delete">Delete</button></div></div></details>`).join("")}
<br><h2>Section settings</h2><div class="box">${field(b + ".title", "Name of this section", 0, s.title)}${field(b + ".count", "Count shown on the first page, such as “Awards”. Leave empty to show none", 0, s.count)}
<label class="check"><input type="checkbox" id="e-show" ${s.show ? "checked" : ""}> Show on the website (the Word file always has it)</label>
<div class="row"><button type="button" data-do="secup" ${n ? "" : "disabled"}>Move section up</button><button type="button" data-do="secdown" ${n < cv.sections.length - 1 ? "" : "disabled"}>Move section down</button><button type="button" class="danger" data-do="secdelete">Delete section</button></div></div>`;
  };

  function drawTabs() {
    const t = (k, label, small = "") => `<button type="button" data-tab="${k}" aria-current="${String(tab) === String(k)}">${esc(label)}<small>${small}</small></button>`;
    tabs.innerHTML = t("profile", "Name and introduction") + t("photo", "Photo") + t("private", "Private details") + cv.sections.map((s, i) => t(i, s.title, s.show ? s.items.length : "hidden")).join("") + t("add", "Add a section") + t("versions", "Earlier versions");
  }
  function render() {
    drawTabs();
    pane.innerHTML = typeof tab === "number" ? section(tab) : panes[tab]();
    status();
    if (tab === "versions") listVersions();
  }
  async function listVersions() {
    const box = $("e-versions");
    try {
      const v = await (await call("GET", "versions")).json();
      if (box.isConnected) box.innerHTML = v.length ? v.map((w) => `<div class="box row"><span style="margin-right:auto">Before your save on ${esc(new Date(w).toLocaleString())}</span><button type="button" data-do="restore" data-when="${esc(w)}">Bring back</button></div>`).join("") : "Nothing yet. Each time you save, the version before it is kept here.";
    } catch (e) { box.textContent = e.message; }
  }

  // Deleting can be undone until the page is saved or closed.
  const undoable = (text) => { note(text + " Not saved yet, so close without saving to undo."); };
  const swap = (a, i, j) => ([a[i], a[j]] = [a[j], a[i]]);
  const doing = {
    link: () => cv.profile.links.push({ label: "", url: "https://" }),
    unlink: (b) => cv.profile.links.splice(b.dataset.i, 1),
    additem: () => { cv.sections[tab].items.unshift(Object.fromEntries(FORM[cv.sections[tab].type].map(([k]) => [k, ""]))); open = 0; },
    up: (b, i) => { swap(cv.sections[tab].items, i, i - 1); open = i - 1; },
    down: (b, i) => { swap(cv.sections[tab].items, i, i + 1); open = i + 1; },
    delete: (b, i) => { cv.sections[tab].items.splice(i, 1); open = -1; undoable("Entry deleted."); },
    secup: () => { swap(cv.sections, tab, tab - 1); tab--; },
    secdown: () => { swap(cv.sections, tab, tab + 1); tab++; },
    secdelete: () => { cv.sections.splice(tab, 1); tab = "profile"; undoable("Section deleted."); },
    newsection: () => {
      const title = $("e-new").value.trim();
      if (!title) return note("Give the section a name first.");
      cv.sections.push({ id: "s" + Date.now().toString(36), title, type: $("e-kind").value, show: true, count: "", items: [] });
      tab = cv.sections.length - 1;
      open = -1;
    },
    restore: async (b) => {
      cv = (await (await call("POST", "version", { when: b.dataset.when })).json()).content;
      tab = "profile";
      note("Earlier version is back. Press Save to put it on your website.");
    },
  };

  ed.onclick = async (e) => {
    const t = e.target.closest("[data-tab]"), b = e.target.closest("[data-do]");
    if (t) { tab = /^\d+$/.test(t.dataset.tab) ? +t.dataset.tab : t.dataset.tab; open = -1; render(); }
    if (b) try { const d = b.closest("details"); await doing[b.dataset.do](b, d ? +d.dataset.i : -1); render(); } catch (err) { note(err.message); }
  };
  ed.oninput = (e) => {
    if (e.target.dataset.path) { const [o, k] = at(e.target.dataset.path); o[k] = e.target.value; }
    if (e.target.id === "e-show") { cv.sections[tab].show = e.target.checked; drawTabs(); }
    status();
  };
  ed.onchange = async (e) => {
    if (e.target.id !== "e-photo" || !e.target.files[0]) return;
    try {
      const img = await createImageBitmap(e.target.files[0]).catch(() => { throw new Error("This photo can't be opened. Please choose a JPG or PNG."); });
      const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const file = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
      await call("POST", "photo", file);
      photoChanged();
      render();
      note("Your new photo is saved.");
    } catch (err) { note(err.message); }
  };

  async function save() {
    if (busy) return false;
    busy = true; status();
    const sent = JSON.stringify(cv);
    try {
      const send = () => call("POST", "save", { content: cv, etag });
      let r;
      try { r = await send(); }
      catch (e) {
        if (e.status !== 401 || !(await signIn("Password again, please", "You've been signed in for a long time. Your changes are still here."))) throw e;
        r = await send();
      }
      etag = (await r.json()).etag;
      saved = sent;
      note("Saved. Your website and Word file are up to date.");
      busy = false; status(); drawTabs();
      return true;
    } catch (e) { note(e.message); busy = false; status(); return false; }
  }
  $("e-save").onclick = save;
  $("e-word").onclick = async () => { if (!dirty() || (await save())) downloadWord(); };
  let sure = false;
  $("e-close").onclick = () => {
    if (dirty() && !sure) { sure = true; $("e-close").textContent = "Leave without saving"; setTimeout(() => { sure = false; if ($("e-close")) $("e-close").textContent = "View website"; }, 6000); return note("You have changes that aren't saved. Press Save, or press the button again to leave without saving."); }
    removeEventListener("beforeunload", warn);
    ed.onclick = ed.oninput = ed.onchange = null;
    signOut();
    if (location.hash === "#edit") history.replaceState(null, "", location.pathname);
    leaveEditor();
  };
  render();
}
