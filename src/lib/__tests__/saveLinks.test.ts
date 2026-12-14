import { afterEach, expect, test, vi } from 'vitest';
import { createManySavedLinks, createSavedLink } from '../db';

afterEach(() => vi.unstubAllGlobals());

test('salvamento individual e lote aplicam a mesma normalização sem gravar URLs inválidas', async () => {
  const put = vi.fn();
  const transaction = vi.fn(() => {
    const tx = { objectStore: () => ({put}), oncomplete: () => {} };
    queueMicrotask(() => tx.oncomplete());
    return tx;
  });
  vi.stubGlobal('indexedDB', {
    open() {
      const request = { result: {transaction}, onsuccess: () => {} };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  });
  vi.stubGlobal('BroadcastChannel', undefined);

  const link = { tabId: 'leituras', title: '  ', url: 'https://example.org/1', notes: ' nota ', progressLabel: ' 12 ' };
  const invalid = { ...link, url: 'javascript:void(0)' };
  await expect(createSavedLink(invalid)).rejects.toThrow('http');
  expect(await createManySavedLinks([invalid])).toBe(0);
  expect(transaction).not.toHaveBeenCalled();

  const single = await createSavedLink(link);
  expect(await createManySavedLinks([link, invalid, link])).toBe(2);
  expect(transaction).toHaveBeenCalledTimes(2);
  expect(put).toHaveBeenCalledTimes(3);
  expect(single).toMatchObject({title: 'example.org', notes: 'nota', progressLabel: '12', status: 'reading'});
  const batchItem = put.mock.calls[1][0];
  expect(single.readingHistory).toEqual([{at: single.createdAt, progress: '12'}]);
  expect(batchItem).toEqual({...single, id: batchItem.id, createdAt: batchItem.createdAt, updatedAt: batchItem.createdAt,
    readingHistory: [{at: batchItem.createdAt, progress: '12'}]});
  expect(batchItem.id).not.toBe(single.id);
  expect(put.mock.calls[2][0].createdAt).toBe(batchItem.createdAt);
});
