import { useEffect, useState } from 'react';
import {
  Check, ChevronDown, ChevronUp, CircleAlert, CircleCheck, Crown, ExternalLink, Eye, History,
  Pencil, Plus, RefreshCw, RotateCcw, ShieldCheck, Trash2, Users,
} from 'lucide-react';
import { ModalDialog } from '../components/ModalDialog';
import type { Shelf } from './sharing';
import type { ShareEntry } from './preview';
import { applyChange, checkEntry, events, loadTeam, type Change, type Team } from './teamApi';
import '../styles/team.css';

const roles = {owner:['Proprietário',Crown], editor:['Editor',Pencil], reader:['Leitor',Eye]} as const;
const date = new Intl.DateTimeFormat('pt-BR', {dateStyle:'short',timeStyle:'short'});
const actions = {
  add:'Adicionar link', edit:'Editar link', remove:'Remover link', restore:'Restaurar link', permission:'Alterar permissão',
};

type Draft = {change:Change; revision:number; item?:ShareEntry};

export function TeamDialog({row, team, draft, close}: {
  row:Shelf; team:Team; draft:Draft; close:(saved:boolean)=>void;
}) {
  const {change, revision, item} = draft;
  const [title,setTitle] = useState(item?.title ?? '');
  const [url,setUrl] = useState(item?.url ?? '');
  const [preview,setPreview] = useState<ShareEntry>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const editing = change.action === 'add' || change.action === 'edit';
  const changed = revision !== row.revision || team.role === 'reader' ||
    (change.action === 'restore' && !team.history.some(event => event.id === change.event.id && event.removed)) ||
    (change.action === 'permission' && (team.editors.includes(change.reader.id) === change.enabled ||
      !row.readers.some(reader => reader.id === change.reader.id && !reader.pending)));
  const shown = preview ?? item;

  async function submit() {
    if (changed || busy) return;
    setError('');
    try {
      if (editing && !preview) {
        setPreview(checkEntry({title,url}));
        return;
      }
      setBusy(true);
      await applyChange(row, team, change, preview);
      close(true);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return <ModalDialog open title={actions[change.action]} onClose={() => { if (!busy) close(false); }}
    footer={<>
      <button className="btn btn-ghost" disabled={busy} onClick={() => close(false)}>Cancelar</button>
      {preview && <button className="btn btn-secondary" disabled={busy} onClick={() => {
        setPreview(undefined); setError('');
      }}>Corrigir</button>}
      <button className={'btn ' + (change.action === 'remove' ? 'btn-danger' : 'btn-primary')}
        disabled={busy || changed || (editing && (!title.trim() || !url.trim()))} onClick={() => void submit()}>
        {editing && !preview ? <><Eye size={16}/>Revisar link</> : <><Check size={16}/>Confirmar alteração</>}
      </button>
    </>}>
    <div className="team-section">
      <strong>{row.title} · v{revision}</strong>
      {change.action === 'permission' ? <>
        <p>{change.enabled ? 'Tornar editor' : 'Voltar a leitor'} · {change.reader.hint}</p>
        <p className="field-hint">{change.enabled
          ? 'A pessoa poderá adicionar, editar e remover links para todos. O controle dos acessos continua com você.'
          : 'A pessoa continuará com acesso à estante, sem poder alterar os links.'}</p>
      </> : <>
        {editing && !preview ? <>
          <label className="field-group"><span className="field-label">Título do link</span>
            <input className="text-input" maxLength={180} value={title} onChange={e => setTitle(e.target.value)}/>
          </label>
          <label className="field-group"><span className="field-label">Endereço</span>
            <input className="text-input" type="url" autoComplete="off" placeholder="https://" value={url}
              maxLength={2048} onChange={e => setUrl(e.target.value)}/>
          </label>
          <p className="field-hint">Use HTTP ou HTTPS sem credenciais, parâmetros, fragmentos ou dados pessoais no caminho.</p>
        </> : shown && <div className="team-preview">{shown.title}<small>{shown.url}</small></div>}
        <p className="field-hint">A alteração vale para todos nesta estante compartilhada. Seu @usuário pode aparecer no histórico. Cópias locais continuam independentes.</p>
        {(change.action === 'remove' || (change.action === 'edit' && preview && preview.url !== item?.url)) &&
          <p className="share-warning"><CircleAlert size={16}/> Esta ação pode excluir a conversa da obra. Restaurar o link não recupera os comentários.</p>}
      </>}
      {changed && <p role="alert" className="share-warning"><CircleAlert size={16}/> A versão ou sua permissão mudou. Guarde seu texto e reabra a edição.</p>}
      {error && <p role="alert" className="field-error"><CircleAlert size={16}/>{error}</p>}
    </div>
  </ModalDialog>;
}

export function TeamPanel({row,team,choose}: {row:Shelf; team:Team; choose:(change:Change)=>void}) {
  const [label,Icon] = roles[team.role];
  const editable = team.role !== 'reader';
  const owner = team.role === 'owner';
  const accepted = row.readers.filter(reader => !reader.pending);
  return <>
    <div className="share-actions">
      <span className="social-success"><Icon size={16}/> {label}</span>
      {editable && <button className="btn btn-primary" onClick={() => choose({action:'add'})}>
        <Plus size={16}/>Adicionar link
      </button>}
    </div>
    {owner && <details>
      <summary><ShieldCheck size={16}/> Permissões ({accepted.length})</summary>
      <p className="field-hint">Em Gerenciar leitores, convide pessoas ou remova o acesso. Após o aceite, você pode conceder edição aqui.</p>
      {accepted.map(reader => {
        const editor = team.editors.includes(reader.id);
        return <div className="reader-line" key={reader.id}>
          <span>{reader.hint}</span>
          <span className="field-hint">{editor ? <><Pencil size={14}/>Editor</> : <><Eye size={14}/>Leitor</>}</span>
          <button className="btn btn-secondary btn-sm" onClick={() => choose({action:'permission',reader,enabled:!editor})}>
            {editor ? 'Voltar a leitor' : 'Tornar editor'}
          </button>
        </div>;
      })}
    </details>}
    <div className="team-list" role="list" aria-label="Links e autoria">
      {row.items.map(({title,url},index) => <div key={index} className="team-row" role="listitem">
        <div><a href={url} target="_blank" rel="noopener noreferrer">{title} <ExternalLink size={14}/></a>
          <small>{url}</small>
          <small>{team.authors[index] ? 'Adicionado por @' + team.authors[index] : 'Autoria indisponível'}</small>
        </div>
        {editable && <div className="team-tools">
          <button className="btn btn-icon btn-secondary" title="Editar link" aria-label={'Editar link ' + title}
            onClick={() => choose({action:'edit',index})}><Pencil size={16}/></button>
          <button className="btn btn-icon btn-danger" disabled={row.items.length < 2}
            title={row.items.length < 2 ? 'Mantenha ao menos um link' : 'Remover link'} aria-label={'Remover link ' + title}
            onClick={() => choose({action:'remove',index})}><Trash2 size={16}/></button>
        </div>}
      </div>)}
    </div>
    <details>
      <summary><History size={16}/> Histórico ({team.history.length})</summary>
      <p className="field-hint">Últimas 50 alterações. Só o proprietário pode restaurar os links disponíveis neste histórico.</p>
      {!team.history.length && <p className="field-hint">Nenhuma alteração registrada.</p>}
      <div className="team-list">
        {team.history.map(event => <div key={event.id} className="team-row">
          <div>{event.actor ? '@' + event.actor : 'Participante'} {events[event.action]}
            {event.title && <strong> · {event.title}</strong>}
            <small>{date.format(new Date(event.at))}</small>
          </div>
          {owner && event.removed && <button className="btn btn-secondary" onClick={() => choose({action:'restore', event})}>
            <RotateCcw size={16}/>Restaurar
          </button>}
        </div>)}
      </div>
    </details>
  </>;
}

export function Collaboration({row,reload, showRole}: {row:Shelf; reload:()=>void; showRole?:boolean}) {
  const [open,setOpen] = useState(false);
  const [team,setTeam] = useState<Team>();
  const [draft,setDraft] = useState<Draft>();
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const [refresh,setRefresh] = useState(0);
  useEffect(() => {
    if (!open && !showRole) return;
    let active = true;
    loadTeam(row).then(next => {
      if (active) { setTeam(next); setError(''); }
    }).catch(e => {
      if (active) { setTeam(undefined); setDraft(undefined); setError(e.message); }
    });
    return () => { active = false; };
  },[row,open,refresh,showRole]);

  function choose(change:Change) {
    setNotice('');
    const item = 'index' in change ? row.items[change.index] :
      change.action === 'restore' ? change.event.removed ?? undefined : undefined;
    setDraft({change,revision:row.revision,item});
  }

  const [label,Icon] = roles[team?.role ?? 'reader'];
  if (showRole && !error && (!team || team.revision !== row.revision || team.role === 'reader')) {
    return team?.revision === row.revision ? <span className="social-success"><Icon size={16}/> {label}</span> : null;
  }
  return <div className="team-section">
    {showRole && !open && team?.revision === row.revision && <span className="social-success"><Icon size={16}/> {label}</span>}
    <button className="btn btn-secondary" aria-expanded={open} onClick={() => {
      setOpen(!open); if (!showRole) setTeam(undefined); setNotice(''); setError(''); setDraft(undefined);
    }}>
      <Users size={16}/>Colaboração{open ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
    </button>
    {open && <>
      {notice && <p className="share-success" role="status"><CircleCheck size={16}/> {notice}</p>}
      {error ? <div className="share-actions">
        <p className="field-error" role="alert"><CircleAlert size={16}/>{error}</p>
        <button className="btn btn-secondary" onClick={() => {setError('');reload();}}>
          <RefreshCw size={16}/>Atualizar
        </button>
      </div> : team?.revision === row.revision
        ? <TeamPanel row={row} team={team} choose={choose}/>
        : <p className="field-hint" role="status">Consultando permissões…</p>}
      {draft && team && <TeamDialog row={row} team={team} draft={draft} close={saved => {
        setDraft(undefined);
        if (!saved) return;
        setNotice('Alteração confirmada pelo Tomo.');
        setTeam(undefined);
        if (draft.change.action === 'permission') setRefresh(value => value + 1);
        else reload();
      }}/>}
    </>}
  </div>;
}
