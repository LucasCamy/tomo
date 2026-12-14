import { useState } from 'react';
import { CircleAlert, Flag } from 'lucide-react';
import { ModalDialog } from '../components/ModalDialog';
import { cleanHandle, validHandle } from './socialApi';
import { reasons, reportProfile, type ReportReason } from './adminApi';
import '../styles/admin.css';

type Props = { handle: string; close: (sent: boolean) => void } & (
  { self: string; reportComment?: never } | { self?: never; reportComment: (reason: ReportReason) => Promise<void> }
);

export default function ReportDialog({ handle, self, close, reportComment }: Props) {
  const [value, setValue] = useState(handle);
  const [reason, setReason] = useState<ReportReason>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function send() {
    if (busy || !reason) return;
    const target = cleanHandle(value);
    if (!validHandle.test(target) || target === self) return setError('Informe o @usuário de outra pessoa.');
    setBusy(true);
    setError('');
    try {
      if (reportComment) await reportComment(reason);
      else await reportProfile(target, reason);
      close(true);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return <ModalDialog open title={reportComment ? 'Denunciar comentário de @' + handle : handle ? 'Denunciar @' + handle : 'Denunciar usuário'}
    onClose={() => { if (!busy) close(false); }}
    footer={<>
      <button className="btn btn-secondary" disabled={busy} onClick={() => close(false)}>Cancelar</button>
      <button className="btn btn-primary" disabled={busy || !reason || !value.trim()} onClick={() => void send()}>
        <Flag size={16} />{busy ? 'Enviando…' : 'Enviar denúncia'}
      </button>
    </>}>
    <div className="report-form">
      {!handle && <label className="field-group">
        <span className="field-label">Usuário denunciado</span>
        <input className="text-input" placeholder="@usuario" autoComplete="off" autoCapitalize="none"
          spellCheck={false} disabled={busy} value={value} onChange={event => setValue(event.target.value)} />
      </label>}
      <fieldset disabled={busy}>
        <legend className="field-label">Motivo da denúncia</legend>
        {Object.entries(reasons).map(([code, label]) => <label key={code}>
          <input type="radio" name="reason" checked={reason === code}
            onChange={() => setReason(code as ReportReason)} />{label}
        </label>)}
      </fieldset>
      <p className="field-hint">{reportComment
        ? 'O administrador verá o comentário denunciado, os dois @usuários e o motivo.'
        : 'O administrador verá seu @usuário, a pessoa denunciada e o motivo. Para impedir o contato, use também a opção Bloquear.'}</p>
      {error && <p role="alert" className="field-error"><CircleAlert size={16} />{error}</p>}
    </div>
  </ModalDialog>;
}
