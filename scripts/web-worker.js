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

// A página só solicita a troca após um clique, com o build que exibiu no aviso.
self.addEventListener('message', event => {
  if (event.origin !== self.location.origin || event.source?.type !== 'window') return;
  if (event.data?.type === 'tomo-build') {
    event.source.postMessage({ type: 'tomo-build', build: version, release });
  } else if (event.data?.type === 'tomo-activate' && event.data.build === version) {
    event.waitUntil(self.skipWaiting());
  }
});

// Abas em edição podem pedir módulos da versão anterior depois da ativação.
// Limpar os caches antigos quando não houver outras janelas usando a estante.
async function cleanShells() {
  const keys = await caches.keys();
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (windows.some(client => ['/', '/index.html'].includes(new URL(client.url).pathname))) return;
  const current = keys.indexOf(cacheName);
  if (current < 0) return;
  await Promise.all(keys.slice(0, current).filter(key => key.startsWith(prefix)).map(key => caches.delete(key)));
}

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([self.clients.claim(), cleanShells()]));
});

async function previousAsset(request) {
  for (const key of await caches.keys()) {
    if (!key.startsWith(prefix) || key === cacheName) continue;
    const hit = await caches.match(request, { cacheName: key });
    if (hit) return hit;
  }
  return fetch(request);
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search) return;
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  if (path === '/index.html' && request.mode === 'navigate') event.waitUntil(cleanShells());
  if (!shell.has(path)) {
    if (/^\/assets\/[\w.-]+-[\w-]{8,}\.(js|css|woff2|png)$/.test(path)) {
      event.respondWith(previousAsset(request));
    }
    return;
  }
  event.respondWith(caches.match(path, { cacheName }).then(hit => hit || fetch(request)));
});

// Os avisos não exibem dados privados e nunca abrem um destino recebido por push.
self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('Tomo Social', {
    body: 'Você tem novidades. Abra o Tomo para consultar.',
    icon: '/icons/icon-192.png', tag: 'tomo-social',
  }));
});

self.addEventListener('notificationclick', event => {
  if (event.notification.tag !== 'tomo-social') return;
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = windows.find(client => {
      const url = new URL(client.url);
      return url.origin === self.location.origin && ['/', '/index.html'].includes(url.pathname);
    });
    if (!app) return self.clients.openWindow('/#social');
    app.postMessage({ type: 'tomo-open-social' });
    return app.focus();
  })());
});
