import { available, grant, type Account } from './driveSession';
import { useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, Cloud, Download, Upload } from 'lucide-react';
import { parseAndValidateBackupJson } from '../lib/backup';
import { exportShelfBackupJson, importShelfBackupJson } from '../lib/db';
import { downloadDriveSnapshot, findLatestDriveSnapshot, uploadDriveSnapshot } from '../lib/drive';

import { inspectAccount } from '../sync/auto';
import type { useDriveSync } from '../sync/useDriveSync';
import { Recovery } from '../sync/ExtensionPair';

const scope = 'https://www.googleapis.com/auth/drive.appdata';

interface GoogleAuth {
  initCodeClient(options: {
    client_id: string;
    scope: string;
    include_granted_scopes: false;
    select_account: true;
    ux_mode: 'popup';
    callback: (response: { code?: string }) => void;
    error_callback: () => void;
  }): { requestCode(): void };
  initTokenClient(options: {
    client_id: string;
    scope: string;
    include_granted_scopes: false;
    prompt: 'select_account';
    callback: (response: { access_token?: string; scope?: string }) => void;
    error_callback: () => void;
  }): { requestAccessToken(): void };
}

function getAuth() {
  return (window as Window & { google?: { accounts?: { oauth2?: GoogleAuth } } })
    .google?.accounts?.oauth2;
}

async function loadAuth() {
  if (getAuth()) return;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => getAuth() ? resolve() : reject();
    script.onerror = () => { script.remove(); reject(); };
    document.head.append(script);
  });
}

function authorize(auth: GoogleAuth): Promise<string> {
  return new Promise((resolve, reject) => {
    const cancel = () => reject(new Error('Autorização cancelada ou indisponível. Tente novamente.'));
    auth.initTokenClient({
      client_id: import.meta.env.VITE_TOMO_GOOGLE_CLIENT_ID,
      scope,
      include_granted_scopes: false,
      prompt: 'select_account',
      callback: response => {
        if (response.access_token && response.scope?.split(' ').includes(scope)) {
          resolve(response.access_token);
        } else cancel();
      },
      error_callback: cancel,
    }).requestAccessToken();
  });
}

async function chooseAccount(remember: boolean): Promise<Account> {
  const auth = getAuth()!;
  if (!remember) return inspectAccount(await authorize(auth));
  const code = await new Promise<string>((resolve, reject) => {
    const cancel = () => reject(new Error('Autorização cancelada ou indisponível.'));
    auth.initCodeClient({
      client_id: import.meta.env.VITE_TOMO_GOOGLE_CLIENT_ID, scope,
      select_account: true, include_granted_scopes: false, ux_mode: 'popup',
      callback: result => result.code ? resolve(result.code) : cancel(), error_callback: cancel,
    }).requestCode();
  });
  const access = await grant('exchange', code);
  return { ...await inspectAccount(access.token), ...access };
}

export function DrivePanel({ drive }: { drive: ReturnType<typeof useDriveSync> }) {
  const [account, setAccount] = useState<Account>();
  const [code, setCode] = useState('');
  const paired = Boolean(drive.prefs?.code);
  const [loaded, setLoaded] = useState(Boolean(getAuth()));
  const [ready, setReady] = useState<boolean>();
  const [remember, setRemember] = useState(true);
  useEffect(() => {
    if (loaded) void available().then(setReady);
  }, [loaded]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState<{ json: string; label: string; upload: boolean }>();
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFailed(false);
    setMessage('');
    try {
      await action();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error && !(error instanceof TypeError)
        ? error.message : 'Não foi possível acessar o Drive. Verifique a conexão e tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  async function prepare(upload: boolean) {
    const json = upload ? (await exportShelfBackupJson()).jsonString : await readLatest();
    const backup = parseAndValidateBackupJson(json);
    const date = new Date(backup.exportedAt).toLocaleString('pt-BR');
    setPreview({ json, upload, label: `${backup.tabs.length} abas · ${backup.items.length} links · ${date}` });
  }

  async function readLatest() {
    const token = await authorize(getAuth()!);
    const file = await findLatestDriveSnapshot(token);
    if (!file) throw new Error('Nenhuma cópia do Tomo nesta conta.');
    return downloadDriveSnapshot(token, file.id);
  }

  async function confirm() {
    if (!preview) return;
    if (preview.upload) {
      const token = await authorize(getAuth()!);
      await uploadDriveSnapshot(token, preview.json);
      setMessage('Cópia salva no Drive.');
    } else {
      const result = await importShelfBackupJson(preview.json, 'merge');
      setMessage(`Mesclagem concluída. Novos links: ${result.itemsImported}. Atualizados: ${result.itemsUpdated}.`);
    }
    setPreview(undefined);
  }

  return (
    <section className="sync-section" aria-label="Google Drive">
      <h3 className="shortcuts-section-title">Google Drive · Sincronização</h3>
      <p className="field-hint">Se você já conectou o Google pela extensão, escolha a mesma conta aqui e deixe o código vazio. Para ver capas externas offline, use Incorporar capas externas na extensão.</p>
      <p className="field-hint">O Tomo usa só a pasta privada do app. <a href="/privacidade.html" target="_blank" rel="noreferrer">Política de privacidade</a>. A sincronização acontece enquanto o Tomo está aberto. Sem conexão, as alterações ficam no dispositivo.</p>
      {drive.prefs?.enabled && (
        <>
          <div role="status" className={`sync-alert sync-alert--${drive.warning || !drive.active ? 'warning' : 'success'}`}>
            <strong className="sync-alert-head">
              {drive.warning || !drive.active ? <CircleAlert size={16} /> : <CircleCheck size={16} />}
              {drive.warning || (!drive.active ? 'Reconecte para retomar' : drive.working ? 'Sincronizando…' : 'Sincronização ativa')}
            </strong>
            <span>{drive.prefs.label} · {paired ? 'Com extensão' : 'Somente web'}</span>
            {drive.prefs.last && <span>Última troca com o Drive em {new Date(drive.prefs.last).toLocaleString('pt-BR')}</span>}
          </div>
          {drive.active && <button className="btn btn-secondary" disabled={drive.working || busy} onClick={drive.refresh}>Sincronizar agora com o Drive</button>}
          <button className="btn btn-secondary" disabled={busy} onClick={() => run(async () => {
            await drive.stop(); setAccount(undefined); setCode('');
          })}>Desativar sem apagar dados</button>
        </>
      )}
      {!loaded ? (
        <button type="button" className="btn btn-secondary" disabled={busy}
          onClick={() => run(async () => { await loadAuth(); setLoaded(true); })}>
          <Cloud size={16} aria-hidden="true" /> Carregar conexão com o Google
        </button>
      ) : account ? (
        <>
          <strong>{account.label}</strong>
          <p className="field-hint">{account.id ? 'Reconexão automática por até 30 dias neste dispositivo.' : 'Conexão temporária. Será preciso reconectar ao reabrir ou quando o acesso expirar.'}</p>
          <span>{account.local} links neste navegador · {account.remote} na sincronização</span>
          <p className="field-hint">Vamos unir as estantes e guardar uma cópia local anterior à ativação. Links, progresso, capas e notas serão enviados ao Drive. Após a união, exclusões também se propagam. Use sempre esta conta neste perfil.</p>
          {paired ? <span>A extensão continuará pareada.</span> : (
            <>
              <label className="field-label" htmlFor="extension-code">Código da extensão (opcional)</label>
              <input className="text-input" id="extension-code" autoComplete="off" value={code} onChange={e => setCode(e.target.value.trim())} placeholder="Deixe vazio no celular" />
              <p className="field-hint">Use um código somente para parear uma extensão sem login direto no mesmo perfil do Chrome. Nunca cole códigos de terceiros.</p>
            </>
          )}
          <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => {
            await drive.start(account, drive.prefs?.code || code); setAccount(undefined); setCode('');
          })}>{code ? 'Parear e sincronizar estantes' : 'Ativar sincronização'}</button>
          <button className="btn btn-secondary" disabled={busy} onClick={() => setAccount(undefined)}>Cancelar</button>
        </>
      ) : preview ? (
        <>
          <strong>{preview.label}</strong>
          <p className="field-hint">{preview.upload
            ? 'O envio inclui links, notas, progresso e capas. Cada cópia ocupa espaço e mantém as anteriores.'
            : 'Se a sincronização estiver ativa, as alterações também serão enviadas à conta vinculada. A mesclagem mantém links locais ausentes na cópia e usa os dados mais recentes de links repetidos. Exporte o JSON local antes de continuar.'}</p>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run(confirm)}>
            {preview.upload ? 'Escolher conta e enviar cópia' : 'Mesclar nesta estante'}
          </button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => { setPreview(undefined); setMessage(''); }}>Cancelar</button>
        </>
      ) : (
        <>
          {ready && (!drive.active || !paired) && <label className="field-hint">
            <input type="checkbox" checked={remember} disabled={busy} onChange={e => setRemember(e.target.checked)} />
            Reconectar por até 30 dias neste dispositivo. O servidor do Tomo renova a autorização e guarda a credencial em um cookie criptografado. Os links vão diretamente ao Drive.
          </label>}
          {(!drive.active || !paired) && <button className="btn btn-primary" disabled={busy || drive.working || ready === undefined}
            onClick={() => run(async () => setAccount(await chooseAccount(Boolean(ready && remember))))}>
            {drive.active ? 'Parear extensão' : drive.prefs?.enabled ? 'Reconectar Google Drive' : 'Escolher conta para sincronizar'}
          </button>}
          <Recovery />
          <h3 className="shortcuts-section-title">Cópias manuais independentes</h3>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => run(() => prepare(true))}>
            <Upload size={16} aria-hidden="true" /> Revisar cópia para envio
          </button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => run(() => prepare(false))}>
            <Download size={16} aria-hidden="true" /> Escolher conta e ler última cópia
          </button>
        </>
      )}
      {busy && <p role="status">Aguarde…</p>}
      {message && <div role="status" className={`sync-alert sync-alert--${failed ? 'warning' : 'success'}`}>
        <span className="sync-alert-head">{failed ? <CircleAlert size={16} /> : <CircleCheck size={16} />}{message}</span>
      </div>}
    </section>
  );
}
