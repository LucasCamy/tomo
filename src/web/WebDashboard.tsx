import { useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, Download, Loader, WifiOff } from 'lucide-react';
import { DashboardApp } from '../dashboard/DashboardApp';
import { useDriveSync } from '../sync/useDriveSync';
import { DrivePanel } from './DrivePanel';

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

async function prepareOffline() {
  if (!('serviceWorker' in navigator)) return false;
  try {
    const registration = await navigator.serviceWorker.register('/sw.js?offline=1', { updateViaCache: 'none' });
    const worker = registration.active || registration.installing || registration.waiting;
    if (!worker) return false;
    return await new Promise<boolean>((resolve) => {
      const check = () => {
        if (worker.state === 'activated' || worker.state === 'redundant') {
          worker.removeEventListener('statechange', check);
          resolve(worker.state === 'activated');
        }
      };
      worker.addEventListener('statechange', check);
      check();
    });
  } catch {
    return false;
  }
}

function standalone() {
  return matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function WebDashboard() {
  const drive = useDriveSync();
  const [ready, setReady] = useState<boolean>();
  const [online, setOnline] = useState(navigator.onLine);
  const [installed, setInstalled] = useState(standalone);
  const [install, setInstall] = useState<InstallEvent>();
  useEffect(() => {
    let live = true;
    const prepare = () => {
      void prepareOffline().then(ok => { if (live) setReady(ok); });
    };
    const network = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) prepare();
    };
    const offer = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallEvent);
    };
    const complete = () => {
      setInstalled(true);
      setInstall(undefined);
    };
    window.addEventListener('beforeinstallprompt', offer);
    window.addEventListener('appinstalled', complete);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    prepare();
    return () => {
      live = false;
      window.removeEventListener('beforeinstallprompt', offer);
      window.removeEventListener('appinstalled', complete);
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
    };
  }, []);

  async function promptInstall() {
    if (!install) return;
    setInstall(undefined);
    try {
      await install.prompt();
      await install.userChoice;
    } catch {
      // A orientação manual permanece disponível quando o navegador perde a permissão.
    }
  }

  const StatusIcon = ready === false ? CircleAlert : !online ? WifiOff : ready ? CircleCheck : Loader;
  const status = ready === false ? 'Modo offline indisponível'
    : !online ? 'Sem conexão' : ready ? 'Pronto para uso offline' : 'Preparando uso offline';
  const reconnect = drive.prefs?.enabled && !drive.active && online;
  const attention = online && Boolean(reconnect || drive.warning);
  const showInstall = !installed && online && ready !== false;
  const ActionIcon = attention ? CircleAlert : showInstall ? Download : StatusIcon;
  return (
    <DashboardApp
      driveAttention={attention}
      appAction={
        <span className={attention ? 'app-warning' : showInstall ? 'app-install' : ready === false || !online ? 'app-warning' : 'app-ready'}>
          <ActionIcon size={14} aria-hidden="true" />
          {reconnect ? 'Reconectar' : attention ? 'Ver Drive' : showInstall ? 'Instalar app' : !online ? 'Sem conexão' : ready === false ? 'Ver aviso' : 'Meu app'}
        </span>
      }
      appPanel={
        <section className="sync-section" aria-label="Aplicativo Tomo">
          <div role="status" className={`sync-alert sync-alert--${ready === false || !online ? 'warning' : ready ? 'success' : 'action'}`}>
            <strong className="sync-alert-head"><StatusIcon size={17} aria-hidden="true" />{status}</strong>
            <p className="field-hint">
              {ready === false ? 'Reconecte e recarregue em uma janela normal do navegador.'
                : ready ? 'Você pode organizar a estante e atualizar capítulos sem internet. Para abrir os sites salvos, conecte-se à rede.'
                : 'Mantenha esta página aberta com internet até concluir o download.'}
            </p>
          </div>
          {!installed && (
            <>
              <h3 className="shortcuts-section-title">Instalar o Tomo</h3>
              {install && online ? (
                <button type="button" className="btn btn-primary" onClick={promptInstall}>
                  <Download size={16} aria-hidden="true" /> Instalar neste dispositivo
                </button>
              ) : (
                <div className="local-status-box">
                  <strong>iPhone ou iPad</strong>
                  <span>No Safari, toque em Compartilhar, depois em Adicionar à Tela de Início e confirme em Adicionar.</span>
                  <strong>Android ou computador</strong>
                  <span>No menu do Chrome, escolha Instalar aplicativo ou Adicionar à tela inicial.</span>
                </div>
              )}
            </>
          )}
          <details className="local-status-box install-guide">
            <summary>Extensão do Chrome para computador</summary>
            <strong>Já usa a extensão?</strong>
            <p>Exporte o JSON. Extraia o ZIP na mesma pasta da instalação atual, substitua os arquivos e clique em Recarregar em chrome://extensions. Não remova a extensão.</p>
            <strong>Primeira instalação</strong>
            <p>Extraia o ZIP em uma pasta fixa. Em chrome://extensions, ative o modo do desenvolvedor e escolha Carregar sem compactação. Selecione a pasta que contém manifest.json.</p>
            <a href="https://github.com/LucasCamy/tomo/releases/latest" target="_blank" rel="noreferrer">Ver versões e baixar o ZIP</a>
          </details>
          <p className="field-hint">Exporte um JSON antes de trocar de navegador ou limpar os dados. Se o app instalado abrir vazio, importe esse arquivo nele.</p>
        </section>
      }
      drivePanel={import.meta.env.VITE_TOMO_GOOGLE_CLIENT_ID ? <DrivePanel drive={drive} /> : undefined}
    />
  );
}
