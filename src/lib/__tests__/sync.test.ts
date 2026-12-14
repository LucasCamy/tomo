import { describe, expect, it } from 'vitest';
import { emptyReplica, localReplica, materialize, mergeReplicas, validateReplica, type Shelf } from '../../sync/replica';

const a = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const b = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const time = '2026-12-01T00:00:00.000Z';
function shelf(id: string, title = 'Livro'): Shelf {
  return {
    tabs: [{ id: 'books', name: 'Livros', icon: 'book-open', order: 0, createdAt: time, updatedAt: time }],
    items: [{ id, tabId: 'books', url: 'https://example.org/', domain: 'example.org', title,
      pinned: false, status: 'reading', createdAt: time, updatedAt: time }],
  };
}
const base = localReplica(emptyReplica(), shelf('one'), a);
const without = { ...shelf('one'), items: [] };

describe('sincronização entre instalações', () => {
  it('faz união com nuvem vazia e preserva dois links de IDs distintos com a mesma URL', () => {
    expect(mergeReplicas(base, emptyReplica())).toEqual(base);
    const peer = localReplica(emptyReplica(), shelf('two'), b);
    expect(materialize(mergeReplicas(base, peer)).items).toHaveLength(2);
  });
  it('não confunde a ausência inicial com uma exclusão', () => {
    const fresh = localReplica(emptyReplica(), without, b);
    expect(materialize(mergeReplicas(fresh, base)).items).toHaveLength(1);
  });
  it('propaga uma exclusão observada sem ressuscitar após receber cópia antiga', () => {
    const deleted = localReplica(base, without, b);
    expect(materialize(mergeReplicas(base, deleted)).items).toHaveLength(0);
    expect(mergeReplicas(deleted, base)).toEqual(deleted);
  });
  it('prioriza uma edição concorrente com exclusão', () => {
    const edited = localReplica(base, shelf('one', 'Editado'), b);
    const deleted = localReplica(base, without, a);
    const next = mergeReplicas(deleted, edited);
    expect(materialize(next).items[0].title).toBe('Editado');
    expect(mergeReplicas(next, deleted)).toEqual(next);
  });
  it('preserva uma regressão intencional de capítulo sem depender do relógio', () => {
    const later = shelf('one');
    later.items[0].progressLabel = 'Cap. 9';
    const first = localReplica(base, later, b);
    later.items[0] = { ...later.items[0], progressLabel: 'Cap. 3', updatedAt: '2024-01-01' };
    const undo = localReplica(first, later, a);
    expect(materialize(mergeReplicas(undo, first)).items[0].progressLabel).toBe('Cap. 3');
  });
  it('converge sem perder versões concorrentes e sem duplicar em novas leituras', () => {
    const x = localReplica(base, shelf('one', 'Tablet'), a);
    const y = localReplica(base, shelf('one', 'PC'), b);
    const result = mergeReplicas(x, y);
    expect(validateReplica(result)).toEqual(mergeReplicas(y, x));
    expect(materialize(result).items.map(i => i.title).sort()).toEqual(['PC', 'Tablet']);
    expect(mergeReplicas(mergeReplicas(result, x), y)).toEqual(result);
  });
  it('restaura a aba necessária para uma edição offline', () => {
    const moved = localReplica(base, { items: [], tabs: [{ ...base.tabs[0].value!, id: 'other' }] }, a);
    const edited = localReplica(base, shelf('one', 'Novo'), b);
    const result = validateReplica(mergeReplicas(moved, edited));
    expect(materialize(result).tabs).toHaveLength(2);
    expect(mergeReplicas(result, moved)).toEqual(result);
  });
  it('bloqueia esquema executável, metadados estranhos e vetores inválidos', () => {
    const doc = structuredClone(base);
    doc.items[0].value!.url = 'javascript:alert(1)';
    expect(() => validateReplica(doc)).toThrow();
    expect(() => validateReplica({ ...base, format: 'v2' })).toThrow();
    expect(() => validateReplica({ ...base, items: [{ ...doc.items[0], version: {} }] })).toThrow();
  });
});

it('incorpora a capa sem duplicar a cópia anterior do mesmo cartão', () => {
  const online = shelf('one'), offline = shelf('one');
  online.items[0].coverImage = 'https://example.org/cover.jpg';
  offline.items[0].coverImage = 'data:image/webp;base64,AAAA';
  const x = localReplica(emptyReplica(), online, a);
  const y = localReplica(emptyReplica(), offline, b);
  expect(materialize(mergeReplicas(x, y)).items).toEqual(offline.items);
  expect(mergeReplicas(y, x)).toEqual(mergeReplicas(x, y));
});

it('une históricos concorrentes sem duplicar o cartão nem as leituras comuns', () => {
  const first = { at: time, progress: '1' };
  const second = { at: '2026-12-02T00:00:00.000Z', progress: '2' };
  const third = { at: '2026-12-03T00:00:00.000Z', progress: '3' };
  const mobile = shelf('one'), desktop = shelf('one');
  mobile.items[0].readingHistory = [third, first];
  desktop.items[0].readingHistory = [second, first];
  desktop.items[0].updatedAt = second.at;
  const x = localReplica(base, mobile, a);
  const y = localReplica(base, desktop, b);
  const result = validateReplica(mergeReplicas(x,y));
  expect(materialize(result).items).toEqual([{...desktop.items[0],readingHistory:[third,second,first]}]);
  expect(mergeReplicas(y,x)).toEqual(result);
  expect(mergeReplicas(result,y)).toEqual(result);
});

it('recusa réplicas com campos de leitura malformados sem alterar a cópia local', () => {
  for (const patch of [{rating:6},{rating:'4'},{tags:['X','x']},{tags:'A,B'},
    {readingHistory:[{at:'2026-02-31T00:00:00.000Z',progress:'1'}]}, {readingHistory:[null]}]) {
    const doc = structuredClone(base);
    Object.assign(doc.items[0].value!,patch);
    expect(() => validateReplica(doc)).toThrow();
  }
});
