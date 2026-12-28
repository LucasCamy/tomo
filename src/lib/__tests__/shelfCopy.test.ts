import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import {
  createCollectionTab, createSavedLink, deleteCollectionTab, exportShelfBackupJson,
  importShelfBackupJson, loadShelfState, savePrivateCopy, updateCollectionTab, updateSavedLink,
} from '../db';
import { emptyReplica, localReplica, materialize, validateReplica } from '../../sync/replica';
import { indexCopies, planCopy, workKey } from '../shelfCopy';

const first = { title: 'Leitura', url: 'https://example.org/1' };
const second = { title: 'Leitura', url: 'https://example.org/2' };

it('considera a URL completa normalizada e preserva a primeira ocorrência', () => {
  const variant = { ...first, url: first.url + '?page=2' };
  expect(planCopy([first, second, { ...second, title: 'Outro nome' }, variant], [
    { title: 'Meu título', url: 'https://EXAMPLE.ORG:443/1' },
  ])).toEqual({ entries: [second, variant], duplicates: 2 });
});

it('cria uma cópia independente e só acrescenta URLs inéditas no destino escolhido', async () => {
  const { tabs } = await loadShelfState();
  const local = await createSavedLink({
    ...first, tabId: tabs[0].id, title: 'Meu título', coverImage: 'https://example.org/capa',
    progressLabel: '15', notes: 'Minha nota', rating: 5, tags: ['Livro'], pinned: true, status: 'paused',
  });
  const source = { ...first, owner: 'autor-social', notes: 'anotação-remota' };
  const copy = await savePrivateCopy(' Nova ', [source, first, second]);
  expect(copy).toMatchObject({ added: 2, skipped: 1, name: 'Nova' });
  const target = tabs[0].id;
  await updateCollectionTab(target, { name: 'Renomeada' });
  expect(await savePrivateCopy('Nome antigo', [source, second], target))
    .toEqual({ added: 1, skipped: 1, tabId: target, name: 'Renomeada' });
  const { jsonString } = await exportShelfBackupJson();
  expect(jsonString).not.toMatch(/autor-social|anotação-remota/);
  await importShelfBackupJson(jsonString, 'replace');
  const { items } = await loadShelfState();
  expect(items.find(item => item.id === local.id)).toEqual(local);
  expect(items.filter(item => item.tabId === target)).toHaveLength(2);
  expect(items.filter(item => item.tabId === copy.tabId)).toHaveLength(2);
});

it('não deixa cartões órfãos quando a aba foi removida após a prévia', async () => {
  const { id } = await createCollectionTab({ name: 'Temporária', icon: 'folder' });
  await deleteCollectionTab(id);
  await expect(savePrivateCopy('', [first], id)).rejects.toThrow(/não existe mais/);
  expect((await loadShelfState()).items.some(item => item.tabId === id)).toBe(false);
});

it('mantém a integridade quando a remoção concorre com a incorporação', async () => {
  const { id } = await createCollectionTab({ name: 'Concorrência', icon: 'folder' });
  const deletion = deleteCollectionTab(id);
  await Promise.resolve();
  const [removed] = await Promise.allSettled([deletion, savePrivateCopy('', [first], id)]);
  expect(removed.status).toBe('fulfilled');
  expect((await loadShelfState()).items.some(item => item.tabId === id)).toBe(false);
});

it('não converte uma transferência em exclusão se o destino sumir', async () => {
  const source = await savePrivateCopy('Origem', [first, second]);
  const removed = await createCollectionTab({ name: 'Destino antigo', icon: 'folder' });
  await deleteCollectionTab(removed.id);
  const before = await loadShelfState();
  await expect(deleteCollectionTab(source.tabId, removed.id)).rejects.toThrow(/não existe mais/);
  expect(await loadShelfState()).toEqual(before);

  const target = await createCollectionTab({ name: 'Destino novo', icon: 'folder' });
  await deleteCollectionTab(source.tabId, target.id);
  const { tabs, items } = await loadShelfState();
  expect(tabs.some(tab => tab.id === source.tabId)).toBe(false);
  expect(items.filter(item => item.tabId === target.id)).toHaveLength(2);
  expect(tabs.map(tab => tab.order)).toEqual(tabs.map((_, index) => index));
});

it('descarta toda a transação com URL inválida e não cria abas vazias', async () => {
  const before = await loadShelfState();
  await expect(savePrivateCopy('Teste', [])).rejects.toThrow(/Selecione/);
  await expect(savePrivateCopy('Teste', [first, { ...second, url: 'javascript:void(0)' }]))
    .rejects.toThrow(/inválido/);
  expect(await loadShelfState()).toEqual(before);
});

it('serializa duas atualizações simultâneas e só avisa quando há novidades', async () => {
  const { tabId } = await savePrivateCopy('Concorrente', [first]);
  const notify = vi.spyOn(BroadcastChannel.prototype, 'postMessage');
  try {
    const results = await Promise.all([savePrivateCopy('', [second], tabId), savePrivateCopy('', [second], tabId)]);
    expect(results.map(row => row.added).sort()).toEqual([0, 1]);
    expect(notify).toHaveBeenCalledTimes(1);
    expect((await loadShelfState()).items.filter(item => item.tabId === tabId)).toHaveLength(2);
  } finally {
    notify.mockRestore();
  }
});

it('localiza todas as cópias pelo endereço completo e acompanha remoção, mudança de aba e título', async () => {
  const a = await createCollectionTab({name:'A',icon:'folder'});
  const b = await createCollectionTab({name:'B',icon:'folder'});
  const one = await createSavedLink({...first,tabId:a.id,notes:'pessoal'});
  const two = {...one,id:'outro',title:'Título do leitor',url:'https://EXAMPLE.ORG:443/1',tabId:b.id};
  const index = indexCopies([a,b],[one,two,{...one,id:'variante',url:first.url+'?pagina=2'},
    {...one,id:'outra',url:second.url},{...one,id:'inválido',url:'javascript:alert(1)'}]);
  expect(index.get(first.url)).toEqual([
    {id:one.id,tabId:a.id,tabName:'A',title:first.title},
    {id:'outro',tabId:b.id,tabName:'B',title:two.title},
  ]);
  expect(index.size).toBe(3);
  expect(indexCopies([b],[one,two]).get(first.url)).toHaveLength(1);
  expect(indexCopies([b],[{...one,tabId:b.id}]).get(first.url)?.[0].tabName).toBe('B');
  expect(indexCopies([a,b],[]).has(first.url)).toBe(false);
});

it('reconhece a obra no mesmo site e preserva URLs genéricas e obras distintas', () => {
  const key = workKey('https://leitor.org/manga/kingdom');
  for (const path of ['ler/kingdom/cap-12', 'obra/kingdom/capítulo-200', 'manga/kingdom/42.5',
    'manga/kingdom/chapter/201', 'ler/kingdom-capitulo-9', 'manga/kingdom?cap=12']) {
    expect(workKey('https://www.leitor.org/' + path)).toEqual(key);
  }
  expect(workKey('https://leitor.org/obra/kingdom-2')).not.toBe(key);
  expect(workKey('https://outro.org/obra/kingdom')).not.toBe(key);
  expect(workKey('https://leitor.org/manga/cap-12')).not.toBe(workKey('https://leitor.org/manga/cap-13'));
  expect(workKey('https://leitor.org/ler/view.php?id=1')).not.toBe(workKey('https://leitor.org/ler/view.php?id=2'));
});

it('mantém a origem após editar o cartão e restaurar por JSON e pela réplica do Drive', async () => {
  const entry = { title:'Kingdom', url:'https://leitor.org/manga/kingdom/cap-100' };
  const later = { title:'Outro nome', url:'https://leitor.org/ler/kingdom/chapter-204' };
  const result = await savePrivateCopy('Minhas leituras', [entry,later]);
  expect(result).toMatchObject({added:1,skipped:1});
  const {tabId} = result;
  const item = (await loadShelfState()).items.find(card => card.tabId === tabId)!;
  await updateSavedLink(item.id,{title:'Meu nome',url:'https://outra.org/vol-12',progressLabel:'Cap. 255'});
  const {jsonString} = await exportShelfBackupJson();
  await importShelfBackupJson(jsonString,'replace');
  const doc = localReplica(emptyReplica(),await loadShelfState(),crypto.randomUUID());
  const {tabs,items} = materialize(validateReplica(JSON.parse(JSON.stringify(doc))));
  expect(indexCopies(tabs,items).get(workKey(later.url)!)).toEqual([
    {id:item.id,title:'Meu nome',tabId,tabName:'Minhas leituras'},
  ]);
  expect(await savePrivateCopy('',[later],tabId)).toMatchObject({added:0,skipped:1});
  expect(items.find(card => card.id === item.id)).toMatchObject({originalUrl:entry.url,progressLabel:'Cap. 255'});
});
