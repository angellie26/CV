// Builds the Word CV from the same content as the website, in the style of the original CV.
import * as d from "docx";
import { boldParts } from "../../public/bold.js";

const NAVY = "00366D", INK = "1E1E1E";
const font = { ascii: "Inter", hAnsi: "Inter", cs: "Inter", eastAsia: "Malgun Gothic" };
const none = { style: d.BorderStyle.NONE, size: 0, color: "auto" };
const noBorders = { top: none, bottom: none, left: none, right: none };

function jpegSize(b) {
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

export async function buildWord(c, photoBuf) {
  const run = (text, o = {}) => new d.TextRun({ text, ...o });
  const link = (url, text = url) => new d.ExternalHyperlink({ link: url, children: [run(text)] });
  const P = (children, o = {}) => new d.Paragraph({ children: [].concat(children), ...o });
  const lines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);
  const bullet = (s) => P(run(s), { numbering: { reference: "dots", level: 0 } });
  const names = (s) => boldParts(s, c.profile.bold).map(([t, b]) => run(t, { bold: b }));
  const okUrl = (u) => /^https?:\/\//i.test(u);

  const row = (label, kids) => P([run(label + "\t", { bold: true }), ...[].concat(kids)], { tabStops: [{ type: "left", position: 1200 }], indent: { left: 1200, hanging: 1200 } });
  const pr = c.private, p = c.profile;
  const right = [P(run(p.name.toUpperCase()), { heading: d.HeadingLevel.TITLE })];
  if (pr.visa) right.push(row("Visa Status:", run(pr.visa)));
  if (pr.address) right.push(row("Address:", run(pr.address)));
  if (pr.phone) right.push(row("Phone:", run(pr.phone)));
  if (p.email) right.push(row("Email:", link("mailto:" + p.email, p.email)));
  for (const l of p.links) if (okUrl(l.url)) right.push(row(l.label + ":", link(l.url)));
  for (const n of lines(pr.notes)) right.push(P(run(n)));

  const pic = photoBuf && Buffer.from(photoBuf), size = pic && jpegSize(pic);
  const photo = size ? [P(new d.ImageRun({ type: "jpg", data: pic, transformation: { width: Math.round((150 * size.w) / size.h), height: 150 },
    altText: { name: "Photo", title: "Photo", description: "Portrait photo of " + p.name } }))] : [P([])];
  const cell = (w, children) => new d.TableCell({ width: { size: w, type: "dxa" }, borders: noBorders, children });
  const body = [new d.Table({ columnWidths: [2250, 8238], width: { size: 10488, type: "dxa" }, layout: "fixed",
    borders: { ...noBorders, insideHorizontal: none, insideVertical: none },
    rows: [new d.TableRow({ children: [cell(2250, photo), cell(8238, right)] })] })];

  const lists = [];
  for (const s of c.sections) {
    if (!s.items.length) continue;
    body.push(P(run(s.title.toUpperCase()), { heading: d.HeadingLevel.HEADING_1 }));
    if (s.type === "papers") {
      const ref = "list-" + s.id;
      lists.push(ref);
      for (const x of s.items) {
        const kids = names(x.authors);
        if (x.year) kids.push(run(` (${x.year}).`));
        kids.push(run((x.authors || x.year ? " " : "") + x.title + (/[.?!]$/.test(x.title) ? " " : ". ")));
        if (x.journal) kids.push(run(x.journal, { italics: true }));
        if (x.details) kids.push(run((x.journal ? ", " : "") + x.details));
        if (x.journal || x.details) kids.push(run(/\.$/.test(x.details || x.journal) ? " " : ". "));
        if (okUrl(x.link)) kids.push(link(x.link), run(" "));
        if (x.tag) kids.push(run(`(${x.tag})`));
        body.push(P(kids, { numbering: { reference: ref, level: 0 }, spacing: { after: 60 } }));
      }
    } else for (const x of s.items) {
      const head = [x.when, x.title].filter(Boolean).join(".  ");
      const under = [...lines(x.place || ""), ...lines(x.text)];
      body.push(P(run(head, { bold: true }), { spacing: { before: 90 }, keepNext: under.length > 0 }), ...under.map(bullet));
    }
  }

  const level = (format, text) => [{ level: 0, format, text, alignment: "left", style: { paragraph: { indent: { left: 460, hanging: 400 } } } }];
  const heading = (size, spacing, border) => ({ run: { font, bold: true, color: NAVY, size }, paragraph: { spacing, border, keepNext: true } });
  return d.Packer.toBuffer(new d.Document({
    title: p.name + " CV", creator: p.name,
    styles: { default: {
      document: { run: { font, size: 20, color: INK }, paragraph: { spacing: { line: 276, lineRule: "auto" } } },
      title: heading(40, { after: 80 }),
      heading1: heading(24, { before: 240, after: 60 }, { bottom: { style: "single", size: 6, space: 2, color: NAVY } }),
      hyperlink: { run: { color: INK } },
    } },
    numbering: { config: [{ reference: "dots", levels: level("bullet", "•") }, ...lists.map((reference) => ({ reference, levels: level("decimal", "%1.") }))] },
    sections: [{
      properties: { titlePage: true, page: { size: { width: 11906, height: 16838 }, margin: { top: 720, bottom: 620, left: 709, right: 709, header: 300, footer: 300 } } },
      headers: {
        first: new d.Header({ children: p.updated ? [P(run("Updated. " + p.updated.replaceAll("-", "."), { size: 17 }), { alignment: "right" })] : [P([])] }),
        default: new d.Header({ children: [P([])] }),
      },
      children: body,
    }],
  }));
}
