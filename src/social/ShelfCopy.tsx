import { useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ModalDialog } from '../components/ModalDialog';
import { ChevronDown, ChevronUp, CircleAlert, CircleCheck, Copy, Folder, FolderPlus, ListPlus } from 'lucide-react';
import { SelectDropdown } from '../components/SelectDropdown';
import { loadShelfState, savePrivateCopy, subscribeShelfUpdates } from '../lib/db';
import { planCopy, workKey, type CopyEntry } from '../lib/shelfCopy';
import { LinkedContext, PublicationNotice } from './LinkedShelves';
import { snapshot } from './login';
import { loadProfile } from './profileApi';
import { loadShelves, type Shelf } from './sharing';
import '../styles/shelf-copy.css';

type Props = { row: Shelf; reload: () => void };
type Destination = { id: string; name: string; links: CopyEntry[] };

// Retenha somente os dados necessários à comparação enquanto a prévia estiver aberta.
async function localTabs() {
  const { tabs, items } = await loadShelfState();
  const destinations = tabs.map<Destination>(({ id, name }) => ({ id, name, links: [] }));
  const byId = new Map(destinations.map(tab => [tab.id, tab.links]));
  for (const { tabId, title, url, originalUrl } of items) byId.get(tabId)?.push({ title, url, originalUrl });
  return destinations;
}

export async function checkCopyAccess(row: Shelf, session: ReturnType<typeof snapshot>) {
  if (!session.email || session !== snapshot() || row.mine || row.pending || row.visibility === 'private') return false;
  const viaProfile = row.visibility === 'friends' || row.visibility === 'public';
  const rows = viaProfile
    ? row.owner ? (await loadProfile(row.owner.handle)).shelves : []
    : await loadShelves();
  const fresh = rows.find(s => s.id === row.id && !s.mine && !s.pending);
  return session === snapshot() && !!fresh && fresh.revision === row.revision &&
    fresh.visibility === row.visibility && fresh.title === row.title &&
    fresh.items.length === row.items.length &&
    fresh.items.every(({ title, url }, i) => title === row.items[i].title && url === row.items[i].url);
}

export function ShelfCopy({ row, reload }: Props) {
  const [open, setOpen] = useState(false);
  if (row.mine || row.pending || !row.items.length || row.visibility === 'private') return null;
  const close = () => setOpen(false);
  return <>
    <button className="btn btn-secondary" type="button" onClick={() => setOpen(true)}>
      <Copy size={16}/>Salvar uma cópia</button>
    {open && createPortal(<ModalDialog open title="Salvar uma cópia" onClose={close}>
      <CopyForm row={row} reload={reload} close={close}/>
    </ModalDialog>,document.body)}
  </>;
}

export function CopyForm({ row, reload, only, close }: Props & { only?: CopyEntry; close: () => void }) {
  const [review,setReview] = useState(false);
  const id = useId();
  const linked = useContext(LinkedContext);
  const [session] = useState(snapshot);
  const [tabs, setTabs] = useState<Destination[]>();
  const [target, setTarget] = useState('');
  const [name, setName] = useState(row.title.slice(0, 60));
  const [ignored, setIgnored] = useState(new Set<string>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const mounted = useRef(false);
  const revision = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++revision.current;
    try {
      const next = await localTabs();
      if (revision.current === request) setTabs(next);
    } catch {
      if (revision.current === request) {
        setTabs(undefined);
        setError('Não foi possível consultar as abas locais. Feche e abra a cópia novamente.');
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const unsubscribe = subscribeShelfUpdates(refresh);
    return () => { revision.current++; mounted.current = false; unsubscribe(); };
  }, [refresh]);

  const tab = tabs?.find(entry => entry.id === target);
  const missing = Boolean(target && !tab);
  const total = useMemo(() => planCopy(row.items,[]).entries.length, [row.items]);
  const { entries } = useMemo(() => planCopy(only ? [only] : row.items, tab?.links ?? []), [row.items, tab, only]);
  const duplicates = total - entries.length;
  const currentCopy = only && linked?.copies.get(workKey(only.url) ?? '')?.find(copy => copy.tabId === target);
  const selected = entries.filter(item => !ignored.has(item.url));
  const all = selected.length === entries.length;

  function changeTarget(value: string) {
    setTarget(value);
    setIgnored(new Set());
    setNotice('');
    setError('');
  }

  async function save() {
    if (busy || missing || !selected.length || (!target && !name.trim())) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const allowed = await checkCopyAccess(row, session);
      if (!mounted.current) return;
      if (!allowed) {
        reload();
        throw new Error('A coleção ou seu acesso mudou. Confira a lista antes de salvar.');
      }
      const result = await savePrivateCopy(name, selected, target || undefined);
      if (!mounted.current) return;
      await refresh();
      const amount = result.added === 1 ? '1 obra adicionada' : result.added + ' obras adicionadas';
      setNotice(result.added ? amount + ' à aba “' + result.name + '”.' : 'As obras selecionadas já estão nessa aba.');
      setTarget(result.tabId);
      setIgnored(new Set(entries.map(item => item.url)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar a cópia.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    {notice && <p role="status" className="share-success"><CircleCheck size={15}/> {notice}</p>}
    {tabs ? <fieldset className="copy-form" disabled={busy}>
      {!only && <strong className="copy-source">{row.title}</strong>}
      {only && <div className="copy-source"><strong>{only.title}</strong><small>{only.url}</small></div>}
      <div className="field-group">
        <label className="field-label" htmlFor={id}>Destino da cópia</label>
        <SelectDropdown id={id} ariaLabel="Destino da cópia" value={target} onChange={changeTarget}
          options={[
            { value: '', label: 'Nova aba', icon: <FolderPlus size={16}/> },
            ...(missing ? [{ value: target, label: 'Aba indisponível' }] : []),
            ...tabs.map((entry, i) => ({
              value: entry.id, label: entry.name, icon: <Folder size={16}/>,
              description: 'Aba ' + (i + 1) + ' · ' + entry.links.length + (entry.links.length === 1 ? ' link' : ' links'),
            })),
          ]}/>
      </div>
      <PublicationNotice tabId={target}/>
      {!target && <label className="field-group"><span className="field-label">Nome da nova aba</span>
        <input className="text-input" maxLength={60} value={name} onChange={event => setName(event.target.value)}/>
      </label>}
      {missing ? <p className="field-error" role="alert"><CircleAlert size={15}/> Escolha outra aba. A anterior foi removida.</p> : <>
        {only ? <p className="field-hint">A cópia é independente. Registre sua leitura na aba pessoal escolhida.</p> : <>
        <div className="copy-stats" role="status">
          <span><strong>{total}</strong>{total === 1 ? 'Obra' : 'Obras'}</span>
          <span><strong>{duplicates}</strong>{duplicates === 1 ? 'Já salva' : 'Já salvas'}</span>
          <span><strong>{entries.length}</strong>{entries.length === 1 ? 'Disponível' : 'Disponíveis'}</span>
        </div>
        <p className="field-hint">A comparação considera a aba de destino. Capítulos da mesma obra em endereços reconhecidos contam uma vez.</p>
        {!!entries.length && <div className="copy-review">
          <button className="btn btn-secondary" type="button" aria-expanded={review} onClick={() => setReview(!review)}>
            {review ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}Revisar seleção ({selected.length})
          </button>
          {review && <button className="btn btn-ghost" type="button"
            onClick={() => { setIgnored(new Set(all ? entries.map(item => item.url) : [])); setNotice(''); }}>
            {all ? 'Limpar seleção' : 'Selecionar todas'}
          </button>}
        </div>}
        {review && !!entries.length && <div className="share-list" role="group" aria-label="Obras disponíveis">
          {entries.map(({ url, title }) => <label key={url} className="share-choice share-row">
            <input type="checkbox" checked={!ignored.has(url)} onChange={event => {
              const next = new Set(ignored);
              if (event.target.checked) next.delete(url);
              else next.add(url);
              setIgnored(next);
              setNotice('');
            }}/>
            <span>{title}<small>{url}</small></span>
          </label>)}
        </div>}
        <p className="field-hint">O progresso existente fica intacto. As cópias são independentes e sincronizam com o Drive se ele estiver ativo.</p>
        </>}
        {only && !entries.length && !notice && <p className="share-success" role="status"><CircleCheck size={15}/> Já salvo nesta aba.</p>}
        {currentCopy && <button type="button" className="btn btn-secondary" onClick={() => linked?.goToCopy(currentCopy)}>
          <Folder size={16}/> Ir para minha cópia</button>}
        <div className="copy-footer">
        <button type="button" className="btn btn-secondary" onClick={close}>{notice ? 'Concluir' : 'Cancelar'}</button>
        {!!entries.length && <button className="btn btn-primary" type="button" onClick={() => void save()}
          disabled={!selected.length || (!target && !name.trim())}>
          <ListPlus size={16}/>{busy ? 'Salvando…' : only ? 'Salvar' : 'Salvar seleção (' + selected.length + ')'}
        </button>}
        </div>
      </>}
    </fieldset> : !error && <p role="status" className="field-hint">Consultando abas…</p>}
    {error && <p role="alert" className="field-error"><CircleAlert size={15}/> {error}</p>}
  </>;
}
