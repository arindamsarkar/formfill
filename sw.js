/* Offline cache: everything the app needs to run without a network. */
const CACHE = "formfill-v2";
const ASSETS = [
  "./",
  "index.html",
  "app.css",
  "app.js",
  "editor.js",
  "export.js",
  "fields.js",
  "i18n.js",
  "state.js",
  "store.js",
  "viewer.js",
  "pdf-lib.min.js",
  "fontkit.umd.min.js",
  "regenerator.js",
  "pdf.min.mjs",
  "pdf.worker.min.mjs",
  "NotoSansDevanagari-Regular.ttf",
  "manifest.webmanifest",
  "icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match("index.html")))
  );
});
