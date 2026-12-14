import { useState } from 'react';
import { CircleAlert, CircleCheck, Copy, ShieldOff, UsersRound } from 'lucide-react';
import { savePrivateCopy } from '../lib/db';
import { loadShelves, publish, removeReader, type Shelf } from './sharing';
import { Addresses } from './Publication';
import { loadProfile } from './profileApi';

export function ShelfTools({row,reload}:{row:Shelf; reload:()=>void}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [addresses,setAddresses]=useState('');
  const [confirm,setConfirm]=useState('');
  const [name,setName]=useState(row.title.slice(0,60));
  const [selected,setSelected]=useState(()=>row.mine ? [] : row.items.map(()=>true));
  const count=selected.filter(Boolean).length;
  async function run(task:()=>Promise<string>) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { setNotice(await task()); }
    catch(e) { setError(e instanceof Error ? e.message : 'Não foi possível concluir a operação.'); }
    finally {setBusy(false);}
  }
  async function copy() {
    const viaProfile = row.visibility === 'friends' || row.visibility === 'public';
    const rows = viaProfile
      ? row.owner ? (await loadProfile(row.owner.handle)).shelves : []
      : await loadShelves();
    const fresh = rows.find(s=>s.id===row.id && !s.mine && !s.pending);
    if (!fresh || fresh.revision!==row.revision || fresh.visibility !== row.visibility) {
      reload();
      throw new Error('A coleção mudou ou foi revogada. Confira a lista antes de salvar.');
    }
    await savePrivateCopy(name,fresh.items.filter((_,i)=>selected[i]));
    setSelected(selected.map(()=>false));
    return 'Cópia salva na nova aba “'+name.trim()+'”.';
  }
  if (row.mine && row.visibility && row.visibility !== 'specific') {
    return <p className="field-hint">Para atualizar os links, prepare uma nova seleção na aba local e escolha esta publicação na prévia.</p>;
  }
  return <>
    {row.mine ? <details>
      <summary><UsersRound size={15}/> Gerenciar leitores ({row.readers.length})</summary>
      {row.readers.map(reader=><div className="reader-line" key={reader.id}>
        <span>{reader.hint}</span>
        <span className={reader.pending?'share-warning':'share-success'}>
          {reader.pending?<CircleAlert size={14}/>:<CircleCheck size={14}/>} {reader.pending?'Pendente':'Aceito'}
        </span>
        {confirm===reader.id ? <div className="share-actions">
          <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>setConfirm('')}>Cancelar</button>
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={()=>void run(async()=>{
            if(!await removeReader(row.id,reader.id)) throw new Error('Acesso não encontrado. Atualize a lista.');
            setConfirm(''); reload();
            return 'Acesso individual revogado.';
          })}>Confirmar remoção</button>
        </div>:<button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>setConfirm(reader.id)}>
          <ShieldOff size={14}/> Remover acesso
        </button>}
      </div>)}
      <Addresses value={addresses} change={setAddresses}/>
      <button className="btn btn-secondary" disabled={!addresses.trim() || busy} onClick={()=>void run(async()=>{
        await publish(addresses,undefined,row);
        setAddresses(''); reload();
        return 'Novos convites criados.';
      })}>Adicionar leitores</button>
      <p className="field-hint">Para substituir os links, prepare uma nova seleção na aba local e escolha esta publicação na prévia.</p>
    </details> : <details>
      <summary><Copy size={15}/> Salvar uma cópia</summary>
      <p className="field-hint">A nova aba permanece após a revogação e não recebe alterações do dono. Se o Drive estiver ativo, a cópia também será sincronizada.</p>
      <label className="field-group"><span className="field-label">Nome da nova aba</span>
        <input className="text-input" maxLength={60} value={name} onChange={e=>setName(e.target.value)}/>
      </label>
      <button className="btn btn-secondary btn-sm" onClick={()=>setSelected(selected.map(()=>count!==selected.length))}>
        {count===selected.length?'Limpar seleção':'Selecionar todos'}
      </button>
      <div className="share-list">{row.items.map((item,i)=><label key={i} className="share-choice share-row">
        <input type="checkbox" checked={selected[i]} onChange={()=>setSelected(selected.map((s,j)=>j===i?!s:s))}/>
        {item.title}
      </label>)}</div>
      <button className="btn btn-primary" disabled={busy || !count || !name.trim()} onClick={()=>void run(copy)}>Salvar na estante ({count})</button>
    </details>}
    {notice && <p role="status" className="share-success"><CircleCheck size={14}/> {notice}</p>}
    {error && <p role="alert" className="field-error"><CircleAlert size={14}/> {error}</p>}
  </>;
}
