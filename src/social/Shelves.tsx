import { Feed, type FeedProps } from './Feed';
import { Bell, Bookmark, Inbox, Library, CircleAlert, CircleCheck, RefreshCw, ShieldOff } from 'lucide-react';
import { InteractionList } from './Interactions';
import { type Ref, useCallback, useEffect, useRef, useState } from 'react';
import { loadShelves, respond, type Action, type Shelf } from './sharing';
import { ShelfHeader } from './ShelfHeader';

const groups = [
  ['mine','Minhas publicações',Library], ['received','Compartilhadas comigo',Inbox],
  ['following','Seguindo',Bell], ['favorites','Favoritas',Bookmark],
] as const;
export type ShelfGroup = typeof groups[number][0];

export function Shelves({ focusShelf, focusItem, group, choose, ...feed }: FeedProps & {
  focusShelf?: string; focusItem?: number | null; group: ShelfGroup; choose: (group: ShelfGroup) => void;
}) {
  const focused = useRef<HTMLElement>(null);
  const [located, setLocated] = useState(false);
  const [rows,setRows] = useState<Shelf[]>();

  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const sequence = useRef(0);
  const refresh = useCallback(async (quiet = false) => {
    const current = ++sequence.current;
    if (!quiet) setBusy(true);
    try {
      const list = await loadShelves();
      if (current === sequence.current) { setRows(list); setError(''); }
    } catch (e) {
      if (current !== sequence.current) return;
      setRows(undefined);
      setError(e instanceof Error ? e.message : 'Não foi possível consultar as coleções.');
    } finally {
      if (current === sequence.current) setBusy(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => { sequence.current++; };
  },[refresh]);
  useEffect(() => {
    if (group === 'following' || group === 'favorites') return;
    const reload = () => { if (!busy && !document.hidden && navigator.onLine) void refresh(true); };
    const offline = () => { sequence.current++; setBusy(false); setRows(undefined); setError('Conecte-se à internet para consultar as coleções.'); };
    const timer = window.setInterval(reload,15000);
    document.addEventListener('visibilitychange',reload);
    window.addEventListener('offline',offline);
    window.addEventListener('online',reload);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange',reload);
      window.removeEventListener('offline',offline);
      window.removeEventListener('online',reload);
    };
  },[busy,refresh,group]);
  useEffect(() => {
    if (!focusShelf || !rows || located) return;
    const target = rows.find(row => row.id === focusShelf);
    if (target && group !== (target.mine ? 'mine' : 'received')) {
      choose(target.mine ? 'mine' : 'received');
      return;
    }
    setLocated(true);
    focused.current?.focus({ preventScroll: true });
    focused.current?.scrollIntoView({ block: 'start' });
  }, [focusShelf, rows, located, group, choose]);
  const visible = rows?.filter(row => row.mine === (group === 'mine'));
  const pending = rows?.filter(row => row.pending && !row.mine).length;
  if (group === 'following' || group === 'favorites') return <>
    {navigation()}
    <Feed key={group} {...feed} fixed={group}/>
  </>;

  function navigation() {
    return <nav className="social-tabs linked-groups" aria-label="Categorias de estantes">
      {groups.map(([id,label,Icon]) => <button type="button" className="btn" key={id}
        aria-pressed={group === id} onClick={() => {
          setNotice('');
          if ((group === 'following' || group === 'favorites') && (id === 'mine' || id === 'received')) {
            setRows(undefined);
            void refresh();
          }
          choose(id);
        }}>
        <Icon size={16}/>{label}
        {id === 'received' && !!pending && <span className="social-count">{pending}</span>}
      </button>)}
    </nav>;
  }
  return <section className="sync-section" aria-label="Estantes compartilhadas">
    {navigation()}
    <div className="share-actions publication-intro">
      <p className="field-hint">{group === 'mine'
        ? 'Para publicar, abra uma aba pessoal e escolha Preparar compartilhamento.'
        : 'Fixe para acompanhar o autor na extensão e na Web. Salve uma cópia para registrar sua leitura.'}</p>
      <button className="btn btn-ghost btn-icon" aria-label="Atualizar estantes" title="Atualizar estantes"
        disabled={busy} onClick={() => { setNotice(''); void refresh(); }}>
        <RefreshCw size={16}/>
      </button>
    </div>
    {error && <p className="field-error" role="alert"><CircleAlert size={16}/> {error}</p>}
    {notice && <p className="share-success" role="status"><CircleCheck size={16}/> {notice}</p>}
    {visible?.length === 0 && <p className="field-hint">{group === 'mine' ? 'Você ainda não publicou estantes.' : 'Você ainda não recebeu convites.'}</p>}
    {focusShelf && rows && !rows.some(row => row.id === focusShelf) &&
      <p role="status" className="share-warning"><CircleAlert size={16}/> Esta estante não está mais disponível.</p>}
    <InteractionList rows={rows}>
      {visible?.map(row => <ShelfCard key={row.id} row={row} reload={() => void refresh()}
        onNotice={setNotice} openProfile={feed.openProfile}
        cardRef={focusShelf === row.id ? focused : undefined}
        initialItem={!located && focusShelf === row.id ? focusItem : undefined} />)}
    </InteractionList>
  </section>;
}

type ShelfCardProps = {
  row: Shelf;
  preview?: boolean;
  reload: () => void;
  onNotice?: (message: string) => void;
  openProfile?: (handle:string) => void;
  cardRef?: Ref<HTMLElement>;
  expandLinks?: boolean;
  initialItem?: number | null;
};

export function ShelfCard({row, preview, reload, onNotice, openProfile, cardRef, initialItem, expandLinks}: ShelfCardProps) {
  const [confirmRevision, setConfirm] = useState<number>();
  const confirm = confirmRevision === row.revision;
  const [busy, setBusy] = useState(false);
  const [error,setError] = useState('');

  async function act(action: Action) {
    if (busy) return;
    setBusy(true);
    setConfirm(undefined);
    setError('');
    onNotice?.('');
    try {
      if (!await respond(row.id, action)) throw new Error('A coleção mudou ou não está mais disponível. Atualize a lista.');
      onNotice?.({revoke:'Acesso revogado. A cópia foi excluída.',accept:'Convite aceito.',decline:'Convite recusado.'}[action]);
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível concluir a operação.');
    } finally {
      setBusy(false);
    }
  }

  return <article className="private-shelf" ref={cardRef} tabIndex={-1}>
    <ShelfHeader row={row} preview={preview} reload={reload} initialItem={initialItem} expandLinks={expandLinks}
      onNotice={onNotice} openProfile={openProfile} onDelete={() => setConfirm(row.revision)}/>
    {!preview && <>
      {row.mine && confirm && <>
        <p className="field-hint">A publicação, o histórico e as conversas serão excluídos para todos. As cópias locais serão mantidas.</p>
        <div className="share-actions">
          <button className="btn btn-secondary" onClick={() => setConfirm(undefined)}>Cancelar</button>
          <button className="btn btn-danger" disabled={busy} onClick={() => void act('revoke')}><ShieldOff size={14}/>Excluir para todos</button>
        </div>
      </>}
      {!row.mine && row.pending && <div className="share-actions">
        <button disabled={busy} className="btn btn-secondary" onClick={() => void act('decline')}>Recusar</button>
        <button disabled={busy} className="btn btn-primary" onClick={() => void act('accept')}>Aceitar convite</button>
      </div>}
      {error && <p className="field-error" role="alert"><CircleAlert size={16}/> {error}</p>}
    </>}
  </article>;
}
