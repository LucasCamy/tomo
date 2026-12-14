import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, Clock, ExternalLink, Eye, RefreshCw, ShieldOff } from 'lucide-react';
import { loadShelves, respond, type Action, type Shelf } from './sharing';
import { ShelfTools } from './ShelfTools';
import { Discussion } from './Discussion';

export function Shelves({ focusShelf, focusItem }: { focusShelf?: string; focusItem?: number | null }) {
  const focused = useRef<HTMLElement>(null);
  const [located, setLocated] = useState(false);
  const [rows,setRows] = useState<Shelf[]>();
  const [confirm,setConfirm] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const sequence = useRef(0);
  const refresh = useCallback(async (id?: string, action?: Action) => {
    const current = ++sequence.current;
    setBusy(true);
    if (action) { setConfirm(''); setNotice(''); }
    try {
      if (action && id) {
        const ok = await respond(id,action);
        if (current !== sequence.current) return;
        if (!ok) throw new Error('A coleção mudou ou não está mais disponível. Atualize a lista.');
        setNotice({revoke:'Acesso revogado. A cópia foi excluída.',accept:'Convite aceito.',decline:'Convite recusado.'}[action]);
      }
      const list = await loadShelves();
      if (current === sequence.current) { setRows(list); setError(''); }
    } catch (e) {
      if (current !== sequence.current) return;
      setRows(undefined);
      setError(e instanceof Error ? e.message : 'Não foi possível consultar as coleções.');
    } finally {
      if (current === sequence.current) setBusy(false);
    }
  },[]);
  useEffect(() => {
    void refresh();
    return () => { sequence.current++; };
  },[refresh]);
  useEffect(() => {
    const reload = () => { if (!busy && !document.hidden && navigator.onLine) void refresh(); };
    const offline = () => { setRows(undefined); setError('Conecte-se à internet para consultar as coleções.'); };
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
  },[busy,refresh]);
  useEffect(() => {
    if (!focusShelf || !rows || located) return;
    setLocated(true);
    focused.current?.focus({ preventScroll: true });
    focused.current?.scrollIntoView({ block: 'start' });
  }, [focusShelf, rows, located]);
  return <section className="sync-section" aria-label="Estantes privadas">
    <div className="share-actions">
      <h3 className="shortcuts-section-title">Estantes privadas</h3>
      <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => { setNotice(''); void refresh(); }}>
        <RefreshCw size={14}/> Atualizar
      </button>
    </div>
    {error && <p className="field-error" role="alert"><CircleAlert size={16}/> {error}</p>}
    {notice && <p className="share-success" role="status"><CircleCheck size={16}/> {notice}</p>}
    {rows && <p className="field-hint">
      Para convidar alguém, abra uma aba da estante, escolha Preparar compartilhamento e revise os links.
    </p>}
    {rows?.length === 0 && <p className="field-hint">Nenhum convite ou coleção por enquanto.</p>}
    {focusShelf && rows && !rows.some(row => row.id === focusShelf) &&
      <p role="status" className="share-warning"><CircleAlert size={16}/> Esta estante não está mais disponível.</p>}
    {rows?.map(row => <article className="private-shelf" key={row.id}
      ref={focusShelf === row.id ? focused : undefined} tabIndex={-1}>
      <strong>{row.title} · v{row.revision}</strong>
      {!row.mine && row.owner && <span className="field-hint">De {row.owner.name} (@{row.owner.handle})</span>}
      <span className={row.pending ? 'share-warning' : 'share-success'}>
        {row.pending ? <Clock size={14}/> : <Eye size={14}/>} {' '}
        {row.mine ? 'Minha publicação · '+row.id.slice(0,6) : row.pending ? 'Convite recebido' : 'Somente leitura'}
        {' · '}{row.count} {row.count === 1 ? 'link' : 'links'}
      </span>
      {row.items.length > 0 && <details>
        <summary>Ver links</summary>
        <ul>{row.items.map(({title,url},index) => <li key={index}>
          <a href={url} target="_blank" rel="noopener noreferrer">{title} <ExternalLink size={13}/></a>
          <div className="field-hint">{url}</div>
        </li>)}</ul>
      </details>}
      {!row.pending && <Discussion key={'conversation-' + row.revision} row={row}
        initialItem={!located && focusShelf === row.id ? focusItem : undefined} />}
      {!row.pending && <ShelfTools key={row.revision} row={row} reload={()=>void refresh()}/>}
      {row.mine ? confirm === row.id ? <>
        <p className="field-hint">A cópia e as conversas serão apagadas do Tomo. Quem já salvou links poderá mantê-los.</p>
        <div className="share-actions">
          <button className="btn btn-secondary" onClick={() => setConfirm('')}>Cancelar</button>
          <button className="btn btn-primary" disabled={busy} onClick={() => void refresh(row.id,'revoke')}>Confirmar revogação</button>
        </div>
      </> : <button className="btn btn-secondary" disabled={busy} onClick={() => setConfirm(row.id)}>
        <ShieldOff size={14}/> Excluir publicação para todos
      </button> : row.pending && <div className="share-actions">
        <button disabled={busy} className="btn btn-secondary" onClick={() => void refresh(row.id,'decline')}>Recusar</button>
        <button disabled={busy} className="btn btn-primary" onClick={() => void refresh(row.id,'accept')}>Aceitar convite</button>
      </div>}
    </article>)}
  </section>;
}
