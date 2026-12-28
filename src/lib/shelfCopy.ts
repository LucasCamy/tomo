import type { CollectionTab, SavedLinkItem } from '../types/shelf';
import { sanitizeHttpUrl } from './progress';

export type LocalCopy = Pick<SavedLinkItem, 'id' | 'tabId' | 'title'> & { tabName: string };

// A mesma comparação da cópia em lote, agora considerando todas as abas pessoais.
export function indexCopies(tabs: readonly CollectionTab[], items: readonly SavedLinkItem[]) {
  const names = new Map(tabs.map(tab => [tab.id, tab.name]));
  const index = new Map<string, LocalCopy[]>();
  for (const item of items) {
    const url = sanitizeHttpUrl(item.url);
    const tabName = names.get(item.tabId);
    if (!url || !tabName) continue;
    const matches = index.get(url) ?? [];
    matches.push({ id:item.id, title:item.title, tabId:item.tabId, tabName });
    index.set(url, matches);
  }
  return index;
}

export type CopyEntry = { title: string; url: string };

// O título pode ter sido editado pelo leitor. Só o endereço identifica uma repetição.
export function planCopy(source: readonly CopyEntry[], local: readonly CopyEntry[]) {
  const seen = new Set(local.map(item => sanitizeHttpUrl(item.url)));
  const entries: CopyEntry[] = [];
  for (const item of source) {
    const url = sanitizeHttpUrl(item.url);
    if (!url) throw new Error('Endereço inválido. Nenhum link salvo.');
    if (seen.has(url)) continue;
    seen.add(url);
    entries.push({ title: item.title, url });
  }
  return { entries, duplicates: source.length - entries.length };
}
