import { useContext, useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, Pause, Radio } from 'lucide-react';
import { getMetaValue, PUBLICATION_EPOCH } from '../lib/db';
import { SelectDropdown } from '../components/SelectDropdown';
import { changePreferences, previewTab, syncPublication } from './linked';
import { LinkedContext } from './LinkedShelves';
import { replacedEntries, shareText, type SharePreview } from './preview';
import { visibilityOptions, type Shelf } from './sharing';

export function AutoPublish({row, reload}: {row: Shelf; reload: () => void}) {
  const linked = useContext(LinkedContext);
  const [tabId, setTabId] = useState('');
  const [approved, setApproved] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const binding = linked?.prefs?.bindings[row.id];
  useEffect(() => { setTabId(binding?.tabId ?? ''); setApproved(''); }, [binding?.tabId]);
  if (!linked?.prefs || !row.mine) return null;
  const {tabs, items, session} = linked;
  const tab = tabs.find(entry => entry.id === tabId);
  let preview: SharePreview | undefined;
  let warning = '';
  if (tab) {
    try { preview = previewTab(row,tab,items); }
    catch (e) { warning = (e as Error).message; }
  }
  const issue = linked.issues?.[row.id] || linked.error || (binding && binding.revision !== row.revision
    ? 'A versão mudou. Revise a publicação.' : '');
  const signature = JSON.stringify([tabId,row.revision,row.visibility,preview]);
  const removed = preview ? replacedEntries(row.items,preview.items) : [];
  const visibility = visibilityOptions.find(option => option.value === row.visibility);
  async function save(disable: boolean) {
    setBusy(true);
    setError('');
    try {
      if (disable) await changePreferences(session, prefs => { delete prefs.bindings[row.id]; });
      else if (preview && approved === signature) {
        const epoch = await getMetaValue<string>(PUBLICATION_EPOCH);
        await syncPublication(session, row, {preview, binding: {
          tabId, epoch, sessionId: session.sessionId, revision: row.revision, visibility: row.visibility,
        }});
      }
      setApproved('');
      reload();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <details className="linked-auto" onToggle={e => { if (!e.currentTarget.open) setApproved(''); }}>
    <summary><Radio size={16}/> Publicação automática{binding && (issue ? ' · Pausada' : ' · Ativa')}</summary>
    {binding && <div className="share-actions">
      {issue ? <p className="share-warning" role="status"><CircleAlert size={16}/>{issue}</p>
        : <span className="share-success"><CircleCheck size={16}/>Vinculada a {tabs.find(t => t.id === binding.tabId)?.name}</span>}
      <button className="btn btn-secondary" disabled={busy} onClick={() => void save(true)}><Pause size={16}/>Desativar</button>
    </div>}
    <p className="field-hint">Escolha uma aba inteira deste dispositivo. Com o painel aberto e o Social conectado,
      inclusões, edições e remoções atualizam esta publicação. O nome da publicação é mantido.</p>
    <SelectDropdown ariaLabel="Aba para publicação automática" value={tab ? tabId : ''}
      options={[{value:'',label:'Escolher aba'}, ...tabs.map(t => ({value:t.id,label:t.name}))]}
      onChange={id => {setTabId(id);setApproved('');setError('');}}/>
    {warning && <p className="share-warning"><CircleAlert size={15}/>{warning}</p>}
    {preview && <>
      <p className="field-hint">{visibility?.label} · {visibility?.description} Confira os títulos e caminhos.
        Parâmetros, fragmentos, credenciais, notas, avaliações e o campo de progresso ficam de fora.</p>
      <pre className="linked-preview">{shareText(preview)}</pre>
      {!!removed.length && <details><summary><CircleAlert size={16}/> Obras alteradas ou removidas ({removed.length})</summary>
        <ul>{removed.map((entry,i) => <li key={i}>{entry.title} · {entry.url}</li>)}</ul></details>}
      <label className="share-choice"><input type="checkbox" disabled={busy} checked={approved === signature}
        onChange={e => setApproved(e.target.checked ? signature : '')}/>
        Autorizo substituir “{row.title}” pela aba “{tab?.name}” e publicar também os futuros títulos e endereços
        sem nova confirmação, inclusive os salvos pelo popup e por atalhos. Remoções podem apagar conversas.</label>
      <button className="btn btn-primary" disabled={busy || approved !== signature} onClick={() => void save(false)}>
        <Radio size={16}/>{binding ? 'Confirmar vínculo' : 'Ativar publicação automática'}
      </button>
    </>}
    {error && <p role="alert" className="field-error"><CircleAlert size={16}/>{error}</p>}
  </details>;
}
