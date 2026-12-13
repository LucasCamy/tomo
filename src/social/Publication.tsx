import { useEffect, useState } from 'react';
import { CircleAlert, LockKeyhole } from 'lucide-react';
import { SelectDropdown } from '../components/SelectDropdown';
import { loadShelves, publish, type Shelf } from './sharing';
import type { SharePreview } from './preview';

export function Addresses({ value, change }: { value:string; change:(next:string)=>void }) {
  return <label className="field-group"><span className="field-label">E-mails Google dos convidados</span>
    <textarea className="text-input" rows={2} value={value} onChange={e=>change(e.target.value)}
      placeholder="Separe os endereços com vírgula ou uma linha por pessoa"/>
  </label>;
}

export function Publication({ copy, busy, setBusy, onSuccess }: {
  copy:SharePreview; busy:boolean; setBusy:(value:boolean)=>void; onSuccess:(message:string)=>void;
}) {
  const [owned,setOwned] = useState<Shelf[]>([]);
  const [id,setId] = useState('');
  const [addresses,setAddresses] = useState('');
  const [error,setError] = useState('');
  const [confirmed,setConfirmed] = useState(false);
  const current = owned.find(row=>row.id===id);
  useEffect(()=>{
    let active=true;
    loadShelves().then(rows=>{ if(active) setOwned(rows.filter(row=>row.mine)); })
      .catch(()=>{ if(active) setError('Não foi possível listar publicações. Reabra a prévia para atualizar uma coleção.'); });
    return ()=>{active=false;};
  },[]);
  async function send() {
    if (busy || (id && (!confirmed || !current))) return;
    setBusy(true);
    setError('');
    try {
      await publish(current ? '' : addresses,copy,current);
      onSuccess(current ? 'Coleção atualizada para os mesmos leitores.' : 'Convites criados. Gerencie os acessos na aba Social.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Operação sem confirmação.'); }
    finally {setBusy(false);}
  }
  return <div className="private-shelf">
    {owned.length>0 && <SelectDropdown value={id} ariaLabel="Destino da publicação"
      options={[{value:'',label:'Nova coleção privada'},...owned.map(row=>({
        value:row.id,label:'Atualizar '+row.title,description:row.count+(row.count===1?' link':' links')+' · '+row.readers.length+(row.readers.length===1?' convite':' convites')+' · '+row.id.slice(0,6)
      }))]} onChange={value=>{if(!busy){setId(value);setConfirmed(false);setError('');}}}/>}
    {current ? <label className="share-choice">
      <input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>
      Substituir o conteúdo de “{current.title}” por esta prévia e manter os convites e acessos atuais.
    </label> : <>
      <Addresses value={addresses} change={setAddresses}/>
      <p className="field-hint">O Tomo envia a cópia ao servidor e mostra o convite na aba Social de cada conta habilitada. Não enviamos e-mail. Os leitores podem guardar os links.</p>
    </>}
    {error && <p className="field-error" role="alert"><CircleAlert size={16}/>{error}</p>}
    <button className="btn btn-primary" disabled={busy || (current ? !confirmed : !addresses.trim())} onClick={()=>void send()}>
      <LockKeyhole size={15}/> {busy ? 'Enviando…' : current ? 'Atualizar coleção' : 'Convidar para leitura'}
    </button>
  </div>;
}
