// Kuarahy OMR v6.10.0 — mude CACHE_NAME a cada versão (mesma versão do index/worker/manifest).
const CACHE_NAME = 'kuarahy-omr-v6.10.0';
// Essenciais: se um faltar, a instalação falha (melhor que PWA quebrado em silêncio).
const CORE_ASSETS = [
  './',
  './index.html',
  './omr-worker.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];
// Opcionais: falha em um não derruba o offline inteiro.
const OPTIONAL_ASSETS = ['./CHANGELOG.md'];
// Arquivos de código: rede primeiro, para nunca casar index novo com worker velho em cache.
const CODE_ASSETS = ['index.html', 'omr-worker.js', 'manifest.json', 'sw.js'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      await cache.addAll(CORE_ASSETS);
      await Promise.allSettled(OPTIONAL_ASSETS.map(url => cache.add(url)));
    })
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
  const networkFirst = () => fetch(event.request)
    .then(put)
    .catch(() =>
      caches.match(event.request, { ignoreSearch: true })
        .then(c => c || caches.match('./index.html'))
        .then(c => c || new Response('', { status: 503, statusText: 'Offline' }))
    );

  // Páginas e código: rede primeiro (sempre a versão mais nova online), cache se estiver offline.
  const file = reqUrl.pathname.split('/').pop();
  if (event.request.mode === 'navigate' || CODE_ASSETS.includes(file)) {
    event.respondWith(networkFirst());
    return;
  }

  // Demais arquivos (ícones etc.): cache primeiro, com fallback seguro offline.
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
