import { parseAndValidateBackupJson } from '../lib/backup';
import { mergeHistory } from '../lib/reading';
import type { CollectionTab, SavedLinkItem } from '../types/shelf';

export type Shelf = { tabs: CollectionTab[]; items: SavedLinkItem[] };
type Version = Record<string, number>;
type Row<T> = { id: string; version: Version; value: T | null };
export interface Replica {
  format: 'tomo-sync-1';
  tabs: Row<CollectionTab>[];
  items: Row<SavedLinkItem>[];
}

export function emptyReplica(): Replica {
  return { format: 'tomo-sync-1', tabs: [], items: [] };
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
    : v);
}

export function same(a: unknown, b: unknown) {
  return canonical(a) === canonical(b);
}

function sorted<T extends { id: string }>(rows: T[]) {
  return rows.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function invalid(): never {
  throw new Error('Cópia de sincronização inválida. Dados locais preservados.');
}

export function validateReplica(raw: unknown): Replica {
  const doc = raw as Replica;
  if (doc?.format !== 'tomo-sync-1') invalid();
  for (const rows of [doc.items, doc.tabs]) {
    if (!Array.isArray(rows)) invalid();
    const ids = new Set<string>();
    for (const row of rows) {
      if (!row || typeof row.id !== 'string' || !row.id || ids.has(row.id) ||
          (row.value !== null && row.value?.id !== row.id) ||
          !row.version || typeof row.version !== 'object' || Array.isArray(row.version) ||
          !Object.keys(row.version).length) invalid();
      ids.add(row.id);
      for (const [node, n] of Object.entries(row.version)) {
        if (!/^[a-f0-9-]{36}$/.test(node) || !Number.isSafeInteger(n) || n < 1) invalid();
      }
    }
  }
  const shelf = materialize(doc);
  const clean = parseAndValidateBackupJson(JSON.stringify({ app: 'tomo-extension', schemaVersion: 1, ...shelf }));
  if (!same(clean.tabs, shelf.tabs) || !same(clean.items, shelf.items)) invalid();
  return doc;
}

export function materialize(doc: Replica): Shelf {
  return {
    tabs: doc.tabs.flatMap(r => r.value ? [r.value] : []),
    items: doc.items.flatMap(r => r.value ? [r.value] : []),
  };
}

// Apenas a ausência de uma linha previamente observada localmente constitui exclusão.
export function localReplica(previous: Replica, shelf: Shelf, node: string): Replica {
  function diff<T extends { id: string }>(before: Row<T>[], now: T[]): Row<T>[] {
    const rows = new Map(before.map(r => [r.id, r]));
    const present = new Map(now.map(r => [r.id, r]));
    for (const id of new Set([...rows.keys(), ...present.keys()])) {
      const old = rows.get(id);
      const value = present.get(id) ?? null;
      if (old && same(old.value, value)) continue;
      const version = { ...old?.version, [node]: (old?.version[node] ?? 0) + 1 };
      rows.set(id, { id, version, value });
    }
    return sorted([...rows.values()]);
  }
  return { format: 'tomo-sync-1', tabs: diff(previous.tabs, shelf.tabs), items: diff(previous.items, shelf.items) };
}

function covers(a: Version, b: Version) {
  return Object.entries(b).every(([k, n]) => (a[k] ?? 0) >= n);
}

function join(a: Version, b: Version) {
  const v = { ...a };
  for (const [k, n] of Object.entries(b)) v[k] = Math.max(v[k] ?? 0, n);
  return v;
}

function reconcile<T extends CollectionTab | SavedLinkItem>(left: Row<T>[], right: Row<T>[]) {
  const rows = new Map(left.map(r => [r.id, r]));
  const copies: Row<T>[] = [];
  for (const b of right) {
    const a = rows.get(b.id);
    if (!a) { rows.set(b.id, b); continue; }
    const ab = covers(a.version, b.version);
    const ba = covers(b.version, a.version);
    if (ab && ba && !same(a.value, b.value)) invalid();
    if (ab) continue;
    if (ba) { rows.set(b.id, b); continue; }
    // Edições concorrentes vencem exclusões. Uma revisão causal sempre vence o relógio.
    const version = join(a.version, b.version);
    const rank = (x: Row<T>) => x.value ? x.value.updatedAt + canonical(x.value) : '';
    let [winner, other] = rank(a) >= rank(b) ? [a, b] : [b, a];
    if (winner.value && other.value) {
      const x = winner.value, y = other.value;
      if ('url' in x && 'url' in y) {
        // Incorporar a mesma capa em uma cópia antiga não deve duplicar o cartão.
        const embedded = (v: SavedLinkItem) => v.coverImage?.startsWith('data:image/');
        const history = mergeHistory(x.readingHistory, y.readingHistory);
        const withHistory = (value: T) => ({ ...value, readingHistory: history });
        if (x.updatedAt === y.updatedAt && embedded(x) !== embedded(y) &&
            ((embedded(x) ? y : x) as SavedLinkItem).coverImage?.startsWith('https://') &&
            same({ ...withHistory(x), coverImage: '' }, { ...withHistory(y), coverImage: '' })) {
          winner = { ...winner, value: withHistory(embedded(y) ? y : x) };
        } else if (same({ ...withHistory(x), updatedAt: '' }, { ...withHistory(y), updatedAt: '' })) {
          winner = { ...winner, value: withHistory(x) };
        } else {
          // A mesma divergência produz o mesmo ID em ambos os dispositivos.
          const id = 'conflict-' + b.id + '-' + Object.entries(other.version).sort().flat().join('-');
          copies.push({ id, version: other.version, value: { ...y, id } });
        }
      } else if (!('url' in x) && !('url' in y)) {
        // Uma aba inicial recém-semeada não deve reverter uma renomeação.
        if (x.createdAt === x.updatedAt && y.createdAt !== y.updatedAt) winner = other;
      }
    }
    rows.set(b.id, { id: b.id, version, value: winner.value });
  }
  for (const copy of copies) if (!rows.has(copy.id)) rows.set(copy.id, copy);
  return sorted([...rows.values()]);
}

export function mergeReplicas(a: Replica, b: Replica): Replica {
  const tabs = reconcile(a.tabs, b.tabs).map(row => ({ ...row }));
  const items = reconcile(a.items, b.items);
  // Preservar a aba de uma edição feita offline quando outro dispositivo a removeu.
  const needed = new Set(items.flatMap(r => r.value ? [r.value.tabId] : []));
  if (tabs.length && !tabs.some(t => t.value)) needed.add(tabs[0].id);
  for (const t of tabs) {
    if (t.value || !needed.has(t.id)) continue;
    const repair = '00000000-0000-0000-0000-000000000000';
    t.version = { ...t.version, [repair]: (t.version[repair] ?? 0) + 1 };
    t.value = { id: t.id, name: 'Recuperados', icon: 'folder', order: tabs.length,
      createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString() };
  }
  return { format: 'tomo-sync-1', tabs, items };
}
