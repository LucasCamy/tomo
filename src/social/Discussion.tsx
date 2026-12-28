import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown, ChevronUp, CircleAlert, CircleCheck, Flag, Heart, Lightbulb, MessageCircle,
  MessageCircleOff, Pencil, RefreshCw, Reply, Send, ThumbsUp, Trash2,
} from 'lucide-react';
import { SelectDropdown } from '../components/SelectDropdown';
import { DiscussionBody } from './DiscussionBody';
import {
  changeDiscussion, getDiscussion, groupComments, type Change, type Comment,
  type DiscussionData, type Reaction, type Topic,
} from './discussionApi';
import type { Shelf } from './sharing';

const ReportDialog = lazy(() => import('./AdminReportDialog'));
const reactions = [
  ['like', 'Gostei', ThumbsUp], ['love', 'Adorei', Heart], ['insightful', 'Interessante', Lightbulb],
] as const;
const dates = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
type Editor = { kind: 'reply' | 'edit' | 'delete' | 'report'; comment: Comment };
type Mutate = (change: Change, notice?: string) => Promise<boolean>;

function Composer({ edit, reply, cancel, mutate }: {
  edit?: Comment; reply?: Comment; cancel?: () => void; mutate: Mutate;
}) {
  const [body, setBody] = useState(edit?.body ?? '');
  const [spoiler, setSpoiler] = useState(edit?.spoiler ?? false);
  const label = edit ? 'Editar comentário' : reply ? 'Responder a @' + reply.handle : 'Novo comentário';

  async function submit() {
    if (!body.trim()) return;
    const done = await mutate({
      action: edit ? 'edit' : 'add', target: edit?.id ?? reply?.id ?? null,
      body: body.trim(), spoiler,
    }, edit ? 'Comentário atualizado.' : reply ? 'Resposta publicada.' : 'Comentário publicado.');
    if (done) { setBody(''); setSpoiler(false); }
  }

  return <div className="discussion-composer">
    <label className="field-group">
      <span className="field-label">{label}</span>
      <textarea className="text-input" value={body} maxLength={1000} rows={3} autoFocus={!!cancel}
        onChange={e => setBody(e.target.value)} placeholder="Escreva para quem tem acesso à estante…" />
    </label>
    <div className="share-actions">
      <label className="discussion-check">
        <input type="checkbox" checked={spoiler} onChange={e => setSpoiler(e.target.checked)} />
        Contém spoiler
      </label>
      <span className="field-hint">{body.length}/1000</span>
    </div>
    <p className="field-hint">Todos com acesso à estante verão seu nome e @usuário ao comentar.</p>
    <div className="discussion-actions">
      {cancel && <button className="btn btn-secondary" onClick={cancel}>Cancelar</button>}
      <button className="btn btn-primary" disabled={!body.trim()} onClick={() => void submit()}>
        <Send size={15} />{edit ? 'Salvar alteração' : reply ? 'Responder' : 'Comentar'}
      </button>
    </div>
  </div>;
}

function Message({ comment, canPost, active, choose, mutate }: {
  comment: Comment; canPost: boolean; active?: Editor['kind']; choose: (kind?: Editor['kind']) => void; mutate: Mutate;
}) {
  function react(code: Reaction) {
    void mutate({ action: 'react', target: comment.id, body: code === comment.reaction ? '' : code });
  }
  return <article className="discussion-message">
    <header>
      <strong>{comment.name}</strong> @{comment.handle} · {dates.format(new Date(comment.createdAt))}
      {comment.edited && ' · editado'}
    </header>
    <DiscussionBody key={comment.body} body={comment.body} spoiler={comment.spoiler} />
    <div className="discussion-actions">
      {reactions.map(([code, title, Icon]) => <button key={code} className="btn btn-secondary btn-sm"
        title={title} aria-label={title + ' (' + comment.reactions[code] + ')'} aria-pressed={comment.reaction === code}
        disabled={!canPost} onClick={() => react(code)}>
        <Icon size={16} />{comment.reactions[code]}
      </button>)}
      {canPost && <>
        {!comment.parent && <button className="btn btn-secondary btn-sm" onClick={() => choose('reply')}><Reply size={15} />Responder</button>}
        {comment.mine ? <>
          <button className="btn btn-secondary btn-sm" onClick={() => choose('edit')}><Pencil size={15} />Editar</button>
          <button className="btn btn-secondary btn-sm" onClick={() => choose('delete')}><Trash2 size={15} />Excluir</button>
        </> : <button className="btn btn-secondary btn-sm" onClick={() => choose('report')}><Flag size={15} />Denunciar</button>}
      </>}
    </div>
    {(active === 'edit' || active === 'reply') &&
      <Composer key={active} edit={active === 'edit' ? comment : undefined}
        reply={active === 'reply' ? comment : undefined} cancel={() => choose()} mutate={mutate} />}
    {active === 'delete' && <>
      <p className="field-hint">Excluir este comentário para todos? As respostas serão mantidas.</p>
      <div className="discussion-actions">
        <button className="btn btn-secondary" onClick={() => choose()}>Cancelar</button>
        <button className="btn btn-danger" onClick={() => void mutate({ action: 'delete', target: comment.id }, 'Comentário excluído.')}>
          <Trash2 size={15} />Confirmar exclusão
        </button>
      </div>
    </>}
  </article>;
}

function Conversation({ topic, mine }: { topic: Topic; mine: boolean }) {
  const [data, setData] = useState<DiscussionData>();
  const [editor, setEditor] = useState<Editor>();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const panel = useRef<HTMLFieldSetElement>(null);

  const refresh = useCallback(async (change?: Change, message = '') => {
    const current = ++sequence.current;
    setBusy(true);
    setError('');
    setNotice('');
    let sent = false;
    try {
      if (change) {
        await changeDiscussion(topic, change);
        if (current !== sequence.current) return false;
        sent = true;
        setNotice(message);
        if (change.action !== 'react') setEditor(undefined);
        setConfirm(false);
      }
      const result = await getDiscussion(topic);
      if (current !== sequence.current) return false;
      setData(result);
      setEditor(active => active && result.enabled && result.canPost && result.comments.some(c => c.id === active.comment.id)
        ? active : undefined);
    } catch (err) {
      if (current !== sequence.current) return false;
      if (!change || sent) {
        setData(undefined);
        setEditor(undefined);
        setConfirm(false);
      }
      setError((err as Error).message);
    } finally {
      if (current === sequence.current) setBusy(false);
    }
    return sent;
  }, [topic]);

  useEffect(() => {
    void refresh();
    return () => { sequence.current++; };
  }, [refresh]);

  useEffect(() => {
    if (busy || editor || confirm) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && navigator.onLine && !panel.current?.contains(document.activeElement)) void refresh();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [busy, editor, confirm, refresh]);

  const threads = useMemo(() => groupComments(data?.comments ?? []), [data]);
  function message(comment: Comment) {
    return <Message key={comment.id} comment={comment} canPost={!!data?.canPost} mutate={refresh}
      active={editor?.comment.id === comment.id ? editor.kind : undefined}
      choose={kind => setEditor(kind && { kind, comment })} />;
  }
  return <>
    <fieldset ref={panel} className="discussion-panel" disabled={busy} aria-label="Conversa privada">
      <div className="discussion-actions">
        <button className="btn btn-secondary btn-sm" onClick={() => void refresh()}>
          <RefreshCw size={15} />{busy ? 'Atualizando…' : 'Atualizar conversa'}
        </button>
        {mine && data && (data.enabled
          ? <button className="btn btn-secondary btn-sm" onClick={() => setConfirm(true)}>
            <MessageCircleOff size={15} />Desativar comentários
          </button>
          : <button className="btn btn-secondary btn-sm" onClick={() => void refresh({ action: 'enable' }, 'Comentários ativados.')}>
            <MessageCircle size={15} />Ativar comentários
          </button>)}
      </div>
      {confirm && data?.enabled && <>
        <p className="field-hint">Todas as conversas desta estante ficarão ocultas até você reativar os comentários.</p>
        <div className="discussion-actions">
          <button className="btn btn-secondary" onClick={() => setConfirm(false)}>Cancelar</button>
          <button className="btn btn-primary" onClick={() => void refresh({ action: 'disable' })}>Confirmar desativação</button>
        </div>
      </>}
      {error && <p role="alert" className="field-error"><CircleAlert size={16} /> {error}</p>}
      {notice && <p role="status" className="share-success"><CircleCheck size={16} /> {notice}</p>}
      {data && !data.enabled && <p className="share-warning"><MessageCircleOff size={16} /> Comentários desativados nesta estante.</p>}
      {data?.enabled && <>
        {data.canPost ? <Composer mutate={refresh} /> : <p className="field-hint">Crie seu perfil no Social para participar.</p>}
        {!threads.length && <p className="field-hint">Nenhum comentário nesta conversa.</p>}
        {threads.map(({ root, replies }) => <div key={root.id} className="discussion-thread">
          {message(root)}
          {replies.length > 0 && <div className="discussion-replies">{replies.map(message)}</div>}
        </div>)}
      </>}
    </fieldset>
    {editor?.kind === 'report' && <Suspense fallback={<p role="status">Abrindo denúncia…</p>}>
      <ReportDialog handle={editor.comment.handle}
        reportComment={body => changeDiscussion(topic, { action: 'report', target: editor.comment.id, body })}
        close={sent => { setEditor(undefined); if (sent) setNotice('Denúncia enviada para análise.'); }} />
    </Suspense>}
  </>;
}

export function Discussion({ row, initialItem, embedded }: { row: Shelf; embedded?: boolean; initialItem?: number | null }) {
  const [open, setOpen] = useState(() => embedded || initialItem === null || (initialItem !== undefined && !!row.items[initialItem]));
  const [value, setValue] = useState(() => open && initialItem != null ? String(initialItem) : '');
  const topic = useMemo(() => ({
    shelf: row.id, revision: row.revision, item: value === '' ? null : Number(value),
  }), [row.id, row.revision, value]);
  return <div className="discussion">
    {!embedded && <button className="btn btn-secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
      <MessageCircle size={16} />Comentários{open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
    </button>}
    {open && <>
      <SelectDropdown ariaLabel="Conversa" value={value} onChange={setValue} options={[
        { value: '', label: 'Toda a estante' },
        ...row.items.map((item, i) => ({ value: String(i), label: (i + 1) + '. ' + item.title })),
      ]} />
      <Conversation key={value} topic={topic} mine={row.mine} />
    </>}
  </div>;
}
