import { stableId, legacyId, storeId, storeClientId } from '../lib/extensionIds';
import { deleteMetaValue, getMetaValue, OWNER_KEY, PAIR_KEY, setMetaValue } from '../lib/db';
import { driveIdentity } from '../lib/drive';
import { disable, enable, inspectAccount, settings, synchronizer } from './auto';

const alarm = 'tomo-drive-poll';
const failure = 'drive:problem';
export { stableId };
export function supported() {
  if (typeof chrome === 'undefined' || typeof chrome.identity?.getAuthToken !== 'function') return false;
  const manifest = chrome.runtime.getManifest();
  if (chrome.runtime.id === storeId) return manifest.oauth2?.client_id === storeClientId;
  return chrome.runtime.id === (manifest.key ? stableId : legacyId);
}

export async function auth(interactive: boolean) {
  if (!supported()) throw new Error('Use o pacote compatível com esta instalação.');
  try {
    const { token } = await chrome.identity.getAuthToken({ interactive });
    if (token) return token;
  } catch (e) {
    if (interactive && e instanceof Error) throw new Error('Confira o login do perfil do Chrome. ' + e.message);
  }
  throw new Error('Reconecte o Google Drive na extensão.');
}

async function withToken<T>(interactive: boolean, use: (token: string) => Promise<T>) {
  const token = await auth(interactive);
  try {
    return await use(token);
  } catch (error) {
    if (!(error instanceof Error) || !error.message.startsWith('Reconecte')) throw error;
    await chrome.identity.removeCachedAuthToken({ token });
    return use(await auth(false));
  }
}

export async function preview() {
  const { owner, label, local, remote } = await withToken(true, inspectAccount);
  return { owner, label, local, remote };
}

export async function nativeStatus() {
  return { prefs: await settings(), error: await getMetaValue<string>(failure) };
}

async function updateAlarm() {
  if (!(await settings())?.enabled) {
    await chrome.alarms.clear(alarm);
  } else if (!await chrome.alarms.get(alarm)) {
    await chrome.alarms.create(alarm, { periodInMinutes: 1 });
  }
}

async function cycle() {
  if (!(await settings())?.enabled) return;
  await withToken(false, async token => {
    const identity = await driveIdentity(token);
    if (identity.owner !== await getMetaValue(OWNER_KEY)) throw new Error('Conta diferente. Reconecte o perfil original.');
    await synchronizer({ ...identity, token }, true)();
    await deleteMetaValue(failure);
  });
}

async function run(action: string, owner?: string) {
  if (action === 'stop') {
    await disable();
    await deleteMetaValue(failure);
    await updateAlarm();
    return;
  }
  if (action === 'start') {
    const { token, ...identity } = await withToken(false, async token => ({ token, ...await driveIdentity(token) }));
    if (identity.owner !== owner) throw new Error('A conta mudou. Confira a conta novamente.');
    await enable({ ...identity, token }, '');
    await deleteMetaValue(PAIR_KEY);
  }
  await updateAlarm();
  await cycle();
}

export function listenNative() {
  if (!supported()) return;
  const queue = (action: string, owner?: string) => navigator.locks.request('tomo-native', async () => {
    try {
      await run(action, owner);
      return { ok: true };
    } catch (e) {
      const error = e instanceof Error && !(e instanceof TypeError) ? e.message : 'Sem conexão. O Tomo tentará novamente.';
      if ((await settings())?.enabled) await setMetaValue(failure, error);
      return { error };
    }
  });
  chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    if (sender.id !== chrome.runtime.id || sender.url?.split(/[?#]/)[0] !== chrome.runtime.getURL('dashboard.html') ||
        msg?.kind !== 'tomo-native' || !['start','stop','sync'].includes(msg.action)) return;
    void queue(msg.action, msg.owner).then(respond);
    return true;
  });
  chrome.alarms.onAlarm.addListener(event => {
    if (event.name === alarm) void queue('sync');
  });
  chrome.runtime.onStartup.addListener(() => void queue('sync'));
  chrome.runtime.onInstalled.addListener(() => void queue('sync'));
}
