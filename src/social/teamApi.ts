import { socialRequest } from './login';
import { reviewShare, type ShareEntry } from './preview';
import type { Shelf } from './sharing';
import { uuid, validHandle } from './socialApi';

export const events = {
  add:'adicionou um link', edit:'editou um link', remove:'removeu um link',
  restore:'restaurou um link', update:'atualizou a estante', grant:'concedeu edição', revoke:'retirou edição',
};
export type TeamEvent = {
  id: string; at: string; actor: string | null; action: keyof typeof events;
  title: string | null; removed: ShareEntry | null;
};
export type Team = {
  revision: number;
  role: 'owner' | 'editor' | 'reader';
  editors: string[];
  authors: (string | null)[];
  history: TeamEvent[];
};
export type Change = { action:'add' } | { action:'edit' | 'remove'; index:number } |
  { action:'restore'; event:TeamEvent } | { action:'permission'; reader:Shelf['readers'][number]; enabled:boolean };

const stale = 'A estante ou seu acesso mudou. Atualize a lista antes de tentar novamente.';
const invalid = 'Não foi possível conferir a colaboração nesta estante.';
const handle = (value:unknown) => value === null || (typeof value === 'string' && validHandle.test(value));

function checkShelf(row: Shelf) {
  if (!uuid.test(row.id) || row.visibility !== 'specific' || row.pending || row.count !== row.items.length) {
    throw new Error(stale);
  }
}

export function checkEntry(item: ShareEntry) {
  if (!item || typeof item.title !== 'string' || typeof item.url !== 'string') throw new Error(invalid);
  return reviewShare('Link', [{title:item.title, url:item.url, selected:true, removed:false}]).items[0];
}

export async function loadTeam(row: Shelf): Promise<Team> {
  checkShelf(row);
  const data = await socialRequest('shelf_team', {shelf:row.id}) as Team | null;
  if (!data || data.revision !== row.revision) throw new Error(stale);
  if (!(row.mine ? data.role === 'owner' : data.role === 'editor' || data.role === 'reader') ||
      !Array.isArray(data.editors) || !data.editors.every(id => row.mine && typeof id === 'string' && uuid.test(id) &&
        row.readers.some(reader => reader.id === id && !reader.pending)) ||
      !Array.isArray(data.authors) || data.authors.length !== row.count || !data.authors.every(handle) ||
      !Array.isArray(data.history) || data.history.length > 50) throw new Error(invalid);

  const ids = new Set<string>();
  const history = data.history.map(event => {
    if (!event || typeof event.id !== 'string' || !uuid.test(event.id) || ids.has(event.id) ||
        !handle(event.actor) || typeof event.at !== 'string' || !Number.isFinite(Date.parse(event.at)) ||
        typeof event.action !== 'string' || !Object.hasOwn(events,event.action) ||
        (event.title != null && (!row.mine || typeof event.title !== 'string' || Array.from(event.title).length > 180)) ||
        (event.removed != null && (!row.mine || event.action !== 'remove'))) throw new Error(invalid);
    ids.add(event.id);
    return {...event, removed:event.removed == null ? null : checkEntry(event.removed)};
  });
  return {revision:data.revision, role:data.role, editors:data.editors, authors:data.authors, history};
}

export async function applyChange(row: Shelf, team: Team, change: Change, draft?: ShareEntry) {
  checkShelf(row);
  if (team.revision !== row.revision || team.role === 'reader' || (team.role === 'owner') !== row.mine) throw new Error(stale);
  if (change.action === 'permission') {
    const invitation = change.reader.id;
    if (!row.mine || !uuid.test(invitation) || !row.readers.some(r => r.id === invitation && !r.pending) ||
        await socialRequest('shelf_editor',{shelf:row.id, invitation, enabled:change.enabled}) !== true) throw new Error(stale);
    return;
  }
  const index = 'index' in change ? change.index : null;
  const recovery = change.action === 'restore' ? change.event.id : null;
  if ((index !== null && (!Number.isInteger(index) || !row.items[index])) ||
      (change.action === 'remove' && row.items.length <= 1) ||
      (change.action === 'restore' && (!row.mine || !team.history.some(item => item.id === recovery && item.removed)))) {
    throw new Error(stale);
  }
  const entry = change.action === 'add' || change.action === 'edit'
    ? checkEntry(draft ?? {title:'',url:''}) : null;
  const url = entry?.url ?? (change.action === 'restore' ? change.event.removed?.url : null);
  if (entry && index !== null && row.items[index].url === url && row.items[index].title === entry.title) {
    throw new Error('Altere o título ou o endereço antes de confirmar.');
  }
  if (url && (index === null || row.items[index].url !== url) && row.items.some(item => item.url === url)) {
    throw new Error('Este endereço já está na estante.');
  }
  if (await socialRequest('shelf_change', {
    shelf:row.id, expected:row.revision, action:change.action, position_index:index, entry, recovery,
  }) !== true) throw new Error('Alteração não confirmada. Confira sua permissão, o limite diário e a versão da estante.');
}
