import { deleteMetaValue, getMetaValue, setMetaValue } from '../lib/db';

const key = 'social:session:v1';
const lifetime = 30 * 24 * 60 * 60 * 1000;
const closed = 'Sessão social encerrada. Entre novamente.';
const retry = 'Não foi possível renovar a sessão social. Confira a conexão e tente novamente.';
export const endpoint = 'https://tomo.cloudlane.com.br/auth/v1/';
export class SessionEnded extends Error {
  constructor() { super(closed); }
}

export async function requestSession(path: 'token' | 'refresh', body: object) {
  const res = await fetch(endpoint + path, {
    method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    if (path === 'token') throw new Error('Entrada não concluída. Confira se o Google verificou seu e-mail e tente novamente mais tarde.');
    if ([400, 401, 403, 422].includes(res.status)) throw new SessionEnded();
    throw new Error(retry);
  }
  const { user, access_token, refresh_token, expires_in } = await res.json();
  if (user?.app_metadata?.provider !== 'google' || !user.email_confirmed_at ||
      typeof user.email !== 'string' || !user.email || typeof access_token !== 'string' ||
      !access_token || !Number.isFinite(expires_in) || expires_in <= 0) throw new Error('Sessão inválida.');
  return {
    account: typeof user.id === 'string' ? user.id : undefined,
    email: user.email as string, token: access_token as string, duration: Math.min(expires_in,3600) * 1000,
    refresh: typeof refresh_token === 'string' ? refresh_token : '',
  };
}

type Grant = Omit<Awaited<ReturnType<typeof requestSession>>, 'account'> & { account?: string };
type Saved = { id: string; until: number; refresh: string; email: string };
export type Session = Saved & { account?: string; token: string; expires: number; remembered: boolean };
const exclusive = <T>(run: () => Promise<T>) => navigator.locks.request(key, run);
const read = () => getMetaValue<Saved>(key);
const channel = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel(key) : undefined;

export function onRemoved(handle: (id: string) => void) {
  if (channel) channel.onmessage = event => handle(event.data);
}

function withAccess(saved: Saved, grant: Grant, remembered: boolean): Session {
  return { ...saved, account: grant.account, remembered, token: grant.token, expires: Date.now() + grant.duration };
}

export async function startSession(grant: Grant, remember: boolean) {
  const saved = { id: crypto.randomUUID(), until: Date.now() + lifetime, email: grant.email, refresh: grant.refresh };
  const persist = Boolean(remember && grant.refresh && navigator.locks);
  if (persist) await exclusive(async () => {
    const old = await read();
    await setMetaValue(key, saved);
    if (old) channel?.postMessage(old.id);
  });
  return withAccess(saved, grant, persist);
}

export async function forget(session: Session) {
  if (!session.remembered) return;
  await exclusive(async () => {
    if ((await read())?.id === session.id) await deleteMetaValue(key);
    channel?.postMessage(session.id);
  });
}

// A rotação usa o último token gravado por qualquer aba. O prazo original nunca é estendido.
async function rotate(value: Saved, persist: boolean) {
  const { id, until, email, refresh } = value;
  try {
    if (!refresh || !Number.isFinite(until) || Date.now() >= until) throw new SessionEnded();
    const grant = await requestSession('refresh', { refresh_token: refresh });
    if (!grant.refresh || grant.email !== email || Date.now() >= until) throw new SessionEnded();
    const saved = { id, until, email, refresh: grant.refresh };
    if (persist) await setMetaValue(key, saved);
    return withAccess(saved, grant, persist);
  } catch (error) {
    if (error instanceof SessionEnded) {
      if (persist) {
        await deleteMetaValue(key);
        channel?.postMessage(id);
      }
      throw error;
    }
    throw new Error(retry);
  }
}

export function renew(session: Session) {
  if (!session.remembered) return rotate(session,false);
  return exclusive(async () => {
    const current = await read();
    if (!current || current.id !== session.id || current.email !== session.email) throw new SessionEnded();
    return rotate(current,true);
  });
}

export function restoreSession() {
  return exclusive(async () => {
    const current = await read();
    if (!current) return;
    if (Date.now() >= current.until) {
      await deleteMetaValue(key);
      return;
    }
    if (!navigator.onLine) throw new Error(retry);
    return rotate(current,true);
  });
}
