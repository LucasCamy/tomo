import { useEffect, useState } from 'react';
import { activateUpdate, watchUpdates, type WebUpdate } from './webUpdate';

export function useWebUpdate() {
  const [ready, setReady] = useState<boolean>();
  const [update, setUpdate] = useState<WebUpdate>();
  const [dismissed, setDismissed] = useState('');
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!('serviceWorker' in navigator)) {
      setReady(false);
      return;
    }
    const service = navigator.serviceWorker;
    const build = document.querySelector<HTMLMetaElement>('meta[name="tomo-build"]')?.content;
    let live = true;
    let registration: ServiceWorkerRegistration | undefined;
    let stop: (() => void) | undefined;
    let busy = false;
    let lastCheck = 0;

    async function check() {
      if (busy) return;
      busy = true;
      lastCheck = Date.now();
      try {
        if (!registration) {
          registration = await service.register('/sw.js?offline=1', { updateViaCache: 'none' });
          if (!live) return;
          stop = watchUpdates(registration, service, build ?? '', setReady, setUpdate);
        } else if (navigator.onLine && !registration.installing) {
          await registration.update();
        }
      } catch {
        // Uma falha de rede não invalida a cópia offline que já funciona.
        if (live && !registration) setReady(false);
      } finally { busy = false; }
    }
    const visible = () => {
      if (!document.hidden && navigator.onLine && Date.now() - lastCheck >= 60000) void check();
    };
    void check();
    const timer = window.setInterval(visible, 15 * 60000);
    window.addEventListener('online', check);
    window.addEventListener('focus', visible);
    window.addEventListener('pageshow', visible);
    document.addEventListener('visibilitychange', visible);
    return () => {
      live = false;
      stop?.();
      window.clearInterval(timer);
      window.removeEventListener('online', check);
      window.removeEventListener('focus', visible);
      window.removeEventListener('pageshow', visible);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);

  async function apply() {
    if (!update || applying) return;
    setError('');
    setApplying(true);
    try {
      await activateUpdate(update);
      window.location.reload();
    } catch (e) {
      setError((e as Error).message);
      setApplying(false);
    }
  }

  return { ready, update, applying, error, apply, visible: update && dismissed !== update.build,
    dismiss: () => setDismissed(update?.build ?? '') };
}
