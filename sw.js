/* Service Worker: офлайн-кэш для PWA
   ВАЖНО: после изменения app.js/data.js/units.js/styles.css/index.html
   поднимай CACHE на следующий номер — иначе SW будет отдавать старый кэш. */
const CACHE = "speak90-v16";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./i18n.js",
  "./i18n-en.js",
  "./data.js",
  "./vocab.js",
  "./units.js",
  "./units-extra-zh.js",
  "./units-extra-ar.js",
  "./units-extra-en.js",
  "./content-i18n.js",
  "./manifest.json",
  "./icons/favicon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
];

/* Новый воркер ждёт, пока пользователь не нажмёт «Обновить» в баннере:
   так обновление не подменяет ассеты посреди открытого урока/сессии. */
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
});

self.addEventListener("message", e => {
  if(e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request).then(cached =>
      cached ||
      fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match("./index.html"))
    )
  );
});
