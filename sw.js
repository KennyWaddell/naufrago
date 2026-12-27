const CACHE_NAME = "naufrago-mvp-v0.9.0-beta.17";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./game.js",
  "./js/config.js",
  "./js/math.js",
  "./js/shaders.js",
  "./js/mesh.js",
  "./js/audio.js",
  "./js/save.js",
  "./js/ui.js",
  "./js/ship.js",
  "./js/fauna.js",
  "./manifest.json",
  "./icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Cache-first versionado para recursos propios: carga instantánea y 100 % offline.
// Al subir CACHE_NAME en cada versión, activate limpia cachés antiguas automáticamente.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => (event.request.mode === "navigate" ? caches.match("./index.html") : Response.error()));
    })
  );
});
