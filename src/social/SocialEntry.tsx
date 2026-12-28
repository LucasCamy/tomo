import { useState, useSyncExternalStore } from 'react';
import { CircleCheck, ExternalLink, LogIn } from 'lucide-react';
import { signIn, snapshot, subscribe, supportsSocialLogin } from './login';

export function SocialEntry({ extension }: { extension: boolean }) {
  const [remember, setRemember] = useState(true);
  const { busy, deleted } = useSyncExternalStore(subscribe, snapshot);
  if (!supportsSocialLogin(extension)) return <>
    <p className="field-hint">
      Esta instalação antiga não permite entrar pelo Google. Abra o Tomo Web e escolha Social.
      Os links desta extensão continuam aqui.
    </p>
    <a className="btn btn-primary" href="https://tomo.cloudlane.com.br/" target="_blank" rel="noreferrer">
      <ExternalLink size={17} />Abrir Tomo Web
    </a>
  </>;
  return <>
    {deleted && <p role="status" className="social-success">
      <CircleCheck size={17} />Conta social excluída. Sua estante local e o Drive continuam intactos.
    </p>}
    <label className="share-choice">
      <input type="checkbox" checked={remember} disabled={busy} onChange={event => setRemember(event.target.checked)}/>
      Manter conectado por 30 dias neste dispositivo
    </label>
    <p className="field-hint">Em um computador compartilhado, desmarque para entrar só nesta aba.</p>
    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void signIn(extension, remember)}>
      <LogIn size={17} />{busy ? 'Conectando…' : 'Entrar com Google'}
    </button>
  </>;
}
