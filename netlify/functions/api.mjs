import { getStore } from "@netlify/blobs";
import start from "../start-content.json";
import { json, tokenOk } from "../lib/auth.mjs";
import { publicView, tidy } from "../lib/content.mjs";
import { buildWord } from "../lib/word.mjs";

const KEEP = 30; // how many earlier versions to keep

async function load(store) {
  const r = await store.getWithMetadata("content", { type: "json" });
  return r ? { content: r.data, etag: r.etag } : { content: start, etag: "" };
}
async function photo(store, req) {
  const saved = await store.get("photo", { type: "arrayBuffer" });
  if (saved) return saved;
  const r = await fetch(new URL("/photo.jpg", req.url));
  return r.ok ? r.arrayBuffer() : null;
}

export default async (req) => {
  const store = getStore({ name: "cv", consistency: "strong" });
  const what = new URL(req.url).pathname.replace("/api/", "");
  const go = req.method + " " + what;

  if (go === "GET content") return json(publicView((await load(store)).content));
  if (go === "GET photo") {
    const p = await photo(store, req);
    if (!p) return new Response("", { status: 404 });
    return new Response(p, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=300" } });
  }

  // Everything below needs the password.
  if (!tokenOk(req)) return json({ error: "Please enter your password again." }, 401);

  if (go === "GET full") return json(await load(store));

  if (go === "POST save") {
    const body = await req.json().catch(() => null);
    const next = tidy(body?.content);
    if (!next) return json({ error: "Something was missing, so nothing was saved." }, 400);
    const before = await load(store);
    if ((body.etag || "") !== before.etag)
      return json({ error: "Your CV was changed in another window. Reload this page before saving, so you don't lose those changes." }, 409);
    next.profile.updated = new Date().toISOString().slice(0, 10);
    const w = await store.setJSON("content", next, before.etag ? { onlyIfMatch: before.etag } : { onlyIfNew: true });
    if (!w.modified) return json({ error: "Your CV was changed in another window. Reload this page before saving." }, 409);
    await store.setJSON("old/" + new Date().toISOString(), before.content);
    const old = (await store.list({ prefix: "old/" })).blobs.map((b) => b.key).sort();
    for (const k of old.slice(0, Math.max(0, old.length - KEEP))) await store.delete(k);
    return json(await load(store));
  }

  if (go === "GET versions")
    return json((await store.list({ prefix: "old/" })).blobs.map((b) => b.key.slice(4)).sort().reverse());
  if (go === "POST version") {
    const { when } = await req.json().catch(() => ({}));
    const c = await store.get("old/" + String(when), { type: "json" });
    return c ? json({ content: c }) : json({ error: "That version is no longer there." }, 404);
  }

  if (go === "POST photo") {
    const b = Buffer.from(await req.arrayBuffer());
    if (b.length > 3e6 || b[0] !== 0xff || b[1] !== 0xd8) return json({ error: "Please choose a normal photo (JPG or PNG)." }, 400);
    await store.set("photo", b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    return json({ ok: true });
  }

  if (go === "GET word") {
    const { content } = await load(store);
    const file = await buildWord(content, await photo(store, req));
    return new Response(file, {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "cache-control": "no-store",
      },
    });
  }
  return json({ error: "Not found" }, 404);
};

export const config = {
  path: ["/api/content", "/api/photo", "/api/full", "/api/save", "/api/versions", "/api/version", "/api/word"],
};
