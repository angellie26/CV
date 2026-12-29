import { boldParts } from "./bold.js";
import { openEditor } from "./editor.js";

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const web = (u) => (/^https?:\/\//i.test(u) ? esc(u) : "");
let cv = null, photoTag = "";

/* ---- Talking to the server ---- */
let token = "";
try { token = sessionStorage.getItem("cv-token") || ""; } catch {}
const keep = (t) => { token = t; try { t ? sessionStorage.setItem("cv-token", t) : sessionStorage.removeItem("cv-token"); } catch {} };

export async function call(method, what, body) {
  const raw = body instanceof Blob;
  let r;
  try {
    r = await (window.demoFetch || fetch)("/api/" + what, {
      method,
      headers: { ...(token && { authorization: "Bearer " + token }), ...(body && !raw && { "content-type": "application/json" }) },
      body: raw || !body ? body : JSON.stringify(body),
    });
  } catch { throw new Error("No connection. Check your internet and try again."); }
  if (r.status === 429) throw new Error("Too many tries. Please wait a minute.");
  if (!r.ok) {
    const e = new Error((await r.json().catch(() => ({}))).error || "Something went wrong. Please try again.");
    e.status = r.status;
    throw e;
  }
  return r;
}

let noteTimer;
export function note(text) {
  $("note").textContent = text;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => ($("note").textContent = ""), 6000);
}

// Asks for the password in a box. Gives true once it is right, false if cancelled.
export function signIn(title, text) {
  return new Promise((done) => {
    const box = $("ask"), form = box.querySelector("form"), go = form.querySelector(".main");
    let ok = false;
    $("ask-title").textContent = title;
    $("ask-text").textContent = text;
    $("ask-error").textContent = "";
    $("ask-password").value = "";
    form.onsubmit = async (e) => {
      e.preventDefault();
      go.disabled = true;
      try {
        keep((await (await call("POST", "login", { password: $("ask-password").value })).json()).token);
        ok = true;
        box.close();
      } catch (err) { $("ask-error").textContent = err.message; $("ask-password").select(); }
      go.disabled = false;
    };
    $("ask-cancel").onclick = () => box.close();
    box.onclose = () => { $("ask-password").value = ""; done(ok); };
    box.showModal();
  });
}
export const signOut = () => keep("");

export async function downloadWord() {
  if (!(await signIn("Download CV", "Enter your password to get the Word file."))) return;
  note("Making your Word file…");
  try {
    const file = await (await call("GET", "word")).blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = `${cv.profile.name.replace(/[\\/:*?"<>|]/g, "").trim().replace(/\s+/g, "_")}_CV.docx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    note("Your Word file is downloaded.");
  } catch (e) { note(e.message); }
}

/* ---- Drawing the website ---- */
const more = (t) => (t ? `<p class="more">${esc(t)}</p>` : "");
const draw = {
  cards: (s) => `<div class="cards">${s.items.map((x) => `<div><h3>${esc(x.title)}</h3>${more(x.text)}</div>`).join("")}</div>`,
  timeline: (s) => `<div>${s.items.map((x) => `<div class="line"><div class="when">${esc(x.when)}</div><div><h3>${esc(x.title)}</h3>${x.place ? `<p>${esc(x.place)}</p>` : ""}${more(x.text)}</div></div>`).join("")}</div>`,
  papers: (s) => {
    const kinds = (k) => [...new Set(s.items.map((x) => x[k]).filter(Boolean))].sort();
    const sel = (k, all, label) => kinds(k).length > 1 ? `<select data-by="${k}" id="${s.id}-${k}" aria-label="${label}"><option value="">${all}</option>${(k === "year" ? kinds(k).reverse() : kinds(k)).map((v) => `<option>${esc(v)}</option>`).join("")}</select>` : "";
    const find = s.items.length > 8 ? `<div class="find"><input type="search" id="${s.id}-search" placeholder="Search" aria-label="Search ${esc(s.title)}">${sel("year", "All years", "Year")}${sel("tag", "All indexes", "Index")}</div><p class="found" aria-live="polite"></p>` : "";
    return `<div data-papers="${s.id}">${find}<ol class="papers">${s.items.map((x) => {
      const title = web(x.link) ? `<a href="${web(x.link)}" target="_blank" rel="noopener">${esc(x.title)}</a>` : esc(x.title);
      const where = [x.journal && `<i>${esc(x.journal)}</i>`, esc(x.details)].filter(Boolean).join(", ");
      return `<li class="paper"><span class="when">${esc(x.year)}</span><div>${x.tag ? `<span class="kind">${esc(x.tag)}</span>` : ""}<h3>${title}</h3>${x.authors ? `<p class="who">${boldParts(x.authors, cv.profile.bold).map(([t, b]) => (b ? `<b>${esc(t)}</b>` : esc(t))).join("")}</p>` : ""}${where ? `<p class="where">${where}</p>` : ""}</div></li>`;
    }).join("")}</ol>${s.items.length > 8 ? `<button type="button" class="all">Show all ${s.items.length}</button>` : ""}</div>`;
  },
};

export function show(content) {
  if (content) cv = content;
  const p = cv.profile, parts = cv.sections.filter((s) => s.show !== false && s.items.length);
  document.title = p.name;
  const links = p.links.filter((l) => web(l.url)).map((l) => `<a href="${web(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("");
  const counts = parts.filter((s) => s.count).map((s) => `<a href="#${s.id}"><strong>${s.items.length}</strong><span>${esc(s.count)}</span></a>`).join("");
  $("site").innerHTML = `
<header class="top"><div><b><a href="#top">${esc(p.name)}</a></b><nav aria-label="Sections"><a href="#about">About</a>${parts.map((s) => `<a href="#${s.id}">${esc(s.title)}</a>`).join("")}<a href="#contact">Contact</a></nav></div></header>
<main id="top">
<div class="wrap hero"><div class="who1"><img src="${window.demoPhoto || "/api/photo" + photoTag}" alt="Portrait of ${esc(p.name)}"><div><h1>${esc(p.name)}</h1><p class="tag">${esc(p.tagline)}</p></div></div>
<dl class="facts">${p.email ? `<div><dt>Email</dt><dd><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></dd></div>` : ""}${links ? `<div><dt>Profiles</dt><dd class="row links">${links}</dd></div>` : ""}${p.affiliation ? `<div><dt>Work</dt><dd>${esc(p.affiliation)}</dd></div>` : ""}</dl>
<div class="row"><a class="btn main" href="#contact">Contact me</a><button type="button" data-word>Download CV</button></div></div>
<section id="about"><div class="wrap"><h2>About</h2><p class="bio">${esc(p.summary)}</p>${counts ? `<div class="counts">${counts}</div>` : ""}</div></section>
${parts.map((s) => `<section id="${s.id}"><div class="wrap"><h2>${esc(s.title)}</h2>${draw[s.type](s)}</div></section>`).join("")}
</main>
<footer class="contact" id="contact"><div class="wrap"><h2>${p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : "Contact"}</h2><p class="aff">${esc(p.affiliation)}</p>
<div class="row">${p.email ? `<button type="button" id="copy">Copy email address</button>` : ""}${links ? `<div class="row links">${links}</div>` : ""}</div></div>
<div class="wrap foot"><span>© ${new Date().getFullYear()} ${esc(p.name)}</span><button type="button" id="edit">Edit this website</button></div></footer>`;

  document.querySelectorAll("[data-word]").forEach((b) => (b.onclick = downloadWord));
  $("edit").onclick = startEdit;
  if ($("copy")) $("copy").onclick = () => navigator.clipboard.writeText(p.email).then(() => note("Email address copied."), () => note(p.email));
  for (const box of document.querySelectorAll("[data-papers]")) {
    const items = parts.find((s) => s.id === box.dataset.papers).items, rows = box.querySelectorAll(".paper");
    const inputs = box.querySelectorAll(".find input, .find select"), found = box.querySelector(".found"), all = box.querySelector(".all");
    let short = true; // long lists start with the newest 6
    const filter = () => {
      let n = 0;
      const used = [...inputs].some((f) => f.value);
      items.forEach((x, i) => {
        const ok = [...inputs].every((f) => !f.value || (f.dataset.by ? x[f.dataset.by] === f.value : Object.values(x).join(" ").toLowerCase().includes(f.value.trim().toLowerCase())));
        n += ok;
        rows[i].hidden = !ok || (short && !used && n > 6);
      });
      all.hidden = !short || used;
      found.textContent = n === items.length ? `${n} in total` : n ? `${n} of ${items.length}` : "Nothing matches. Try another word or year.";
    };
    if (found) { inputs.forEach((f) => (f.oninput = filter)); all.onclick = () => { short = false; filter(); }; filter(); }
  }
}

async function startEdit() {
  if (!(await signIn("Edit your website", "Enter your password to change anything on this site."))) return;
  try {
    const full = await (await call("GET", "full")).json();
    $("site").hidden = true;
    $("editor").hidden = false;
    scrollTo(0, 0);
    openEditor(full, () => { photoTag = "?" + Date.now(); });
  } catch (e) { note(e.message); }
}
export async function leaveEditor() {
  $("editor").hidden = true;
  $("editor").innerHTML = "";
  $("site").hidden = false;
  scrollTo(0, 0);
  await load();
}

async function load() {
  try {
    show(await (await call("GET", "content")).json());
    if (location.hash === "#edit") startEdit();
    else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch (e) {
    $("site").innerHTML = `<div class="wait"><p></p><br><button type="button">Try again</button></div>`;
    $("site").querySelector("p").textContent = e.message;
    $("site").querySelector("button").onclick = load;
  }
}
load();
