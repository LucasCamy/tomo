import { useEffect, useState } from 'react';
import { Check, CircleAlert, Globe, LockKeyhole, UserCheck, UsersRound } from 'lucide-react';
import { SelectDropdown } from '../components/SelectDropdown';
import { loadShelves, publish, visibilityOptions, type Shelf, type Visibility } from './sharing';
import { cleanHandle, getSocialState, validHandle, type SocialProfile } from './socialApi';
import { replacedEntries, type SharePreview } from './preview';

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

const audienceIcons = { private: LockKeyhole, specific: UserCheck, friends: UsersRound, public: Globe };
export function Audience({ visibility = 'specific' }: { visibility?: Visibility }) {
  const Icon = audienceIcons[visibility];
  return <span className="field-hint"><Icon size={14}/> {visibilityOptions.find(option => option.value === visibility)?.label}</span>;
}

const publishLabels = {
  specific: 'Convidar para leitura',
  private: 'Salvar como privada',
  friends: 'Publicar para amigos',
  public: 'Publicar no perfil',
};
const successLabels = {
  specific: 'Convites criados. Gerencie os acessos na aba Social.',
  private: 'Cópia privada salva no Tomo Social.',
  friends: 'Coleção disponível para seus amigos no seu perfil.',
  public: 'Coleção disponível no seu perfil e em Explorar para outras pessoas.',
};
const audienceOptions = visibilityOptions.map(option => {
  const Icon = audienceIcons[option.value];
  return { ...option, icon: <Icon size={16}/> };
});

export function Publication({ copy, busy, setBusy, onSuccess, recipient }: {
  copy:SharePreview; busy:boolean; setBusy:(value:boolean)=>void; onSuccess:(message:string)=>void; recipient?:string;
}) {
  const [owned,setOwned] = useState<Shelf[]>([]);
  const [id,setId] = useState('');
  const [addresses,setAddresses] = useState('');
  const [visibility,setVisibility] = useState<Visibility>('specific');
  const [error,setError] = useState('');
  const [confirmed,setConfirmed] = useState(false);
  const direct = recipient !== undefined;
  const handle = direct ? cleanHandle(recipient) : '';
  const invalid = direct && !validHandle.test(handle);
  const current = direct ? undefined : owned.find(row=>row.id===id);
  const audience = direct ? 'specific' : current ? current.visibility ?? 'specific' : visibility;
  const changes = current && audience === 'specific' ? replacedEntries(current.items, copy.items) : [];
  const Icon = audienceIcons[audience];
  const disabled = busy || invalid || !confirmed || (!direct && !current && audience === 'specific' && !addresses.trim());
  useEffect(()=>{
    if (direct) return;
    let active=true;
    loadShelves().then(rows=>{ if(active) setOwned(rows.filter(row=>row.mine)); })
      .catch(()=>{ if(active) setError('Não foi possível listar publicações. Reabra a prévia para atualizar uma coleção.'); });
    return ()=>{active=false;};
  },[direct]);
  async function send() {
    if (disabled || (id && !current)) return;
    setBusy(true);
    setError('');
    try {
      const targets = direct ? '@' + handle : !current && audience === 'specific' ? addresses : '';
      await publish(targets,copy,current,audience);
      onSuccess(current ? 'Coleção atualizada com a mesma visibilidade.' : successLabels[audience]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Operação sem confirmação.'); }
    finally {setBusy(false);}
  }
  return <div className="private-shelf">
    {!direct && owned.length>0 && <SelectDropdown value={id} ariaLabel="Destino da publicação"
      options={[{value:'',label:'Nova coleção'},...owned.map(row=>({
        value:row.id,label:'Atualizar '+row.title,description:row.count+(row.count===1?' link':' links')+' · '+visibilityOptions.find(option => option.value === (row.visibility ?? 'specific'))?.label+' · '+row.id.slice(0,6)
      }))]} onChange={value=>{if(!busy){setId(value);setConfirmed(false);setError('');}}}/>}
    {current ? <>
      <Audience visibility={audience}/>
      {changes.length > 0 && <div role="status" className="field-hint">
        <CircleAlert size={16}/> A prévia altera ou remove obras da publicação, inclusive possíveis contribuições de editores.
        <details>
          <summary>Revisar obras afetadas ({changes.length})</summary>
          <ul>{changes.map(({title, url}, index) => <li key={index}>{title} · {url}</li>)}</ul>
        </details>
      </div>}
      <label className="share-choice">
      <input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>
      Substituir o conteúdo de “{current.title}” por esta prévia e manter a visibilidade atual.
      {audience === 'specific' && ' Obras removidas ou com endereço alterado ou repetido podem perder suas conversas.'}
      </label>
    </> : <>
      {!direct && <SelectDropdown value={visibility} ariaLabel="Visibilidade da coleção" options={audienceOptions}
        onChange={value => { if (!busy) { setVisibility(value); setConfirmed(false); setError(''); } }}/>}
      {audience === 'specific' && !direct && <Addresses value={addresses}
        change={value => { if (!busy) { setAddresses(value); setConfirmed(false); } }}/>}
      {invalid ? <p className="field-error" role="alert"><CircleAlert size={16}/> Confira o perfil do destinatário.</p> :
        <label className="share-choice">
          <input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>
          {direct && 'Compartilhar esta cópia somente com @' + handle + ' pelo Tomo Social.'}
          {!direct && audience === 'specific' && 'Compartilhar a cópia pelo Tomo Social somente com os convidados acima. Não enviamos e-mail.'}
          {audience === 'private' && 'Salvar uma cópia no servidor do Tomo, visível só para mim.'}
          {audience === 'friends' && 'Entendo que meus amigos atuais e futuros poderão ver esta estante no feed e no perfil e copiar os links.'}
          {audience === 'public' && 'Entendo que qualquer pessoa com login no Tomo poderá encontrar esta estante em Explorar e nas recomendações, ver e copiar os links.'}
        </label>}
    </>}
    {error && <p className="field-error" role="alert"><CircleAlert size={16}/>{error}</p>}
    <button className="btn btn-primary" disabled={disabled} onClick={()=>void send()}>
      <Icon size={15}/> {busy ? 'Enviando…' : current ? 'Atualizar coleção' : publishLabels[audience]}
    </button>
  </div>;
}
