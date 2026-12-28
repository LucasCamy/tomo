import { useSyncExternalStore } from 'react';
import { CircleAlert, CircleCheck, LockKeyhole, LogOut, UsersRound } from 'lucide-react';
import { signOut, snapshot, subscribe } from './login';
import { SocialEntry } from './SocialEntry';

export function SocialPanel({ extension, onOpen }: { extension: boolean; onOpen: () => void }) {
  const { busy, email, error, remembered } = useSyncExternalStore(subscribe, snapshot);
  return (
    <section className="sync-section" aria-label="Tomo Social">
      <h3 className="shortcuts-section-title">Tomo Social</h3>
      <p className="field-hint">
        O login social é opcional. Entrar ou sair não altera a sincronização do Drive.
        Só os links que você escolher compartilhar ficam disponíveis para o convidado.
      </p>
      {email ? (
        <div role="status" className="sync-alert sync-alert--success">
          <strong className="sync-alert-head"><CircleCheck size={16} aria-hidden="true" /> Conta conectada</strong>
          <span>{email}</span>
        </div>
      ) : (
        <p className="field-hint">
          Na primeira entrada, o Tomo cria sua conta social com seu e-mail verificado e perfil do Google.
          <a href="https://tomo.cloudlane.com.br/privacidade.html" target="_blank" rel="noreferrer"> Política de privacidade</a>
        </p>
      )}
      {error && <div role="alert" className="sync-alert sync-alert--warning">
        <strong className="sync-alert-head"><CircleAlert size={16} aria-hidden="true" /> {error}</strong>
      </div>}
      <button type="button" className="btn btn-secondary" onClick={onOpen}><UsersRound size={16}/>Abrir área social</button>
      {email ? <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void signOut()}>
        <LogOut size={16} aria-hidden="true" />Sair do social
      </button> : <SocialEntry extension={extension} />}
      <p className="field-hint"><LockKeyhole size={13} aria-hidden="true" /> {email ? remembered ? 'Sessão renovada automaticamente por até 30 dias. Use Sair para encerrar neste navegador.' : 'A sessão termina ao recarregar ou fechar esta aba.' : 'O login do Social é independente do Drive.'}</p>
    </section>
  );
}
