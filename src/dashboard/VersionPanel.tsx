import { useMemo, useState } from 'react';
import { AlertCircle, CircleCheck, Download, ExternalLink, RefreshCw, RotateCw, Sparkles } from 'lucide-react';
import { openExternalLink } from '../lib/chromeBridge';
import {
  GITHUB_RELEASES_PAGE, checkGitHubReleaseUpdate, getCurrentExtensionVersion,
  triggerExtensionReload, type UpdateCheckResult,
} from '../lib/updater';

export function useVersionCheck() {
  const extVersion = useMemo(() => getCurrentExtensionVersion(), []);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(
    null
  );
  const [updateError, setUpdateError] = useState('');
  const handleCheckUpdate = async () => {
    setUpdateChecking(true);
    setUpdateError('');
    try {
      const result = await checkGitHubReleaseUpdate();
      setUpdateResult(result);
    } catch (err) {
      setUpdateError(
        err instanceof Error
          ? err.message
          : 'Falha ao consultar versoes no GitHub.'
      );
    } finally {
      setUpdateChecking(false);
    }
  };
  return { extVersion, updateResult, updateChecking, updateError, handleCheckUpdate };
}

export function VersionPanel({
  extVersion, updateResult, updateChecking, updateError, handleCheckUpdate,
}: ReturnType<typeof useVersionCheck>) {
  return (
    <section className="sync-section" aria-label="Atualizacao da extensao">
      <h3 className="shortcuts-section-title">
        Versao da extensao (GitHub Releases)
      </h3>
      <p className="field-hint">
        Consulta publica sob demanda ao repositorio oficial para conferir se saiu
        uma versao nova. Nenhum link salvo ou dado pessoal e enviado.
      </p>

      <div className="sync-status-card">
        <div className="sync-status-row">
          <div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>
              Versao instalada nesta maquina
            </div>
            <div className="field-hint font-data">v{extVersion}</div>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={updateChecking}
            onClick={handleCheckUpdate}
          >
            <RefreshCw
              size={14}
              className={updateChecking ? 'is-spinning' : undefined}
              aria-hidden="true"
            />
            <span>
              {updateChecking ? 'Verificando...' : 'Verificar nova versao'}
            </span>
          </button>
        </div>

        {updateError ? (
          <div className="field-error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <div style={{ flex: 1 }}>
              <div>{updateError}</div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ marginTop: 6 }}
                onClick={() => openExternalLink(GITHUB_RELEASES_PAGE)}
              >
                <ExternalLink size={14} aria-hidden="true" />
                <span>Abrir GitHub Releases manualmente</span>
              </button>
            </div>
          </div>
        ) : null}

        {updateResult && !updateResult.hasUpdate ? (
          <div className="sync-alert sync-alert--success" role="status">
            <div className="sync-alert-head">
              <CircleCheck size={16} aria-hidden="true" />
              <span>
                Extensao em dia (v{updateResult.currentVersion})
              </span>
            </div>
            <p className="field-hint font-data">
              Ultima versao publicada no GitHub: v{updateResult.latestVersion}
            </p>
          </div>
        ) : null}

        {updateResult && updateResult.hasUpdate ? (
          <div className="sync-alert sync-alert--action" role="status">
            <div className="sync-alert-head">
              <Sparkles size={16} aria-hidden="true" />
              <span>
                Nova versao v{updateResult.latestVersion} disponivel!
              </span>
            </div>

            <ol className="sync-steps-list">
              <li>
                Exporte o JSON e baixe o pacote indicado abaixo.
              </li>
              <li>
                Extraia os arquivos dentro da <strong>mesma pasta</strong> onde voce
                instalou o Tomo (substituindo os antigos).
              </li>
              <li>
                Clique em <strong>Aplicar e recarregar extensao</strong> para ativar
                sem perder seus links.
              </li>
            </ol>

            <div className="sync-actions-wrap">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  openExternalLink(
                    updateResult.zipDownloadUrl ?? updateResult.releaseUrl
                  )
                }
              >
                <Download size={14} aria-hidden="true" />
                <span>
                  Baixar{' '}
                  {updateResult.zipAssetName ??
                    'na página da versão'}
                </span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => openExternalLink(updateResult.releaseUrl)}
              >
                <ExternalLink size={14} aria-hidden="true" />
                <span>Ver notas da versao</span>
              </button>
            </div>
          </div>
        ) : null}

        <div className="sync-reload-bar">
          <span className="field-hint">
            Ja extraiu os arquivos novos na pasta da extensao?
          </span>
          <button
            type="button"
            className="btn btn-surface btn-sm"
            onClick={triggerExtensionReload}
          >
            <RotateCw size={14} aria-hidden="true" />
            <span>Aplicar e recarregar extensao</span>
          </button>
        </div>
      </div>
    </section>
  );
}
