// Network-first service worker: always the newest app when online; works offline after first visit.
// It never touches /api/* (every save and read goes straight to the server) and never caches non-GET requests.
const CACHE = "ajc-v10-checklists";
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/manifest.webmanifest?v=3", "/icons/caring-hands.svg"]))); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  e.respondWith(
    fetch(req, req.mode === "navigate" ? { cache: "no-store" } : undefined)
      .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req).then((r) => r || caches.match("/")))
  );
});

// Lock-screen shift handoff alerts (Web Push). Shows the outgoing caregiver and a preview of their update.
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : "" }; }
  const title = d.title || "Aunt Jodi shift handoff";
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || "A shift update is ready in the app.", tag: d.tag || "ajc-handoff", renotify: true, requireInteraction: true,
    icon: "/icons/caring-hands-192-v3.png", badge: "/icons/caring-hands-192-v3.png", data: { url: d.url || "/#home" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/#home", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) if (c.url.startsWith(self.location.origin)) { c.focus(); return c.navigate ? c.navigate(url) : undefined; }
    return self.clients.openWindow(url);
  }));
});
