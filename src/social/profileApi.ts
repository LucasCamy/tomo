import { socialRequest } from './login';
import { parseShelf, type Shelf, type Visibility } from './sharing';
import { cleanHandle, validHandle, type SocialProfile } from './socialApi';

export const avatarPresets = ['', 'book', 'cat', 'coffee', 'moon', 'compass', 'star'] as const;
const jpegPrefix = 'data:image/jpeg;base64,';
const maxAvatarBytes = 16384;
const maxBannerBytes = 49134;
export const accents = { default: 'Tomo', green: 'Verde', blue: 'Azul', purple: 'Roxo' } as const;
type Favorite = { shelf: string; title: string; url: string };
export type Showcase = {
  bio: string;
  avatar: string;
  banner: string;
  accent: keyof typeof accents;
  showStats: boolean;
  favorites: Favorite[];
};
type PublicStats = { shelves: number; works: number; likes: number };
const profileError = 'Perfil indisponível. Confira o @usuário e tente novamente.';

export function validPhoto(value: string, limit = maxAvatarBytes) {
  if (!value.startsWith(jpegPrefix) || value.length > jpegPrefix.length + Math.ceil(limit / 3) * 4) return false;
  const image = value.slice(jpegPrefix.length);
  if (!/^\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(image) || image.length % 4 !== 0) return false;
  const bytes = atob(image);
  return bytes.length >= 64 && bytes.length <= limit && bytes.endsWith('\xff\xd9');
}

export async function preparePhoto(file: File, kind: 'avatar' | 'banner') {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Escolha uma foto JPEG, PNG ou WebP de até 5 MB.');
  }
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('Não foi possível abrir essa foto.');
  try {
    const banner = kind === 'banner';
    const canvas = document.createElement('canvas');
    canvas.width = banner ? 720 : 96;
    canvas.height = banner ? 240 : 96;
    const scale = Math.min(bitmap.width / canvas.width, bitmap.height / canvas.height);
    const width = scale * canvas.width;
    const height = scale * canvas.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Não foi possível preparar a foto.');
    context.drawImage(bitmap, (bitmap.width - width) / 2, (bitmap.height - height) / 2,
      width, height, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.65, 0.45, 0.3]) {
      const result = canvas.toDataURL('image/jpeg', quality);
      if (validPhoto(result, banner ? maxBannerBytes : maxAvatarBytes)) return result;
    }
    throw new Error('Escolha uma foto menor.');
  } finally {
    bitmap.close();
  }
}

export type ProfileShelf = Shelf & {
  visibility: Visibility;
  featured: boolean;
  direction: 'published' | 'sent' | 'received';
};
type Relation = 'self' | 'friend' | 'incoming' | 'outgoing' | 'none';
export type ProfileData = {
  profile: SocialProfile & Showcase & { friendCount: number; stats: PublicStats | null };
  relation: Relation;
  shelves: ProfileShelf[];
};

function validDetails(bio: unknown, avatar: unknown) {
  return typeof bio === 'string' && Array.from(bio).length <= 160 && !/[\x00-\x1f\x7f]/.test(bio) &&
    typeof avatar === 'string' && (avatarPresets.some(key => key === avatar) || validPhoto(avatar));
}

export async function loadProfile(handle: string): Promise<ProfileData> {
  handle = cleanHandle(handle);
  if (!validHandle.test(handle)) throw new Error(profileError);
  const data = await socialRequest('profile_view', { handle }) as ProfileData | null;
  const profile = data?.profile;
  if (!data || !profile || profile.handle !== handle || typeof profile.name !== 'string' || !profile.name.trim() ||
      !validDetails(profile.bio, profile.avatar) || !Number.isSafeInteger(profile.friendCount) || profile.friendCount < 0 ||
      !['self', 'friend', 'incoming', 'outgoing', 'none'].includes(data.relation) || !Array.isArray(data.shelves)) {
    throw new Error(profileError);
  }
  const shelves = data.shelves.map(row => {
    const shelf = parseShelf(row);
    const { visibility, direction, featured } = row;
    if (!['private', 'specific', 'friends', 'public'].includes(visibility) || typeof featured !== 'boolean' ||
      !['published', 'sent', 'received'].includes(direction) ||
      (direction !== 'published' && visibility !== 'specific') ||
      (!shelf.mine && (shelf.owner?.handle !== handle || typeof shelf.owner.name !== 'string')) ||
      (data.relation === 'self' && (direction !== 'published' || !shelf.mine)) ||
      (data.relation !== 'self' && shelf.mine !== (direction === 'sent')) ||
      (direction === 'published' && !shelf.mine && visibility !== 'public' &&
        !(data.relation === 'friend' && visibility === 'friends'))) throw new Error(profileError);
    return { ...shelf, visibility, direction, featured };
  });
  const details: Showcase = {
    bio: profile.bio, avatar: profile.avatar, banner: profile.banner ?? '', accent: profile.accent ?? 'default',
    showStats: profile.showStats ?? false, favorites: profile.favorites ?? [],
  };
  if (!validShowcase(details, shelves)) throw new Error(profileError);
  const stats = details.showStats ? profile.stats : null;
  if (details.showStats && (!stats || ![stats.shelves, stats.works, stats.likes].every(n => Number.isSafeInteger(n) && n >= 0))) {
    throw new Error(profileError);
  }
  return { profile: { ...profile, ...details, stats }, relation: data.relation, shelves };
}

export const workKey = ({ shelf, url }: Pick<Favorite, 'shelf' | 'url'>) => shelf + ':' + url;

export function publicWorks(shelves: ProfileShelf[]) {
  const works = new Map<string, Favorite>();
  for (const row of profileShelves(shelves, 'public')) {
    for (const { url, title } of row.items) {
      const work = { shelf: row.id, url, title };
      if (!works.has(workKey(work))) works.set(workKey(work), work);
    }
  }
  return works;
}

function validShowcase(details: Showcase, shelves: ProfileShelf[]) {
  const { bio, avatar, banner, accent, showStats, favorites } = details;
  if (!validDetails(bio, avatar) || typeof banner !== 'string' || (banner && !validPhoto(banner, maxBannerBytes)) ||
      typeof accent !== 'string' || !Object.hasOwn(accents, accent) || typeof showStats !== 'boolean' ||
      !Array.isArray(favorites) || favorites.length > 6) return false;
  if (!favorites.length) return true;
  const works = publicWorks(shelves);
  return favorites.every(work => {
    if (!work || typeof work.shelf !== 'string' || typeof work.url !== 'string') return false;
    const key = workKey(work);
    const match = works.get(key);
    return !!match && match.title === work.title && works.delete(key);
  });
}

export async function editProfile(details: Showcase, shelves: ProfileShelf[]) {
  const { bio, avatar, banner, accent, showStats, favorites } = details;
  if (!validShowcase(details, shelves.filter(row => row.mine)) ||
      await socialRequest('profile_showcase', {
        bio: bio.trim(), avatar, banner, accent, show_stats: showStats,
        favorites: favorites.map(({ shelf, url }) => ({ shelf, url })),
      }) !== true) {
    throw new Error('Confira as imagens, a biografia e as obras públicas escolhidas antes de salvar.');
  }
}

export async function setVisibility(row: Shelf, visibility: Visibility, featured: boolean) {
  if (await socialRequest('shelf_visibility', { shelf: row.id, revision: row.revision, visibility, featured }) !== true) {
    throw new Error('Não foi possível alterar a publicação. Atualize e confira a versão da estante.');
  }
}

export type ProfileTab = 'all' | 'public' | 'friends' | 'sent' | 'received';

export function profileShelves(shelves: ProfileShelf[], tab: ProfileTab) {
  return shelves.filter(row => {
    if (tab === 'sent' || tab === 'received') return row.direction === tab;
    return row.direction === 'published' && (tab === 'all' || row.visibility === tab);
  }).sort((a, b) => Number(b.featured) - Number(a.featured));
}
