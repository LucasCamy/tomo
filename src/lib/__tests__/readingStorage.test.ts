import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import {
  exportShelfBackupJson, importShelfBackupJson, loadShelfState, syncLocal, updateSavedLink,
} from '../db';
import { materialize } from '../../sync/replica';

it('preserva 33 cartões legados no IndexedDB, no JSON e na réplica após editar uma leitura', async () => {
  const { tabs } = await loadShelfState();
  const then = '2026-01-01T00:00:00.000Z';
  const items = Array.from({ length: 33 }, (_, i) => ({
    id: 'item-' + i, tabId: tabs[i % tabs.length].id, title: 'Livro ' + i,
    url: 'https://example.org/' + i, domain: 'example.org', coverImage: 'https://example.org/cover/' + i,
    progressLabel: '1', status: 'reading', pinned: false, createdAt: then, updatedAt: then,
  }));
  const archive = JSON.stringify({ app: 'tomo-extension', schemaVersion: 1, tabs, items, exportedAt: then });
  await importShelfBackupJson(archive, 'replace');
  const before = await syncLocal('local-test', []);
  const id = items[0].id;
  await updateSavedLink(id, { rating: 4, tags: ['Ensaio'], progressLabel: '2' });
  await updateSavedLink(id, { progressLabel: '2', status: 'paused' });
  const current = await syncLocal('local-test', [before.doc]);
  const result = materialize(current.doc);
  expect(result.items).toHaveLength(33);
  expect(result.items).toEqual(expect.arrayContaining(items.slice(1)));
  const edited = result.items.find(item => item.id === id);
  expect(edited).toMatchObject({ rating: 4, tags: ['Ensaio'], status: 'paused',
    readingHistory: [{ at: expect.any(String), progress: '2' }] });
  const { jsonString } = await exportShelfBackupJson();
  await updateSavedLink(id, { rating: 0, tags: [] });
  const cleared = (await loadShelfState()).items.find(item => item.id === id);
  expect(cleared?.rating).toBeUndefined();
  expect(cleared?.tags).toBeUndefined();
  await importShelfBackupJson(jsonString, 'replace');
  const restored = await loadShelfState();
  expect(restored.items).toHaveLength(33);
  expect(restored.items.find(item => item.id === id)).toEqual(edited);

  // A edição da aba e o salvamento pelo popup podem ocorrer ao mesmo tempo.
  await Promise.all([
    updateSavedLink(id, { progressLabel: '3' }),
    updateSavedLink(id, { rating: 5 }),
  ]);
  const final = (await loadShelfState()).items.find(item => item.id === id);
  expect(final?.rating).toBe(5);
  expect(final?.readingHistory?.map(event => event.progress)).toEqual(['3', '2']);
});
