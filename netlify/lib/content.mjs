// Tidies whatever is sent to be saved, so the stored CV always has the shape the site expects.
export const FIELDS = {
  cards: ["title", "text"],
  timeline: ["when", "title", "place", "text"],
  papers: ["authors", "year", "title", "journal", "details", "tag", "link"],
};
const str = (v, max = 5000) => (typeof v === "string" ? v.slice(0, max) : "");
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, str(o?.[k])]));

export function tidy(c) {
  if (!c || !c.profile || !Array.isArray(c.sections)) return null;
  const ids = new Set();
  return {
    profile: {
      ...pick(c.profile, ["name", "tagline", "affiliation", "email", "summary", "bold", "updated"]),
      links: (Array.isArray(c.profile.links) ? c.profile.links : []).slice(0, 20).map((l) => pick(l, ["label", "url"])),
    },
    private: pick(c.private, ["phone", "address", "visa", "notes"]),
    sections: c.sections.slice(0, 40).map((s, i) => {
      const type = FIELDS[s?.type] ? s.type : "timeline";
      let id = str(s?.id, 40).replace(/[^a-z0-9-]/g, "") || "section-" + i;
      while (ids.has(id)) id += "-2";
      ids.add(id);
      return {
        id, type, title: str(s?.title, 200), show: s?.show !== false, count: str(s?.count, 60),
        items: (Array.isArray(s?.items) ? s.items : []).slice(0, 500).map((it) => pick(it, FIELDS[type])),
      };
    }),
  };
}

// What visitors receive: no private details and no hidden sections.
export const publicView = (c) => ({ profile: c.profile, sections: c.sections.filter((s) => s.show) });
