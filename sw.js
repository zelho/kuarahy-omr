// Mude este nome a cada versão: o cache antigo é apagado na ativação.
const CACHE_NAME = 'kuarahy-omr-v5.0.5';
const CORE_ASSETS = [
  './',
  './index.html',
  './omr-worker.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './CHANGELOG.md'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS))
  );
  // Sem skipWaiting aqui: a versão nova espera o professor tocar em "Atualizar" (mensagem SKIP_WAITING).
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.protocol !== 'http:' && reqUrl.protocol !== 'https:') return;
  const sameOrigin = reqUrl.origin === self.location.origin;

  const put = response => {
    if (response && response.ok && sameOrigin) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(c => c.put(event.request, copy)).catch(() => {});
    }
    return response;
  };

  // Páginas: rede primeiro (sempre a versão mais nova online), cache se estiver offline.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(put)
        .catch(() =>
          caches.match(event.request, { ignoreSearch: true })
            .then(c => c || caches.match('./index.html'))
        )
    );
    return;
  }

  // Demais arquivos: cache primeiro, com fallback seguro offline.
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request)
        .then(put)
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
    })
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
