import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CircleCheck, HardDrive, Link2, RefreshCw, Unlink, Upload } from 'lucide-react';
import {
  getLinkedBackupStatus, isFileSyncSupported, pickAndLinkBackupFile,
  pullFromLinkedBackupFile, syncToLinkedBackupFile, unlinkBackupFile, type LinkedBackupStatus,
} from '../lib/fileSync';
import type { CollectionTab, SavedLinkItem } from '../types/shelf';
import { SettingsFeedback, type Feedback } from './SettingsFeedback';

interface BackupOptions {
  tabs: CollectionTab[];
  items: SavedLinkItem[];
  loading: boolean;
  refreshShelf: () => Promise<void>;
  showBanner: (message: string) => void;
  openBackup: () => void;
}

export function useLinkedBackup({ tabs, items, loading, refreshShelf, showBanner, openBackup }: BackupOptions) {
  const [linkedBackup, setLinkedBackup] = useState<LinkedBackupStatus>(() => ({
    supported: isFileSyncSupported(),
    linked: false,
    permission: isFileSyncSupported() ? 'prompt' : 'unsupported',
  }));
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<Feedback | null>(null);
  const prevShelfFingerprintRef = useRef<string | null>(null);

  useEffect(() => {
    void getLinkedBackupStatus().then(setLinkedBackup);
  }, []);

  const shelfFingerprint = useMemo(() => {
    if (loading) return '';
    const tabSig = tabs
      .map((t) => `${t.id}:${t.order}:${t.updatedAt}`)
      .join('|');
    const itemSig = items
      .map((i) => `${i.id}:${i.tabId}:${i.updatedAt}`)
      .join('|');
    return `${tabSig}##${itemSig}`;
  }, [loading, tabs, items]);

  // Gravacao automatica no arquivo .json vinculado sempre que a estante mudar
  useEffect(() => {
    if (loading || !shelfFingerprint) return;

    if (prevShelfFingerprintRef.current === null) {
      prevShelfFingerprintRef.current = shelfFingerprint;
      return;
    }

    if (prevShelfFingerprintRef.current === shelfFingerprint) {
      return;
    }

    prevShelfFingerprintRef.current = shelfFingerprint;

    if (!linkedBackup.linked || linkedBackup.permission !== 'granted') {
      return;
    }

    const timer = window.setTimeout(() => {
      syncToLinkedBackupFile({ requestPermission: false })
        .then((res) => {
          setLinkedBackup(res.status);
        })
        .catch(() => {
          // mantem estado atual sem interromper uso caso o arquivo esteja bloqueado
        });
    }, 450);

    return () => window.clearTimeout(timer);
  }, [loading, shelfFingerprint, linkedBackup.linked, linkedBackup.permission]);

  async function perform(operation: () => Promise<void>, fallback: string, fromSidebar = false) {
    setSyncBusy(true);
    setSyncFeedback(null);
    try {
      await operation();
    } catch (error) {
      if (fromSidebar) openBackup();
      setSyncFeedback({ tone: 'error', message: error instanceof Error ? error.message : fallback });
    } finally {
      setSyncBusy(false);
    }
  }

  const handlePickBackupFile = () => perform(async () => {
    const status = await pickAndLinkBackupFile();
    if (!status) return;
    setLinkedBackup(status);
    setSyncFeedback({
      tone: 'success',
      message: `Arquivo "${status.fileName}" vinculado e atualizado automaticamente.`,
    });
    showBanner(
      `Backup automatico ativado em "${status.fileName}".`
    );
  }, 'Nao foi possivel vincular o arquivo local.');

  const handleManualSyncToLinkedFile = (fromSidebar = false) => perform(async () => {
    const result = await syncToLinkedBackupFile({ requestPermission: true });
    setLinkedBackup(result.status);
    if (result.synced) {
      const message = 'Backup atualizado em "' + (result.status.fileName ?? 'arquivo local') + '".';
      if (fromSidebar) showBanner(message);
      else setSyncFeedback({ tone: 'success', message });
    } else if (result.needsPermission) {
      if (fromSidebar) openBackup();
      setSyncFeedback({
        tone: 'warning',
        message: 'Permissao de gravacao nao concedida. Autorize o acesso ao arquivo para ativar.',
      });
    }
  }, 'Falha ao gravar no arquivo vinculado.', fromSidebar);

  const handlePullFromLinkedFile = () => perform(async () => {
    const summary = await pullFromLinkedBackupFile('merge');
    await refreshShelf();
    const msg = `Leitura concluida: ${summary.itemsImported} novos links, ${summary.itemsUpdated} verificados/atualizados.`;
    setSyncFeedback({ tone: 'success', message: msg });
    showBanner(msg);
  }, 'Nao foi possivel ler o arquivo vinculado.');

  const handleUnlinkBackupFile = () => perform(async () => {
    await unlinkBackupFile();
    const fresh = await getLinkedBackupStatus();
    setLinkedBackup(fresh);
    setSyncFeedback({
      tone: 'warning',
      message: 'Vinculo automatico removido. Seus links continuam salvos nesta maquina.',
    });
  }, 'Não foi possível desvincular o arquivo local.');

  return {
    linkedBackup, syncBusy, syncFeedback, handlePickBackupFile, handleManualSyncToLinkedFile,
    handlePullFromLinkedFile, handleUnlinkBackupFile,
    async refreshBackup() {
      setSyncFeedback(null);
      setLinkedBackup(await getLinkedBackupStatus());
    },
  };
}

const formatSyncTimestamp = (iso?: string): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export function LinkedBackupPanel({
  linkedBackup, syncBusy, syncFeedback, handlePickBackupFile, handleManualSyncToLinkedFile,
  handlePullFromLinkedFile, handleUnlinkBackupFile,
}: ReturnType<typeof useLinkedBackup>) {
  return (
    <section className="sync-section" aria-label="Backup automatico no computador">
      <h3 className="shortcuts-section-title">
        Backup automatico no computador (.json fixo)
      </h3>
      <p className="field-hint">
        Vincule um arquivo <code>.json</code> em uma pasta fixa (como{' '}
        <code>Documentos</code>, OneDrive ou Google Drive). Enquanto ativo, toda
        alteracao na estante grava nesse mesmo arquivo sem gerar copias repetidas.
      </p>

      <div className="sync-status-card">
        {!linkedBackup.supported ? (
          <div className="sync-alert sync-alert--warning" role="status">
            <div className="sync-alert-head">
              <AlertCircle size={16} aria-hidden="true" />
              <span>Gravacao direta indisponivel neste navegador</span>
            </div>
            <p className="field-hint">
              Use os botoes Exportar e Importar para salvar ou
              restaurar seu arquivo .json.
            </p>
          </div>
        ) : !linkedBackup.linked ? (
          <>
            <div className="sync-status-row">
              <div className="sync-badge-line sync-badge-line--muted">
                <HardDrive size={16} aria-hidden="true" />
                <span>Nenhum arquivo fixo vinculado</span>
              </div>
            </div>
            <p className="field-hint">
              Escolha uma unica vez onde criar ou apontar seu arquivo{' '}
              <code>tomo-backup.json</code>.
            </p>
            <div className="sync-actions-wrap">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={syncBusy}
                onClick={handlePickBackupFile}
              >
                <Link2 size={15} aria-hidden="true" />
                <span>Escolher arquivo .json fixo</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="sync-status-row">
              {linkedBackup.permission === 'granted' ? (
                <div className="sync-badge-line sync-badge-line--success">
                  <CircleCheck size={16} aria-hidden="true" />
                  <span>Backup automático ativo</span>
                </div>
              ) : linkedBackup.permission === 'denied' ? (
                <div className="sync-badge-line sync-badge-line--danger">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>Permissao negada pelo navegador</span>
                </div>
              ) : (
                <div className="sync-badge-line sync-badge-line--warning">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>Reativacao pendente nesta sessao</span>
                </div>
              )}

              <span className="version-pill font-data">
                {linkedBackup.fileName}
              </span>
            </div>

            {linkedBackup.lastSyncedAt ? (
              <p className="field-hint font-data">
                Ultima gravacao: {formatSyncTimestamp(linkedBackup.lastSyncedAt)}
              </p>
            ) : null}

            {linkedBackup.permission !== 'granted' ? (
              <p className="field-hint">
                Apos reiniciar o navegador, clique em{' '}
                <strong>Gravar agora</strong> para confirmar a permissao e retomar o
                salvamento automatico.
              </p>
            ) : null}

            <div className="sync-actions-wrap">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={syncBusy}
                onClick={() => handleManualSyncToLinkedFile(false)}
              >
                <RefreshCw
                  size={14}
                  className={syncBusy ? 'is-spinning' : undefined}
                  aria-hidden="true"
                />
                <span>Gravar agora</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={syncBusy}
                onClick={handlePullFromLinkedFile}
                title="Mesclar links mais recentes vindos deste arquivo"
              >
                <Upload size={14} aria-hidden="true" />
                <span>Ler do arquivo (Mesclar)</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={syncBusy}
                onClick={handlePickBackupFile}
              >
                <Link2 size={14} aria-hidden="true" />
                <span>Trocar arquivo</span>
              </button>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={syncBusy}
                onClick={handleUnlinkBackupFile}
              >
                <Unlink size={14} aria-hidden="true" />
                <span>Desvincular</span>
              </button>
            </div>
          </>
        )}

        <SettingsFeedback feedback={syncFeedback} />
      </div>
    </section>
  );
}
