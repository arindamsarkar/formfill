/* Field model helpers: defaults, text measuring, preview DOM. */

import { newId } from "./state.js";

export const TEXT_COLOR = "#111111";

const probe = document.createElement("span");
probe.setAttribute("aria-hidden", "true");
probe.style.cssText = "position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;";
document.body.appendChild(probe);

export function fontFamily(field) {
  return field && field.font === "devanagari"
    ? '"NotoDeva", "Noto Sans Devanagari", sans-serif'
    : "Helvetica, Arial, sans-serif";
}

/* Measure with the same font the preview uses, so boxes fit the text exactly. */
export function measure(text, size, font, bold) {
  probe.style.font = `${bold ? 600 : 400} ${size}px ${fontFamily({ font })}`;
  const lines = String(text || " ").split("\n");
  let max = 0;
  for (const line of lines) {
    probe.textContent = line || " ";
    max = Math.max(max, probe.getBoundingClientRect().width);
  }
  return max;
}

export function lineCount(text) {
  return String(text || "").split("\n").length;
}

export function textHeight(text, size) {
  return lineCount(text) * size * 1.25 + 2;
}

export function autosize(field, maxWidth) {
  const text = String(field.text || "");
  const measured = measure(text, field.size, field.font);
  const cap = maxWidth || 9999;
  field.w = Math.min(cap, Math.max(24, Math.ceil(measured) + 10));
  const lines = text.split("\n").reduce((n, line) => {
    const need = Math.max(1, Math.ceil(measure(line, field.size, field.font) / Math.max(12, field.w - 3)));
    return n + need;
  }, 0);
  field.h = Math.max(1, lines) * field.size * 1.25 + 2;
}

export function createField(type, page, at, extra = {}) {
  const base = {
    id: newId(),
    page,
    type,
    x: Math.round(at.x),
    y: Math.round(at.y),
    w: 120,
    h: 16,
    text: "",
    size: 11,
    align: "left",
    font: "latin",
    bold: false,
    color: TEXT_COLOR,
    autoWidth: true,
  };
  if (type === "text") {
    base.w = 140;
    base.h = textHeight("", 11);
  } else if (type === "date") {
    base.text = todayString();
    base.w = Math.max(70, measure(base.text, 11, "latin") + 6);
    base.h = textHeight(base.text, 11);
  } else if (type === "tick" || type === "cross") {
    base.w = 15;
    base.h = 15;
    base.x = Math.round(at.x - base.w / 2);
    base.y = Math.round(at.y - base.h / 2);
  } else if (type === "sign") {
    base.w = 120;
    base.h = 44;
  } else if (type === "image") {
    base.w = 90;
    base.h = 90;
  }
  return { ...base, ...extra };
}

export function todayString() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

const TICK_SVG = `<svg class="tick-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M18 54 L42 78 L82 20" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CROSS_SVG = `<svg class="cross-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M16 16 L84 84 M84 16 L16 84" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/></svg>`;

export function fieldElement(field, scale, selected) {
  const el = document.createElement("div");
  el.className = `field${selected ? " selected" : ""}`;
  el.dataset.id = field.id;
  el.dataset.type = field.type;
  el.dataset.align = field.align;
  el.dataset.font = field.font;
  el.style.left = `${field.x * scale}px`;
  el.style.top = `${field.y * scale}px`;
  el.style.width = `${Math.max(6, field.w * scale)}px`;
  el.style.height = `${Math.max(6, field.h * scale)}px`;
  el.style.color = field.color || TEXT_COLOR;

  if (field.type === "text" || field.type === "date") {
    const value = document.createElement("div");
    value.className = "fv";
    value.style.fontSize = `${field.size * scale}px`;
    value.style.fontWeight = field.bold ? "600" : "400";
    value.style.whiteSpace = field.autoWidth ? "pre" : "pre-wrap";
    value.textContent = field.text || (field.type === "date" ? todayString() : "");
    if (!field.text) value.style.opacity = "0.45";
    el.appendChild(value);
  } else if (field.type === "tick") {
    el.innerHTML = TICK_SVG;
  } else if (field.type === "cross") {
    el.innerHTML = CROSS_SVG;
  } else if (field.type === "sign" || field.type === "image") {
    if (field.image) {
      const img = document.createElement("img");
      img.src = field.image;
      img.alt = "";
      img.draggable = false;
      el.appendChild(img);
    } else {
      const value = document.createElement("div");
      value.className = "fv";
      value.style.fontSize = `${11 * scale}px`;
      value.style.opacity = "0.5";
      value.textContent = field.type === "sign" ? "signature" : "photo";
      el.appendChild(value);
    }
  }

  if (selected) {
    const grip = document.createElement("span");
    grip.className = "grip";
    grip.dataset.grip = "1";
    el.appendChild(grip);
  }
  return el;
}

export function fitImage(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
    img.onerror = () => resolve({ w: 1, h: 1 });
    img.src = dataUrl;
  });
}
