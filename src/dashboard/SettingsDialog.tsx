import { useState, type ReactNode } from 'react';
import { Cloud, Download, Globe, HardDrive, ShieldCheck, Sparkles, UsersRound } from 'lucide-react';
import { ModalDialog } from '../components/ModalDialog';
import { SocialPanel } from '../social/SocialPanel';
import type { CollectionTab, SavedLinkItem } from '../types/shelf';
import { AuditPanel, useShelfAudit } from './AuditPanel';
import { LinkedBackupPanel, useLinkedBackup } from './LinkedBackupPanel';
import { VersionPanel, useVersionCheck } from './VersionPanel';
import { DomainPanel, useDomainMigration } from './DomainPanel';

const accounts = [
  ['drive', 'Drive', Cloud],
  ['social', 'Social', UsersRound],
  ['backup', 'Backup', HardDrive],
] as const;
const settings = [
  ['audit', 'Auditoria', ShieldCheck],
  ['domain', 'Domínios', Globe],
  ['version', 'Versão', Sparkles],
  ['app', 'App', Download],
] as const;
type Section = (typeof accounts | typeof settings)[number][0];

function isSettings(tab: Section) {
  return settings.some(([key]) => key === tab);
}

interface Options {
  tabs: CollectionTab[];
  items: SavedLinkItem[];
  currentItems: SavedLinkItem[];
  loading: boolean;
  showBanner: (message: string) => void;
  refreshShelf: () => Promise<void>;
  inExtension: boolean;
  appPanel?: ReactNode;
  drivePanel?: ReactNode;
}

// Keep file sync, audit progress and pending edits alive while the dialog is closed.
export function useDashboardSettings(options: Options) {
  const { items, currentItems, refreshShelf, showBanner, inExtension, appPanel } = options;
  const [syncModalOpen, setOpen] = useState(false);
  const [tab, setTab] = useState<Section>('backup');
  const version = useVersionCheck();
  const domain = useDomainMigration(items, refreshShelf, showBanner);
  const audit = useShelfAudit(items, currentItems, refreshShelf, showBanner);
  const backup = useLinkedBackup({
    ...options,
    openBackup: () => {
      setTab('backup');
      setOpen(true);
    },
  });

  async function openSyncModal(initialTab?: Section) {
    domain.clearFeedback();
    setTab(previous => initialTab ?? (isSettings(previous) ? 'backup' : previous));
    await backup.refreshBackup();
    setOpen(true);
  }

  function openSettings() {
    if (inExtension) return openSyncModal(version.updateResult?.hasUpdate ? 'version' : 'audit');
    return openSyncModal(appPanel ? 'app' : 'domain');
  }

  return {
    openSyncModal, openSettings, syncModalOpen,
    dialog: {
      open: syncModalOpen, close: () => setOpen(false), tab, setTab, backup, version, domain, audit,
      inExtension, appPanel, drivePanel: options.drivePanel,
    },
  };
}

type DialogProps = ReturnType<typeof useDashboardSettings>['dialog'] & {
  onOpenSocial: () => void;
  exportBackup?: () => Promise<void>;
  tabName?: string;
};

export function SettingsDialog({
  open, close, tab, setTab, backup, version, domain, audit,
  inExtension, appPanel, drivePanel, onOpenSocial, tabName, exportBackup,
}: DialogProps) {
  const settingsOpen = isSettings(tab);
  const title = settingsOpen ? 'Configurações' : 'Contas e backup';
  const sections = settingsOpen ? settings : accounts;
  return (
    <ModalDialog open={open} key={title} title={title} onClose={close}
      footer={<button type="button" className="btn btn-primary" onClick={close}>Fechar</button>}>
      <div className="sync-modal-stack">
        <div className="sync-tabs-bar" role="tablist" aria-label={title}>
          {sections.map(([key, label, Icon]) => {
            if (key === 'drive' && !drivePanel) return null;
            if (key === 'app' && !appPanel) return null;
            if ((key === 'version' || key === 'audit') && !inExtension) return null;
            return (
              <button key={key} type="button" role="tab" aria-selected={tab === key}
                className={'sync-tab-btn' + (tab === key ? ' is-active' : '')} onClick={() => setTab(key)}>
                <Icon size={15} aria-hidden="true" />{label}
                {key === 'version' && version.updateResult?.hasUpdate &&
                  <span className="btn-status-dot btn-status-dot--action" />}
              </button>
            );
          })}
        </div>
        {tab === 'app' && appPanel}
        {tab === 'drive' && drivePanel}
        {tab === 'social' && <SocialPanel extension={inExtension} onOpen={() => { close(); onOpenSocial(); }} />}
        {tab === 'backup' && <LinkedBackupPanel {...backup} />}
        {tab === 'version' && <VersionPanel {...version} exportBackup={exportBackup} />}
        {tab === 'domain' && <DomainPanel {...domain} />}
        {tab === 'audit' && <AuditPanel {...audit} tabName={tabName} onMigrate={host => {
          domain.setDomainOld(host);
          setTab('domain');
        }} />}
      </div>
    </ModalDialog>
  );
}
