import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  setMetaValue, createCollectionTab, createSavedLink, exportShelfBackupJson, getMetaValue, importShelfBackupJson,
  loadShelfState, PUBLICATION_EPOCH, updateSavedLink,
} from '../lib/db';
import { snapshot, socialRequest } from './login';
import { loadPins, updatePin } from './pins';
import type { Shelf } from './sharing';
import {
  changePreferences, newWorks, preferences, previewTab, readings, received, channelName,
  syncPublication, workIds, type Account,
} from './linked';

vi.mock('./login', () => ({snapshot:vi.fn(), socialRequest:vi.fn()}));
const request = vi.mocked(socialRequest);
const account: Account = {account:'a', sessionId:'session', email:'a@example.org'};
const row: Shelf = {
  id:'4824fd44-a7e0-4862-9d38-96f76eae0afe', mine:false, pending:false, revision:4, visibility:'specific',
  title:'Compartilhada', count:1, items:[{title:'Primeira obra',url:'https://example.org/shared'}], readers:[],
};
const owner = {...row,mine:true};
beforeEach(async () => {
  vi.stubGlobal('navigator', {locks: {request: (_: string, fn: () => unknown) => fn()}});
  vi.mocked(snapshot).mockReturnValue(account);
  request.mockReset().mockResolvedValue(true);
  await changePreferences(account, prefs => { prefs.bindings = {}; prefs.pins = {}; });
});
afterEach(() => { vi.unstubAllGlobals(); });

it('só vincula convites aceitos e identifica novidades por estante e URL', async () => {
  expect(received(row)).toBe(true);
  expect(received(owner)).toBe(false);
  expect(received({...row,pending:true})).toBe(false);
  expect(received({...row,visibility:'public'})).toBe(false);
  const seen = await workIds(row);
  const ids = await workIds({...row,items:[
    {title:'Nova',url:'https://example.org/b'}, {...row.items[0],title:'Título corrigido'},
  ]});
  expect(newWorks(ids,seen)).toEqual(new Set([ids[0]]));
  expect(await workIds({...row,id:crypto.randomUUID()})).not.toEqual(seen);
  expect(JSON.stringify(ids)).not.toContain('example.org');
});

it('preserva leitura antiga ao desafixar e isola vínculos e dados privados da conta, da estante e do JSON',async () => {
  const ids = await workIds(row);
  await changePreferences(account,prefs => {prefs.pins[row.id] = ids;});
  await setMetaValue(channelName + ':' + account.account + ':' + row.id, {
    [ids[0]]: {status:'reading',notes:'Privado',rating:5,progressLabel:'Cap. 11',
      readingHistory:[{progress:'Cap. 10'},{progress:'Cap. 11'}]},
  });
  const {jsonString} = await exportShelfBackupJson();
  expect(jsonString).not.toMatch(/Privado|Cap\. 11|example\.org\/shared|4824fd44/);
  expect((await loadShelfState()).items.some(item => item.tabId === row.id)).toBe(false);
  await changePreferences(account,prefs => {delete prefs.pins[row.id];});
  const values = await readings(account,row.id);
  expect(values[ids[0]]).toMatchObject({rating:5,status:'reading',notes:'Privado'});
  expect(values[ids[0]].readingHistory).toHaveLength(2);
  expect(JSON.stringify(values)).not.toContain(row.items[0].url);
  const other = {...account,account:'b'};
  vi.mocked(snapshot).mockReturnValue(other);
  expect(await readings(other,row.id)).toEqual({});
  await expect(readings(account,row.id)).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});

async function source() {
  const tab = await createCollectionTab({name:'Minha aba',icon:'folder'});
  const item = await createSavedLink({tabId:tab.id,title:'Livro',url:'https://example.org/a?q=secret#frag',
    notes:'texto pessoal',rating:4,progressLabel:'Cap. 2'});
  const binding = {revision:owner.revision,visibility:owner.visibility,tabId:tab.id,
    epoch:await getMetaValue<string>(PUBLICATION_EPOCH), sessionId:account.sessionId};
  const approval = {binding,preview:previewTab(owner,tab,[item])};
  return {item,tab,approval};
}

it('exige autorização, envia só a aba selecionada e não publica alterações de leitura ou após desligar', async () => {
  const {item,approval} = await source();
  await syncPublication(account,owner);
  expect(request).not.toHaveBeenCalled();
  await syncPublication(account,owner,approval);
  expect(request).toHaveBeenCalledWith('shelf_publish',{shelf:owner.id,expected:4,name:owner.title,targets:[],
    entries:[{title:'Livro',url:'https://example.org/a'}]});
  const updated = {...owner,revision:5,items:approval.preview.items};
  await updateSavedLink(item.id,{rating:5,progressLabel:'Cap. 5'});
  await syncPublication(account,updated);
  expect(request).toHaveBeenCalledTimes(1);
  await updateSavedLink(item.id,{title:'Novo título'});
  await syncPublication(account,updated);
  expect(request).toHaveBeenCalledTimes(2);
  expect((await preferences(account)).bindings[row.id].revision).toBe(6);
  await changePreferences(account,prefs => {delete prefs.bindings[row.id];});
  await syncPublication(account,{...updated,revision:6});
  expect(request).toHaveBeenCalledTimes(2);
});

it('recusa prévia obsoleta, troca de sessão, conflito remoto, mudança de visibilidade ou importação JSON', async () => {
  const {item,approval} = await source();
  await updateSavedLink(item.id,{title:'Mudou'});
  await expect(syncPublication(account,owner,approval)).rejects.toThrow(/prévia/);
  await changePreferences(account,prefs => {prefs.bindings[row.id] = approval.binding;});
  await expect(syncPublication(account,{...owner,revision:5})).rejects.toThrow(/publicação mudou/);
  await expect(syncPublication(account,{...owner,visibility:'public'})).rejects.toThrow(/publicação mudou/);
  await expect(syncPublication(account,row)).rejects.toThrow(/publicação mudou/);
  const next = {...account,sessionId:'new'};
  vi.mocked(snapshot).mockReturnValue(next);
  await expect(syncPublication(next,owner)).rejects.toThrow(/sessão mudou/);
  vi.mocked(snapshot).mockReturnValue(account);
  const {jsonString} = await exportShelfBackupJson();
  await importShelfBackupJson(jsonString,'merge');
  await expect(syncPublication(account,owner)).rejects.toThrow(/importação/);
  expect(request).not.toHaveBeenCalled();
});

it('não substitui a publicação por uma aba vazia nem grava vínculo após recusa do servidor', async () => {
  const {tab,approval} = await source();
  expect(() => previewTab(owner,tab,[])).toThrow(/vazia/);
  request.mockResolvedValueOnce(false);
  await expect(syncPublication(account,owner,approval)).rejects.toThrow();
  expect((await preferences(account)).bindings).toEqual({});
});

it('migra uma fixação antiga, sem transferir histórico local e sem reativar vínculos', async () => {
  await changePreferences(account,prefs => { prefs.pins[row.id] = ['antigo']; });
  request.mockResolvedValueOnce(true).mockResolvedValueOnce([{...row, role:'reader',unseen:[0]}]);
  const [pin] = await loadPins(account,await preferences(account));
  expect(pin.seen).toEqual([]);
  expect(request.mock.calls).toEqual([
    ['shelf_pins',{action:'migrate',shelf:row.id,expected:null}],
    ['shelf_pins',{action:'list',shelf:null,expected:null}],
  ]);
  expect((await preferences(account)).pins).toEqual({});
  await updatePin(account,row,'unpin');
  expect(request).toHaveBeenLastCalledWith('shelf_pins',{action:'unpin',shelf:row.id,expected:row.revision});
});

it('preserva migração quando a conexão falha e bloqueia escrita após troca de conta', async () => {
  await changePreferences(account,prefs => {prefs.pins[row.id] = ['antigo'];});
  request.mockRejectedValueOnce(new Error('Offline'));
  await expect(loadPins(account,await preferences(account))).rejects.toThrow('Offline');
  expect((await preferences(account)).pins[row.id]).toEqual(['antigo']);
  vi.mocked(snapshot).mockReturnValue({account:'outra'});
  await expect(updatePin(account,row,'seen')).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
});
