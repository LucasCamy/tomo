import { workKey } from '../lib/shelfCopy';
import { socialRequest, snapshot } from './login';
import { channelName, changePreferences, received, type Account, type Preferences } from './linked';
import { parseShelf, type Shelf } from './sharing';
import { uuid } from './socialApi';

export type Pinned = { row: Shelf; ids: string[]; seen: string[]; role: 'reader' | 'editor' };
const unavailable = 'A estante mudou ou seu acesso foi removido. Atualize e tente novamente.';

export async function updatePin(session: Account, row: Shelf, action: 'pin' | 'unpin' | 'seen') {
  if (snapshot() !== session || !received(row) || !uuid.test(row.id)) throw new Error(unavailable);
  const ok = await socialRequest('shelf_pins',{action,shelf:row.id,expected:row.revision});
  if (ok !== true || snapshot() !== session) throw new Error(unavailable);
  const channel = new BroadcastChannel(channelName);
  channel.postMessage('refresh');
  channel.close();
}

// A versão anterior guardava as fixações localmente. O servidor só migra
// quando nunca houve uma escolha nessa conta, inclusive de desafixar.
export async function loadPins(session: Account, prefs: Preferences): Promise<Pinned[]> {
  const migrated: string[] = [];
  try {
    for (const shelf of Object.keys(prefs.pins)) {
      // Limite do proxy do Social. Retomar pelos convites restantes após uma falha.
      if (migrated.length) await new Promise(resolve => setTimeout(resolve,350));
      if (snapshot() !== session || !uuid.test(shelf)) throw new Error(unavailable);
      const result = await socialRequest('shelf_pins',{action:'migrate',shelf,expected:null});
      if (typeof result !== 'boolean') throw new Error(unavailable);
      migrated.push(shelf);
    }
  } finally {
    if (migrated.length && snapshot() === session) await changePreferences(session, current => {
      for (const id of migrated) delete current.pins[id];
    });
  }
  if (snapshot() !== session) throw new Error(unavailable);
  const rows = await socialRequest('shelf_pins',{action:'list',shelf:null,expected:null});
  if (!Array.isArray(rows) || snapshot() !== session) throw new Error(unavailable);
  return rows.map(value => {
    const row = parseShelf(value);
    const {role,unseen} = value;
    if (!received(row) || row.items.length !== row.count || !['reader','editor'].includes(role) ||
      !Array.isArray(unseen) || unseen.some(index => !Number.isInteger(index) || !row.items[index]))
      throw new Error(unavailable);
    const ids = row.items.map(entry => workKey(entry.url) ?? entry.url);
    const fresh = new Set(unseen);
    return {row,role,ids,seen:ids.filter((_,i) => !fresh.has(i))};
  });
}
