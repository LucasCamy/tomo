import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SettingsDialog, useDashboardSettings } from '../SettingsDialog';
import { groupDomains, itemsInTab, previewDomainChange, unsavedUrls } from '../shelfSelectors';

describe('seleções da estante', () => {
  it('mantém a ordem e o escopo da aba ao filtrar para contagem e auditoria', () => {
    const links = [{ tabId: 'a' }, { tabId: 'b' }, { tabId: 'a' }];
    expect(itemsInTab(links, 'a')).toEqual([links[0], links[2]]);
    expect(itemsInTab(links, 'ALL')).toEqual(links);
    expect(itemsInTab(links, 'removida')).toEqual([]);
  });

  it('pré-seleciona no lote apenas endereços distintos ainda não salvos', () => {
    const tabs = ['a', 'b', 'a', 'c'].map(url => ({ url }));
    expect([...unsavedUrls(tabs, new Set(['b']))]).toEqual(['a', 'c']);
  });

  it('agrupa os domínios normalizados e preserva a primeira URL na prévia', () => {
    const sample = 'https://www.example.org/parte/1?q=2#fim';
    const groups = groupDomains([
      { domain: 'outra.org', url: 'https://outra.org' },
      { domain: 'WWW.Example.org', url: sample },
      { domain: 'example.org', url: 'https://example.org/parte/2' },
    ]);
    expect(groups.map(({ domain, count }) => [domain, count])).toEqual([['example.org', 2], ['outra.org', 1]]);
    expect(previewDomainChange(groups, 'example.org', 'http://novo.org')).toEqual({
      count: 2, sampleBefore: sample, sampleAfter: 'http://novo.org/parte/1?q=2#fim',
    });
    expect(previewDomainChange(groups, 'example.org', 'www.EXAMPLE.org')?.sampleAfter).toBeNull();
    expect(previewDomainChange(groups, 'example.org', 'javascript:alert(1)')?.sampleAfter).toBeNull();
    expect(previewDomainChange([], 'example.org', 'novo.org')).toBeNull();
  });
});

function Dialog({ platform, tab }: { platform: 'web' | 'extension'; tab: 'backup' | 'domain' | 'audit' | 'version' }) {
  const { dialog } = useDashboardSettings({
    tabs: [], items: [], currentItems: [], loading: false,
    refreshShelf: async () => {}, showBanner: () => {},
    inExtension: platform === 'extension', drivePanel: <div />, appPanel: platform === 'web' && <div />,
  });
  return <SettingsDialog {...dialog} tab={tab} open onOpenSocial={() => {}} />;
}

describe('navegação do painel', () => {
  it.each(['web', 'extension'] as const)('separa contas de configurações em %s', platform => {
    const accounts = renderToStaticMarkup(<Dialog platform={platform} tab="backup" />);
    expect(accounts).toContain('Contas e backup');
    expect(accounts).toContain('Drive');
    expect(accounts).toContain('Social');
    expect(accounts).not.toContain('Domínios');
    const settings = renderToStaticMarkup(<Dialog platform={platform} tab="domain" />);
    expect(settings).toContain('Domínios');
    expect(settings).not.toContain('Social');
    expect(settings.includes('Auditoria')).toBe(platform === 'extension');
    expect(settings.includes('Versão')).toBe(platform === 'extension');
    expect(settings.includes('>App<')).toBe(platform === 'web');
  });

  it('exibe as ações exclusivas da extensão nos respectivos painéis', () => {
    expect(renderToStaticMarkup(<Dialog platform="extension" tab="audit" />)).toContain('Iniciar auditoria');
    expect(renderToStaticMarkup(<Dialog platform="extension" tab="version" />)).toContain('Verificar nova versão');
  });
});
