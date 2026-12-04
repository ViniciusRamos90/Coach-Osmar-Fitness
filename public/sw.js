// Service worker do app instalável. Regra de ouro: com internet, o app sempre vem da versão publicada mais nova.
// - Páginas: busca na internet primeiro; sem internet, usa a última cópia daquela mesma página.
// - Arquivos de /assets/ (nome muda a cada versão): guarda e reaproveita, abre mais rápido.
// - Imagens e ícones: mostra a cópia guardada e atualiza por trás.
// - Banco de dados e qualquer outro site: nunca passa por aqui.
const PAGINAS = "paginas-v1";
const ARQUIVOS = "arquivos-v1";
const IMAGENS = "imagens-v1";
const MAX = { [PAGINAS]: 40, [ARQUIVOS]: 400, [IMAGENS]: 300 };

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set(Object.keys(MAX));
    for (const name of await caches.keys()) if (!keep.has(name)) await caches.delete(name);
    await self.clients.claim();
  })());
});

/** Guarda a resposta e apaga as mais antigas quando passa do limite. */
async function put(cacheName, request, response) {
  const cache = await caches.open(cacheName);
  await cache.put(request, response);
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX[cacheName]))) await cache.delete(old);
}

async function page(request) {
  try {
    const fresh = await fetch(request);
    if (fresh.ok && fresh.type === "basic") put(PAGINAS, request, fresh.clone()).catch(() => {});
    return fresh;
  } catch (error) {
    const cached = await caches.match(request, { cacheName: PAGINAS, ignoreSearch: true });
    if (cached) return cached;
    throw error;
  }
}

/** Sem internet e sem cópia aqui: tenta a cópia que o próprio navegador guardou (como seria sem o service worker). */
const browserCopy = (request, error) => fetch(request.url, { cache: "force-cache" }).catch(() => { throw error; });

async function asset(request) {
  const cached = await caches.match(request, { cacheName: ARQUIVOS });
  if (cached) return cached;
  try {
    const fresh = await fetch(request);
    if (fresh.ok) put(ARQUIVOS, request, fresh.clone()).catch(() => {});
    return fresh;
  } catch (error) {
    return browserCopy(request, error);
  }
}

async function image(event) {
  const cached = await caches.match(event.request, { cacheName: IMAGENS });
  const update = fetch(event.request).then((fresh) => {
    if (fresh.ok) put(IMAGENS, event.request, fresh.clone()).catch(() => {});
    return fresh;
  });
  if (cached) { event.waitUntil(update.catch(() => {})); return cached; }
  // imagem nunca vista e sem internet: responde "sem internet" (como o navegador faria), sem quebrar nada
  return update.catch((error) => browserCopy(event.request, error)).catch(() => new Response("", { status: 504, statusText: "Sem internet" }));
}

// A página avisa quais arquivos já carregou antes do service worker existir (primeira visita): guarda todos,
// para o app abrir sem internet já na próxima vez.
self.addEventListener("message", (event) => {
  const urls = Array.isArray(event.data?.guardar) ? event.data.guardar : [];
  event.waitUntil(Promise.all(urls.map(async (u) => {
    const url = new URL(u, self.location.origin);
    if (url.origin !== self.location.origin) return;
    const name = url.pathname.startsWith("/assets/") ? ARQUIVOS : /^\/(media|icons)\//.test(url.pathname) ? IMAGENS : null;
    if (!name || (await caches.match(url.href, { cacheName: name }))) return;
    const res = await fetch(url.href).catch(() => null);
    if (res?.ok) await put(name, url.href, res);
  })));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") return event.respondWith(page(request));
  if (url.pathname.startsWith("/assets/")) return event.respondWith(asset(request));
  if (/^\/(media|icons)\//.test(url.pathname) || url.pathname === "/favicon.png") return event.respondWith(image(event));
});
