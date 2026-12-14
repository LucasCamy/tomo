import { socialRequest } from './login';
import { avatarPresets } from './profileApi';
import { validHandle, type SocialProfile } from './socialApi';

export type ExploreSection = 'people' | 'shelves';
export type ExplorePage<T> = { items: T[]; more: boolean };
export type PublicShelf = {
  id: string;
  title: string;
  count: number;
  featured: boolean;
  owner: SocialProfile;
};

export const pageSize = 12;
export const lastPage = 99;
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const controls = /[\x00-\x1f\x7f]/;
const invalidResponse = 'Não foi possível ler os resultados. Atualize e tente novamente.';

export function exploreTermError(section: ExploreSection, term: string): string {
  const text = term.trim();
  if (Array.from(text).length > 80 || controls.test(text)) return 'Use até 80 caracteres em uma única linha.';
  const query = text.replace(/^@/, '').trim();
  if (section === 'people' && Array.from(query).length < 2) return 'Digite pelo menos 2 caracteres do nome ou @usuário.';
  if (text && !query) return 'Digite o usuário depois do @.';
  return '';
}

function validLabel(value: unknown, limit: number): value is string {
  return typeof value === 'string' && !!value.trim() && Array.from(value).length <= limit && !controls.test(value);
}

// A descoberta recebe apenas resumos. Fotos, links e dados da conta ficam fora dos resultados.
function readPerson(value: unknown): SocialProfile {
  const person = value as Partial<SocialProfile> | null;
  if (!person || typeof person.handle !== 'string' || !validHandle.test(person.handle) ||
      !validLabel(person.name, 50) || !avatarPresets.some(key => key === person.avatar)) {
    throw new Error(invalidResponse);
  }
  return { handle: person.handle, name: person.name, avatar: person.avatar };
}

export function readShelf(value: unknown): PublicShelf {
  const row = value as Partial<PublicShelf> | null;
  if (!row || typeof row.id !== 'string' || !uuid.test(row.id) || !validLabel(row.title, 80) ||
      typeof row.count !== 'number' || !Number.isSafeInteger(row.count) || row.count < 1 ||
      typeof row.featured !== 'boolean') throw new Error(invalidResponse);
  return { id: row.id, title: row.title, count: row.count, featured: row.featured, owner: readPerson(row.owner) };
}

type Results = ExplorePage<SocialProfile> | ExplorePage<PublicShelf>;

export function explore(section: 'people', term: string, page: number): Promise<ExplorePage<SocialProfile>>;
export function explore(section: 'shelves', term: string, page: number): Promise<ExplorePage<PublicShelf>>;
export function explore(section: ExploreSection, term: string, page: number): Promise<Results>;
export async function explore(section: ExploreSection, term: string, page: number): Promise<Results> {
  const error = exploreTermError(section, term);
  if (error) throw new Error(error);
  if (!Number.isInteger(page) || page < 0 || page > lastPage) throw new Error('Página inválida.');
  const data = await socialRequest('social_explore', { section, term: term.trim(), page }) as ExplorePage<unknown> | null;
  if (!data || !Array.isArray(data.items) || data.items.length > pageSize || typeof data.more !== 'boolean' ||
      (data.more && (page === lastPage || data.items.length !== pageSize))) throw new Error(invalidResponse);
  const result = section === 'people'
    ? { items: data.items.map(readPerson), more: data.more }
    : { items: data.items.map(readShelf), more: data.more };
  const ids = new Set(result.items.map(item => 'id' in item ? item.id : item.handle));
  if (ids.size !== result.items.length) throw new Error(invalidResponse);
  return result;
}
