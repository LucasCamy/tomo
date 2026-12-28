import { storeId } from '../lib/extensionIds';
import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CircleCheck, Download, ExternalLink, RefreshCw, RotateCw, Sparkles } from 'lucide-react';
import { openExternalLink } from '../lib/chromeBridge';
import {
  GITHUB_RELEASES_PAGE, checkGitHubReleaseUpdate, getCurrentExtensionVersion,
  installationPackage, triggerExtensionReload, type UpdateCheckResult,
} from '../lib/updater';

type StoreUpdate = { source: 'store'; latestVersion: string; hasUpdate: true };

export function useVersionCheck() {
  const extVersion = useMemo(() => getCurrentExtensionVersion(), []);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | StoreUpdate | null>(null);
  useEffect(() => {
    if (typeof chrome === 'undefined' || chrome.runtime?.id !== storeId) return;
    const event = chrome.runtime.onUpdateAvailable;
    const ready = ({ version }: { version: string }) =>
      setUpdateResult({ source: 'store', latestVersion: version, hasUpdate: true });
    event.addListener(ready);
    return () => event.removeListener(ready);
  }, []);
  const [updateError, setUpdateError] = useState('');
  const handleCheckUpdate = async () => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.id === storeId) return;
    setUpdateChecking(true);
    setUpdateResult(null);
    setUpdateError('');
    try {
      const result = await checkGitHubReleaseUpdate();
      setUpdateResult(result);
    } catch (err) {
      setUpdateError(
        err instanceof Error
          ? err.message
          : 'Falha ao consultar versões no GitHub.'
      );
    } finally {
      setUpdateChecking(false);
    }
  };
  return { extVersion, updateResult, updateChecking, updateError, handleCheckUpdate };
}

export function VersionPanel({
  extVersion, updateResult: result, updateChecking, updateError, handleCheckUpdate, exportBackup,
}: ReturnType<typeof useVersionCheck> & { exportBackup?: () => Promise<void> }) {
  const [ready, setReady] = useState(false);
  const [backup, setBackup] = useState<'idle' | 'saving' | 'started' | 'failed'>('idle');
  const distribution = installationPackage();
  const currentId = typeof chrome !== 'undefined' ? chrome.runtime?.id : undefined;
  if (currentId === storeId) {
    return <section className="sync-section" aria-label="Atualização da extensão">
      <div className="sync-status-card">
        <strong>Versão instalada · v{extVersion}</strong>
        <p className="field-hint">O Chrome atualiza o Tomo automaticamente pela Chrome Web Store quando você fecha a estante e o popup.</p>
        <p className="field-hint font-data" style={{ overflowWrap:'anywhere', userSelect:'text' }}>ID · {currentId}</p>
        {result && 'source' in result && <div className="sync-alert sync-alert--action" role="status">
          <div className="sync-alert-head"><Sparkles size={16}/>Versão {result.latestVersion} pronta para instalar</div>
          <p className="field-hint">Salve suas edições antes de recarregar a extensão.</p>
          <button className="btn btn-primary btn-sm" type="button" onClick={() => void triggerExtensionReload()}>
            <RotateCw size={15}/>Atualizar agora
          </button>
        </div>}
      </div>
    </section>;
  }
  if (result && 'source' in result) return null;
  const same = result?.latestVersion === extVersion;

  async function saveBackup() {
    if (!exportBackup) return;
    setBackup('saving');
    try {
      await exportBackup();
      setBackup('started');
    } catch {
      setBackup('failed');
    }
  }

  return <section className="sync-section" aria-label="Atualização da extensão">
    <div className="sync-status-card">
      <div className="sync-status-row">
        <strong>Versão instalada · v{extVersion}</strong>
        <button type="button" className="btn btn-secondary btn-sm" disabled={updateChecking}
          onClick={() => { setReady(false); void handleCheckUpdate(); }}>
          <RefreshCw size={15} className={updateChecking ? 'is-spinning' : undefined}/>
          {updateChecking ? 'Verificando…' : 'Verificar nova versão'}
        </button>
      </div>
      <p className="field-hint">A consulta ao GitHub só acontece quando você solicita. Seus links e seu ID ficam no navegador.</p>
      {updateError && <p className="field-error" role="alert"><AlertCircle size={16}/> {updateError}</p>}
      {result && <div role="status" className={'sync-alert ' + (same ? 'sync-alert--success' : 'sync-alert--action')}>
        <div className="sync-alert-head">
          {same ? <CircleCheck size={16}/> : <Sparkles size={16}/>}
          {same ? 'Você já usa a versão publicada.' : result.hasUpdate
            ? 'Nova versão disponível · v' + result.latestVersion
            : 'Sua versão local é mais recente que a publicada.'}
        </div>
        <p className="field-hint">GitHub · v{result.latestVersion} · Consulta em {new Date(result.checkedAt).toLocaleString('pt-BR')}</p>
      </div>}
      <div className="sync-status-row">
        <strong>Atualização manual</strong>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openExternalLink(result?.releaseUrl ?? GITHUB_RELEASES_PAGE)}>
          <ExternalLink size={15}/>Ver no GitHub
        </button>
      </div>
      {currentId && <p className="field-hint font-data" style={{ overflowWrap:'anywhere', userSelect:'text' }}>ID · {currentId}</p>}
      <ol className="sync-steps-list">
        <li>Exporte a estante em JSON e guarde o arquivo fora da pasta do Tomo.</li>
        <li>{distribution === 'instalar' ? 'Seu ID é fixo. Use o ZIP instalar, inclusive para atualizar.'
          : distribution === 'atualizar' ? 'Seu ID depende da pasta. Use o ZIP atualizar.'
          : 'Confira o ID e o pacote indicado no guia do GitHub antes de continuar.'}</li>
        <li>Extraia o conteúdo na mesma pasta, substituindo o manifest.json no lugar original. Mantenha a extensão instalada no mesmo perfil do Chrome.</li>
        <li>Recarregue e confira a versão, o ID e os links. A recarga encerra sessões sociais temporárias.</li>
      </ol>
      <div className="sync-actions-wrap">
        {exportBackup && <button type="button" className="btn btn-secondary btn-sm" onClick={() => void saveBackup()} disabled={backup === 'saving'}>
          <Download size={15}/>Exportar backup JSON
        </button>}
        {result?.hasUpdate && result.zipDownloadUrl && <button type="button" className="btn btn-primary btn-sm"
          onClick={() => openExternalLink(result.zipDownloadUrl!)}>
          <Download size={15}/>Baixar ZIP {distribution} v{result.latestVersion}
        </button>}
      </div>
      {backup === 'started' && <p className="field-hint" role="status"><CircleCheck size={15}/> Download solicitado. Confira se o JSON foi salvo.</p>}
      {backup === 'failed' && <p className="field-error" role="alert"><AlertCircle size={15}/> Falha ao exportar. Tente novamente antes de atualizar.</p>}
      {result?.hasUpdate && !result.zipDownloadUrl && <p className="share-warning" role="alert">
        <AlertCircle size={15}/> Não foi possível confirmar um ZIP compatível. Confira as instruções no GitHub antes de trocar arquivos.
      </p>}
      <div className="sync-reload-bar">
        <label className="share-choice"><input type="checkbox" checked={ready} disabled={updateChecking}
          onChange={e => setReady(e.target.checked)}/>Já substituí os arquivos na pasta original</label>
        <button className="btn btn-surface btn-sm" type="button" disabled={!ready || updateChecking || backup === 'saving'}
          onClick={() => void triggerExtensionReload()}>
          <RotateCw size={15}/>Recarregar extensão
        </button>
      </div>
    </div>
  </section>;
}
