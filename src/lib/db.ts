import { emptyReplica, localReplica, mergeReplicas, same, validateReplica, type Replica } from '../sync/replica';
import type {
  CollectionTab,
  ImportMode,
  ImportSummary,
  ReadingStatus,
  SavedLinkItem,
  TabIconName,
} from '../types/shelf';
import {
  createBackupPayload,
  parseAndValidateBackupJson,
  reconcileBackupImport,
} from './backup';
import {
  extractDomain,
  normalizeDomainHost,
  rewriteUrlDomain,
  sanitizeCoverSource,
  sanitizeHttpUrl,
} from './progress';

const DB_NAME = 'tomo_shelf_db';
const DB_VERSION = 1;
const STORE_TABS = 'tabs';
const STORE_ITEMS = 'items';
const STORE_META = 'meta';
const SYNC_CHANNEL = 'tomo-shelf-sync';

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const STARTER_TABS: Array<{ id: string; name: string; icon: TabIconName }> = [
  { id: 'tab-mangas', name: 'Mangas', icon: 'book-open' },
  { id: 'tab-leituras', name: 'Leituras & Estudos', icon: 'graduation-cap' },
  { id: 'tab-referencias', name: 'Para ver depois', icon: 'compass' },
];

let dbPromise: Promise<IDBDatabase> | null = null;

function openShelfDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_TABS)) {
        db.createObjectStore(STORE_TABS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        const itemStore = db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
        itemStore.createIndex('by_tab', 'tabId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Falha ao abrir banco local IndexedDB.'));
  });

  return dbPromise;
}

function broadcastShelfUpdate(): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(SYNC_CHANNEL);
    channel.postMessage({ type: 'SHELF_UPDATED', at: Date.now() });
    channel.close();
  } catch {
    // Ignora caso o ambiente restrinja BroadcastChannel
  }
}

export function subscribeShelfUpdates(onChange: () => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const channel = new BroadcastChannel(SYNC_CHANNEL);
  const handler = () => onChange();
  channel.addEventListener('message', handler);
  return () => {
    channel.removeEventListener('message', handler);
    channel.close();
  };
}

function readAllFromStore<T>(store: IDBObjectStore): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

function getMetaFlag(store: IDBObjectStore, key: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const req = store.get(key);
    req.onsuccess = () => resolve(Boolean(req.result?.value));
    req.onerror = () => reject(req.error);
  });
}

export async function getMetaValue<T>(key: string): Promise<T | undefined> {
  const db = await openShelfDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => {
      const entry = req.result as { key: string; value?: T } | undefined;
      resolve(entry?.value);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function setMetaValue<T>(key: string, value: T): Promise<void> {
  const db = await openShelfDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteMetaValue(key: string): Promise<void> {
  const db = await openShelfDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadShelfState(): Promise<{
  tabs: CollectionTab[];
  items: SavedLinkItem[];
}> {
  const db = await openShelfDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_TABS, STORE_ITEMS, STORE_META], 'readwrite');
    const tabStore = tx.objectStore(STORE_TABS);
    const itemStore = tx.objectStore(STORE_ITEMS);
    const metaStore = tx.objectStore(STORE_META);

    Promise.all([
      readAllFromStore<CollectionTab>(tabStore),
      readAllFromStore<SavedLinkItem>(itemStore),
      getMetaFlag(metaStore, 'seeded_v1'),
    ])
      .then(([tabs, items, alreadySeeded]) => {
        if (!alreadySeeded && tabs.length === 0) {
          const now = new Date().toISOString();
          const initialTabs: CollectionTab[] = STARTER_TABS.map((starter, idx) => ({
            id: starter.id,
            name: starter.name,
            icon: starter.icon,
            order: idx,
            createdAt: now,
            updatedAt: now,
          }));

          for (const t of initialTabs) {
            tabStore.put(t);
          }
          metaStore.put({ key: 'seeded_v1', value: true });

          tx.oncomplete = () => resolve({ tabs: initialTabs, items: [] });
          tx.onerror = () => reject(tx.error);
          return;
        }

        const sortedTabs = [...tabs].sort((a, b) => a.order - b.order);
        const sortedItems = [...items].sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt)
        );
        resolve({ tabs: sortedTabs, items: sortedItems });
      })
      .catch(reject);
  });
}

export async function createCollectionTab(input: {
  name: string;
  icon: TabIconName;
}): Promise<CollectionTab> {
  const cleanName = input.name.trim().slice(0, 60);
  if (!cleanName) {
    throw new Error('Informe um nome para a aba.');
  }

  const db = await openShelfDb();
  const { tabs } = await loadShelfState();
  const now = new Date().toISOString();

  const newTab: CollectionTab = {
    id: createId('tab'),
    name: cleanName,
    icon: input.icon,
    order: tabs.length,
    createdAt: now,
    updatedAt: now,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TABS, 'readwrite');
    tx.objectStore(STORE_TABS).put(newTab);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  broadcastShelfUpdate();
  return newTab;
}

export async function updateCollectionTab(
  tabId: string,
  patch: { name?: string; icon?: TabIconName }
): Promise<void> {
  const db = await openShelfDb();
  const { tabs } = await loadShelfState();
  const target = tabs.find((t) => t.id === tabId);
  if (!target) return;

  const nextName = patch.name !== undefined ? patch.name.trim().slice(0, 60) : target.name;
  if (!nextName) {
    throw new Error('O nome da aba nao pode ficar vazio.');
  }

  const updated: CollectionTab = {
    ...target,
    name: nextName,
    icon: patch.icon ?? target.icon,
    updatedAt: new Date().toISOString(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TABS, 'readwrite');
    tx.objectStore(STORE_TABS).put(updated);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  broadcastShelfUpdate();
}

export async function reorderCollectionTab(
  tabId: string,
  direction: 'up' | 'down'
): Promise<void> {
  const db = await openShelfDb();
  const { tabs } = await loadShelfState();
  const index = tabs.findIndex((t) => t.id === tabId);
  if (index < 0) return;

  const swapIndex = direction === 'up' ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= tabs.length) return;

  const reordered = [...tabs];
  const [moved] = reordered.splice(index, 1);
  reordered.splice(swapIndex, 0, moved);

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TABS, 'readwrite');
    const store = tx.objectStore(STORE_TABS);
    reordered.forEach((tab, idx) => {
      store.put({ ...tab, order: idx });
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  broadcastShelfUpdate();
}

export async function deleteCollectionTab(
  tabId: string,
  moveItemsToTabId?: string
): Promise<void> {
  const db = await openShelfDb();
  const { tabs, items } = await loadShelfState();
  if (tabs.length <= 1) {
    throw new Error('Mantenha pelo menos uma aba ativa na estante.');
  }

  const remainingTabs = tabs.filter((t) => t.id !== tabId);
  const destinationTabId =
    moveItemsToTabId && remainingTabs.some((t) => t.id === moveItemsToTabId)
      ? moveItemsToTabId
      : undefined;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_TABS, STORE_ITEMS], 'readwrite');
    const tabStore = tx.objectStore(STORE_TABS);
    const itemStore = tx.objectStore(STORE_ITEMS);

    tabStore.delete(tabId);
    remainingTabs.forEach((t, idx) => {
      tabStore.put({ ...t, order: idx });
    });

    const affected = items.filter((item) => item.tabId === tabId);
    for (const item of affected) {
      if (destinationTabId) {
        itemStore.put({
          ...item,
          tabId: destinationTabId,
          updatedAt: new Date().toISOString(),
        });
      } else {
        itemStore.delete(item.id);
      }
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  broadcastShelfUpdate();
}

export interface SaveLinkInput {
  tabId: string;
  title: string;
  url: string;
  faviconUrl?: string;
  coverImage?: string;
  progressLabel?: string;
  status?: ReadingStatus;
  pinned?: boolean;
  notes?: string;
}

export async function createSavedLink(input: SaveLinkInput): Promise<SavedLinkItem> {
  const safeUrl = sanitizeHttpUrl(input.url);
  if (!safeUrl) {
    throw new Error('Informe um endereco http:// ou https:// valido.');
  }

  const domain = extractDomain(safeUrl);
  const cleanTitle = input.title.trim().slice(0, 180) || domain;
  const now = new Date().toISOString();

  const item: SavedLinkItem = {
    id: createId('link'),
    tabId: input.tabId,
    title: cleanTitle,
    url: safeUrl,
    domain,
    faviconUrl: sanitizeCoverSource(input.faviconUrl),
    coverImage: sanitizeCoverSource(input.coverImage),
    progressLabel: input.progressLabel?.trim().slice(0, 40) || undefined,
    status: input.status ?? 'reading',
    pinned: Boolean(input.pinned),
    notes: input.notes?.trim().slice(0, 400) || undefined,
    createdAt: now,
    updatedAt: now,
  };

  const db = await openShelfDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ITEMS, 'readwrite');
    tx.objectStore(STORE_ITEMS).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  broadcastShelfUpdate();
  return item;
}

// Uma transação para a aba e todos os cartões. Nenhum identificador social é persistido.
export async function savePrivateCopy(title: string, links: { title: string; url: string }[]) {
  const db = await openShelfDb();
  const now = new Date().toISOString();
  const id = createId('tab');
  const name = title.trim().slice(0,60);
  if (!name || !links.length) throw new Error('Selecione links e informe um nome para a nova aba.');
  const cards: SavedLinkItem[] = links.map(link => {
    const url = sanitizeHttpUrl(link.url);
    if (!url) throw new Error('Endereço inválido. Nenhum link salvo.');
    return { id:createId('link'), tabId:id, title:link.title, url, domain:extractDomain(url),
      status:'reading', pinned:false, createdAt:now, updatedAt:now };
  });
  await new Promise<void>((resolve,reject) => {
    const tx = db.transaction([STORE_TABS,STORE_ITEMS],'readwrite');
    const tabs = tx.objectStore(STORE_TABS);
    const count = tabs.count();
    count.onsuccess = () => {
      tabs.add({id,name,order:count.result,icon:'folder',createdAt:now,updatedAt:now} satisfies CollectionTab);
      const items = tx.objectStore(STORE_ITEMS);
      for (const card of cards) items.add(card);
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(new Error('Não foi possível salvar a cópia. Nenhum link foi gravado.'));
  });
  broadcastShelfUpdate();
}

export async function createManySavedLinks(inputs: SaveLinkInput[]): Promise<number> {
  if (inputs.length === 0) return 0;
  const db = await openShelfDb();
  const now = new Date().toISOString();
  const validItems: SavedLinkItem[] = [];

  inputs.forEach((input) => {
    const safeUrl = sanitizeHttpUrl(input.url);
    if (!safeUrl) return;
    const domain = extractDomain(safeUrl);
    validItems.push({
      id: createId('link'),
      tabId: input.tabId,
      title: input.title.trim().slice(0, 180) || domain,
      url: safeUrl,
      domain,
      faviconUrl: sanitizeCoverSource(input.faviconUrl),
      coverImage: sanitizeCoverSource(input.coverImage),
      progressLabel: input.progressLabel?.trim().slice(0, 40) || undefined,
      status: input.status ?? 'reading',
      pinned: Boolean(input.pinned),
      notes: input.notes?.trim().slice(0, 400) || undefined,
      createdAt: now,
      updatedAt: now,
    });
  });

  if (validItems.length === 0) return 0;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ITEMS, 'readwrite');
    const store = tx.objectStore(STORE_ITEMS);
    for (const item of validItems) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  broadcastShelfUpdate();
  return validItems.length;
}

export async function updateSavedLink(
  itemId: string,
  patch: Partial<Omit<SavedLinkItem, 'id' | 'createdAt' | 'domain'>>
): Promise<SavedLinkItem | null> {
  const db = await openShelfDb();
  const { items } = await loadShelfState();
  const existing = items.find((i) => i.id === itemId);
  if (!existing) return null;

  const nextUrl = patch.url !== undefined ? sanitizeHttpUrl(patch.url) : existing.url;
  if (!nextUrl) {
    throw new Error('Endereco http:// ou https:// invalido.');
  }

  const nextTitle =
    patch.title !== undefined
      ? patch.title.trim().slice(0, 180) || extractDomain(nextUrl)
      : existing.title;

  const updated: SavedLinkItem = {
    ...existing,
    ...patch,
    title: nextTitle,
    url: nextUrl,
    domain: extractDomain(nextUrl),
    faviconUrl:
      patch.faviconUrl !== undefined
        ? sanitizeCoverSource(patch.faviconUrl)
        : existing.faviconUrl,
    coverImage:
      patch.coverImage !== undefined
        ? sanitizeCoverSource(patch.coverImage)
        : existing.coverImage,
    progressLabel:
      patch.progressLabel !== undefined
        ? patch.progressLabel.trim().slice(0, 40) || undefined
        : existing.progressLabel,
    notes:
      patch.notes !== undefined
        ? patch.notes.trim().slice(0, 400) || undefined
        : existing.notes,
    updatedAt: new Date().toISOString(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ITEMS, 'readwrite');
    tx.objectStore(STORE_ITEMS).put(updated);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  broadcastShelfUpdate();
  return updated;
}

export async function deleteSavedLink(itemId: string): Promise<void> {
  const db = await openShelfDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ITEMS, 'readwrite');
    tx.objectStore(STORE_ITEMS).delete(itemId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  broadcastShelfUpdate();
}

export async function migrateSavedLinksDomain(
  oldDomainInput: string,
  newDomainInput: string
): Promise<{
  updatedCount: number;
  oldDomain: string;
  newDomain: string;
}> {
  const parsedOld = normalizeDomainHost(oldDomainInput);
  const parsedNew = normalizeDomainHost(newDomainInput);

  if (!parsedOld) {
    throw new Error('Selecione ou informe um dominio antigo valido (ex.: siteantigo.com).');
  }
  if (!parsedNew) {
    throw new Error('Informe o novo dominio valido (ex.: sitenovo.org).');
  }
  if (parsedOld.host === parsedNew.host) {
    throw new Error('O novo dominio precisa ser diferente do dominio atual.');
  }

  const db = await openShelfDb();
  const { items } = await loadShelfState();
  const now = new Date().toISOString();

  const updatedItems: SavedLinkItem[] = [];
  for (const item of items) {
    if (extractDomain(item.url).toLowerCase() !== parsedOld.host) continue;

    const rewrittenUrl = rewriteUrlDomain(
      item.url,
      parsedNew.host,
      parsedNew.protocol
    );
    if (!rewrittenUrl) continue;

    let nextCover = item.coverImage;
    if (
      nextCover &&
      !nextCover.startsWith('data:image/') &&
      extractDomain(nextCover).toLowerCase() === parsedOld.host
    ) {
      nextCover =
        rewriteUrlDomain(nextCover, parsedNew.host, parsedNew.protocol) ??
        nextCover;
    }

    let nextFavicon = item.faviconUrl;
    if (
      nextFavicon &&
      !nextFavicon.startsWith('data:image/') &&
      extractDomain(nextFavicon).toLowerCase() === parsedOld.host
    ) {
      nextFavicon =
        rewriteUrlDomain(nextFavicon, parsedNew.host, parsedNew.protocol) ??
        nextFavicon;
    }

    updatedItems.push({
      ...item,
      url: rewrittenUrl,
      domain: extractDomain(rewrittenUrl),
      coverImage: nextCover,
      faviconUrl: nextFavicon,
      updatedAt: now,
    });
  }

  if (updatedItems.length === 0) {
    return {
      updatedCount: 0,
      oldDomain: parsedOld.host,
      newDomain: parsedNew.host,
    };
  }

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ITEMS, 'readwrite');
    const store = tx.objectStore(STORE_ITEMS);
    for (const updated of updatedItems) {
      store.put(updated);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  broadcastShelfUpdate();
  return {
    updatedCount: updatedItems.length,
    oldDomain: parsedOld.host,
    newDomain: parsedNew.host,
  };
}

export async function exportShelfBackupJson(): Promise<{
  filename: string;
  jsonString: string;
}> {
  const { tabs, items } = await loadShelfState();
  const payload = createBackupPayload(tabs, items);
  const datePart = payload.exportedAt.slice(0, 10);
  return {
    filename: `tomo-backup-${datePart}.json`,
    jsonString: JSON.stringify(payload, null, 2),
  };
}

export async function importShelfBackupJson(
  rawJson: string,
  mode: ImportMode
): Promise<ImportSummary> {
  const validated = parseAndValidateBackupJson(rawJson);
  const current = await loadShelfState();
  const reconciled = reconcileBackupImport(current, validated, mode);

  const db = await openShelfDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_TABS, STORE_ITEMS, STORE_META], 'readwrite');
    const tabStore = tx.objectStore(STORE_TABS);
    const itemStore = tx.objectStore(STORE_ITEMS);
    const metaStore = tx.objectStore(STORE_META);

    // Substituir um JSON é uma operação local, não um pedido de apagar outros dispositivos.
    if (mode === 'replace') {
      metaStore.delete(REPLICA_KEY);
      metaStore.delete('drive:checkpoint');
    }
    tabStore.clear();
    itemStore.clear();

    for (const tab of reconciled.tabs) {
      tabStore.put(tab);
    }
    for (const item of reconciled.items) {
      itemStore.put(item);
    }
    metaStore.put({ key: 'seeded_v1', value: true });

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  broadcastShelfUpdate();
  return reconciled.summary;
}

const REPLICA_KEY = 'sync:replica';

// Atualize somente a imagem se o cartão ainda tiver a URL lida antes do download.
export async function embedCovers(downloads: Map<string, string>) {
  const db = await openShelfDb();
  return new Promise<number>((resolve, reject) => {
    const tx = db.transaction(STORE_ITEMS, 'readwrite');
    const store = tx.objectStore(STORE_ITEMS);
    const rows = store.getAll();
    let count = 0;
    rows.onsuccess = () => {
      for (const item of rows.result as SavedLinkItem[]) {
        const image = item.coverImage && downloads.get(item.coverImage);
        if (!image || !image.startsWith('data:image/webp;base64,') || !sanitizeCoverSource(image)) continue;
        store.put({ ...item, coverImage: image });
        count++;
      }
    };
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      if (count) broadcastShelfUpdate();
      resolve(count);
    };
  });
}
export const RECOVERY_KEY = 'sync:before';
export const OWNER_KEY = 'sync:owner';
export const PAIR_KEY = 'sync:pair';

function readMeta<T>(store: IDBObjectStore, key: string) {
  return new Promise<T | undefined>((resolve, reject) => {
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result?.value);
    req.onerror = () => reject(req.error);
  });
}

// Não manter uma transação aberta durante chamadas de rede. Releia tudo no commit,
// inclusive edições do popup feitas enquanto a resposta do Drive estava em trânsito.
export async function syncLocal(owner: string, incoming: Replica[], pairSecret?: string) {
  const db = await openShelfDb();
  return new Promise<{ doc: Replica; node: string }>((resolve, reject) => {
    const tx = db.transaction([STORE_TABS, STORE_ITEMS, STORE_META], 'readwrite');
    const meta = tx.objectStore(STORE_META);
    const tabs = tx.objectStore(STORE_TABS);
    const items = tx.objectStore(STORE_ITEMS);
    tx.onabort = () => reject(tx.error ?? new Error('Não foi possível gravar a sincronização.'));
    Promise.all([
      readAllFromStore<CollectionTab>(tabs), readAllFromStore<SavedLinkItem>(items),
      readMeta<{ node: string; doc: Replica }>(meta, REPLICA_KEY),
      readMeta<string>(meta, OWNER_KEY),
      readMeta<{ secret: string; until: number }>(meta, PAIR_KEY),
    ]).then(([localTabs, localItems, prev, bound, pair]) => {
      if (!owner || (bound && bound !== owner)) throw new Error('Use a mesma conta do Drive vinculada a esta estante.');
      if (pairSecret !== undefined && (!pair || pair.secret !== pairSecret || pair.until < Date.now())) {
        throw new Error('Pareamento expirado ou desativado.');
      }
      if (!localTabs.length) throw new Error('Abra a estante antes de sincronizar.');
      const node = prev?.node ?? crypto.randomUUID();
      const current = localReplica(prev?.doc ?? emptyReplica(), { tabs: localTabs, items: localItems }, node);
      const doc = validateReplica(incoming.reduce(mergeReplicas, current));
      if (!prev) {
        if (!bound) meta.put({ key: RECOVERY_KEY, value: createBackupPayload(localTabs, localItems) });
        meta.put({ key: OWNER_KEY, value: owner });
      }
      let changed = false;
      function apply<T extends {id: string}>(store: IDBObjectStore, before: T[], rows: {id: string; value: T | null}[]) {
        const existing = new Map(before.map(v => [v.id, v]));
        for (const row of rows) {
          if (same(existing.get(row.id) ?? null, row.value)) continue;
          if (row.value) store.put(row.value);
          else store.delete(row.id);
          changed = true;
        }
      }
      apply(tabs, localTabs, doc.tabs);
      apply(items, localItems, doc.items);
      if (!same(prev?.doc, doc)) meta.put({ key: REPLICA_KEY, value: { node, doc } });
      if (pairSecret) meta.put({ key: PAIR_KEY, value: { secret: pairSecret, until: Number.MAX_SAFE_INTEGER, last: Date.now() } });
      tx.oncomplete = () => {
        if (changed) broadcastShelfUpdate();
        resolve({ node, doc });
      };
    }).catch(error => { reject(error); tx.abort(); });
  });
}
