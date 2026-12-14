import { socialRequest } from './login';

export type SocialProfile = { handle: string; name: string; avatar?: string };
export type SocialAction = 'request' | 'accept' | 'decline' | 'cancel' | 'remove' | 'block' | 'unblock';
export type SocialState = {
  admin?: boolean;
  profile: SocialProfile | null;
  friends: SocialProfile[];
  incoming: SocialProfile[];
  outgoing: SocialProfile[];
  blocked: SocialProfile[];
};

export const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export const validHandle = /^[a-z0-9_]{3,24}$/;
export const cleanHandle = (value: string) => value.trim().replace(/^@/, '').toLowerCase();

function isProfile(value: unknown): value is SocialProfile {
  return typeof value === 'object' && value !== null &&
    'handle' in value && typeof value.handle === 'string' && validHandle.test(value.handle) &&
    (!('avatar' in value) || typeof value.avatar === 'string') &&
    'name' in value && typeof value.name === 'string' && value.name.trim().length > 0;
}

export async function getSocialState(): Promise<SocialState> {
  const data = await socialRequest('social_state', {}) as Partial<SocialState> | null;
  const validList = (list: unknown) => Array.isArray(list) && list.every(isProfile);
  if (!data || (data.profile !== null && !isProfile(data.profile)) ||
    !validList(data.friends) || !validList(data.incoming) ||
    !validList(data.outgoing) || !validList(data.blocked)) {
    throw new Error('Não foi possível ler os dados do Tomo Social.');
  }
  return data as SocialState;
}

export async function saveProfile(handle: string, name: string) {
  if (await socialRequest('social_profile', { handle, name }) !== true) {
    throw new Error('Usuário indisponível. Confira o nome e escolha outro @usuário.');
  }
}

export async function changeFriendship(handle: string, action: SocialAction) {
  if (await socialRequest('social_action', { handle, action }) !== true) {
    throw new Error(action === 'request' || action === 'block'
      ? 'Não foi possível concluir. Confira o @usuário e seus pedidos.'
      : 'A relação pode ter mudado. Atualize a lista e tente novamente.');
  }
}
