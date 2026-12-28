import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const data = new Map<string, unknown>();
vi.mock('../lib/db', () => ({
  getMetaValue: async (key: string) => data.get(key),
  setMetaValue: async (key: string, value: unknown) => data.set(key, value),
  deleteMetaValue: async (key: string) => data.delete(key),
}));
const email = 'teste@example.org';
const response = (n: number) => Response.json({
  access_token: 'access'+n, refresh_token: 'rotate'+n, provider_token: 'google',
  expires_in: 3600, user: { email, email_confirmed_at: 'today', app_metadata: { provider: 'google' } },
});
const request = vi.fn();
beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  data.clear();
  vi.stubGlobal('navigator', { onLine: true, locks: { request: (_: string, fn: () => unknown) => fn() } });
  vi.stubGlobal('window', { setTimeout });
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('fetch', request.mockReset());
  const { startSession } = await import('./session');
  await startSession({ email, refresh: 'rotate0', token: 'access0', duration: 3600000 }, true);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('F5 e reabertura usam a última rotação, sem persistir acesso nem estender o prazo', async () => {
  const until = Date.now() + 30 * 86400000;
  for (const n of [1,2]) {
    vi.resetModules();
    request.mockResolvedValueOnce(response(n));
    const { resumeSocial, snapshot } = await import('./login');
    await resumeSocial();
    expect(snapshot().email).toBe(email);
    expect(request).toHaveBeenLastCalledWith(expect.stringMatching(/\/refresh$/), expect.objectContaining({
      body: JSON.stringify({ refresh_token: 'rotate'+(n-1) }),
    }));
    expect([...data.values()]).toEqual([{ email, until, refresh: 'rotate'+n, id: expect.any(String) }]);
    vi.setSystemTime(Date.now()+86400000);
  }
  vi.setSystemTime(until);
  expect(await (await import('./session')).restoreSession()).toBeUndefined();
  expect(data.size).toBe(0);
  expect(request).toHaveBeenCalledTimes(2);
});

test('erro transitório preserva sessão, revogação a remove', async () => {
  const { restoreSession, SessionEnded } = await import('./session');
  request.mockResolvedValueOnce(new Response(null,{status:503})).mockResolvedValueOnce(new Response(null,{status:400}));
  await expect(restoreSession()).rejects.toThrow();
  expect(data.size).toBe(1);
  await expect(restoreSession()).rejects.toBeInstanceOf(SessionEnded);
  expect(data.size).toBe(0);
});

test('renovação antecipada mantém o painel, saída impede a próxima restauração', async () => {
  const { resumeSocial, snapshot, signOut } = await import('./login');
  request.mockResolvedValueOnce(response(1)).mockResolvedValueOnce(response(2)).mockResolvedValueOnce(Response.json({}));
  await resumeSocial();
  const before = snapshot();
  await vi.advanceTimersByTimeAsync(3540000);
  expect(request).toHaveBeenCalledTimes(2);
  expect(snapshot()).toBe(before);
  await signOut();
  await resumeSocial();
  expect(data.size).toBe(0);
  expect(snapshot().email).toBeUndefined();
});
