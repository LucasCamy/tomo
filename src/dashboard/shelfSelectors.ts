import type { SavedLinkItem } from '../types/shelf';
import { normalizeDomainHost, rewriteUrlDomain } from '../lib/progress';

type DomainEntry = { domain: string; count: number; sample: string };

export function groupDomains(items: Pick<SavedLinkItem, 'domain' | 'url'>[]): DomainEntry[] {
  const groups = new Map<string, DomainEntry>();
  for (const item of items) {
    const domain = normalizeDomainHost(item.domain)?.host ?? item.domain.toLowerCase();
    if (!domain) continue;
    const current = groups.get(domain);
    if (current) current.count++;
    else groups.set(domain, { domain, count: 1, sample: item.url });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
}

export function previewDomainChange(groups: DomainEntry[], oldDomain: string, newDomain: string) {
  const group = groups.find(entry => entry.domain === oldDomain);
  if (!group) return null;
  const target = normalizeDomainHost(newDomain);
  return {
    count: group.count,
    sampleBefore: group.sample,
    sampleAfter: target && target.host !== oldDomain
      ? rewriteUrlDomain(group.sample, target.host, target.protocol)
      : null,
  };
}

export function itemsInTab<T extends { tabId: string }>(items: T[], tabId: string) {
  return tabId === 'ALL' ? items : items.filter(item => item.tabId === tabId);
}

export function unsavedUrls(tabs: { url: string }[], saved: ReadonlySet<string>) {
  return new Set(tabs.map(tab => tab.url).filter(url => !saved.has(url)));
}

export type ShelfSort = 'updated' | 'title' | 'created' | 'rating';
export type ShelfFilters = {
  status: SavedLinkItem['status'] | 'ALL';
  search: string;
  tag: string;
  rating: string;
};

export function listTags(items: Pick<SavedLinkItem, 'tags'>[]) {
  const unique = new Map<string,string>();
  for (const item of items) {
    for (const tag of item.tags ?? []) {
      const key = tag.toLowerCase();
      if (!unique.has(key)) unique.set(key, tag);
    }
  }
  return [...unique].sort((a,b) => a[0].localeCompare(b[0], 'pt-BR'))
    .map(([value,label]) => ({ value, label }));
}

export function filterShelf(items: SavedLinkItem[], filters: ShelfFilters, sort: ShelfSort,
  tabNames: ReadonlyMap<string, string>) {
  const { status, search, rating, tag } = filters;
  const query = search.trim().toLowerCase();
  return items.filter(item => {
    if (status !== 'ALL' && item.status !== status) return false;
    if (rating && (item.rating ?? 0) !== Number(rating)) return false;
    if (tag && !item.tags?.some(value => value.toLowerCase() === tag)) return false;
    return !query || [item.title, item.domain, item.progressLabel, item.notes,
      tabNames.get(item.tabId), ...(item.tags ?? [])].some(value => value?.toLowerCase().includes(query));
  }).sort((a,b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (sort === 'title') return a.title.localeCompare(b.title, 'pt-BR');
    if (sort === 'created') return b.createdAt.localeCompare(a.createdAt);
    if (sort === 'rating' && a.rating !== b.rating) return (b.rating ?? 0) - (a.rating ?? 0);
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}
