import { uuid } from './socialApi';
import { socialRequest } from './login';

export type Interaction = {
  shelf_id: string;
  liked: boolean;
  favorited: boolean;
  following: boolean;
  likes: number;
  followers: number;
};
export const flags = { like: 'liked', favorite: 'favorited', follow: 'following' } as const;
export type Action = keyof typeof flags;
const invalid = 'Não foi possível conferir as interações. Atualize a lista.';

function read(value: unknown, expected: Set<string>): Interaction {
  const row = value as Interaction | null;
  if (!row || !expected.delete(row.shelf_id) ||
      !Object.values(flags).every(key => typeof row[key] === 'boolean') ||
      !Number.isSafeInteger(row.likes) || row.likes < Number(row.liked) ||
      !Number.isSafeInteger(row.followers) || row.followers < Number(row.following)) throw new Error(invalid);
  const { shelf_id, liked, favorited, following, likes, followers } = row;
  return { shelf_id, liked, favorited, following, likes, followers };
}

export async function getInteractions(ids: string[]) {
  const expected = new Set(ids);
  if (ids.length > 100 || ids.some(id => !uuid.test(id))) throw new Error(invalid);
  if (!ids.length) return [];
  const rows = await socialRequest('social_interactions', { shelf_ids: [...expected] });
  if (!Array.isArray(rows) || rows.length > expected.size) throw new Error(invalid);
  return rows.map(row => read(row, expected));
}

export async function setInteraction(id: string, action: Action, enabled: boolean) {
  if (!uuid.test(id) || !Object.hasOwn(flags, action) || typeof enabled !== 'boolean') throw new Error(invalid);
  const data = await socialRequest('social_set_interaction', { shelf_id: id, action, enabled });
  if (!data) throw new Error('A estante mudou ou não permite esta ação. Atualize a lista.');
  const result = read(data, new Set([id]));
  if (result[flags[action]] !== enabled) throw new Error(invalid);
  return result;
}
