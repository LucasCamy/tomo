import { useEffect, useState } from 'react';
import { Check, CircleAlert, LockKeyhole, UsersRound } from 'lucide-react';
import { SelectDropdown } from '../components/SelectDropdown';
import { loadShelves, publish, type Shelf } from './sharing';
import { getSocialState, type SocialProfile } from './socialApi';
import type { SharePreview } from './preview';

export function Addresses({ value, change }: { value:string; change:(next:string)=>void }) {
  const [friends, setFriends] = useState<SocialProfile[]>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const selected = value.split(/[\s,;]+/).filter(Boolean);
  async function choose() {
    setLoading(true);
    setFailed(false);
    try { setFriends((await getSocialState()).friends); }
    catch { setFailed(true); }
    finally { setLoading(false); }
  }
  return <div className="field-group">
    <label className="field-group"><span className="field-label">Amigos ou e-mails Google</span>
      <textarea className="text-input" rows={2} value={value} onChange={e=>change(e.target.value)}
        placeholder="@amigo, pessoa@exemplo.com"/>
    </label>
    {!friends && <button type="button" className="btn btn-secondary" disabled={loading} onClick={() => void choose()}>
      <UsersRound size={16}/>{loading ? 'Buscando…' : 'Escolher amigos'}
    </button>}
    {failed && <p className="field-error" role="alert"><CircleAlert size={16}/>Não foi possível listar amigos. Tente novamente.</p>}
    {friends?.length === 0 && <p className="field-hint">Adicione amigos na área Social ou convide por e-mail.</p>}
    {friends && friends.length > 0 && <div className="invite-friends" role="group" aria-label="Amigos">
      {friends.map(({name,handle}) => {
        const address = '@' + handle;
        const matches = (item: string) => item.toLowerCase() === address;
        const checked = selected.some(matches);
        return <button type="button" key={handle} aria-pressed={checked}
          className={checked ? 'btn btn-primary' : 'btn btn-secondary'}
          onClick={() => change((checked ? selected.filter(item => !matches(item)) : [...selected,address]).join(', '))}>
          {checked && <Check size={15}/>}<span>{name} ({address})</span>
        </button>;
      })}
    </div>}
  </div>;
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
      Substituir o conteúdo de “{current.title}” por esta prévia e manter os convites e acessos atuais. Obras removidas ou com endereço alterado ou repetido perdem suas conversas.
    </label> : <>
      <Addresses value={addresses} change={setAddresses}/>
      <p className="field-hint">O Tomo envia a cópia ao servidor e mostra o convite na área Social de cada destinatário. Não enviamos e-mail. Os leitores podem guardar os links.</p>
    </>}
    {error && <p className="field-error" role="alert"><CircleAlert size={16}/>{error}</p>}
    <button className="btn btn-primary" disabled={busy || (current ? !confirmed : !addresses.trim())} onClick={()=>void send()}>
      <LockKeyhole size={15}/> {busy ? 'Enviando…' : current ? 'Atualizar coleção' : 'Convidar para leitura'}
    </button>
  </div>;
}
