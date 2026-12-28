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
import { sanitizeRating, sanitizeTags, savedProgress } from './reading';
import { planCopy, type CopyEntry } from './shelfCopy';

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

// Uma restauração ou entrada do Drive invalida autorizações anteriores de publicação.
export const PUBLICATION_EPOCH = 'social:publication-epoch';

// Ler a origem e sua geração na mesma transação, sem carregar capas das demais abas.
export async function publicationSource(tabId: string) {
  const db = await openShelfDb();
  const tx = db.transaction([STORE_TABS, STORE_ITEMS, STORE_META], 'readonly');
  const tab = tx.objectStore(STORE_TABS).get(tabId);
  const items = tx.objectStore(STORE_ITEMS).index('by_tab').getAll(tabId);
  const epoch = tx.objectStore(STORE_META).get(PUBLICATION_EPOCH);
  return new Promise<{tab?: CollectionTab; items: SavedLinkItem[]; epoch?: string}>((resolve,reject) => {
    tx.oncomplete = () => resolve({tab:tab.result, items:items.result, epoch:epoch.result?.value});
    tx.onabort = () => reject(tx.error ?? new Error('Não foi possível consultar a aba.'));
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
  // Uma cópia recebida em outra janela não pode ficar órfã durante a exclusão.
  const removed = await new Promise<boolean>((resolve, reject) => {
    const tx = db.transaction([STORE_TABS, STORE_ITEMS], 'readwrite');
    const tabStore = tx.objectStore(STORE_TABS);
    const itemStore = tx.objectStore(STORE_ITEMS);
    let changed = false;
    const tabs = tabStore.getAll();
    tabs.onsuccess = () => {
      const remaining = (tabs.result as CollectionTab[]).filter(tab => tab.id !== tabId);
      if (remaining.length === tabs.result.length) return;
      if (!remaining.length || (moveItemsToTabId && !remaining.some(tab => tab.id === moveItemsToTabId))) {
        tx.abort();
        reject(new Error(!remaining.length
          ? 'Mantenha pelo menos uma aba ativa na estante.'
          : 'A aba de destino não existe mais. Escolha outra aba.'));
        return;
      }
      changed = true;
      tabStore.delete(tabId);
      remaining.sort((a, b) => a.order - b.order).forEach((tab, order) => {
        if (tab.order !== order) tabStore.put({ ...tab, order });
      });
      const affected = itemStore.index('by_tab').getAll(tabId);
      affected.onsuccess = () => {
        const updatedAt = new Date().toISOString();
        for (const item of affected.result) {
          if (moveItemsToTabId) itemStore.put({ ...item, tabId: moveItemsToTabId, updatedAt });
          else itemStore.delete(item.id);
        }
      };
    };
    tx.oncomplete = () => resolve(changed);
    tx.onabort = () => reject(tx.error);
  });

  if (removed) broadcastShelfUpdate();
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
  rating?: number;
  tags?: string[];
}

function prepareLink(input: SaveLinkInput, now: string): SavedLinkItem | null {
  const safeUrl = sanitizeHttpUrl(input.url);
  if (!safeUrl) return null;
  const domain = extractDomain(safeUrl);
  const cleanTitle = input.title.trim().slice(0, 180) || domain;

  return {
    id: createId('link'),
    tabId: input.tabId,
    title: cleanTitle,
    url: safeUrl,
    domain,
    faviconUrl: sanitizeCoverSource(input.faviconUrl),
    coverImage: sanitizeCoverSource(input.coverImage),
    ...savedProgress(input.progressLabel, now),
    rating: sanitizeRating(input.rating),
    tags: sanitizeTags(input.tags),
    status: input.status ?? 'reading',
    pinned: Boolean(input.pinned),
    notes: input.notes?.trim().slice(0, 400) || undefined,
    createdAt: now,
    updatedAt: now,
  };
}

async function storeLinks(items: SavedLinkItem[]) {
  const db = await openShelfDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ITEMS, 'readwrite');
    const store = tx.objectStore(STORE_ITEMS);
    for (const item of items) store.put(item);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  broadcastShelfUpdate();
}

export async function createSavedLink(input: SaveLinkInput): Promise<SavedLinkItem> {
  const item = prepareLink(input, new Date().toISOString());
  if (!item) throw new Error('Informe um endereco http:// ou https:// valido.');
  await storeLinks([item]);
  return item;
}

export async function createManySavedLinks(inputs: SaveLinkInput[]): Promise<number> {
  const now = new Date().toISOString();
  const items = inputs.map(input => prepareLink(input, now)).filter((item): item is SavedLinkItem => item !== null);
  if (items.length) await storeLinks(items);
  return items.length;
}

// Reconfere o destino e as URLs na transação de gravação, mesmo após a prévia.
export async function savePrivateCopy(title: string, links: CopyEntry[], targetTabId?: string) {
  const newTab = targetTabId === undefined;
  const tabId = targetTabId ?? createId('tab');
  const name = title.trim().slice(0, 60);
  if (!links.length) throw new Error('Selecione ao menos um link.');
  if (newTab && !name) throw new Error('Informe um nome para a nova aba.');
  const db = await openShelfDb();
  const now = new Date().toISOString();
  const result = { added: 0, skipped: 0, tabId, name };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_TABS, STORE_ITEMS], 'readwrite');
    const tabs = tx.objectStore(STORE_TABS);
    const items = tx.objectStore(STORE_ITEMS);
    function insert(local: SavedLinkItem[]) {
      try {
        const { entries, duplicates } = planCopy(links, local);
        for (const entry of entries) {
          const card = prepareLink({ tabId, ...entry }, now);
          if (!card) throw new Error('Endereço inválido. Nenhum link salvo.');
          items.add({ ...card, originalUrl: card.url });
        }
        result.added = entries.length;
        result.skipped = duplicates;
      } catch (error) {
        tx.abort();
        reject(error);
      }
    }
    if (newTab) {
      const count = tabs.count();
      count.onsuccess = () => {
        tabs.add({ id: tabId, name, order: count.result, icon: 'folder', createdAt: now, updatedAt: now } satisfies CollectionTab);
        insert([]);
      };
    } else {
      const target = tabs.get(tabId);
      target.onsuccess = () => {
        if (!target.result) {
          tx.abort();
          reject(new Error('A aba de destino não existe mais. Escolha outra aba.'));
          return;
        }
        result.name = target.result.name;
        const existing = items.index('by_tab').getAll(tabId);
        existing.onsuccess = () => insert(existing.result);
      };
    }
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(new Error('Não foi possível salvar a cópia. Nenhum link foi gravado.'));
  });
  if (result.added) broadcastShelfUpdate();
  return result;
}

type LinkPatch = Partial<Omit<SavedLinkItem, 'id' | 'createdAt' | 'domain' | 'readingHistory' | 'originalUrl'>>;

function applyLinkPatch(existing: SavedLinkItem, patch: LinkPatch): SavedLinkItem {
  const now = new Date().toISOString();
  const nextUrl = patch.url !== undefined ? sanitizeHttpUrl(patch.url) : existing.url;
  if (!nextUrl) {
    throw new Error('Endereco http:// ou https:// invalido.');
  }

  const nextTitle =
    patch.title !== undefined
      ? patch.title.trim().slice(0, 180) || extractDomain(nextUrl)
      : existing.title;

  return {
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
    ...savedProgress(patch.progressLabel, now, existing),
    rating: patch.rating === undefined ? existing.rating : sanitizeRating(patch.rating),
    tags: patch.tags === undefined ? existing.tags : sanitizeTags(patch.tags),
    notes:
      patch.notes !== undefined
        ? patch.notes.trim().slice(0, 400) || undefined
        : existing.notes,
    updatedAt: now,
  };
}

export async function updateSavedLink(itemId: string, patch: LinkPatch): Promise<SavedLinkItem | null> {
  const db = await openShelfDb();
  // Uma transação protege o histórico contra salvamentos simultâneos da aba e do popup.
  const updated = await new Promise<SavedLinkItem | null>((resolve, reject) => {
    const tx = db.transaction(STORE_ITEMS, 'readwrite');
    const store = tx.objectStore(STORE_ITEMS);
    const request = store.get(itemId);
    let next: SavedLinkItem | null = null;
    request.onsuccess = () => {
      if (!request.result) return;
      try {
        next = applyLinkPatch(request.result, patch);
        store.put(next);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => resolve(next);
    tx.onabort = () => reject(tx.error);
  });

  if (updated) broadcastShelfUpdate();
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
    metaStore.put({ key: PUBLICATION_EPOCH, value: crypto.randomUUID() });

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
      if (changed) meta.put({ key: PUBLICATION_EPOCH, value: crypto.randomUUID() });
      if (!same(prev?.doc, doc)) meta.put({ key: REPLICA_KEY, value: { node, doc } });
      if (pairSecret) meta.put({ key: PAIR_KEY, value: { secret: pairSecret, until: Number.MAX_SAFE_INTEGER, last: Date.now() } });
      tx.oncomplete = () => {
        if (changed) broadcastShelfUpdate();
        resolve({ node, doc });
      };
    }).catch(error => { reject(error); tx.abort(); });
  });
}
