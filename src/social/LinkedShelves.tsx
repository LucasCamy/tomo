import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CircleAlert, Radio, UsersRound, Sparkles } from 'lucide-react';
import { loadPins, type Pinned } from './pins';
import { indexCopies, type LocalCopy } from '../lib/shelfCopy';
import { subscribeShelfUpdates } from '../lib/db';
import type { CollectionTab, SavedLinkItem } from '../types/shelf';
import { snapshot, subscribe } from './login';
import { loadShelves } from './sharing';
import {
  channelName, changePreferences, newWorks, preferences, syncPublication, type Account, type Preferences,
} from './linked';
import '../styles/linked.css';

type Result = { session: Account; prefs: Preferences; pinned: Pinned[]; issues: Record<string,string> };

export function useLinkedShelves(tabs: CollectionTab[], items: SavedLinkItem[], open: (id: string) => void,
  goToCopy: (copy: LocalCopy) => void, viewProfile: (handle:string) => void) {
  const session = useSyncExternalStore(subscribe, snapshot);
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const [opening, setOpening] = useState('');
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    if (!session.account) return;
    const valid = () => request === sequence.current && session === snapshot();
    let prefs: Preferences | undefined;
    try {
      prefs = await preferences(session);
      const issues: Record<string,string> = {};
      if (!navigator.onLine) throw new Error('Conecte-se para consultar as estantes vinculadas.');
      const pinned = await loadPins(session, prefs);
      if (!valid()) return;
      const rows = Object.keys(prefs.bindings).length ? await loadShelves() : [];
      for (const row of rows) {
        if (row.mine && prefs.bindings[row.id]) {
          if (!valid()) return;
          try {
            await syncPublication(session,row);
          } catch (e) {
            issues[row.id] = (e as Error).message;
          }
        }
      }
      if (!valid()) return;
      // Só limpar vínculos ausentes após consulta autorizada e bem-sucedida.
      const removed = Object.keys(prefs.bindings).filter(id => !rows.some(row => row.mine && row.id === id));
      if (removed.length) await changePreferences(session, current => {
        for (const id of removed) delete current.bindings[id];
      });
      if (valid()) {
        setResult({session, prefs, pinned, issues});
        setError('');
      }
    } catch (e) {
      if (!valid()) return;
      setResult(prefs ? {session, prefs, pinned: [], issues: {}} : undefined);
      setError((e as Error).message);
    } finally {
      if (valid()) setOpening('');
    }
  }, [session]);

  useEffect(() => {
    setResult(undefined);
    setError('');
    setOpening('');
    if (!session.account) return;
    let debounce: number;
    const check = () => { if (!document.hidden || !navigator.onLine) void refresh(); };
    const changed = () => {
      clearTimeout(debounce);
      debounce = window.setTimeout(check, 650);
    };
    const stop = subscribeShelfUpdates(changed);
    const channel = new BroadcastChannel(channelName);
    channel.onmessage = event => { if (event.data === 'refresh') check(); };
    const timer = window.setInterval(check, 30000);
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    document.addEventListener('visibilitychange', check);
    check();
    return () => {
      sequence.current++;
      clearTimeout(debounce);
      clearInterval(timer);
      channel.close();
      stop();
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [refresh,session]);

  const current = result?.session === session ? result : undefined;
  function visit(id: string) {
    open(id);
    setOpening(id);
    if (id) void refresh();
  }
  const copies = useMemo(() => session.account ? indexCopies(tabs,items) : new Map<string,LocalCopy[]>(),
    [tabs,items,session.account]);
  return { session, tabs, items, copies, goToCopy, viewProfile, open:visit, opening, refresh, error, ...current };
}

export const LinkedContext = createContext<ReturnType<typeof useLinkedShelves> | null>(null);

export function PublicationNotice({tabId}: {tabId?: string}) {
  const linked = useContext(LinkedContext);
  const bindings = Object.entries(linked?.prefs?.bindings ?? {}).filter(([,binding]) => binding.tabId === tabId);
  if (!bindings.length) return null;
  const paused = bindings.every(([id]) => linked?.issues?.[id] || linked?.error);
  return paused
    ? <p className="share-warning linked-notice"><CircleAlert size={15}/> Publicação pausada. Confira Social → Estantes.</p>
    : <p className="linked-author linked-notice"><Radio size={15}/> Esta aba publica títulos e links automaticamente no Social.</p>;
}

export function LinkedTabs({active, mobile}: {active?: string; mobile?: boolean}) {
  const linked = useContext(LinkedContext);
  const selectedTab = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    selectedTab.current?.scrollIntoView({block:'nearest',inline:'center'});
  }, [active,linked?.pinned?.length]);
  if (!linked) return null;
  const list = linked.pinned ?? [];
  if (!list.length && !linked.error) return null;
  return <>
    {!mobile && <div className="sidebar-section-label linked-label">Compartilhadas comigo</div>}
    {linked.error && <button className="btn btn-secondary btn-sm" title={linked.error} onClick={() => void linked.refresh()}>
      <CircleAlert size={15}/>Reconectar estantes</button>}
    {list.map(({row,ids,seen}) => {
      const count = newWorks(ids,seen).size;
      const selected = active === row.id;
      const title = row.title + (row.owner ? ' · @' + row.owner.handle : '');
      const content = <button type="button" ref={selected ? selectedTab : undefined} key={row.id} title={title}
        className={mobile ? 'nav-tab linked-tab' + (selected ? ' is-active' : '') : 'sidebar-tab-trigger linked-tab'}
        aria-current={selected ? 'page' : undefined} onClick={() => linked.open(row.id)}>
        <span className="nav-tab-main"><UsersRound size={17} className="nav-tab-icon"/><span>{row.title}</span></span>
        {count ? <span className="linked-new"><Sparkles size={13}/>{count} {count === 1 ? 'nova' : 'novas'}</span>
          : <span className="tab-count">{row.count}</span>}
      </button>;
      return mobile ? content : <div key={row.id} className={'sidebar-tab-capsule' + (selected ? ' is-active' : '')}>{content}</div>;
    })}
  </>;
}
