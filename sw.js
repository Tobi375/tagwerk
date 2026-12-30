// Tagwerk Offline: zeigt sofort die gespeicherte Fassung und lädt Updates im Hintergrund nach.
// Alle Apps unter tobi375.github.io teilen sich den Cache-Speicher.
// Deshalb räumt Tagwerk nur eigene Caches auf (Präfix "tagwerk-"), nie die anderer Apps.
const PREFIX = "tagwerk-";
const CACHE = PREFIX + "v3";
// Wartet höchstens ms Millisekunden aufs Netz, damit ein schwaches Funknetz nichts blockiert.
const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(undefined), ms))]);
const CORE = ["./", "index.html", "manifest.json", "apple-touch-icon.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isFont = url.host === "fonts.googleapis.com" || url.host === "fonts.gstatic.com";
  if (url.origin !== location.origin && !isFont) return;
  // Nur Anfragen aus dem eigenen Ordner /tagwerk/ bedienen.
  if (url.origin === location.origin && !url.pathname.startsWith(new URL("./", self.registration.scope).pathname)) return;

  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const key = req.mode === "navigate" ? "index.html" : req;
      const cached = await cache.match(key, { ignoreSearch: true });
      const fresh = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) cache.put(key, res.clone());
          return res;
        })
        .catch(() => cached);
      // Schriften ändern sich nie: aus dem Cache, sonst einmal laden.
      if (isFont) return cached || withTimeout(fresh, 2500).then((r) => r || Response.error());
      // Alles andere: sofort aus dem Cache, Update kommt beim nächsten Öffnen.
      if (cached) { e.waitUntil(fresh); return cached; }
      return fresh;
    })
  );
});
