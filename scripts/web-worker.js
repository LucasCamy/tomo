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
