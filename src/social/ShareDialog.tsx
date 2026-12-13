import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { snapshot, subscribe } from './login';
import { invite } from './sharing';
import { AlertCircle, CircleCheck, Copy, Eye, LockKeyhole } from 'lucide-react';
import { ModalDialog } from '../components/ModalDialog';
import type { CollectionTab, SavedLinkItem } from '../types/shelf';
import { draftFor, reviewShare, shareText, type ShareDraft } from './preview';

interface Props { tab: CollectionTab; items: SavedLinkItem[]; close: () => void }

export function ShareDialog({ tab, items, close }: Props) {
  const [draft, setDraft] = useState(() => draftFor(tab, items));
  const [name, setName] = useState(tab.name);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const {email} = useSyncExternalStore(subscribe,snapshot);
  const [recipient,setRecipient] = useState('');
  const [sending,setSending] = useState(false);
  const [sent,setSent] = useState(false);
  const textRef = useRef<HTMLPreElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const previousStep = useRef(false);
  const count = draft.filter(row => row.selected).length;

  useEffect(() => {
    if (previousStep.current === Boolean(preview)) return;
    previousStep.current = Boolean(preview);
    if (preview) textRef.current?.focus();
    else nameRef.current?.focus();
  }, [preview]);

  function change(index: number, patch: Partial<ShareDraft>) {
    setError('');
    setDraft(rows => rows.map((row, i) => i === index ? { ...row, ...patch } : row));
  }

  function review() {
    setError('');
    try { setPreview(shareText(reviewShare(name, draft))); }
    catch (e) { setError(e instanceof Error ? e.message : 'Revise os links selecionados.'); }
  }

  async function copy() {
    setError('');
    try { await navigator.clipboard.writeText(preview); setCopied(true); }
    catch { setError('Não foi possível copiar. Selecione o texto da prévia para copiar manualmente.'); }
  }

  async function send() {
    setError('');
    setSending(true);
    try {
      await invite(recipient,reviewShare(name,draft));
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível confirmar o convite.');
    } finally { setSending(false); }
  }

  return <ModalDialog open title={preview ? 'Prévia da coleção' : 'Preparar compartilhamento'}
    onClose={() => { if (!sending) close(); }} footer={sent ? <button className="btn btn-primary" onClick={close}>Concluir</button> : <>
      <button className="btn btn-secondary" disabled={sending} onClick={() => {
        if (!preview) return close();
        setPreview(''); setCopied(false); setError('');
      }}>{preview ? 'Voltar' : 'Cancelar'}</button>
      {preview
        ? <button className="btn btn-primary" onClick={copy}>{copied ? <CircleCheck size={16}/> : <Copy size={16}/>}
            {copied ? 'Texto copiado' : 'Copiar texto'}</button>
        : <button className="btn btn-primary" disabled={!count || count > 50} onClick={review}>
            <Eye size={16}/> Revisar seleção ({count})
          </button>}
    </>}>
    <div className="sync-section share-draft">
      <p className="field-hint"><LockKeyhole size={14} aria-hidden="true"/> {preview
        ? 'Confira o texto antes de copiar. Quem receber uma cópia poderá guardá-la.'
        : 'Rascunho local. Só o nome da coleção, os títulos e os endereços escolhidos entram na prévia. Sua estante permanece intacta.'}</p>
      {preview ? <pre ref={textRef} tabIndex={0} className="share-text" aria-label="Texto para copiar">{preview}</pre> : <>
        <label className="field-group"><span className="field-label">Nome da coleção</span>
          <input ref={nameRef} className="text-input" value={name} maxLength={80} onChange={e => { setName(e.target.value); setError(''); }}/>
        </label>
        <p className="field-hint">Selecione até 50 links desta aba. Confira se os títulos e caminhos revelam informações pessoais.</p>
        <div className="share-list">
          {draft.map((row, i) => <div key={i} className="share-row">
            <label className="share-choice">
              <input type="checkbox" checked={row.selected} disabled={!row.selected && count >= 50} onChange={e => change(i, {selected:e.target.checked})}/>
              <span>{row.title || 'Link ' + (i + 1)}</span>
            </label>
            {row.selected && <>
              {row.removed && <p className="field-hint share-warning"><AlertCircle size={14}/> Endereço original simplificado para proteger sua privacidade. Confira se o link ainda funciona.</p>}
              <label className="field-group"><span className="field-label">Título da cópia</span>
                <input className="text-input" maxLength={180} value={row.title} onChange={e => change(i, {title:e.target.value})}/>
              </label>
              <label className="field-group"><span className="field-label">Endereço da cópia</span>
                <input className="text-input" type="url" value={row.url} onChange={e => change(i, {url:e.target.value})}/>
              </label>
            </>}
          </div>)}
        </div>
      </>}
      {preview && (sent ? <p role="status" className="share-success"><CircleCheck size={16}/> Convite criado para {recipient.trim()}. Acompanhe ou revogue em Social.</p>
        : email ? <form className="private-shelf" onSubmit={event => { event.preventDefault(); if (!sending) void send(); }}>
          <label className="field-group"><span className="field-label">E-mail Google do convidado</span>
            <input className="text-input" type="email" required maxLength={254} value={recipient} disabled={sending}
              onChange={e => { setRecipient(e.target.value); setError(''); }}/>
          </label>
          <p className="field-hint">Ao convidar, esta cópia vai para o servidor do Tomo. O convite aparece na aba Social da conta habilitada no piloto. Não enviamos e-mail. O leitor pode guardar os links.</p>
          <button type="submit" className="btn btn-primary" disabled={sending || !recipient.trim()}>
            <LockKeyhole size={15}/> {sending ? 'Enviando…' : 'Convidar para leitura'}
          </button>
        </form> : <p className="field-hint">Para convidar um leitor, entre em Contas e backup e escolha Social. A cópia em texto funciona sem conta.</p>)}
      {error && <p className="field-error" role="alert"><AlertCircle size={16}/>{error}</p>}
      {copied && <p className="share-success" role="status"><CircleCheck size={16}/> Copiado para a área de transferência.</p>}
    </div>
  </ModalDialog>;
}
