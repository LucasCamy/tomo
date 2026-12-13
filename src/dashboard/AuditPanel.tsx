import { useRef, useState } from 'react';
import { AlertTriangle, Globe, ShieldCheck, X } from 'lucide-react';
import { auditAndSyncShelfLinks, type ShelfSyncProgress, type ShelfSyncSummary } from '../lib/shelfSync';
import type { SavedLinkItem } from '../types/shelf';

export function useShelfAudit(
  items: SavedLinkItem[], currentItems: SavedLinkItem[], refreshShelf: () => Promise<void>,
  showBanner: (message: string) => void,
) {
  const [auditScope, setAuditScope] = useState<'current' | 'all'>('current');
  const [auditCheckHealth, setAuditCheckHealth] = useState(true);
  const [auditFillCovers, setAuditFillCovers] = useState(true);
  const [auditForceCovers, setAuditForceCovers] = useState(false);
  const [auditRunning, setAuditRunning] = useState(false);
  const [auditProgress, setAuditProgress] = useState<ShelfSyncProgress | null>(null);
  const [auditSummary, setAuditSummary] = useState<ShelfSyncSummary | null>(null);
  const auditAbortControllerRef = useRef<AbortController | null>(null);

  const handleStartShelfSync = async () => {
    if (auditRunning) return;
    const targetItems = auditScope === 'current' ? currentItems : items;

    if (targetItems.length === 0) {
      showBanner('Nenhum link encontrado para auditar.');
      return;
    }

    const controller = new AbortController();
    auditAbortControllerRef.current = controller;
    setAuditRunning(true);
    setAuditProgress(null);
    setAuditSummary(null);

    try {
      const summary = await auditAndSyncShelfLinks(targetItems, {
        checkHealth: auditCheckHealth,
        fillMissingCovers: auditFillCovers,
        forceCovers: auditForceCovers,
        signal: controller.signal,
        onProgress: (prog) => {
          setAuditProgress(prog);
        },
      });

      setAuditSummary(summary);
      await refreshShelf();
      if (!summary.aborted) {
        showBanner(
          `Auditoria concluída, ${summary.online} ativos${
            summary.coversUpdated > 0 ? `, ${summary.coversUpdated} capas salvas` : ''
          }${summary.offline > 0 ? `, ${summary.offline} inativos` : ''}.`
        );
      } else {
        showBanner('Auditoria interrompida.');
      }
    } catch {
      showBanner('Não foi possível concluir a auditoria.');
    } finally {
      setAuditRunning(false);
      auditAbortControllerRef.current = null;
    }
  };

  return {
    auditScope, setAuditScope, auditRunning, auditProgress, auditSummary, handleStartShelfSync,
    handleCancelShelfSync: () => auditAbortControllerRef.current?.abort(),
    currentCount: currentItems.length, totalCount: items.length,
    options: [
      { label: 'Verificar se os dominios estao ativos e respondendo', checked: auditCheckHealth, change: setAuditCheckHealth },
      { label: 'Preencher capas apenas dos links sem imagem (preserva capas de sinopse)', checked: auditFillCovers, change: setAuditFillCovers },
      { label: 'Forcar nova captura para todos os links (sobrescreve capas existentes)', checked: auditForceCovers, change: setAuditForceCovers, muted: true },
    ],
  };
}

function AuditMetric({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <div style={{ padding: '10px 12px', background: 'var(--subtle)', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
      <div className="font-data" style={{ fontSize: 20, fontWeight: 700, color }}>{value}</div>
      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{label}</div>
    </div>
  );
}

export function AuditPanel({
  auditScope, setAuditScope, auditRunning, auditProgress, auditSummary, handleStartShelfSync,
  handleCancelShelfSync, options, currentCount, totalCount, tabName, onMigrate,
}: ReturnType<typeof useShelfAudit> & { tabName?: string; onMigrate: (domain: string) => void }) {
  return (
    <section className="sync-section" aria-label="Auditoria de links">
      <h3 className="shortcuts-section-title">
        Verificar links e recuperar capas
      </h3>
      <p className="field-hint" style={{ margin: 0 }}>
        Abre os sites selecionados em abas de segundo plano para verificar se respondem e recuperar capas. As alterações locais também podem ir para o Drive se a sincronização estiver ativa.
      </p>

      {/* Seletor de Escopo */}
      <div className="field-group" style={{ marginTop: 12 }}>
        <label className="field-label">Escopo da verificacao</label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={auditRunning}
            className={`filter-chip ${auditScope === 'current' ? 'is-active' : ''}`}
            onClick={() => setAuditScope('current')}
          >
            {tabName !== undefined ? `Aba "${tabName}"` : 'Aba atual'}{' '}
            ({currentCount} links)
          </button>
          <button
            type="button"
            disabled={auditRunning}
            className={`filter-chip ${auditScope === 'all' ? 'is-active' : ''}`}
            onClick={() => setAuditScope('all')}
          >
            Toda a estante ({totalCount} links)
          </button>
        </div>
      </div>

      {/* Opcoes de auditoria */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          padding: '10px 12px',
          background: 'var(--subtle)',
          borderRadius: 'var(--radius-sm)',
        }}
      >
        {options.map(({ label, checked, change, muted }) => (
          <label key={label} style={{
            display: 'flex', alignItems: 'center', gap: 8, fontSize: muted ? 12 : 13,
            color: muted ? 'var(--muted)' : 'var(--ink)', cursor: auditRunning ? 'not-allowed' : 'pointer',
          }}>
            <input type="checkbox" disabled={auditRunning} checked={checked} onChange={e => change(e.target.checked)} />
            <span>{label}</span>
          </label>
        ))}
      </div>

      {/* Barra de Progresso Durante Execucao */}
      {auditRunning && auditProgress ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            padding: '12px',
            border: '1px solid var(--line-strong)',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--surface)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600 }}>
            <span>Verificando links ({auditProgress.current}/{auditProgress.total})...</span>
            <span className="font-data">
              {Math.round((auditProgress.current / auditProgress.total) * 100)}%
            </span>
          </div>

          <div
            style={{
              height: 6,
              background: 'var(--subtle)',
              borderRadius: 'var(--radius-pill)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${Math.round((auditProgress.current / auditProgress.total) * 100)}%`,
                background: 'var(--action)',
                transition: 'width 180ms ease',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--muted)' }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '75%' }}>
              {auditProgress.item.title} ({auditProgress.item.domain})
            </span>
            <span className="font-data" style={{ color: auditProgress.status === 'offline' ? 'var(--destructive)' : 'var(--success)' }}>
              {auditProgress.detail ?? auditProgress.status}
            </span>
          </div>
        </div>
      ) : null}

      {/* Resumo da Ultima Auditoria */}
      {auditSummary ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 10,
            }}
          >
            <AuditMetric value={auditSummary.online} label="Ativos / Online" color="var(--success)" />
            <AuditMetric value={auditSummary.coversUpdated} label="Capas Salvas" color="var(--action)" />
            <AuditMetric value={auditSummary.offline} label="Inativos"
              color={auditSummary.offline > 0 ? 'var(--destructive)' : 'var(--muted)'} />
          </div>

          {auditSummary.inactiveItems.length > 0 ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                padding: '10px 12px',
                background: 'var(--destructive-soft)',
                border: '1px solid var(--destructive)',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13, color: 'var(--destructive)' }}>
                <AlertTriangle size={15} aria-hidden="true" />
                <span>{auditSummary.inactiveItems.length} {auditSummary.inactiveItems.length === 1 ? 'link nao respondeu' : 'links nao responderam'}:</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 120, overflowY: 'auto' }}>
                {auditSummary.inactiveItems.map(({ item, reason }) => (
                  <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, gap: 10 }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <strong>{item.title}</strong> ({item.domain})
                    </span>
                    <span style={{ color: 'var(--muted)', flexShrink: 0 }}>{reason}</span>
                  </div>
                ))}
              </div>
              {auditSummary.inactiveItems[0]?.item.domain ? (
                <div style={{ paddingTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onMigrate(auditSummary.inactiveItems[0].item.domain)}
                  >
                    <Globe size={14} aria-hidden="true" />
                    <span>Trocar dominio de {auditSummary.inactiveItems[0].item.domain}</span>
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Botoes de Acao */}
      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
        {auditRunning ? (
          <button
            type="button"
            className="btn btn-secondary"
            style={{ flex: 1 }}
            onClick={handleCancelShelfSync}
          >
            <X size={15} aria-hidden="true" />
            <span>Cancelar / Parar</span>
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={handleStartShelfSync}
          >
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Iniciar auditoria</span>
          </button>
        )}
      </div>
    </section>
  );
}
