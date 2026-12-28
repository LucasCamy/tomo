import { Feed, type FeedProps } from './Feed';
import { AutoPublish } from './AutoPublish';
import { SharedWork } from './SharedWork';
import { PinControls } from './LinkedShelves';
import { Bell, Bookmark, Inbox, Library } from 'lucide-react';
import { Collaboration } from './Collaboration';
import { InteractionBar, InteractionList } from './Interactions';
import { type Ref, useCallback, useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, Clock, ExternalLink, Eye, RefreshCw, ShieldOff, Star } from 'lucide-react';
import { loadShelves, respond, type Action, type Shelf } from './sharing';
import { OwnerTools } from './OwnerTools';
import { ShelfCopy } from './ShelfCopy';
import { Audience } from './Publication';
import { VisibilityControls } from './VisibilityControls';
import { Discussion } from './Discussion';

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
    <div className="share-actions">
      <h3 className="shortcuts-section-title">{group === 'mine' ? 'Minhas publicações' : 'Compartilhadas comigo'}</h3>
      <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => { setNotice(''); void refresh(); }}>
        <RefreshCw size={14}/> Atualizar
      </button>
    </div>
    {error && <p className="field-error" role="alert"><CircleAlert size={16}/> {error}</p>}
    {notice && <p className="share-success" role="status"><CircleCheck size={16}/> {notice}</p>}
    {rows && <p className="field-hint">
      {group === 'mine' ? 'Para publicar, abra uma aba local, escolha Preparar compartilhamento e revise os links.'
        : 'Aceite um convite para ler. Fixar acompanha as mudanças do autor. Salvar uma cópia cria cartões independentes.'}
    </p>}
    {visible?.length === 0 && <p className="field-hint">{group === 'mine' ? 'Você ainda não publicou estantes.' : 'Você ainda não recebeu convites.'}</p>}
    {focusShelf && rows && !rows.some(row => row.id === focusShelf) &&
      <p role="status" className="share-warning"><CircleAlert size={16}/> Esta estante não está mais disponível.</p>}
    <InteractionList rows={rows}>
      {visible?.map(row => <ShelfCard key={row.id} row={row} reload={() => void refresh()}
        onNotice={setNotice}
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
  cardRef?: Ref<HTMLElement>;
  expandLinks?: boolean;
  initialItem?: number | null;
};

export function ShelfCard({row, preview, reload, onNotice, cardRef, initialItem, expandLinks}: ShelfCardProps) {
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
    <strong>{row.title} · v{row.revision}</strong>
    <Audience visibility={row.visibility}/>
    {row.featured && <span className="social-success"><Star size={16}/> Em destaque</span>}
    {!row.mine && row.owner && <span className="field-hint">De {row.owner.name} (@{row.owner.handle})</span>}
    <span className={row.pending ? 'share-warning' : 'share-success'}>
      {row.pending ? <Clock size={14}/> : <Eye size={14}/>} {' '}
      {row.mine && !preview ? 'Minha publicação · '+row.id.slice(0,6) : row.pending ? 'Convite recebido' : row.visibility === 'specific' ? 'Estante recebida' : 'Somente leitura'}
      {' · '}{row.count} {row.count === 1 ? 'link' : 'links'}
    </span>
    {row.visibility === 'public' && <InteractionBar id={row.id} title={row.title}/>}
    {!row.pending && row.items.length > 0 && <details open={expandLinks || undefined}>
      <summary>Ver links</summary>
      <ul>{row.items.map(({title,url},index) => <li key={index}>
        {preview || row.mine ? <>
          <a href={url} target="_blank" rel="noopener noreferrer">{title} <ExternalLink size={13}/></a>
          <div className="field-hint">{url}</div>
        </> : <SharedWork key={row.revision} row={row} index={index} reload={reload} inline/>}
      </li>)}</ul>
    </details>}
    {!preview && <>
      {!row.pending && <PinControls row={row}/>}
      {row.mine && <AutoPublish row={row} reload={reload}/>}
      {!row.pending && <div className="shelf-controls">
        {row.visibility === 'specific' && <Collaboration row={row} reload={reload}/>}
        {(!row.visibility || row.visibility === 'specific') &&
          <Discussion key={'discussion-' + row.revision} row={row} initialItem={initialItem}/>}
        {row.mine && <VisibilityControls key={'visibility-' + row.revision} row={row} reload={reload} onNotice={onNotice}/>}
        {row.mine ? <OwnerTools key={row.revision} row={row} reload={reload}/>
          : row.items.length > 0 && <ShelfCopy key={row.revision} row={row} reload={reload}/>}
      </div>}
      {row.mine && confirm && <>
        <p className="field-hint">A publicação, o histórico e as conversas serão excluídos para todos. As cópias locais serão mantidas.</p>
        <div className="share-actions">
          <button className="btn btn-secondary" onClick={() => setConfirm(undefined)}>Cancelar</button>
          <button className="btn btn-danger" disabled={busy} onClick={() => void act('revoke')}><ShieldOff size={14}/>Excluir para todos</button>
        </div>
      </>}
      {row.mine && !confirm && <button className="btn btn-secondary" disabled={busy} onClick={() => setConfirm(row.revision)}>
        <ShieldOff size={14}/> Excluir publicação
      </button>}
      {!row.mine && row.pending && <div className="share-actions">
        <button disabled={busy} className="btn btn-secondary" onClick={() => void act('decline')}>Recusar</button>
        <button disabled={busy} className="btn btn-primary" onClick={() => void act('accept')}>Aceitar convite</button>
      </div>}
      {error && <p className="field-error" role="alert"><CircleAlert size={16}/> {error}</p>}
    </>}
  </article>;
}
