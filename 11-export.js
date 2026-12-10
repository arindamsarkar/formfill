/* Flatten the field layout onto the original PDF with pdf-lib.
   Everything is drawn as real PDF content: vector ticks, embedded text, embedded images. */

const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
const fontkit = window.fontkit;

const DEVA = /[\u0900-\u097F]/;

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "#111111");
  const n = parseInt(m ? m[1] : "111111", 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function dataUrlToBytes(dataUrl) {
  const base64 = dataUrl.split(",")[1] || "";
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

async function embedImage(pdf, cache, dataUrl) {
  if (cache.has(dataUrl)) return cache.get(dataUrl);
  const bytes = dataUrlToBytes(dataUrl);
  let img;
  if (/^data:image\/png/i.test(dataUrl)) img = await pdf.embedPng(bytes);
  else if (/^data:image\/jpe?g/i.test(dataUrl)) img = await pdf.embedJpg(bytes);
  else img = await pdf.embedPng(bytes);
  cache.set(dataUrl, img);
  return img;
}

/* Split a string into Devanagari and non-Devanagari runs so Latin text inside a
   Hindi field still renders (Noto Sans Devanagari has no Latin glyphs). */
function splitRuns(text) {
  const runs = [];
  let kind = null;
  let buf = "";
  for (const ch of text) {
    const k = DEVA.test(ch) ? "deva" : "latin";
    if (kind === null) { kind = k; buf = ch; continue; }
    if (k === kind) { buf += ch; continue; }
    runs.push({ kind, text: buf });
    kind = k;
    buf = ch;
  }
  if (buf) runs.push({ kind, text: buf });
  return runs;
}

function widthOf(text, size, font) {
  try { return font.widthOfTextAtSize(text, size); } catch (e) { return text.length * size * 0.5; }
}

function wrapLine(line, size, font, maxWidth) {
  if (!maxWidth || widthOf(line, size, font) <= maxWidth) return [line];
  const words = line.split(/(\s+)/);
  const out = [];
  let cur = "";
  for (const w of words) {
    const next = cur + w;
    if (cur && widthOf(next.trimEnd(), size, font) > maxWidth) {
      out.push(cur.trimEnd());
      cur = w.trimStart();
    } else {
      cur = next;
    }
  }
  if (cur.trim()) out.push(cur.trimEnd());
  return out.length ? out : [line];
}

export async function buildFilledPdf({ bytes, fields, devaBytes }) {
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  pdf.registerFontkit(fontkit);

  const helv = await pdf.embedFont(StandardFonts.Helvetica);
  const helvBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const needsDeva = fields.some((f) => (f.type === "text" || f.type === "date") && DEVA.test(String(f.text || "")));
  const deva = needsDeva && devaBytes ? await pdf.embedFont(devaBytes, { subset: true }) : null;

  const pages = pdf.getPages();
  const imageCache = new Map();

  for (const f of fields) {
    const page = pages[f.page - 1];
    if (!page) continue;
    const H = page.getHeight();
    const color = hexToRgb(f.color);

    if (f.type === "text" || f.type === "date") {
      const raw = String(f.text ?? "");
      if (!raw.trim()) continue;
      const size = f.size || 11;
      const lineH = size * 1.25;
      const latinFont = f.bold ? helvBold : helv;
      const fontFor = (kind) => (kind === "deva" && deva ? deva : latinFont);

      const lines = raw.split("\n").flatMap((line) => wrapLine(line, size, latinFont, f.w - 3));
      lines.forEach((line, i) => {
        if (!line) return;
        const runs = splitRuns(line);
        const total = runs.reduce((sum, r) => sum + widthOf(r.text, size, fontFor(r.kind)), 0);
        let x = f.x + 1.5;
        if (f.align === "center") x = f.x + (f.w - total) / 2;
        else if (f.align === "right") x = f.x + f.w - total - 1.5;
        const top = f.y + i * lineH + (lineH - size) / 2;
        const baseline = H - top - size * 0.86;
        runs.forEach((r) => {
          const font = fontFor(r.kind);
          page.drawText(r.text, { x, y: baseline, size, font, color });
          x += widthOf(r.text, size, font);
        });
      });
      continue;
    }

    if (f.type === "tick" || f.type === "cross") {
      const t = Math.max(0.8, Math.min(f.w, f.h) * 0.12);
      const X = (fx) => f.x + fx * f.w;
      const Y = (fy) => H - f.y - fy * f.h;
      if (f.type === "tick") {
        page.drawLine({ start: { x: X(0.2), y: Y(0.5) }, end: { x: X(0.42), y: Y(0.78) }, thickness: t, color });
        page.drawLine({ start: { x: X(0.42), y: Y(0.78) }, end: { x: X(0.84), y: Y(0.16) }, thickness: t, color });
      } else {
        page.drawLine({ start: { x: X(0.16), y: Y(0.16) }, end: { x: X(0.84), y: Y(0.84) }, thickness: t, color });
        page.drawLine({ start: { x: X(0.84), y: Y(0.16) }, end: { x: X(0.16), y: Y(0.84) }, thickness: t, color });
      }
      continue;
    }

    if (f.type === "sign" || f.type === "image") {
      if (!f.image) continue;
      const img = await embedImage(pdf, imageCache, f.image);
      page.drawImage(img, { x: f.x, y: H - f.y - f.h, width: f.w, height: f.h });
    }
  }

  return pdf.save({ useObjectStreams: true });
}
