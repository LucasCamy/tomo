import { useState } from 'react';
import { CircleAlert, CircleCheck, ShieldOff, UsersRound } from 'lucide-react';
import { publish, removeReader, type Shelf } from './sharing';
import { Addresses } from './Publication';

export function OwnerTools({row,reload}:{row:Shelf; reload:()=>void}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [addresses,setAddresses]=useState('');
  const [confirm,setConfirm]=useState('');
  async function run(task:()=>Promise<string>) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { setNotice(await task()); }
    catch(e) { setError(e instanceof Error ? e.message : 'Não foi possível concluir a operação.'); }
    finally {setBusy(false);}
  }
  if (row.visibility && row.visibility !== 'specific') {
    return <p className="field-hint">Para atualizar os links, prepare uma nova seleção na aba local e escolha esta publicação na prévia.</p>;
  }
  return <>
    <details>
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
    </details>
    {notice && <p role="status" className="share-success"><CircleCheck size={14}/> {notice}</p>}
    {error && <p role="alert" className="field-error"><CircleAlert size={14}/> {error}</p>}
  </>;
}
