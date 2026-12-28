import { useContext, useEffect, useRef, useState } from 'react';
import { CircleAlert, History, LockKeyhole, RefreshCw, Save, Sparkles, UsersRound } from 'lucide-react';
import { LinkCard } from '../components/LinkCard';
import { ModalDialog } from '../components/ModalDialog';
import { SelectDropdown } from '../components/SelectDropdown';
import { getNextReadingStatus, STATUS_DROPDOWN_OPTIONS } from '../components/ShelfIcons';
import { ReadingFields } from '../dashboard/ReadingFields';
import { openExternalLink } from '../lib/chromeBridge';
import { extractDomain, stepProgressLabel } from '../lib/progress';
import { sanitizeTags } from '../lib/reading';
import type { SavedLinkItem } from '../types/shelf';
import { Collaboration } from './Collaboration';
import { CopyForm, ShelfCopy } from './ShelfCopy';
import { LinkedContext, PinControls, type Pinned } from './LinkedShelves';
import { channelName, changePreferences, newWorks, readings, saveReading, type Reading, type Readings } from './linked';

function EditReading({item, save, close}: {
  item: SavedLinkItem; save: (patch: Partial<Reading>) => Promise<void>; close: () => void;
}) {
  const [status,setStatus] = useState(item.status);
  const [progressLabel,setProgress] = useState(item.progressLabel ?? '');
  const [notes,setNotes] = useState(item.notes ?? '');
  const [rating,setRating] = useState(item.rating ?? 0);
  const [tags,setTags] = useState(item.tags?.join(', ') ?? '');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      await save({status,progressLabel,notes,rating,tags:sanitizeTags(tags)});
      close();
    } catch {
      setError('Não foi possível salvar sua leitura neste dispositivo.');
      setBusy(false);
    }
  }

  return <ModalDialog title="Minha leitura" open onClose={close} footer={<>
    <button className="btn btn-ghost" onClick={close}>Cancelar</button>
    <button className="btn btn-primary" disabled={busy} onClick={() => void submit()}><Save size={16}/>Salvar leitura</button>
  </>}>
    <div className="linked-fields">
      <strong>{item.title}</strong>
      <span className="field-hint"><LockKeyhole size={15}/> Privado neste dispositivo. Fora do JSON e do Drive.</span>
      <label className="field-group"><span className="field-label">Meu progresso</span>
        <input className="text-input" maxLength={40} value={progressLabel} placeholder="Cap. 1"
          onChange={e => setProgress(e.target.value)}/></label>
      <SelectDropdown ariaLabel="Status de leitura" value={status} options={STATUS_DROPDOWN_OPTIONS} onChange={setStatus}/>
      <ReadingFields rating={rating} onRate={setRating} tags={tags} onTags={setTags}/>
      <label className="field-group"><span className="field-label">Notas pessoais</span>
        <textarea className="text-input" value={notes} maxLength={2000} rows={3} onChange={e => setNotes(e.target.value)}/>
      </label>
      {!!item.readingHistory?.length && <details><summary><History size={15}/> Histórico de leitura</summary>
        <ol>{item.readingHistory.map(({at,progress}) => <li key={at + progress}>
          {progress} · {new Date(at).toLocaleString('pt-BR')}
        </li>)}</ol>
      </details>}
      {error && <p role="alert" className="field-error"><CircleAlert size={16}/>{error}</p>}
    </div>
  </ModalDialog>;
}

export default function LinkedView({id,compact}: {id:string; compact:boolean}) {
  const linked = useContext(LinkedContext)!;
  const pin = linked.pinned?.find(pin => pin.row.id === id);
  if (linked.opening === id) return <main className="shelf-main"><p className="shelf-content" role="status">Conferindo acesso…</p></main>;
  if (!pin) return <main className="shelf-main"><div className="shelf-content">
    <p role="status" className="share-warning"><CircleAlert size={16}/>{linked.error ||
      'Estante indisponível. Confira se ainda tem acesso em Social → Estantes.'}</p>
    <div><button className="btn btn-secondary" onClick={() => linked.open('')}>Voltar à estante</button></div>
  </div></main>;
  return <Collection key={id} pin={pin} compact={compact}/>;
}

function Collection({pin,compact}: {pin:Pinned; compact:boolean}) {
  const {session,refresh} = useContext(LinkedContext)!;
  const {row,ids,seen} = pin;
  const [initial] = useState(seen);
  const [checked, setChecked] = useState(() => new Date());
  useEffect(() => { setChecked(new Date()); }, [row]);
  const fresh = newWorks(ids, initial);
  const [onlyNew,setOnlyNew] = useState(false);
  const [query,setQuery] = useState('');
  const [editing,setEditing] = useState<SavedLinkItem>();
  const [copying,setCopying] = useState<string>();
  const [values,setValues] = useState<Readings>();
  const [error,setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    if (ids.length === seen.length && ids.every((id,i) => id === seen[i])) return;
    void changePreferences(session, prefs => {
      if (prefs.pins[row.id]) prefs.pins[row.id] = ids;
    }).catch(() => setError('Não foi possível marcar as novidades como vistas.'));
  }, [session,row.id,ids,seen]);

  useEffect(() => {
    let sequence = 0;
    function load() {
      const current = ++sequence;
      readings(session,row.id).then(next => {
        if (current === sequence) setValues(next);
      }).catch(() => setError('Não foi possível consultar sua leitura.'));
    }
    load();
    const channel = new BroadcastChannel(channelName);
    channel.onmessage = e => { if (e.data === 'reading') load(); };
    return () => { sequence++; channel.close(); };
  }, [session,row.id]);

  async function save(item: SavedLinkItem, edit: (current: SavedLinkItem) => Partial<Reading>) {
    setValues(await saveReading(session,item,edit));
    setError('');
  }
  function quick(item: SavedLinkItem, edit: (current: SavedLinkItem) => Partial<Reading>) {
    void save(item,edit).catch(() => setError('Não foi possível salvar sua leitura.'));
  }
  const cards = row.items.map<SavedLinkItem>((entry,i) => ({
    ...entry, tabId:row.id, id:ids[i], domain:extractDomain(entry.url), status:'planned',
    pinned:false, createdAt:'', updatedAt:'', ...values?.[ids[i]],
  })).filter(item => (!onlyNew || !fresh.size || fresh.has(item.id)) &&
    [item.title,item.domain,item.notes,...(item.tags ?? [])].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b) => Number(b.pinned) - Number(a.pinned));

  return <main className="shelf-main"><div className="shelf-content linked-content">
    <header className="private-shelf linked-heading">
      <div className="share-actions">
        <span className="linked-author"><UsersRound size={17}/>Compartilhada{row.owner && ' por @' + row.owner.handle}</span>
        <button className="btn btn-ghost btn-sm" onClick={() => void refresh()}><RefreshCw size={15}/>Atualizar</button>
      </div>
      <div className="shelf-heading"><h1 tabIndex={-1} ref={heading}>{row.title}</h1></div>
      <p className="field-hint">{row.count} {row.count === 1 ? 'obra' : 'obras'} · Versão {row.revision} · Conferida às {checked.toLocaleTimeString('pt-BR')} · Sua leitura fica só neste dispositivo.</p>
      <div className="linked-tools">
        <Collaboration row={row} reload={refresh} showRole/>
        <ShelfCopy row={row} key={row.revision} reload={refresh}/>
        <PinControls row={row} inside/>
        {!!fresh.size && <button className="btn btn-secondary" aria-pressed={onlyNew} onClick={() => setOnlyNew(!onlyNew)}>
          <Sparkles size={16}/>{onlyNew ? 'Mostrar todas' : 'Ver novidades (' + fresh.size + ')'}</button>}
      </div>
    </header>
    <input className="text-input" type="search" aria-label="Buscar na estante compartilhada"
      placeholder="Buscar obra, domínio, nota ou tag" value={query} onChange={e => setQuery(e.target.value)}/>
    {error && <p role="alert" className="field-error"><CircleAlert size={16}/>{error}</p>}
    {!values ? <p role="status">Consultando leitura…</p> : <section
      className={'cards-grid' + (compact ? ' is-compact' : '')} aria-label="Obras compartilhadas">
      {!cards.length && <p className="field-hint">Nenhuma obra encontrada.</p>}
      {cards.map((item,i) => <LinkCard key={item.id + ':' + i} item={item}
        tabName="Nova" showTabBadge={fresh.has(item.id)}
        onOpenLink={it => void openExternalLink(it.url)}
        onStepProgress={(it,delta) => quick(it, current => ({progressLabel: stepProgressLabel(current.progressLabel,delta)}))}
        onCycleStatus={it => quick(it,current => ({status:getNextReadingStatus(current.status)}))}
        onTogglePin={it => quick(it,current => ({pinned:!current.pinned}))}
        onEdit={setEditing} onCopy={it => setCopying(it.url)}/>)}
    </section>}
    {editing && ids.includes(editing.id) && <EditReading item={editing} close={() => setEditing(undefined)}
      save={patch => save(editing, () => patch)}/>}
    {copying && row.items.some(item => item.url === copying) && <ModalDialog open title="Salvar na minha estante"
      onClose={() => setCopying(undefined)}>
      <CopyForm key={row.revision} row={row} only={copying} reload={refresh}/>
    </ModalDialog>}
  </div></main>;
}
