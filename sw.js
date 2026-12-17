// Hors connexion : tout le contenu de l'appli est gardé dans le téléphone.
const VERSION = "78da4b45";
const CACHE = "english-" + VERSION;
const POLICES = "english-polices";
const FICHIERS = ["./", "index.html", "app.js", "data.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== POLICES).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.open(CACHE).then(async (c) => {
        const r = await c.match(req, { ignoreSearch: true });
        if (r) return r;
        try { return await fetch(req); }
        catch (err) { if (req.mode === "navigate") return (await c.match("./")) || Response.error(); return Response.error(); }
      })
    );
  } else if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(
      caches.open(POLICES).then(async (c) => {
        const r = await c.match(req);
        if (r) return r;
        try { const n = await fetch(req); if (n.ok || n.type === "opaque") c.put(req, n.clone()); return n; }
        catch (err) { return Response.error(); }
      })
    );
  }
});
