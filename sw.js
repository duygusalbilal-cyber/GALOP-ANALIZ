/* Galop Merkezi: önce ağ, bağlantı yoksa son kayıtlı sürüm. Büyük veri dosyası da böyle saklanır. */
const V = "galop-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("galop-") && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const r = e.request; if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  const anahtar = r.url.split("?")[0];
  e.respondWith(fetch(r).then((y) => { if (y.ok) { const c = y.clone(); e.waitUntil(caches.open(V).then((k) => k.put(anahtar, c)).catch(() => {})); } return y; }).catch(async () => (await caches.match(anahtar)) || Response.error()));
});
self.addEventListener("notificationclick", (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: "window" }).then((l) => (l[0] ? l[0].focus() : self.clients.openWindow("./index.html#/takip")))); });
