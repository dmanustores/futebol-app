const CACHE_OFFLINE = "peneira-offline-v2";
const URL_OFFLINE = "/offline.html";
const ASSETS_OFFLINE = [URL_OFFLINE, "/logo-peneira.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_OFFLINE)
      .then((cache) =>
        cache.addAll(ASSETS_OFFLINE.map((url) => new Request(url, { cache: "reload" }))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(
          nomes
            .filter((nome) => nome !== CACHE_OFFLINE)
            .map((nome) => caches.delete(nome)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Deixa pings de verificação de conectividade passarem direto para a rede
  if (url.searchParams.has("ping-rede")) return;

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(async () => {
        const cache = await caches.open(CACHE_OFFLINE);
        return (await cache.match(URL_OFFLINE)) || Response.error();
      }),
    );
    return;
  }

  // Garante o carregamento dos assets da tela offline mesmo sem internet
  if (url.origin === self.location.origin && ASSETS_OFFLINE.includes(url.pathname)) {
    event.respondWith(
      fetch(event.request).catch(async () => {
        const cache = await caches.open(CACHE_OFFLINE);
        return (await cache.match(url.pathname)) || Response.error();
      }),
    );
  }
});

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = { title: "Peneira FC", body: "", url: "/inicio" };
  try {
    payload = { ...payload, ...event.data.json() };
  } catch {
    payload.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: payload.url || "/inicio" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = event.notification.data?.url || "/inicio";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(destino);
          return client.focus();
        }
      }
      return self.clients.openWindow(destino);
    }),
  );
});
