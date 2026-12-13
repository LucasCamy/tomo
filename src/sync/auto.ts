import { getMetaValue, loadShelfState, OWNER_KEY, setMetaValue, syncLocal } from '../lib/db';
import { driveIdentity, listReplicas, readReplica, writeReplica } from '../lib/drive';
import { exchange, pairPattern } from './bridge';
import { emptyReplica, materialize, mergeReplicas, same, type Replica } from './replica';

const SETTINGS = 'drive:auto';
export interface Settings {
  enabled: boolean;
  label: string;
  code?: string;
  last?: number;
}
export async function settings() {
  return getMetaValue<Settings>(SETTINGS);
}

type Session = { token: string; owner: string; label: string };
export async function inspectAccount(token: string) {
  const identity = await driveIdentity(token);
  const bound = await getMetaValue<string>(OWNER_KEY);
  if (bound && bound !== identity.owner) throw new Error('Conta diferente. Use a conta original ou outro perfil do navegador.');
  const files = await listReplicas(token);
  let cloud = emptyReplica();
  for (const file of files) cloud = mergeReplicas(cloud, await readReplica(token, file));
  const local = await loadShelfState();
  return { ...identity, token, local: local.items.length, remote: materialize(cloud).items.length };
}

const lock = <T>(fn: () => Promise<T>) => navigator.locks.request('tomo-drive', fn);
export function disable() {
  return lock(async () => {
    const saved = await settings();
    if (saved) await setMetaValue(SETTINGS, { ...saved, enabled: false, code: undefined });
  });
}

export function enable(session: Session, code: string) {
  return lock(async () => {
    const bound = await getMetaValue<string>(OWNER_KEY);
    if (bound && bound !== session.owner) throw new Error('A conta vinculada mudou.');
    if (code && !pairPattern.test(code)) throw new Error('Código de pareamento inválido.');
    await syncLocal(session.owner, []);
    await setMetaValue(SETTINGS, { enabled: true, label: session.label, code: code || undefined });
  });
}

export function synchronizer(session: Session) {
  const { owner, token } = session;
  const known = new Map<string, string>();
  let uploaded: Replica | undefined;
  let lastFile = '';
  return () => lock(async () => {
    const prefs = await settings();
    if (!prefs?.enabled || await getMetaValue(OWNER_KEY) !== owner) throw new Error('Sincronização desativada.');
    const files = await listReplicas(token);
    const changes: Replica[] = [];
    const downloaded = new Map<string, Replica>();
    for (const file of files) {
      if (known.get(file.id) === file.version) continue;
      const doc = await readReplica(token, file);
      downloaded.set(file.id, doc);
      changes.push(doc);
    }
    let result = await syncLocal(owner, changes);
    let warning = '';
    if (prefs.code) {
      try {
        const extension = await exchange(prefs.code, owner, result.doc);
        result = await syncLocal(owner, [extension]);
      } catch (e) {
        warning = e instanceof Error ? e.message : 'Extensão indisponível.';
      }
    }
    const mine = files.find(f => f.appProperties.node === result.node);
    const current = mine && (downloaded.get(mine.id) ?? (mine.id === lastFile ? uploaded : undefined));

    if (!current || !same(result.doc, current)) {
      const saved = await writeReplica(token, result.node, result.doc, mine);
      for (const file of files) known.set(file.id, file.version);
      known.set(saved.id, saved.version);
      lastFile = saved.id;
    } else {
      for (const file of files) known.set(file.id, file.version);
      lastFile = mine!.id;
    }
    uploaded = result.doc;
    const saved = { ...prefs, last: Date.now() };
    await setMetaValue(SETTINGS, saved);
    return { saved, warning };
  });
}
