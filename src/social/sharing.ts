import { socialRequest, snapshot } from './login';
import { reviewShare, type SharePreview } from './preview';

export type Shelf = SharePreview & { id: string; owner?: import('./socialApi').SocialProfile | null; mine: boolean; pending: boolean; count: number; revision: number; readers: {id:string; hint:string; pending:boolean}[] };
export type Action = 'accept' | 'decline' | 'revoke';

export async function recipientHash(value: string) {
  const email = value.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) throw new Error('Confira o e-mail do convidado.');
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function parseShelf(row: Shelf): Shelf {
  if (!row || !/^[\da-f-]{36}$/.test(row.id) || typeof row.title !== 'string' ||
      !Array.isArray(row.items) || typeof row.mine !== 'boolean' || typeof row.pending !== 'boolean' ||
      !Number.isInteger(row.count) || row.count < 1) throw new Error('Coleção inválida.');
  if (!Array.isArray(row.readers) || !Number.isInteger(row.revision)) throw new Error('Atualize a página do Tomo.');
  if (!row.mine && row.pending) return { ...row, items: [] };
  const checked = reviewShare(row.title, row.items.map(item => ({...item, selected:true, removed:false})));
  return { ...row, ...checked };
}

export async function recipients(input: string, self: string) {
  const addresses = [...new Set(input.toLowerCase().split(/[\s,;]+/).filter(Boolean))];
  return Promise.all(addresses.map(async email => {
    if (email.startsWith('@')) {
      if (!/^@[a-z0-9_]{3,24}$/.test(email)) throw new Error('Confira o @usuário do amigo.');
      return { handle: email.slice(1) };
    }
    if (email === self.toLowerCase()) throw new Error('Escolha outra conta para receber o convite.');
    const target = await recipientHash(email);
    const [user,host] = email.split('@');
    const hint = user.slice(0,2) + '•••@' + host.slice(0,60) + ' · ' + target.slice(0,6);
    return { target,hint };
  }));
}

export async function publish(input: string, copy?: SharePreview, current?: Shelf) {
  const session = snapshot();
  if (!session.email) throw new Error('Entre no social.');
  const targets = await recipients(input,session.email);
  if (snapshot() !== session) throw new Error('A conta mudou. Entre novamente.');
  if ((!current || !copy) && !targets.length) throw new Error('Escolha amigos ou informe e-mails.');
  const checked = copy && reviewShare(copy.title,copy.items.map(item => ({...item,selected:true,removed:false})));
  if (await socialRequest('shelf_publish',{
    shelf:current?.id ?? null, expected:current?.revision ?? null,
    name:checked?.title ?? null, entries:checked?.items ?? null, targets
  }) !== true) throw new Error('Confira a amizade, convites repetidos ou alterações na coleção. Atualize a lista antes de repetir.');
}

export async function removeReader(shelf:string, invitation:string) {
  return await socialRequest('shelf_remove',{shelf,invitation}) === true;
}

export async function loadShelves(): Promise<Shelf[]> {
  const rows = await socialRequest('shelf_list',{});
  if (!Array.isArray(rows)) throw new Error('Resposta inválida.');
  return rows.map(parseShelf);
}

export async function respond(shelf: string, action: Action) {
  return await socialRequest('shelf_action',{shelf,action}) === true;
}
