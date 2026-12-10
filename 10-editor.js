/* Editor: page rendering, field placement, drag/resize, panel, shortcuts. */

import { state, snapshot, undo, redo } from "./state.js";
import { createField, fieldElement, measure, textHeight, fitImage, autosize } from "./fields.js";
import { renderPage, renderThumb } from "./viewer.js";
import { t } from "./i18n.js";

const $ = (id) => document.getElementById(id);

let el = {};
let onChange = () => {};
let renderToken = 0;
let drag = null;

export function initEditor(hooks = {}) {
  el = {
    editor: $("editor"),
    stage: $("stage"),
    wrap: $("pageWrap"),
    canvas: $("pageCanvas"),
    overlay: $("overlay"),
    thumbs: $("thumbs"),
    pageLabel: $("pageLabel"),
    zoomLabel: $("zoomLabel"),
    docName: $("docName"),
    tools: $("tools"),
    panel: $("fieldPanel"),
    fpText: $("fpText"),
    fpSize: $("fpSize"),
    fpAlign: $("fpAlign"),
    fpFont: $("fpFont"),
    hint: $("stageHint"),
  };
  onChange = hooks.onChange || onChange;
  wire();
}

export function onDocChange(fn) { onChange = fn; }

export async function loadIntoEditor({ bytes, pdf, sizes, name, docId, fields = [], page = 1 }) {
  state.bytes = bytes;
  state.pdf = pdf;
  state.sizes = sizes;
  state.numPages = sizes.length;
  state.name = name;
  state.docId = docId;
  state.fields = fields;
  state.selectedId = null;
  state.tool = null;
  state.page = Math.min(Math.max(1, page), state.numPages);
  state.scale = 1;
  el.docName.textContent = name;
  el.docName.title = name;
  el.panel.hidden = true;
  el.tools.hidden = false;
  setActiveTool(null);
  buildThumbs();
  await new Promise((r) => requestAnimationFrame(r));
  fitWidth();
  await render();
}

export function fitWidth() {
  const size = state.sizes[state.page - 1];
  if (!size) return;
  const cs = getComputedStyle(el.stage);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + 8;
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) + 8;
  const availW = Math.min(el.stage.clientWidth, window.innerWidth) - padX;
  const availH = el.stage.clientHeight - padY;
  const next = Math.min(2, Math.max(0.35, Math.min(availW / size.w, availH / size.h)));
  state.scale = Math.round(next * 100) / 100;
  updateZoomLabel();
}

function updateZoomLabel() {
  el.zoomLabel.textContent = `${Math.round(state.scale * 100)}%`;
}

export async function setPage(n) {
  const next = Math.min(Math.max(1, n), state.numPages);
  if (next === state.page) return;
  state.page = next;
  state.selectedId = null;
  el.panel.hidden = true;
  el.tools.hidden = false;
  await render();
  markThumb();
}

export async function setScale(scale) {
  state.scale = Math.min(3, Math.max(0.3, Math.round(scale * 100) / 100));
  updateZoomLabel();
  await render();
}

export async function render() {
  if (!state.pdf) return;
  const token = ++renderToken;
  const size = state.sizes[state.page - 1];
  el.wrap.style.width = `${Math.floor(size.w * state.scale)}px`;
  el.wrap.style.height = `${Math.floor(size.h * state.scale)}px`;
  await renderPage(state.pdf, state.page, el.canvas, state.scale);
  if (token !== renderToken) return;
  el.wrap.style.width = el.canvas.style.width;
  el.wrap.style.height = el.canvas.style.height;
  el.pageLabel.textContent = `${state.page} / ${state.numPages}`;
  renderOverlay();
  markThumb();
}

export function renderOverlay() {
  el.overlay.textContent = "";
  const frag = document.createDocumentFragment();
  state.fields
    .filter((f) => f.page === state.page)
    .forEach((f) => frag.appendChild(fieldElement(f, state.scale, f.id === state.selectedId)));
  el.overlay.appendChild(frag);
}

function markThumb() {
  el.thumbs.querySelectorAll(".thumb").forEach((node, i) => {
    node.classList.toggle("active", i + 1 === state.page);
  });
}

async function buildThumbs() {
  el.thumbs.textContent = "";
  for (let i = 1; i <= state.numPages; i += 1) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "thumb";
    btn.dataset.page = String(i);
    btn.setAttribute("aria-label", `Page ${i}`);
    const canvas = document.createElement("canvas");
    btn.appendChild(canvas);
    const n = document.createElement("span");
    n.className = "n";
    n.textContent = String(i);
    btn.appendChild(n);
    btn.addEventListener("click", () => setPage(i));
    el.thumbs.appendChild(btn);
    renderThumb(state.pdf, i, canvas, 80);
  }
}

/* ── tools ── */

export function setActiveTool(name) {
  state.tool = name;
  el.tools.querySelectorAll(".tool").forEach((b) => {
    b.classList.toggle("active", b.dataset.tool === name);
  });
  el.wrap.classList.toggle("placing", Boolean(name));
  if (name) hint(t("placed"));
}

let hintTimer = 0;
export function hint(text) {
  el.hint.textContent = text;
  el.hint.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { el.hint.hidden = true; }, 2200);
}

export function pruneEmptyText() {
  const before = state.fields.length;
  state.fields = state.fields.filter((f) => !(f.type === "text" && !String(f.text || "").trim()));
  if (state.fields.length !== before) {
    state.selectedId = null;
    el.panel.hidden = true;
    el.tools.hidden = false;
    renderOverlay();
    onChange();
  }
}

export function addFieldAt(type, point, extra = {}) {
  pruneEmptyText();
  const size = state.sizes[state.page - 1];
  const field = createField(type, state.page, point, extra);
  const maxX = size.w - field.w - 2;
  const maxY = size.h - field.h - 2;
  field.x = Math.min(Math.max(0, field.x), Math.max(0, maxX));
  field.y = Math.min(Math.max(0, field.y), Math.max(0, maxY));
  snapshot();
  state.fields.push(field);
  select(field.id);
  renderOverlay();
  onChange();
  return field;
}

export function select(id) {
  state.selectedId = id;
  const field = state.fields.find((f) => f.id === id) || null;
  if (!field) {
    el.panel.hidden = true;
    el.tools.hidden = false;
    renderOverlay();
    return;
  }
  if (field.type === "text" || field.type === "date") {
    el.panel.hidden = false;
    el.tools.hidden = true;
    el.fpText.value = field.text;
    el.fpText.placeholder = field.type === "date" ? "dd/mm/yyyy" : "Type here";
    el.fpText.dataset.font = field.font;
    el.fpText.focus({ preventScroll: true });
    if (field.type === "date") el.fpText.select();
    syncPanel(field);
  } else {
    el.panel.hidden = true;
    el.tools.hidden = false;
  }
  renderOverlay();
}

function syncPanel(field) {
  if (!field) return;
  el.fpSize.querySelectorAll("button").forEach((b) => b.classList.remove("on"));
  el.fpAlign.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.align === field.align));
  el.fpFont.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.font === field.font));
  el.fpSize.style.display = "";
}

export function deleteSelected() {
  const id = state.selectedId;
  if (!id) return;
  snapshot();
  state.fields = state.fields.filter((f) => f.id !== id);
  state.selectedId = null;
  el.panel.hidden = true;
  el.tools.hidden = false;
  renderOverlay();
  onChange();
}

export function duplicateSelected() {
  const src = state.fields.find((f) => f.id === state.selectedId);
  if (!src) return;
  snapshot();
  const copy = { ...src, x: src.x + 10, y: src.y + 10 };
  copy.id = `${src.id}c${Math.random().toString(36).slice(2, 5)}`;
  state.fields.push(copy);
  select(copy.id);
  onChange();
}

function updateSelected(patch, record = true) {
  const field = state.fields.find((f) => f.id === state.selectedId);
  if (!field) return;
  if (record) snapshot();
  Object.assign(field, patch);
  if ((field.type === "text" || field.type === "date") && field.autoWidth) {
    const size = state.sizes[state.page - 1];
    autosize(field, Math.max(40, size.w - field.x - 8));
  }
  renderOverlay();
  onChange();
}

export function nudge(dx, dy) {
  const field = state.fields.find((f) => f.id === state.selectedId);
  if (!field) return;
  updateSelected({ x: field.x + dx, y: field.y + dy });
}

/* ── wiring ── */

function pointFromEvent(ev) {
  const rect = el.canvas.getBoundingClientRect();
  return { x: (ev.clientX - rect.left) / state.scale, y: (ev.clientY - rect.top) / state.scale };
}

function wire() {
  el.tools.addEventListener("click", (ev) => {
    const btn = ev.target.closest(".tool");
    if (!btn) return;
    const tool = btn.dataset.tool;
    if (tool === "sign" || tool === "image") {
      document.dispatchEvent(new CustomEvent("formfill:pick-image", { detail: { type: tool } }));
      return;
    }
    setActiveTool(state.tool === tool ? null : tool);
  });

  el.stage.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    const fieldEl = ev.target.closest(".field");
    if (fieldEl) {
      ev.preventDefault();
      const field = state.fields.find((f) => f.id === fieldEl.dataset.id);
      if (!field) return;
      if (state.selectedId !== field.id) {
        select(field.id);
        return;
      }
      const grip = ev.target.closest("[data-grip]");
      const pt = pointFromEvent(ev);
      drag = {
        mode: grip ? "resize" : "move",
        id: field.id,
        startX: pt.x,
        startY: pt.y,
        orig: { x: field.x, y: field.y, w: field.w, h: field.h },
        moved: false,
      };
      el.stage.setPointerCapture?.(ev.pointerId);
      fieldEl.setPointerCapture?.(ev.pointerId);
      return;
    }
    if (state.tool) {
      ev.preventDefault();
      const pt = pointFromEvent(ev);
      const field = addFieldAt(state.tool, pt);
      setActiveTool(null);
      if (field.type === "text" || field.type === "date") el.fpText.focus({ preventScroll: true });
      return;
    }
    if (state.selectedId) {
      pruneEmptyText();
      state.selectedId = null;
      el.panel.hidden = true;
      el.tools.hidden = false;
      renderOverlay();
    }
  });

  el.stage.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    const field = state.fields.find((f) => f.id === drag.id);
    if (!field) return;
    const pt = pointFromEvent(ev);
    const dx = pt.x - drag.startX;
    const dy = pt.y - drag.startY;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) drag.moved = true;
    if (drag.mode === "move") {
      field.x = drag.orig.x + dx;
      field.y = drag.orig.y + dy;
    } else {
      field.w = Math.max(12, drag.orig.w + dx);
      field.h = Math.max(10, drag.orig.h + dy);
      field.autoWidth = false;
    }
    renderOverlay();
  });

  const endDrag = () => {
    if (!drag) return;
    const field = state.fields.find((f) => f.id === drag.id);
    if (field) {
      const size = state.sizes[state.page - 1];
      field.x = Math.min(Math.max(0, field.x), Math.max(0, size.w - field.w));
      field.y = Math.min(Math.max(0, field.y), Math.max(0, size.h - field.h));
      if (drag.moved) snapshot();
      renderOverlay();
      onChange();
    }
    drag = null;
  };
  el.stage.addEventListener("pointerup", endDrag);
  el.stage.addEventListener("pointercancel", endDrag);

  el.fpText.addEventListener("input", () => {
    const field = state.fields.find((f) => f.id === state.selectedId);
    if (!field) return;
    updateSelected({ text: el.fpText.value }, false);
  });

  el.fpSize.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button");
    if (!btn) return;
    const field = state.fields.find((f) => f.id === state.selectedId);
    if (!field) return;
    const size = Math.min(48, Math.max(5, field.size + Number(btn.dataset.size)));
    updateSelected({ size });
  });
  el.fpAlign.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button");
    if (!btn) return;
    updateSelected({ align: btn.dataset.align });
    syncPanel(state.fields.find((f) => f.id === state.selectedId));
  });
  el.fpFont.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button");
    if (!btn) return;
    updateSelected({ font: btn.dataset.font });
    el.fpText.dataset.font = btn.dataset.font;
    syncPanel(state.fields.find((f) => f.id === state.selectedId));
  });
  $("fpDelete").addEventListener("click", () => { deleteSelected(); hint(t("deleteField")); });
  $("fpDone").addEventListener("click", () => select(null));
  $("fpDuplicate").addEventListener("click", () => { duplicateSelected(); hint(t("copied")); });

  $("prevPage").addEventListener("click", () => setPage(state.page - 1));
  $("nextPage").addEventListener("click", () => setPage(state.page + 1));
  $("zoomIn").addEventListener("click", () => setScale(state.scale + 0.15));
  $("zoomOut").addEventListener("click", () => setScale(state.scale - 0.15));
  $("undoBtn").addEventListener("click", () => { if (undo()) { renderOverlay(); onChange(); } });
  $("redoBtn").addEventListener("click", () => { if (redo()) { renderOverlay(); onChange(); } });

  document.addEventListener("keydown", (ev) => {
    const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || "");
    if (typing) {
      if (ev.key === "Escape") { select(null); el.stage.focus?.(); }
      return;
    }
    if (state.editorHidden) return;
    const mod = ev.ctrlKey || ev.metaKey;
    if (mod && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      if (ev.shiftKey ? redo() : undo()) { renderOverlay(); onChange(); }
      return;
    }
    if (mod && ev.key.toLowerCase() === "y") { ev.preventDefault(); if (redo()) { renderOverlay(); onChange(); } return; }
    if (ev.key === "Delete" || ev.key === "Backspace") { if (state.selectedId) { ev.preventDefault(); deleteSelected(); } return; }
    if (ev.key.startsWith("Arrow") && state.selectedId) {
      ev.preventDefault();
      const step = ev.shiftKey ? 5 : 1;
      const map = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const d = map[ev.key];
      if (d) nudge(d[0], d[1]);
      return;
    }
    const keys = { t: "text", d: "date", k: "tick", x: "cross", s: "sign", p: "image" };
    if (keys[ev.key.toLowerCase()]) setActiveTool(keys[ev.key.toLowerCase()]);
    if (ev.key === "Escape") setActiveTool(null);
  });

  window.addEventListener("resize", () => {
    if (!state.pdf) return;
    render();
  });
}

export async function placeImageField(type, dataUrl) {
  const dims = await fitImage(dataUrl);
  const size = state.sizes[state.page - 1];
  const maxW = type === "sign" ? Math.min(140, size.w * 0.3) : Math.min(120, size.w * 0.3);
  let w = maxW;
  let h = Math.max(16, (dims.h / dims.w) * w);
  if (h > 70) { w *= 70 / h; h = 70; }
  return addFieldAt(type, { x: (size.w - w) / 2, y: size.h * 0.45 }, { w, h, image: dataUrl, autoWidth: false });
}
