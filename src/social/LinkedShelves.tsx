import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BookOpen, CircleAlert, Pin, PinOff, Radio, UsersRound, Sparkles } from 'lucide-react';
import { indexCopies, type LocalCopy } from '../lib/shelfCopy';
import { subscribeShelfUpdates } from '../lib/db';
import type { CollectionTab, SavedLinkItem } from '../types/shelf';
import { snapshot, subscribe } from './login';
import { loadShelves, type Shelf } from './sharing';
import {
  channelName, changePreferences, newWorks, preferences, received, syncPublication,
  workIds, type Account, type Preferences,
} from './linked';
import '../styles/linked.css';

export type Pinned = { row: Shelf; ids: string[]; seen: string[] };
type Result = { session: Account; prefs: Preferences; pinned: Pinned[]; issues: Record<string,string> };

export function useLinkedShelves(tabs: CollectionTab[], items: SavedLinkItem[], open: (id: string) => void,
  goToCopy: (copy: LocalCopy) => void) {
  const session = useSyncExternalStore(subscribe, snapshot);
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const [opening, setOpening] = useState('');
  const hashes = useRef(new Map<string,{revision:number; ids:string[]}>());
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    if (!session.account) return;
    const valid = () => request === sequence.current && session === snapshot();
    let prefs: Preferences | undefined;
    try {
      prefs = await preferences(session);
      const pinned: Pinned[] = [];
      const issues: Record<string,string> = {};
      const hasLinks = Object.keys(prefs.pins).length || Object.keys(prefs.bindings).length;
      if (hasLinks && !navigator.onLine) throw new Error('Conecte-se para consultar as estantes vinculadas.');
      const rows = hasLinks ? await loadShelves() : [];
      if (!valid()) return;
      for (const row of rows) {
        const seen = prefs.pins[row.id];
        if (seen && received(row)) {
          const cached = hashes.current.get(row.id);
          const ids = cached?.revision === row.revision ? cached.ids : await workIds(row);
          if (!valid()) return;
          hashes.current.set(row.id, {revision:row.revision,ids});
          pinned.push({row,seen,ids});
        }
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
      const stale = Object.keys(prefs.pins).filter(id => !pinned.some(pin => pin.row.id === id));
      const removed = Object.keys(prefs.bindings).filter(id => !rows.some(row => row.mine && row.id === id));
      if (stale.length || removed.length) await changePreferences(session, current => {
        for (const id of stale) delete current.pins[id];
        for (const id of removed) delete current.bindings[id];
      });
      if (valid()) {
        for (const id of hashes.current.keys()) if (!prefs.pins[id] || stale.includes(id)) hashes.current.delete(id);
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
    hashes.current.clear();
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
    void refresh();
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
  return { session, tabs, items, copies, goToCopy, open:visit, opening, refresh, error, ...current };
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

export function PinControls({row, inside = false}: {row: Shelf; inside?: boolean}) {
  const linked = useContext(LinkedContext);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!linked?.prefs || !received(row)) return null;
  const pinned = Boolean(linked.prefs.pins[row.id]);
  async function toggle() {
    if (!linked) return;
    setBusy(true);
    setError('');
    try {
      const ids = pinned ? [] : await workIds(row);
      await changePreferences(linked.session, prefs => {
        if (pinned) delete prefs.pins[row.id];
        else prefs.pins[row.id] = ids;
      });
      if (inside) linked.open('');
      else if (!pinned) linked.open(row.id);
    } catch {
      setError('Não foi possível atualizar as abas fixadas.');
    } finally {
      setBusy(false);
    }
  }
  const pin = linked.pinned?.find(entry => entry.row.id === row.id);
  const count = pin ? newWorks(pin.ids,pin.seen).size : 0;
  return <div className="share-actions">
    {!inside && !!count && <span className="linked-new"><Sparkles size={15}/>{count} {count === 1 ? 'obra nova' : 'obras novas'}</span>}
    {pinned && !inside && <button className="btn btn-primary" onClick={() => linked.open(row.id)}>
      <BookOpen size={16}/>Abrir estante</button>}
    <button className={pinned ? 'btn btn-secondary' : 'btn btn-primary'} disabled={busy} onClick={() => void toggle()}>
      {pinned ? <><PinOff size={16}/>Desafixar</> : <><Pin size={16}/>Fixar na minha estante</>}
    </button>
    {error && <p role="alert" className="field-error"><CircleAlert size={15}/>{error}</p>}
  </div>;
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
