import { useEffect, useState } from 'react';
import { subscribeShelfUpdates } from '../lib/db';
import { disable, enable, inspectAccount, settings, synchronizer, type Settings } from './auto';

export function useDriveSync() {
  const [prefs, setPrefs] = useState<Settings>();
  const [sync, setSync] = useState<ReturnType<typeof synchronizer>>();
  const [warning, setWarning] = useState('');
  const [working, setWorking] = useState(false);
  const [generation, setGeneration] = useState(0);
  useEffect(() => { void settings().then(setPrefs); }, []);
  useEffect(() => {
    if (!sync) return;
    let live = true, busy = false, again = false;
    let timer: number;
    function enqueue() {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, 1800);
    }
    async function run() {
      if (!live || !sync) return;
      if (busy) { again = true; return; }
      if (!navigator.onLine) { setWarning('Sem internet. Mudanças salvas neste dispositivo.'); return; }
      busy = true;
      setWorking(true);
      try {
        const { saved, warning } = await sync();
        if (live) { setPrefs(saved); setWarning(warning); }
      } catch (error) {
        if (!live) return;
        const message = error instanceof Error ? error.message : '';
        if (message.startsWith('Reconecte') || message.includes('desativada')) {
          setSync(undefined);
          setPrefs(await settings());
        }
        setWarning(error instanceof TypeError ? 'Falha de conexão. Tentaremos novamente.' : message);
      } finally {
        busy = false;
        if (live) {
          setWorking(false);
          if (again) { again = false; enqueue(); }
        }
      }
    }
    const unsubscribe = subscribeShelfUpdates(enqueue);
    const poll = window.setInterval(run, 45000);
    window.addEventListener('online', enqueue);
    window.addEventListener('offline', enqueue);
    window.addEventListener('focus', enqueue);
    void run();
    return () => {
      live = false;
      unsubscribe();
      window.clearInterval(poll);
      window.clearTimeout(timer);
      window.removeEventListener('online', enqueue);
      window.removeEventListener('offline', enqueue);
      window.removeEventListener('focus', enqueue);
    };
  }, [sync, generation]);

  return {
    prefs, warning, working, active: Boolean(sync),
    refresh: () => setGeneration(v => v + 1),
    async start(session: Awaited<ReturnType<typeof inspectAccount>>, code: string) {
      await enable(session, code);
      setPrefs(await settings());
      setWarning('');
      setSync(() => synchronizer(session));
    },
    async stop() {
      setSync(undefined);
      await disable();
      setPrefs(await settings());
      setWarning('');
      setWorking(false);
    },
  };
}
