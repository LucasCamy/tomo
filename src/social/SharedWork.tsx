import { useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, BookmarkCheck, ExternalLink, Folder, Globe, Plus, Sparkles } from 'lucide-react';
import { buildMonogram } from '../components/LinkCard';
import { ModalDialog } from '../components/ModalDialog';
import { workKey } from '../lib/shelfCopy';
import { extractDomain } from '../lib/progress';
import { openExternalLink } from '../lib/chromeBridge';
import { LinkedContext } from './LinkedShelves';
import { CopyForm } from './ShelfCopy';
import type { Shelf } from './sharing';

type Props = {
  row: Shelf;
  index: number;
  reload: () => void;
  fresh?: boolean;
  inline?: boolean;
};

export function SharedWork({row,index,reload,fresh,inline}: Props) {
  const linked = useContext(LinkedContext);
  const [dialog,setDialog] = useState<'save' | 'copies'>();
  const entry = row.items[index];
  if (!entry || row.pending || row.mine || row.visibility === 'private') return null;
  const {url,title} = entry;
  const domain = extractDomain(url);
  const copies = linked?.copies.get(workKey(url) ?? '') ?? [];
  const saved = copies.length > 0;
  const multiple = copies.length > 1;
  const saveLabel = saved ? 'Salvar em outra aba' : 'Salvar na minha estante';
  const goLabel = multiple ? 'Minhas cópias' : 'Minha cópia';
  const badge = saved && <span className="shared-saved"><BookmarkCheck size={15}/>Já salvo</span>;
  const actions = <>
    {saved && <button type="button" className="btn btn-secondary" aria-label={goLabel + ' de ' + title}
      title={multiple ? 'Escolher uma cópia' : 'Ir para ' + copies[0].tabName}
      onClick={() => multiple ? setDialog('copies') : linked?.goToCopy(copies[0])}>
      {goLabel}<ArrowRight size={16}/>
    </button>}
    <button type="button" className={saved ? 'btn btn-card-tool' : 'btn btn-secondary'}
      title={saveLabel} aria-label={saveLabel + ' · ' + title} onClick={() => setDialog('save')}>
      <Plus size={17}/>{!saved && 'Salvar'}
    </button>
  </>;
  return <>
    {inline ? <div className="shared-list-item">
      <div><a href={url} target="_blank" rel="noopener noreferrer">{title} <ExternalLink size={13}/></a>
        <div className="field-hint">{url}</div>
      </div>
      <div className="shared-actions">{badge}{actions}</div>
    </div> : <article className="link-card shared-work" aria-label={title}>
      <div className="card-cover-wrap">
        <div className="card-cover-fallback" aria-hidden="true">
          <span className="fallback-monogram">{buildMonogram(title)}</span>
        </div>
        {fresh && <span className="shared-fresh"><Sparkles size={14}/>Nova</span>}
      </div>
      <div className="card-content-col">
        <div className="card-body">
          <div className="card-domain-row">
            <span className="domain-chip"><Globe size={13}/><span>{domain}</span></span>
            {badge}
          </div>
          <a className="card-title-link" href={url} target="_blank" rel="noopener noreferrer">{title}</a>
        </div>
        <div className="card-footer shared-actions">
          <button type="button" className="btn btn-primary btn-open" onClick={() => void openExternalLink(url)}>
            <ExternalLink size={16}/>Abrir
          </button>
          {actions}
        </div>
      </div>
    </article>}
    {dialog && createPortal(
      <ModalDialog open title={dialog === 'save' ? 'Salvar na minha estante' : 'Escolher minha cópia'}
        onClose={() => setDialog(undefined)}>
        {dialog === 'save' ? <CopyForm row={row} only={entry} reload={reload} close={() => setDialog(undefined)}/> :
          <div className="copy-options">
            {!saved && <p role="status">A cópia foi removida da sua estante.</p>}
            {copies.map(copy => <button className="btn btn-secondary" type="button" key={copy.id}
              onClick={() => linked?.goToCopy(copy)}>
              <Folder size={16}/><span>{copy.tabName} · {copy.title}</span><ArrowRight size={16}/>
            </button>)}
          </div>}
      </ModalDialog>, document.body)}
  </>;
}
