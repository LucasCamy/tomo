import { useContext, useEffect, useRef, useState } from 'react';
import { CircleAlert, Download, Sparkles } from 'lucide-react';
import { getReadingStatusLabel } from '../components/ShelfIcons';
import { SharedWork } from './SharedWork';
import { ShelfHeader } from './ShelfHeader';
import { LinkedContext } from './LinkedShelves';
import { newWorks, readings, workIds, type Readings } from './linked';
import { updatePin, type Pinned } from './pins';

// A 2.10 armazenava leituras fora do backup pessoal. A recuperação fica local
// mesmo quando a biblioteca está sincronizada com o Drive.
function LegacyReadings({pin}: {pin: Pinned}) {
  const {session} = useContext(LinkedContext)!;
  const [records,setRecords] = useState<Readings>();
  const {row} = pin;
  useEffect(() => {
    let active = true;
    readings(session,row.id).then(data => { if (active) setRecords(data); })
      .catch(() => { if (active) setRecords(undefined); });
    return () => {active = false;};
  }, [session,row.id]);

  if (!records || !Object.keys(records).length) return null;
  async function download(data: Readings) {
    const ids = await workIds(row);
    const titles = new Map(ids.map((id,i) => [id,row.items[i].title]));
    const entries = Object.entries(data).map(([id,value]) => [
      titles.get(id) ?? 'Obra removida ou com endereço alterado',
      getReadingStatusLabel(value.status), value.progressLabel, value.rating && value.rating + '/5',
      value.pinned && 'Fixada', value.tags?.join(', '), value.notes,
      ...(value.readingHistory ?? []).map(event => new Date(event.at).toLocaleString('pt-BR') + ' · ' + event.progress),
    ].filter(Boolean).join('\n'));
    const link = document.createElement('a');
    link.download = 'tomo-leituras-2.10.txt';
    link.href = URL.createObjectURL(new Blob([[row.title,...entries].join('\n\n')], {type:'text/plain;charset=utf-8'}));
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return <button className="btn btn-secondary" onClick={() => download(records)}>
    <Download size={16}/>Baixar leituras da 2.10
  </button>;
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
  const fresh = newWorks(ids, initial);
  const [onlyNew,setOnlyNew] = useState(false);
  const [query,setQuery] = useState('');
  const [error,setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    if (ids.length === seen.length || document.hidden) return;
    void updatePin(session,row,'seen').then(() => setError(''))
      .catch(() => setError('Não foi possível marcar as novidades como vistas.'));
  }, [session,row,ids,seen]);

  const search = query.trim().toLowerCase();
  const cards = row.items.flatMap(({title,url},index) => {
    const isNew = fresh.has(ids[index]);
    if ((onlyNew && fresh.size && !isNew) || ![title,url].some(value => value.toLowerCase().includes(search))) return [];
    return <SharedWork key={row.revision + ':' + index} row={row} index={index} fresh={isNew} reload={refresh}/>;
  });

  return <main className="shelf-main"><div className="shelf-content linked-content">
    <header className="private-shelf linked-heading">
      <ShelfHeader row={row} reload={refresh} heading={heading}>
        {!!fresh.size && <button className="btn btn-primary" aria-pressed={onlyNew} onClick={() => setOnlyNew(!onlyNew)}>
          <Sparkles size={16}/>{onlyNew ? 'Mostrar todas' : 'Ver novidades (' + fresh.size + ')'}</button>}
        <LegacyReadings pin={pin}/>
      </ShelfHeader>
    </header>
    <input className="text-input" type="search" aria-label="Buscar na estante compartilhada"
      placeholder="Buscar título ou endereço" value={query} onChange={e => setQuery(e.target.value)}/>
    {error && <p role="alert" className="field-error"><CircleAlert size={16}/>{error}</p>}
    <section className={'cards-grid' + (compact ? ' is-compact' : '')} aria-label="Obras compartilhadas">
      {cards.length ? cards : <p className="field-hint">Nenhuma obra encontrada.</p>}
    </section>
  </div></main>;
}
