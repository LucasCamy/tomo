import { useEffect, useMemo, useState } from 'react';
import { Globe, RefreshCw } from 'lucide-react';
import { SelectDropdown, type DropdownOption } from '../components/SelectDropdown';
import { migrateSavedLinksDomain } from '../lib/db';
import { normalizeDomainHost } from '../lib/progress';
import type { SavedLinkItem } from '../types/shelf';
import { groupDomains, previewDomainChange } from './shelfSelectors';
import { SettingsFeedback, type Feedback } from './SettingsFeedback';

export function useDomainMigration(
  items: SavedLinkItem[], refreshShelf: () => Promise<void>, showBanner: (message: string) => void,
) {
  const [domainOld, setDomainOld] = useState('');
  const [domainNew, setDomainNew] = useState('');
  const [domainBusy, setDomainBusy] = useState(false);
  const [domainFeedback, setDomainFeedback] = useState<Feedback | null>(null);
  const savedDomainStats = useMemo(() => groupDomains(items), [items]);
  const savedDomainOptions = useMemo<DropdownOption<string>[]>(
    () =>
      savedDomainStats.map((entry) => ({
        value: entry.domain,
        label: `${entry.domain} (${entry.count} ${
          entry.count === 1 ? 'link' : 'links'
        })`,
        icon: <Globe size={15} />,
      })),
    [savedDomainStats]
  );

  useEffect(() => {
    if (savedDomainStats.length === 0) {
      if (domainOld) setDomainOld('');
      return;
    }
    if (!domainOld || !savedDomainStats.some((s) => s.domain === domainOld)) {
      setDomainOld(savedDomainStats[0].domain);
    }
  }, [savedDomainStats, domainOld]);

  const domainMigrationPreview = useMemo(
    () => previewDomainChange(savedDomainStats, domainOld, domainNew),
    [savedDomainStats, domainOld, domainNew],
  );

  const handleMigrateDomain = async () => {
    setDomainBusy(true);
    setDomainFeedback(null);
    try {
      const result = await migrateSavedLinksDomain(domainOld, domainNew);
      await refreshShelf();
      setDomainOld(result.newDomain);
      setDomainNew('');
      if (result.updatedCount === 0) {
        setDomainFeedback({
          tone: 'warning',
          message: `Nenhum link do dominio "${result.oldDomain}" precisou ser alterado.`,
        });
      } else {
        const msg = `${result.updatedCount} ${
          result.updatedCount === 1 ? 'link migrado' : 'links migrados'
        } de ${result.oldDomain} para ${result.newDomain}.`;
        setDomainFeedback({ tone: 'success', message: msg });
        showBanner(msg);
      }
    } catch (err) {
      setDomainFeedback({
        tone: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Nao foi possivel migrar o dominio.',
      });
    } finally {
      setDomainBusy(false);
    }
  };
  return {
    savedDomainOptions, domainOld, setDomainOld, domainNew, setDomainNew, domainMigrationPreview,
    domainFeedback, domainBusy, handleMigrateDomain, clearFeedback: () => setDomainFeedback(null),
  };
}

export function DomainPanel({
  savedDomainOptions, domainOld, setDomainOld, domainNew, setDomainNew, domainMigrationPreview,
  domainFeedback, domainBusy, handleMigrateDomain,
}: ReturnType<typeof useDomainMigration>) {
  return (
    <section
      className="sync-section"
      aria-label="Migracao em lote de dominio"
    >
      <h3 className="shortcuts-section-title">
        Trocar dominio de sites em massa
      </h3>
      <p className="field-hint">
        Quando um site ou scan mudar de dominio (ex.: de{' '}
        <code>mangadex.org</code> para <code>mangadex.dev</code>),
        atualize todos os seus links salvos de uma so vez, mantendo
        capitulos, notas, capas e abas intactos.
      </p>

      <div className="sync-status-card">
        {savedDomainOptions.length === 0 ? (
          <p className="field-hint">
            Voce ainda nao possui links salvos na estante.
          </p>
        ) : (
          <>
            <div className="field-group">
              <label className="field-label" htmlFor="domain-old-select">
                Dominio atual dos links salvos
              </label>
              <SelectDropdown
                id="domain-old-select"
                ariaLabel="Dominio atual dos links salvos"
                value={domainOld}
                options={savedDomainOptions}
                onChange={setDomainOld}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="domain-new-input">
                Novo dominio ou endereco
              </label>
              <input
                id="domain-new-input"
                type="text"
                className="text-input font-data"
                placeholder="Ex.: novo-site.org"
                value={domainNew}
                onChange={(e) => setDomainNew(e.target.value)}
              />
            </div>

            {domainMigrationPreview ? (
              <div className="domain-preview-box">
                <strong style={{ fontSize: 13 }}>
                  {domainMigrationPreview.count}{' '}
                  {domainMigrationPreview.count === 1
                    ? 'link sera atualizado'
                    : 'links serao atualizados'}
                </strong>
                <div className="domain-preview-url">
                  Antes: {domainMigrationPreview.sampleBefore}
                </div>
                {domainMigrationPreview.sampleAfter ? (
                  <div className="domain-preview-url domain-preview-url--after">
                    Depois: {domainMigrationPreview.sampleAfter}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="sync-actions-wrap">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={
                  domainBusy ||
                  !domainOld ||
                  !domainNew.trim() ||
                  normalizeDomainHost(domainOld)?.host ===
                    normalizeDomainHost(domainNew)?.host
                }
                onClick={handleMigrateDomain}
              >
                <RefreshCw
                  size={14}
                  className={domainBusy ? 'is-spinning' : undefined}
                  aria-hidden="true"
                />
                <span>Atualizar links deste dominio</span>
              </button>
            </div>

            <SettingsFeedback feedback={domainFeedback} />
          </>
        )}
      </div>
    </section>
  );
}
