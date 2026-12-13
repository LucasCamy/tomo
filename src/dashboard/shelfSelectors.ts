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
