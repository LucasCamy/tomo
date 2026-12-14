import { describe, expect, it } from 'vitest';
import { readNotifications, type NotificationItem } from './notifications';

const id = (index: number) => '01761caf-d31e-427c-836b-' + String(index).padStart(12, '0');
const notification: NotificationItem = {
  id: id(1), kind: 'comment', handle: 'leitor_1', shelf: id(200), item: 0,
  read: false, createdAt: '2026-12-13T17:39:09.863754+00:00',
};

describe('caixa de notificações do Tomo Social', () => {
  it('preserva a ordem da RPC e distingue a estante da primeira obra', () => {
    const items: NotificationItem[] = [
      notification,
      { ...notification, id: id(2), kind: 'reaction', item: 4 },
      { ...notification, id: id(3), kind: 'reply', item: null, read: true },
      { ...notification, id: id(4), kind: 'update', item: null, handle: null },
      { ...notification, id: id(5), kind: 'invite', item: null, handle: null },
      { ...notification, id: id(6), kind: 'friend', item: null, shelf: null, read: true },
    ];
    expect(readNotifications({ items, unread: 4 })).toEqual(items);
    expect(readNotifications({ items: [], unread: 0 })).toEqual([]);
  });

  it('distingue atualizações públicas de convites privados', () => {
    const update = { ...notification, kind: 'update', public: true, item: null };
    expect(readNotifications({items:[update], unread:1})).toEqual([update]);
    for (const patch of [{handle:null}, {kind:'invite'}, {public:1}]) {
      expect(() => readNotifications({items:[{...update, ...patch}], unread:1})).toThrow();
    }
  });

  it('confere o limite, a unicidade dos IDs e o total de pendências', () => {
    const items = Array.from({ length: 100 }, (_, i) => ({ ...notification, id: id(i) }));
    expect(readNotifications({ items, unread: 100 })).toHaveLength(100);
    for (const invalid of [
      null, {}, { items: null }, { items: [null], unread: 1 },
      { items, unread: 99 }, { items, unread: '100' },
      { items: [...items, { ...notification, id: id(100) }], unread: 101 },
      { items: [notification, notification], unread: 2 },
    ]) expect(() => readNotifications(invalid)).toThrow('Não foi possível ler as notificações.');
  });

  it.each([
    { id: 'inválido' }, { id: [notification.id] }, { shelf: [notification.shelf] },
    { kind: 'constructor' }, { kind: ['comment'] }, { kind: 'outro' },
    { handle: undefined }, { handle: 123 }, { handle: '@leitor' },
    { kind: 'friend', item: null }, { kind: 'invite', shelf: null, item: null },
    { kind: 'update' }, { shelf: null }, { item: -1 }, { item: 0.5 }, { item: '0' },
    { read: 'false' }, { createdAt: 'ontem' },
  ])('recusa um evento incompatível com a RPC %j', patch => {
    const items = [{ ...notification, ...patch }];
    expect(() => readNotifications({ items, unread: 1 })).toThrow('Não foi possível ler as notificações.');
  });
});
