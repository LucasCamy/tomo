import { driveIdentity } from '../lib/drive';
import { settings, synchronizer, type inspectAccount } from '../sync/auto';

export type Account = Awaited<ReturnType<typeof inspectAccount>> & { id?: string; expiresAt?: number };

async function post(action: string, data: object = {}) {
  const res = await fetch('/drive-auth/' + action, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    signal: AbortSignal.timeout(18000),
    headers: { 'Content-Type': 'application/json', 'X-Tomo-Drive': '1' },
    body: JSON.stringify(data),
  });
  if (res.status === 401 || res.status === 403) throw new Error('Reconecte o Google Drive para continuar.');
  if (!res.ok) throw new Error('Renovação do Drive indisponível. Tente novamente.');
  return res.json();
}

export async function available() {
  try { return (await post('status')).client === import.meta.env.VITE_TOMO_GOOGLE_CLIENT_ID; }
  catch { return false; }
}

export async function grant(action: 'exchange' | 'refresh', value: string) {
  const { token, expires, id } = await post(action, action === 'refresh' ? { id: value } : { code: value });
  if (!token || !Number.isFinite(expires) || (action === 'refresh' && value !== id))
    throw new Error('Reconecte o Google Drive para continuar.');
  return { token: token as string, expiresAt: Date.now() + expires * 1000, id: id as string | undefined };
}

export const stop = () => post('stop');
export async function activate(id: string) {
  await post('activate', { id });
  return id;
}

export function renewable(id: string, initial?: Account): ReturnType<typeof synchronizer> {
  let sync = initial && synchronizer(initial);
  let expires = initial?.expiresAt ?? 0;
  async function rotate() {
    const next = await grant('refresh', id);
    const identity = await driveIdentity(next.token);
    sync = synchronizer({ ...identity, token: next.token });
    expires = next.expiresAt;
  }
  return async () => {
    const prefs = await settings();
    if (!prefs?.enabled || prefs.driveSession !== id) throw new Error('Sincronização desativada.');
    if (!sync || Date.now() >= expires - 60000) await rotate();
    try { return await sync!(); }
    catch (error) {
      if (!(error instanceof Error && error.message.startsWith('Reconecte'))) throw error;
      await rotate();
      return sync!();
    }
  };
}
