import { socialRequest } from './login';
import { parseShelf, type Shelf, type Visibility } from './sharing';
import { cleanHandle, validHandle, type SocialProfile } from './socialApi';

export const avatarPresets = ['', 'book', 'cat', 'coffee', 'moon', 'compass', 'star'] as const;
const jpegPrefix = 'data:image/jpeg;base64,';
const maxAvatarBytes = 16384;
const profileError = 'Perfil indisponível. Confira o @usuário e tente novamente.';

export function validPhoto(value: string) {
  if (!value.startsWith(jpegPrefix) || value.length > jpegPrefix.length + Math.ceil(maxAvatarBytes / 3) * 4) return false;
  const image = value.slice(jpegPrefix.length);
  if (!/^\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(image) || image.length % 4 !== 0) return false;
  const bytes = atob(image);
  return bytes.length >= 64 && bytes.length <= maxAvatarBytes && bytes.endsWith('\xff\xd9');
}

export async function prepareAvatar(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Escolha uma foto JPEG, PNG ou WebP de até 5 MB.');
  }
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('Não foi possível abrir essa foto.');
  try {
    const size = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Não foi possível preparar a foto.');
    context.drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size, 0, 0, 96, 96);
    for (const quality of [0.85, 0.65]) {
      const result = canvas.toDataURL('image/jpeg', quality);
      if (validPhoto(result)) return result;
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
  profile: SocialProfile & { bio: string; avatar: string; friendCount: number };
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
  return { profile, relation: data.relation, shelves };
}

export async function editProfile(bio: string, avatar: string) {
  if (!validDetails(bio, avatar) || await socialRequest('profile_edit', { bio: bio.trim(), avatar }) !== true) {
    throw new Error('Confira a biografia e o avatar antes de salvar.');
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
