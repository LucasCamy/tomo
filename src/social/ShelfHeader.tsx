import { useContext, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  BookOpen, CircleAlert, CircleUserRound, Clock, ExternalLink, Eye, List, MessageCircle,
  Pause, Pencil, Pin, PinOff, Radio, RefreshCw, ShieldOff, Star, Users, UsersRound, X,
} from 'lucide-react';
import { AutoPublish } from './AutoPublish';
import { Collaboration } from './Collaboration';
import { Discussion } from './Discussion';
import { InteractionBar } from './Interactions';
import { LinkedContext } from './LinkedShelves';
import { MoreActions } from './MoreActions';
import { OwnerTools } from './OwnerTools';
import { Audience } from './Publication';
import { SharedWork } from './SharedWork';
import { ShelfCopy } from './ShelfCopy';
import { VisibilityControls } from './VisibilityControls';
import { received } from './linked';
import { updatePin } from './pins';
import type { Shelf } from './sharing';

const labels = {
  links: 'Links da estante', team: 'Colaboração', readers: 'Gerenciar leitores',
  comments: 'Comentários', visibility: 'Visibilidade e destaque', publish: 'Publicação automática',
};

type Props = {
  row: Shelf; reload: () => void; preview?: boolean; initialItem?: number | null; expandLinks?: boolean;
  onNotice?: (message:string) => void; onDelete?: () => void; openProfile?: (handle:string) => void;
  heading?: Ref<HTMLHeadingElement>; children?: ReactNode;
};

export function ShelfHeader({row,reload,preview,initialItem,expandLinks,onNotice,onDelete,openProfile,heading,children}: Props) {
  const linked = useContext(LinkedContext);
  const inside = !!heading;
  const pin = linked?.pinned?.find(p => p.row.id === row.id);
  const [panel,show] = useState<keyof typeof labels | undefined>(
    initialItem !== undefined ? 'comments' : expandLinks ? 'links' : undefined);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const close = useRef<HTMLButtonElement>(null);
  const specific = !row.visibility || row.visibility === 'specific';
  const owner = row.mine && !preview;
  const binding = owner && linked?.prefs?.bindings[row.id];
  const paused = binding && (linked?.issues?.[row.id] || linked?.error || binding.revision !== row.revision);
  const toggle = (next:keyof typeof labels) => {
    show(panel === next ? undefined : next);
    if (panel !== next) requestAnimationFrame(() => close.current?.focus());
  };
  async function changePin() {
    if (!linked || busy) return;
    setBusy(true);
    setError('');
    try {
      await updatePin(linked.session,row,pin ? 'unpin' : 'pin');
      if (!pin) linked.open(row.id);
      else if (inside) linked.open('');
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); }
  }
  const links = <button className="btn btn-secondary" aria-expanded={panel === 'links'} onClick={() => toggle('links')}>
    <List size={16}/>Ver links</button>;
  return <>
    <div className="publication-title">
      <div>
        {inside ? <h1 tabIndex={-1} ref={heading}>{row.title}</h1> : <h3>{row.title}</h3>}
        <div className="publication-meta">
          {!row.mine && row.owner && <span>@{row.owner.handle}</span>}
          <span>{row.count} {row.count === 1 ? 'obra' : 'obras'}</span>
          {(owner || inside) && <span>Versão {row.revision}</span>}
          {(owner || !specific) && <Audience visibility={row.visibility}/>}
          {row.pending && <span className="share-warning"><Clock size={14}/>Convite recebido</span>}
          {pin && !inside && <span className="social-success"><Pin size={14}/>Fixada</span>}
          {inside && (pin?.role === 'editor' ? <span><Pencil size={14}/>Editor</span> : <span><Eye size={14}/>Leitor</span>)}
          {row.featured && <span className="social-success"><Star size={14}/>Em destaque</span>}
          {binding && (paused ? <span className="share-warning"><Pause size={14}/>Publicação pausada</span>
            : <span className="social-success"><Radio size={14}/>Publicação automática</span>)}
        </div>
      </div>
      {inside && <button className="btn btn-icon btn-ghost" title="Atualizar" aria-label="Atualizar estante" onClick={reload}>
        <RefreshCw size={17}/></button>}
      {!preview && !row.pending && (owner || specific) && <MoreActions label={row.title}>
        {pin && !inside && links}
        {!owner && row.owner && linked && <button onClick={() => (openProfile ?? linked.viewProfile)(row.owner!.handle)}>
          <CircleUserRound/>Ver perfil do autor</button>}
        {specific && <button onClick={() => toggle('comments')}><MessageCircle/>{labels.comments}</button>}
        {row.visibility === 'specific' && pin?.role !== 'reader' &&
          <button onClick={() => toggle('team')}><Users/>{labels.team}</button>}
        {owner && <>
          {specific && <button onClick={() => toggle('readers')}><UsersRound/>{labels.readers} ({row.readers.length})</button>}
          <button onClick={() => toggle('visibility')}><Eye/>{labels.visibility}</button>
          <button onClick={() => toggle('publish')}><Radio/>{labels.publish}</button>
          <button className="is-danger" onClick={() => {show(undefined);onDelete?.();}}><ShieldOff/>Excluir publicação</button>
        </>}
        {pin && <button disabled={busy} onClick={() => void changePin()}><PinOff/>Desafixar</button>}
      </MoreActions>}
    </div>
    {!row.pending && !!row.items.length && <div className="publication-actions">
      {children}
      {!inside && pin && linked && <button className="btn btn-primary" onClick={() => linked.open(row.id)}>
        <BookOpen size={16}/>Abrir estante</button>}
      {!preview && linked && received(row) && !pin &&
        <button className="btn btn-primary" disabled={busy || !linked.pinned || !!linked.error} onClick={() => void changePin()}>
          <Pin size={16}/>Fixar</button>}
      {!inside && !pin && links}
      {!preview && !owner && <ShelfCopy key={row.revision} row={row} reload={reload}/>}
      {row.visibility === 'public' && <InteractionBar id={row.id} title={row.title}/>}
    </div>}
    {error && <p className="field-error" role="alert"><CircleAlert size={16}/>{error}</p>}
    {panel && !row.pending && <section className="publication-panel" aria-label={labels[panel]}>
      <div className="share-actions">
        <strong>{labels[panel]}</strong>
        <button className="btn btn-ghost btn-icon" ref={close} aria-label={'Fechar ' + labels[panel]}
          onClick={() => show(undefined)}><X size={16}/></button>
      </div>
      {panel === 'links' && <ul>{row.items.map(({title,url},index) => <li key={index}>
        {preview || row.mine ? <>
          <a href={url} target="_blank" rel="noopener noreferrer">{title} <ExternalLink size={13}/></a>
          <div className="field-hint">{url}</div>
        </> : <SharedWork key={row.revision} row={row} index={index} reload={reload} inline/>}
      </li>)}</ul>}
      {!preview && specific && panel === 'comments' && <Discussion embedded key={row.revision} row={row} initialItem={initialItem}/>}
      {!preview && row.visibility === 'specific' && panel === 'team' && <Collaboration row={row} reload={reload}/>}
      {owner && panel === 'visibility' && <VisibilityControls key={row.revision} row={row} reload={reload} onNotice={onNotice}/>}
      {owner && panel === 'readers' && <OwnerTools key={row.revision} row={row} reload={reload}/>}
      {owner && panel === 'publish' && <AutoPublish row={row} reload={reload}/>}
    </section>}
  </>;
}
