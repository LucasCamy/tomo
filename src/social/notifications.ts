import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { snapshot, socialRequest, subscribe } from './login';
import { uuid, validHandle } from './socialApi';

export const labels = {
  friend: 'enviou um pedido de amizade',
  invite: 'convidou você para uma estante',
  update: 'atualizou uma estante',
  comment: 'comentou em uma estante',
  reply: 'respondeu ao seu comentário',
  reaction: 'reagiu ao seu comentário',
};
export type NotificationItem = {
  id: string;
  kind: keyof typeof labels;
  handle: string | null;
  shelf: string | null;
  public?: boolean;
  item: number | null;
  read: boolean;
  createdAt: string;
};

const empty: NotificationItem[] = [];

function isNotification(value: unknown): value is NotificationItem {
  if (!value || typeof value !== 'object') return false;
  const n = value as Partial<NotificationItem>;
  return typeof n.id === 'string' && uuid.test(n.id) &&
    typeof n.kind === 'string' && Object.hasOwn(labels, n.kind) &&
    (n.handle === null || (typeof n.handle === 'string' && validHandle.test(n.handle))) &&
    (n.kind === 'friend' ? n.shelf === null : typeof n.shelf === 'string' && uuid.test(n.shelf)) &&
    (n.public === undefined || n.public === false || (n.public === true && n.kind === 'update' && !!n.handle)) &&
    (n.item === null || (['comment', 'reply', 'reaction'].includes(n.kind) &&
      typeof n.item === 'number' && Number.isSafeInteger(n.item) && n.item >= 0)) &&
    typeof n.read === 'boolean' && typeof n.createdAt === 'string' && Number.isFinite(Date.parse(n.createdAt));
}

export function readNotifications(value: unknown): NotificationItem[] {
  const data = value as { items?: unknown; unread?: unknown } | null;
  const entries = data?.items;
  if (!Array.isArray(entries) || entries.length > 100 || !entries.every(isNotification) ||
      new Set(entries.map(n => n.id)).size !== entries.length ||
      data?.unread !== entries.filter(n => !n.read).length) {
    throw new Error('Não foi possível ler as notificações.');
  }
  return entries;
}

export type Inbox = ReturnType<typeof useInbox>;

export function useInbox(extension: boolean) {
  const session = useSyncExternalStore(subscribe, snapshot);
  const [items, setItems] = useState(empty);
  const [error, setError] = useState('');
  const [desktop, setDesktop] = useState(false);
  const [saving, setSaving] = useState(false);
  const sequence = useRef(0);
  const port = useRef<chrome.runtime.Port | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const load = useCallback(async () => {
    if (!session.email || snapshot() !== session) return;
    const request = ++sequence.current;
    try {
      const rows = readNotifications(await socialRequest('social_notifications', {}));
      if (request !== sequence.current || session !== snapshot()) return;
      setItems(rows);
      setError('');
    } catch {
      if (request === sequence.current) setError('Notificações indisponíveis. Confira a conexão e atualize.');
    }
  }, [session]);

  useEffect(() => {
    setItems(empty);
    setDesktop(false);
    setError('');
    setSaving(false);
    seen.current = null;
    if (!session.email) return;
    const check = () => {
      if (navigator.onLine && (extension || !document.hidden)) void load();
    };
    check();
    const timer = window.setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    return () => {
      sequence.current++;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
      port.current?.disconnect();
      port.current = null;
    };
  }, [session, load, extension]);

  const unread = items.filter(n => !n.read).length;
  useEffect(() => {
    if (!extension || !session.email || items === empty) return;
    const previous = seen.current;
    const notify = desktop && previous && items.some(n => !n.read && !previous.has(n.id));
    seen.current = new Set(items.map(n => n.id));
    try {
      if (!port.current) {
        const channel = chrome.runtime.connect({ name: 'tomo-notifications' });
        port.current = channel;
        channel.onDisconnect.addListener(() => {
          if (port.current === channel) port.current = null;
        });
      }
      port.current.postMessage({ unread, notify: !!notify });
    } catch {
      port.current = null;
    }
  }, [items, unread, desktop, extension, session]);

  async function mark(id: string | null) {
    if (saving || !session.email || session !== snapshot()) return false;
    setSaving(true);
    sequence.current++;
    try {
      if (await socialRequest('social_mark_read', {notification: id}) !== true) throw new Error();
      if (session !== snapshot()) return false;
      sequence.current++;
      setItems(rows => rows.map(n => id === null || n.id === id ? {...n, read:true} : n));
      setError('');
      return true;
    } catch {
      if (session === snapshot()) setError('Não foi possível marcar como lida. Atualize e tente de novo.');
      return false;
    } finally {
      if (session === snapshot()) setSaving(false);
    }
  }

  async function toggleDesktop() {
    if (desktop) return setDesktop(false);
    try {
      const granted = await chrome.permissions.request({permissions: ['notifications']});
      if (granted && session === snapshot()) {
        setDesktop(true);
        setError('');
        return;
      }
    } catch { /* O navegador pode não oferecer alertas do sistema. */ }
    if (session === snapshot()) setError('Os avisos do Chrome não foram autorizados.');
  }
  return { items, unread, error, load, mark, saving, desktop, toggleDesktop, extension };
}
