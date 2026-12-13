import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import './styles/tokens.css';
import './styles/app.css';
import { DashboardApp } from './dashboard/DashboardApp';
import { ExtensionPair } from './sync/ExtensionPair';
import { isChromeExtensionEnv } from './lib/chromeBridge';
import { WebDashboard } from './web/WebDashboard';

const Root = import.meta.env.MODE === 'web' ? WebDashboard : () => (
  <DashboardApp drivePanel={isChromeExtensionEnv() ? <ExtensionPair /> : undefined} />
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
