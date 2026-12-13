import { useSyncExternalStore } from 'react';
import { CircleAlert, CircleCheck, LockKeyhole, LogIn, LogOut } from 'lucide-react';
import { signIn, signOut, snapshot, subscribe } from './login';
import { UsersRound } from 'lucide-react';

export function SocialPanel({ extension, onOpen }: { extension: boolean; onOpen: () => void }) {
  const { busy, email, error } = useSyncExternalStore(subscribe, snapshot);
  return (
    <section className="sync-section" aria-label="Tomo Social">
      <h3 className="shortcuts-section-title">Tomo Social</h3>
      <p className="field-hint">
        O piloto é opcional e exclusivo para convidados. Entrar ou sair não altera a sincronização do Drive.
        Só os links que você escolher compartilhar ficam disponíveis para o convidado.
      </p>
      {email ? (
        <div role="status" className="sync-alert sync-alert--success">
          <strong className="sync-alert-head"><CircleCheck size={16} aria-hidden="true" /> Conta conectada</strong>
          <span>{email}</span>
        </div>
      ) : (
        <p className="field-hint">
          Ao entrar, o Tomo recebe seu e-mail e perfil do Google para identificar sua conta.
          <a href="https://tomo.cloudlane.com.br/privacidade.html" target="_blank" rel="noreferrer"> Política de privacidade</a>
        </p>
      )}
      {error && <div role="alert" className="sync-alert sync-alert--warning">
        <strong className="sync-alert-head"><CircleAlert size={16} aria-hidden="true" /> {error}</strong>
      </div>}
      <button type="button" className="btn btn-secondary" onClick={onOpen}><UsersRound size={16}/>Abrir área social</button>
      <button type="button" className={email ? 'btn btn-secondary' : 'btn btn-primary'}
        disabled={busy} onClick={() => void (email ? signOut() : signIn(extension))}>
        {email ? <LogOut size={16} aria-hidden="true" /> : <LogIn size={16} aria-hidden="true" />}
        {busy ? 'Aguarde…' : email ? 'Sair do social' : 'Entrar com Google'}
      </button>
      <p className="field-hint"><LockKeyhole size={13} aria-hidden="true" /> A sessão dura até uma hora e termina ao recarregar ou fechar esta aba.</p>
    </section>
  );
}
