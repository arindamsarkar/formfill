/* App shell: start screen, file intake, signature pad, export, autosave. */

import { state, resetHistory } from "./state.js";
import { openPdf, isPasswordError } from "./viewer.js";
import { initEditor, loadIntoEditor, placeImageField, select } from "./editor.js";
import { buildFilledPdf } from "./export.js";
import { saveDoc, listDocs, getDoc } from "./store.js";
import { t, applyI18n, getLang, setLang } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const MAX_BYTES = 60 * 1024 * 1024;

let devaBytesPromise = null;
let saveTimer = 0;
let toastTimer = 0;

function toast(msg) {
  const node = $("toast");
  node.textContent = msg;
  node.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("show"), 2600);
}

function showStart() {
  state.editorHidden = true;
  $("editor").hidden = true;
  $("startScreen").hidden = false;
  refreshRecents();
}

function showEditor() {
  state.editorHidden = false;
  $("startScreen").hidden = true;
  $("editor").hidden = false;
}

async function refreshRecents() {
  let rows = [];
  try { rows = await listDocs(); } catch (e) { rows = []; }
  const box = $("recents");
  const list = $("recentList");
  list.textContent = "";
  if (!rows.length) { box.hidden = true; return; }
  box.hidden = false;
  rows.forEach((row) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "recent";
    const thumb = document.createElement("span");
    thumb.className = "rthumb";
    thumb.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 3h8l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M14 3v4h4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
    const meta = document.createElement("span");
    const name = document.createElement("div");
    name.className = "rname";
    name.textContent = row.name;
    const sub = document.createElement("div");
    sub.className = "rmeta";
    const when = new Date(row.updatedAt);
    const fieldCount = (row.fields || []).length;
    sub.textContent = `${when.toLocaleDateString()} · ${fieldCount} field${fieldCount === 1 ? "" : "s"}`;
    meta.appendChild(name);
    meta.appendChild(sub);
    btn.appendChild(thumb);
    btn.appendChild(meta);
    btn.addEventListener("click", () => openStored(row.id));
    list.appendChild(btn);
  });
}

async function openStored(id) {
  try {
    const row = await getDoc(id);
    if (!row) return;
    await startEditor({ bytes: row.bytes, name: row.name, docId: row.id, fields: row.fields || [], page: row.page || 1 });
  } catch (e) {
    toast(t("badPdf"));
  }
}

async function startEditor({ bytes, name, docId, fields, page }) {
  let opened;
  try {
    opened = await openPdf(bytes);
  } catch (err) {
    toast(isPasswordError(err) ? t("encrypted") : t("badPdf"));
    return;
  }
  showEditor();
  await loadIntoEditor({ bytes, pdf: opened.doc, sizes: opened.sizes, name, docId, fields, page });
  resetHistory();
  persistSoon(50);
}

async function openFile(file) {
  if (!file) return;
  const looksPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");
  if (!looksPdf) { toast(t("unsupported")); return; }
  if (file.size > MAX_BYTES) { toast(t("tooBig")); return; }
  const bytes = await file.arrayBuffer();
  const docId = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await startEditor({ bytes, name: file.name.replace(/\.pdf$/i, "") || "form", docId, fields: [], page: 1 });
}

function docRecord() {
  return {
    id: state.docId,
    name: state.name,
    bytes: state.bytes.slice(0),
    fields: state.fields,
    page: state.page,
    sizes: state.sizes,
    updatedAt: Date.now(),
  };
}

export function persistSoon(delay = 600) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (!state.docId || !state.bytes) return;
    saveDoc(docRecord()).catch(() => {});
  }, delay);
}

async function exportPdf() {
  if (!state.pdf) return;
  const btn = $("exportBtn");
  btn.disabled = true;
  $("exportModal").hidden = false;
  try {
    if (!devaBytesPromise) {
      devaBytesPromise = fetch("NotoSansDevanagari-Regular.ttf").then((r) => r.arrayBuffer());
    }
    const devaBytes = await devaBytesPromise;
    const out = await buildFilledPdf({ bytes: state.bytes, fields: state.fields, devaBytes });
    const blob = new Blob([out], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.name.replace(/\s+/g, "-")}-filled.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(t("saved"));
  } catch (err) {
    console.error(err);
    toast(t("badPdf"));
  } finally {
    $("exportModal").hidden = true;
    btn.disabled = false;
  }
}

/* ── signature pad ── */

function openSignaturePad() {
  const modal = $("signModal");
  modal.hidden = false;
  const canvas = $("signPad");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#111";
  let drawing = false;
  let hasInk = false;
  const pos = (ev) => {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  canvas.onpointerdown = (ev) => {
    drawing = true;
    hasInk = true;
    const p = pos(ev);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    canvas.setPointerCapture(ev.pointerId);
  };
  canvas.onpointermove = (ev) => {
    if (!drawing) return;
    const p = pos(ev);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  canvas.onpointerup = () => { drawing = false; };
  canvas.onpointercancel = () => { drawing = false; };

  const clear = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasInk = false;
  };
  $("signClear").onclick = clear;
  $("signCancel").onclick = () => { modal.hidden = true; };
  $("signUpload").onchange = async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    modal.hidden = true;
    const url = await fileToDataUrl(file);
    placeImageField("sign", url);
    persistSoon();
  };
  $("signUse").onclick = () => {
    if (!hasInk) { toast(t("emptyPage")); return; }
    const url = trimCanvas(canvas);
    modal.hidden = true;
    placeImageField("sign", url);
    persistSoon();
  };
}

function trimCanvas(canvas) {
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width; let minY = height; let maxX = 0; let maxY = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return canvas.toDataURL("image/png");
  const pad = 6;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(width, maxX + pad); maxY = Math.min(height, maxY + pad);
  const out = document.createElement("canvas");
  out.width = maxX - minX;
  out.height = maxY - minY;
  out.getContext("2d").drawImage(canvas, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

function fileToDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

/* ── boot ── */

function wireStart() {
  const input = $("fileInput");
  input.addEventListener("change", (ev) => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    openFile(file);
  });

  const dz = $("dropzone");
  ["dragenter", "dragover"].forEach((type) => {
    dz.addEventListener(type, (ev) => { ev.preventDefault(); dz.classList.add("drag"); });
  });
  ["dragleave", "drop"].forEach((type) => {
    dz.addEventListener(type, (ev) => { ev.preventDefault(); dz.classList.remove("drag"); });
  });
  dz.addEventListener("drop", (ev) => {
    const file = ev.dataTransfer?.files?.[0];
    openFile(file);
  });
  window.addEventListener("dragover", (ev) => ev.preventDefault());
  window.addEventListener("drop", (ev) => {
    if ($("editor").hidden === false) return;
    ev.preventDefault();
    const file = ev.dataTransfer?.files?.[0];
    if (file) openFile(file);
  });

  $("langBtn").addEventListener("click", () => {
    setLang(getLang() === "hi" ? "en" : "hi");
    $("langBtn").textContent = getLang() === "hi" ? "हिं" : "EN";
  });

  $("backBtn").addEventListener("click", () => {
    persistSoon(0);
    showStart();
  });
  $("exportBtn").addEventListener("click", exportPdf);

  document.addEventListener("formfill:pick-image", (ev) => {
    if (ev.detail.type === "sign") { openSignaturePad(); return; }
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = "image/*";
    picker.addEventListener("change", async () => {
      const file = picker.files && picker.files[0];
      if (!file) return;
      const url = await fileToDataUrl(file);
      await placeImageField("image", url);
      persistSoon();
    });
    picker.click();
  });
}

function boot() {
  applyI18n();
  $("langBtn").textContent = getLang() === "hi" ? "हिं" : "EN";
  wireStart();
  initEditor({ onChange: () => persistSoon() });
  showStart();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  window.FormFill = { state, select };
}

boot();
