import { useState } from 'react';
import { CircleAlert, CircleCheck, Cloud, Download, Upload } from 'lucide-react';
import { parseAndValidateBackupJson } from '../lib/backup';
import { exportShelfBackupJson, importShelfBackupJson } from '../lib/db';
import { downloadDriveSnapshot, findLatestDriveSnapshot, uploadDriveSnapshot } from '../lib/drive';

const scope = 'https://www.googleapis.com/auth/drive.appdata';

interface GoogleAuth {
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

export function DrivePanel() {
  const [loaded, setLoaded] = useState(false);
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
      <h3 className="shortcuts-section-title">Google Drive · Cópia manual</h3>
      <p className="field-hint">Opcional. O Tomo acessa apenas sua pasta privada de dados do app. Escolha a conta a cada operação. Fechar este painel descarta a prévia.</p>
      {!loaded ? (
        <button type="button" className="btn btn-secondary" disabled={busy}
          onClick={() => run(async () => { await loadAuth(); setLoaded(true); })}>
          <Cloud size={16} aria-hidden="true" /> Carregar conexão com o Google
        </button>
      ) : preview ? (
        <>
          <strong>{preview.label}</strong>
          <p className="field-hint">{preview.upload
            ? 'O envio inclui links, notas, progresso e capas. Cada cópia ocupa espaço e mantém as anteriores.'
            : 'A mesclagem mantém links locais ausentes na cópia e usa os dados mais recentes de links repetidos. Exporte o JSON local antes de continuar.'}</p>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run(confirm)}>
            {preview.upload ? 'Escolher conta e enviar cópia' : 'Mesclar nesta estante'}
          </button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => { setPreview(undefined); setMessage(''); }}>Cancelar</button>
        </>
      ) : (
        <>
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
