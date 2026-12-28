/* Service worker do Treino App: notificações (lembretes, descanso) e uso sem internet. */
const OFFLINE_CACHE = "treino-offline-v1";
const PAGES_CACHE = "treino-paginas-v1";
const STATIC_CACHE = "treino-estaticos-v1";
const OFFLINE_URL = "/offline.html";
const WARM_MAX = 12;
const WARM_FRESH_MS = 30 * 60 * 1000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(OFFLINE_CACHE).then((c) => c.add(OFFLINE_URL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  const keep = [OFFLINE_CACHE, PAGES_CACHE, STATIC_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("treino-") && !keep.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Páginas do aluno que ficam guardadas no aparelho para abrir sem internet.
function isAthletePage(url) {
  return url.origin === self.location.origin && url.pathname.startsWith("/aluno") && !url.pathname.includes("/imagem");
}

// Saiu da conta (voltou ao login): apaga as páginas guardadas neste aparelho.
function clearPages() {
  return caches.delete(PAGES_CACHE);
}

async function storePage(request, response) {
  if (!response || !response.ok || response.redirected || response.type !== "basic") return;
  const cache = await caches.open(PAGES_CACHE);
  const copy = response.clone();
  const headers = new Headers(copy.headers);
  headers.set("x-sw-saved-at", String(Date.now()));
  const body = await copy.blob();
  await cache.put(request.url, new Response(body, { status: copy.status, statusText: copy.statusText, headers }));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Arquivos do app (JS/CSS com nome único): do aparelho primeiro.
  if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (req.mode !== "navigate") return;
  if (url.pathname === "/login") event.waitUntil(clearPages());

  // Páginas: internet primeiro (sempre o mais novo); sem sinal, a última versão guardada.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (isAthletePage(url)) event.waitUntil(storePage(req, res));
        if (res.redirected && new URL(res.url).pathname === "/login") event.waitUntil(clearPages());
        return res;
      })
      .catch(async () => {
        const saved = isAthletePage(url) ? await caches.match(req.url, { cacheName: PAGES_CACHE }) : undefined;
        return saved || (await caches.match(OFFLINE_URL)) || Response.error();
      }),
  );
});

// O app pede para guardar de antemão a ficha, os treinos e o histórico (com internet).
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "logout") {
    event.waitUntil(clearPages());
    return;
  }
  if (data.type !== "warm" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PAGES_CACHE);
      for (const raw of data.urls.slice(0, WARM_MAX)) {
        try {
          const url = new URL(raw, self.location.origin);
          if (!isAthletePage(url)) continue;
          const old = await cache.match(url.href);
          const savedAt = Number(old && old.headers.get("x-sw-saved-at"));
          if (savedAt && Date.now() - savedAt < WARM_FRESH_MS) continue;
          const res = await fetch(url.href, { credentials: "same-origin", headers: { accept: "text/html" } });
          await storePage(new Request(url.href), res);
        } catch {
          // sem internet ou página indisponível: tenta na próxima vez
        }
      }
    })(),
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    (async () => {
      if (data.tag === "descanso") {
        // Com o app aberto na tela, o próprio cronômetro já apita: não duplica.
        const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        if (wins.some((c) => c.visibilityState === "visible")) return;
      }
      await self.registration.showNotification(data.title || "Treino App", {
        body: data.body || "",
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        tag: data.tag,
        renotify: data.tag === "descanso",
        vibrate: data.tag === "descanso" ? [300, 100, 300, 100, 400] : undefined,
        data: { url: data.url || "/" },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
