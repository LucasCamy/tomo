import { getMetaValue, publicationSource, setMetaValue } from '../lib/db';
import { savedProgress, sanitizeRating, sanitizeTags } from '../lib/reading';
import type { CollectionTab, SavedLinkItem } from '../types/shelf';
import { snapshot } from './login';
import { draftFor, reviewShare, type SharePreview } from './preview';
import { publish, type Shelf } from './sharing';

export type Account = ReturnType<typeof snapshot>;
export type Binding = {
  tabId: string;
  revision: number;
  visibility: Shelf['visibility'];
  epoch?: string;
  sessionId: string | undefined;
};
export type Preferences = {
  pins: Record<string, string[]>;
  bindings: Record<string, Binding>;
};
export type Reading = Pick<SavedLinkItem, 'status' | 'pinned' | 'progressLabel' | 'notes' |
  'rating' | 'tags' | 'readingHistory' | 'updatedAt'>;
export type Readings = Record<string, Reading>;

export const channelName = 'tomo-linked-shelves';
function key(session: Account) {
  if (!session.account || session !== snapshot()) throw new Error('Entre novamente no Social.');
  return channelName + ':' + session.account;
}

export async function preferences(session: Account): Promise<Preferences> {
  return await getMetaValue<Preferences>(key(session)) ?? { pins: {}, bindings: {} };
}

function signal(kind = 'refresh') {
  const channel = new BroadcastChannel(channelName);
  channel.postMessage(kind);
  channel.close();
}

export function changePreferences(session: Account, edit: (prefs: Preferences) => void) {
  return navigator.locks.request(key(session), async () => {
    const prefs = await preferences(session);
    edit(prefs);
    await setMetaValue(key(session), prefs);
    signal();
  });
}

export function received(row: Shelf) {
  return !row.mine && !row.pending && row.visibility === 'specific' && row.items.length > 0;
}

// A publicação não fornece IDs de obra. A mesma URL, mesmo renomeada ou
// reordenada, conserva a leitura. Não persistir os links recebidos.
export async function workIds(row: Shelf) {
  return Promise.all(row.items.map(async ({url}) => {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(row.id + ':' + url));
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('');
  }));
}

export function newWorks(ids: string[], seen: string[]) {
  const known = new Set(seen);
  return new Set(ids.filter(id => !known.has(id)));
}

export async function readings(session: Account, shelf: string): Promise<Readings> {
  return await getMetaValue<Readings>(key(session) + ':' + shelf) ?? {};
}

export function saveReading(session: Account, item: SavedLinkItem, edit: (current: SavedLinkItem) => Partial<Reading>) {
  const id = key(session) + ':' + item.tabId;
  return navigator.locks.request(id, async () => {
    const values = await readings(session, item.tabId);
    const current = {...item, ...values[item.id]};
    const next = {...current, ...edit(current)};
    const updatedAt = new Date().toISOString();
    values[item.id] = {
      updatedAt, status: next.status, pinned: next.pinned, notes: next.notes?.trim().slice(0, 2000),
      rating: sanitizeRating(next.rating), tags: sanitizeTags(next.tags),
      ...savedProgress(next.progressLabel, updatedAt, current),
    };
    key(session);
    await setMetaValue(id, values);
    signal('reading');
    return values;
  });
}

export function previewTab(row: Shelf, tab: CollectionTab, items: SavedLinkItem[]) {
  if (!row.mine || !row.visibility) throw new Error('Escolha uma publicação sua.');
  const ordered = items.filter(item => item.tabId === tab.id).sort((a,b) =>
    a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  if (!ordered.length) throw new Error('A aba está vazia. A última publicação será mantida.');
  return reviewShare(row.title, draftFor(tab, ordered).map(item => ({...item, selected: true})));
}

export function checkBinding(row: Shelf, binding: Binding, epoch?: string) {
  if (!row.mine || row.visibility !== binding.visibility || row.revision !== binding.revision)
    throw new Error('A publicação mudou. Revise a versão atual para reativar.');
  if (binding.epoch !== epoch)
    throw new Error('A estante recebeu dados do Drive ou de uma importação. Revise a aba para reativar.');
}

// A trava serializa ativação, envio e desligamento entre janelas. A revisão
// esperada continua sendo verificada pelo servidor, inclusive contra editores.
export async function syncPublication(session: Account, row: Shelf,
  approval?: { binding: Binding; preview: SharePreview }) {
  return navigator.locks.request(key(session), async () => {
    const prefs = await preferences(session);
    const binding = approval?.binding ?? prefs.bindings[row.id];
    if (!binding) return;
    if (!binding.sessionId || binding.sessionId !== session.sessionId)
      throw new Error('A sessão mudou. Revise a aba para reativar.');
    const { tab, items, epoch } = await publicationSource(binding.tabId);
    checkBinding(row,binding,epoch);
    if (!tab) throw new Error('A aba vinculada foi removida. Escolha outra aba.');
    const preview = previewTab(row, tab, items);
    if (approval && JSON.stringify(approval.preview) !== JSON.stringify(preview))
      throw new Error('A aba mudou. Confira a prévia novamente.');
    key(session);
    const changed = JSON.stringify(preview.items) !== JSON.stringify(row.items);
    if (changed) await publish('', preview, row);
    if (approval || changed) {
      prefs.bindings[row.id] = {...binding, revision: row.revision + Number(changed)};
      await setMetaValue(key(session), prefs);
      signal();
    }
    return changed;
  });
}
