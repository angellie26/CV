// Splits an author list so that the site owner's own name can be shown in bold.
export function boldParts(text, names) {
  const list = (names || "").split(";").map((n) => n.trim()).filter(Boolean).sort((a, b) => b.length - a.length);
  const out = [];
  let rest = text;
  while (rest) {
    let at = -1, hit = "";
    for (const n of list) {
      const i = rest.indexOf(n);
      if (i >= 0 && (at < 0 || i < at)) [at, hit] = [i, n];
    }
    if (at < 0) { out.push([rest, false]); break; }
    if (at) out.push([rest.slice(0, at), false]);
    out.push([hit, true]);
    rest = rest.slice(at + hit.length);
  }
  return out;
}
