import type { CollectionTab, SavedLinkItem } from '../types/shelf';

export interface ShareEntry { title: string; url: string }
export interface ShareDraft extends ShareEntry { selected: boolean; removed: boolean }
export interface SharePreview { title: string; items: ShareEntry[] }

// Crie uma lista nova, sem manter IDs locais nem referências aos objetos do banco.
export function draftFor(tab: CollectionTab, items: SavedLinkItem[]): ShareDraft[] {
  return items.filter(item => item.tabId === tab.id).map(({ title, url }) => {
    try {
      const link = new URL(url);
      if (!['http:', 'https:'].includes(link.protocol)) throw new Error();
      const removed = Boolean(link.username || link.password || /[?#]/.test(link.href));
      link.username = link.password = link.search = link.hash = '';
      return { title, url: link.href, selected: false, removed };
    } catch {
      return { title, url: '', selected: false, removed: true };
    }
  });
}

export function reviewShare(name: string, draft: ShareDraft[]): SharePreview {
  const title = name.trim();
  if (!title || title.length > 80 || /[\x00-\x1f\x7f]/.test(title)) throw new Error('Revise o nome da coleção.');
  const chosen = draft.filter(row => row.selected);
  if (!chosen.length) throw new Error('Selecione ao menos um link.');
  const items = chosen.map((row, index) => {
    const label = row.title.trim();
    if (!label || label.length > 180 || /[\x00-\x1f\x7f]/.test(label)) throw new Error('Revise o título do link ' + (index + 1) + '.');
    try {
      const url = new URL(row.url.trim());
      if (!/^https?:\/\//i.test(row.url.trim()) || url.username || url.password ||
          !/^[a-z0-9.-]+$/i.test(url.hostname) || /[?#]/.test(url.href) || url.href.length > 2048) throw new Error();
      return { title: label, url: url.href };
    } catch {
      throw new Error('Revise o endereço do link ' + (index + 1) + '. Use HTTP ou HTTPS sem credenciais, parâmetros ou fragmentos.');
    }
  });
  if (new Blob([JSON.stringify(items)]).size + 4 * items.length > 2097152)
    throw new Error('A cópia excede 2 MiB. Divida a coleção em partes menores.');
  return { title, items };
}

export function shareText(preview: SharePreview) {
  return [preview.title, ...preview.items.map(item => item.title + '\n' + item.url)].join('\n\n');
}

// Compare por conteúdo e multiplicidade. Uma simples reordenação não remove obras.
export function replacedEntries(current: ShareEntry[], replacement: ShareEntry[]) {
  const counts = new Map<string, number>();
  const key = (item: ShareEntry) => JSON.stringify([item.url, item.title]);
  for (const item of replacement) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return current.filter(item => {
    const id = key(item);
    const left = counts.get(id) ?? 0;
    if (!left) return true;
    counts.set(id, left - 1);
    return false;
  });
}
