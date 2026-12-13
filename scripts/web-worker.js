// O build injeta version e integrity. Nunca armazenar respostas de APIs nem dados do usuário.
const prefix = 'tomo-shell-';
const cacheName = prefix + version;
const shell = new Set(['/index.html', ...Object.keys(integrity)]);

async function installShell() {
  const options = { cache: 'no-store', credentials: 'omit', redirect: 'error' };
  const page = await fetch('/index.html', options);
  if (!page.ok || !(await page.clone().text()).includes(version)) {
    throw new Error('HTML de outra versão. A estante anterior permanece disponível.');
  }
  const cache = await caches.open(cacheName);
  try {
    await cache.addAll(Object.entries(integrity).map(([path, hash]) =>
      new Request(path, { ...options, integrity: hash })
    ));
    await cache.put('/index.html', page);
  } catch (error) {
    await caches.delete(cacheName);
    throw error;
  }
}

self.addEventListener('install', event => event.waitUntil(installShell()));

// Sem skipWaiting: as abas abertas terminam de usar a versão anterior antes da limpeza.
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key))
  )));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search) return;
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  if (!shell.has(path)) return;
  event.respondWith(caches.match(path, { cacheName }).then(hit => hit || fetch(request)));
});
