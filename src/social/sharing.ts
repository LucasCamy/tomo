import { socialRequest, snapshot } from './login';
import { reviewShare, type SharePreview } from './preview';

export type Shelf = SharePreview & { id: string; mine: boolean; pending: boolean; count: number };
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
      !Number.isInteger(row.count) || row.count < 1 || row.count > 50) throw new Error('Coleção inválida.');
  if (!row.mine && row.pending) return { ...row, items: [] };
  const checked = reviewShare(row.title, row.items.map(item => ({...item, selected:true, removed:false})));
  return { ...row, ...checked };
}

export async function invite(email: string, copy: SharePreview) {
  const session = snapshot();
  const target = await recipientHash(email);
  if (snapshot() !== session || !session.email) throw new Error('Entre novamente no social.');
  if (email.trim().toLowerCase() === session.email.toLowerCase()) throw new Error('Escolha outra conta para receber o convite.');
  const {title,items} = reviewShare(copy.title,copy.items.map(item => ({...item,selected:true,removed:false})));
  if (await socialRequest('shelf_invite',{target,name:title,entries:items}) !== true) {
    throw new Error('Convite não criado. O piloto permite uma coleção por vez. Confira a aba Social.');
  }
}

export async function loadShelves(): Promise<Shelf[]> {
  const rows = await socialRequest('shelf_list',{});
  if (!Array.isArray(rows)) throw new Error('Resposta inválida.');
  return rows.map(parseShelf);
}

export async function respond(shelf: string, action: Action) {
  return await socialRequest('shelf_action',{shelf,action}) === true;
}
