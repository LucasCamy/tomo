import { useEffect, useState } from 'react';
import { AlertCircle, CircleCheck, Cloud, Download, RefreshCw } from 'lucide-react';
import { loadShelfState, subscribeShelfUpdates } from '../lib/db';
import { nativeStatus, preview, supported } from './native';
import { coverOrigin, saveCovers } from './covers';

export function NativePanel({ paired }: { paired: boolean }) {
  const [status, setStatus] = useState<Awaited<ReturnType<typeof nativeStatus>>>();
  const [account, setAccount] = useState<Awaited<ReturnType<typeof preview>>>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const { prefs } = status ?? {};
  const problem = error || status?.error;
  useEffect(() => {
    const refresh = () => void nativeStatus().then(setStatus);
    refresh();
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, []);
  async function perform(action: 'preview' | 'start' | 'sync' | 'stop') {
    setError('');
    setBusy(action);
    try {
      if (action === 'preview') { setAccount(await preview()); return; }
      const result = await chrome.runtime.sendMessage({ kind: 'tomo-native', action, owner: account?.owner });
      if (!result) throw new Error('Recarregue o Tomo em chrome://extensions e abra a estante novamente.');
      setStatus(await nativeStatus());
      if (result.error) throw new Error(result.error);
      setAccount(undefined);
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível conectar.'); }
    finally { setBusy(''); }
  }
  if (!supported()) return <div className="sync-alert">
    <strong><AlertCircle size={16}/> Instalação por pasta</strong>
    <p>Este ID não tem login direto. Continue usando o pareamento abaixo ou exporte o JSON e instale a versão com ID fixo em outra pasta. Confira os links antes de desativar a antiga.</p>
  </div>;
  return <>
    <p className="field-hint">Use o perfil do Chrome para sincronizar em segundo plano, mesmo com o Tomo Web fechado. Sem conexão, suas alterações ficam neste dispositivo. <a href="https://tomo.cloudlane.com.br/privacidade.html" target="_blank" rel="noreferrer">Política de privacidade</a></p>
    {prefs?.enabled && <div className="sync-alert">
      <strong><Cloud size={16}/> {prefs.label}</strong>
      <span>Sincronização direta ativa enquanto o Chrome estiver em execução.</span>
      <span>{prefs.last ? 'Última sincronização em ' + new Date(prefs.last).toLocaleString('pt-BR') : 'Aguardando primeira sincronização'}</span>
    </div>}
    {problem && <div className="sync-alert sync-alert--warning" role="alert"><AlertCircle size={16}/> {problem}</div>}
    {account ? <>
      <strong>{account.label}</strong>
      <span>{account.local} links na extensão · {account.remote} no Drive</span>
      <p className="field-hint">O Tomo une as estantes e guarda uma cópia local antes da primeira sincronização. Links, notas, progresso, capas e exclusões serão sincronizados com a pasta privada do app. {paired && 'Isso desativa o pareamento antigo nesta extensão. Desative também a ponte na web.'}</p>
      <button className="btn btn-primary" disabled={!!busy} onClick={() => perform('start')}>Ativar sincronização direta</button>
      <button className="btn btn-secondary" disabled={!!busy} onClick={() => setAccount(undefined)}>Cancelar</button>
    </> : <>
      {(!prefs?.enabled || problem) && <button className="btn btn-primary" disabled={!!busy} onClick={() => perform('preview')}>
        <Cloud size={16}/> {prefs?.enabled ? 'Reconectar Google' : 'Conectar Google'}
      </button>}
      {prefs?.enabled && <>
        <button className="btn btn-secondary" disabled={!!busy} onClick={() => perform('sync')}><RefreshCw size={16}/> Sincronizar agora com o Drive</button>
        <button className="btn btn-secondary" disabled={!!busy} onClick={() => perform('stop')}>Desativar sincronização direta</button>
      </>}
    </>}
    {busy && <span role="status">Aguarde o Google Drive…</span>}
  </>;
}

export function CoverPanel() {
  const [urls, setUrls] = useState<string[]>([]);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  async function refresh() {
    const { items } = await loadShelfState();
    setCount(items.filter(item => item.coverImage?.startsWith('data:image/')).length);
    setUrls(items.flatMap(item => coverOrigin(item.coverImage) ? [item.coverImage!] : []));
  }
  useEffect(() => {
    void refresh();
    return subscribeShelfUpdates(() => void refresh());
  }, []);
  return <>
    <h3 className="shortcuts-section-title">Capas offline</h3>
    <span>{count} incorporadas · {urls.length} externas em HTTPS</span>
    {urls.length > 0 && <>
      <p className="field-hint">Para exibir na PWA e no JSON, baixe uma cópia compactada. O Chrome pedirá acesso temporário aos sites das imagens. Endereços bloqueados serão mantidos.</p>
      <details><summary>Sites das imagens</summary>{[...new Set(urls.map(u => new URL(u).hostname))].map(host => <div key={host}>{host}</div>)}</details>
      <button className="btn btn-secondary" disabled={busy} onClick={async () => {
        setBusy(true); setError(false); setMessage('');
        try {
          const n = await saveCovers(urls, done => setMessage('Imagens verificadas · ' + done));
          setError(n < urls.length);
          setMessage(n + ' capas incorporadas. ' + (urls.length - n) + ' sem alteração.');
          await refresh();
        } catch (e) { setError(true); setMessage(e instanceof Error ? e.message : 'Falha ao baixar capas.'); }
        finally { setBusy(false); }
      }}><Download size={16}/> Incorporar capas externas</button>
    </>}
    {message && <div className={'sync-alert ' + (error ? 'sync-alert--warning' : 'sync-alert--success')} role="status">
      {busy ? <RefreshCw size={16}/> : error ? <AlertCircle size={16}/> : <CircleCheck size={16}/>} {message}
    </div>}
  </>;
}
