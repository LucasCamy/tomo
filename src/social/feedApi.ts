import { lastPage, pageSize, readShelf, type ExplorePage, type PublicShelf } from './exploreApi';
import { socialRequest } from './login';

export const feedSections = ['friends', 'following', 'favorites', 'recommended'] as const;
export type FeedSection = typeof feedSections[number];
export type FeedItem = PublicShelf & {
  visibility: 'public' | 'friends';
  activity: 'published' | 'updated';
  occurredAt: string | null;
};
export type FeedPage = ExplorePage<FeedItem>;

const invalid = 'Não foi possível ler o feed. Atualize e tente novamente.';
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function readActivity(value: unknown, section: FeedSection): FeedItem {
  const shelf = readShelf(value);
  const { visibility, activity, occurredAt } = value as Partial<FeedItem>;
  if ((visibility !== 'public' && !(section === 'friends' && visibility === 'friends')) ||
      (activity !== 'published' && activity !== 'updated') ||
      (occurredAt !== null && (typeof occurredAt !== 'string' || !timestamp.test(occurredAt) ||
        !Number.isFinite(Date.parse(occurredAt))))) throw new Error(invalid);
  return { ...shelf, visibility, activity, occurredAt };
}

export async function loadFeed(section: FeedSection, page: number): Promise<FeedPage> {
  if (!feedSections.includes(section) || !Number.isInteger(page) ||
      page < 0 || page > lastPage) throw new Error('Página do feed inválida.');
  const data = await socialRequest('social_feed', { section, page }) as Partial<FeedPage> | null;
  if (!data || !Array.isArray(data.items) || data.items.length > pageSize ||
      typeof data.more !== 'boolean' || (data.more && (page === lastPage || data.items.length !== pageSize))) {
    throw new Error(invalid);
  }
  const items = data.items.map(item => readActivity(item, section));
  if (new Set(items.map(item => item.id)).size !== items.length) throw new Error(invalid);
  return { items, more: data.more };
}
