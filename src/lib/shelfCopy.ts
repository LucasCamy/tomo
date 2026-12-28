import type { CollectionTab, SavedLinkItem } from '../types/shelf';
import { sanitizeHttpUrl } from './progress';

export type LocalCopy = Pick<SavedLinkItem, 'id' | 'tabId' | 'title'> & { tabName: string };
export type CopyEntry = { title: string; url: string; originalUrl?: string };

// Mesmo site e caminho de obra. Não usar o título como identidade nem aproximar
// dois links genéricos por semelhança. Mantenha em acordo com work_key da 017.
export function workKey(input: string) {
  const url = sanitizeHttpUrl(input);
  if (!url) return null;
  const parsed = new URL(url);
  if (parsed.username || parsed.password) return url;
  const chapter = /(?:\/|[-_])(?:cap(?:(?:i|%c3%ad)tulo)?|chapter|chap|ch|ep(?:isodio)?|c)[-_.\/]?\d+(?:[.,]\d+)?(?:[-_./].*)?$/i;
  const path = parsed.pathname.replace(/\/+$/, '');
  const base = path.replace(chapter, '');
  const series = base.match(/^\/(?:mangas?|manhwas?|manhuas?|obras?|series?|ler|leitor|read|reader|comics?|webtoons?|titles?)\/([^/]+)(?:\/\d+(?:[.,]\d+)?)?$/i);
  if (series && !/^(?:index|view|show|read)(?:\.php)?$/i.test(series[1])) return 'series:' + parsed.host.replace(/^www\./,'') + '/' + series[1].toLowerCase();
  if (base !== path && base && !/^\/(?:mangas?|manhwas?|manhuas?|obras?|series?|ler|leitor|read|reader|comics?|webtoons?|titles?)$/i.test(base)) {
    return parsed.origin + base;
  }
  return url;
}

function identities(item: CopyEntry) {
  const keys = new Set<string>();
  for (const url of [item.url,item.originalUrl]) {
    const key = url && workKey(url);
    if (key) keys.add(key);
  }
  return keys;
}

export function indexCopies(tabs: readonly CollectionTab[], items: readonly SavedLinkItem[]) {
  const names = new Map(tabs.map(tab => [tab.id, tab.name]));
  const index = new Map<string, LocalCopy[]>();
  for (const item of items) {
    const tabName = names.get(item.tabId);
    if (!tabName) continue;
    for (const key of identities(item)) {
      const matches = index.get(key) ?? [];
      matches.push({ id:item.id, title:item.title, tabId:item.tabId, tabName });
      index.set(key, matches);
    }
  }
  return index;
}

export function planCopy(source: readonly CopyEntry[], local: readonly CopyEntry[]) {
  const seen = new Set<string>();
  for (const item of local) for (const key of identities(item)) seen.add(key);
  const entries: CopyEntry[] = [];
  for (const item of source) {
    const url = sanitizeHttpUrl(item.url);
    const key = url && workKey(url);
    if (!url || !key) throw new Error('Endereço inválido. Nenhum link salvo.');
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({ title: item.title, url });
  }
  return { entries, duplicates: source.length - entries.length };
}
