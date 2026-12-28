export interface WebUpdate {
  worker: ServiceWorker;
  build: string;
  release: string;
}

// O build distingue também republicações com o mesmo número de versão.
export function watchUpdates(
  registration: ServiceWorkerRegistration,
  service: ServiceWorkerContainer,
  build: string,
  onReady: (ready: boolean) => void,
  onUpdate: (update?: WebUpdate) => void,
) {
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const watched = new WeakSet<ServiceWorker>();
  function inspect() {
    const { active, waiting, installing } = registration;
    for (const worker of [active, waiting, installing]) {
      if (!worker || watched.has(worker)) continue;
      watched.add(worker);
      worker.addEventListener('statechange', inspect, options);
    }
    if (active?.state === 'activated') onReady(true);
    else if (!active && !installing && !waiting) onReady(false);

    const candidate = waiting ?? active;
    if (candidate?.state === 'installed' || candidate?.state === 'activated') {
      candidate.postMessage({ type: 'tomo-build' });
    }
  }
  function receive({ data, source }: MessageEvent) {
    const worker = registration.waiting ?? registration.active;
    if (!worker || source !== worker || data?.type !== 'tomo-build' ||
        typeof data.build !== 'string' || typeof data.release !== 'string') return;
    onUpdate(data.build === build ? undefined : { worker, build: data.build, release: data.release });
  }
  service.addEventListener('message', receive, options);
  service.addEventListener('controllerchange', inspect, options);
  registration.addEventListener('updatefound', inspect, options);
  inspect();
  return () => listeners.abort();
}

// Só a janela que pediu a atualização recarrega, inclusive quando outra
// aba já ativou a versão e esta ainda tem os módulos anteriores em memória.
export function activateUpdate({ worker, build }: WebUpdate): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(false), 15000);
    function finish(ok: boolean) {
      clearTimeout(timeout);
      worker.removeEventListener('statechange', changed);
      if (ok) resolve();
      else reject(new Error('Não foi possível ativar a atualização. Tente novamente.'));
    }
    function changed() {
      if (worker.state === 'activated') finish(true);
      if (worker.state === 'redundant') finish(false);
    }
    worker.addEventListener('statechange', changed);
    if (worker.state === 'installed') {
      try { worker.postMessage({ type: 'tomo-activate', build }); }
      catch { finish(false); }
    } else changed();
  });
}
