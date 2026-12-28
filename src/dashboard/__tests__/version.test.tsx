import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { VersionPanel } from '../VersionPanel';
import { stableId, legacyId, storeId } from '../../lib/extensionIds';
import { checkGitHubReleaseUpdate, GITHUB_LATEST_RELEASE_API, triggerExtensionReload, validateGitHubReleasePayload } from '../../lib/updater';

const base = 'https://github.com/LucasCamy/tomo/releases';
const asset = (name: string) => ({name, browser_download_url: base + '/download/v2.3.0/' + name});
const fixed = asset('tomo-chrome-instalar-v2.3.0.zip');
const folder = asset('tomo-chrome-atualizar-v2.3.0.zip');
const release = {tag_name:'v2.3.0', html_url:base+'/tag/v2.3.0', assets:[fixed,folder]};
function install(id: string, key?: string) {
  vi.stubGlobal('chrome',{runtime:{id,getManifest:()=>({version:'2.2.0',key})}});
}
afterEach(()=>vi.unstubAllGlobals());

it.each([
  [storeId, undefined, null],
  [storeId, 'public', null],
  [stableId, undefined, fixed.name],
  [legacyId, undefined, folder.name],
  ['another', 'custom-key', null],
] as const)('seleciona somente a distribuição compatível com %s', (id, key, name) => {
  install(id,key);
  expect(validateGitHubReleasePayload(release,'2.2.0').zipAssetName).toBe(name);
});

it.each([false, true])('a loja só oferece recarga após o download do Chrome (%s)', ready => {
  install(storeId);
  const html = renderToStaticMarkup(<VersionPanel extVersion="2.2.0"
    updateResult={ready ? { source:'store', hasUpdate:true, latestVersion:'2.3.0' } : null}
    updateChecking={false} updateError="" handleCheckUpdate={vi.fn()}/>);
  expect(html).toContain('Chrome Web Store');
  expect(html.includes('Atualizar agora')).toBe(ready);
  expect(html).not.toMatch(/GitHub|ZIP|substituí/);
});

it('ignora pacotes fora da versão, caminho, host ou nome esperados',()=>{
  install(legacyId);
  const assets = [
    asset('outra-extensao.zip'),asset('tomo-chrome-atualizar-v2.2.0.zip'),fixed,
    ...['https://github.com:8443','https://x@github.com','https://github.com/outro'].map(root =>
      ({...folder,browser_download_url:folder.browser_download_url.replace('https://github.com',root)})),
    {...folder,browser_download_url:fixed.browser_download_url},
  ];
  expect(validateGitHubReleasePayload({...release,assets},'2.2.0').zipDownloadUrl).toBeNull();
});

it.each([{prerelease:true},{draft:true},{tag_name:'v2.3.0-beta'},{html_url:'https://example.org'}])('recusa versão não oficial ou instável %o', change=>{
  expect(()=>validateGitHubReleasePayload({...release,...change},'2.2.0')).toThrow();
});

it('consulta só a release pública, sem credenciais e sem seguir redirecionamento',async()=>{
  install(legacyId);
  const fetch = vi.fn().mockResolvedValue({ok:true,json:async()=>release});
  vi.stubGlobal('fetch',fetch);
  expect((await checkGitHubReleaseUpdate()).zipDownloadUrl).toBe(folder.browser_download_url);
  expect(fetch).toHaveBeenCalledWith(GITHUB_LATEST_RELEASE_API,expect.objectContaining({
    credentials:'omit',cache:'no-store',redirect:'error',method:'GET',
  }));
});

it.each([['2.2.0','Baixar ZIP atualizar'],['2.3.0','já usa a versão publicada'],['2.4.0','mais recente que a publicada']])(
  'orienta a instalação %s sem oferecer downgrade', (current,message)=>{
    install(legacyId);
    const updateResult = validateGitHubReleasePayload(release,current);
    const html = renderToStaticMarkup(<VersionPanel extVersion={current} updateResult={updateResult}
      updateChecking={false} updateError="" handleCheckUpdate={vi.fn()} exportBackup={vi.fn()}/>);
    expect(html).toContain(message);
    expect(html.includes('Baixar ZIP')).toBe(updateResult.hasUpdate);
    expect(html).toContain('Exportar backup JSON');
    expect(html).toContain('Já substituí os arquivos');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>[^]*Recarregar extensão/);
  }
);

it('marca a reabertura e recarrega mesmo se a gravação do marcador falhar',async()=>{
  const reload = vi.fn();
  const set = vi.fn().mockRejectedValue(new Error('sem espaço'));
  vi.stubGlobal('chrome',{runtime:{reload},storage:{local:{set}}});
  await triggerExtensionReload();
  expect(set).toHaveBeenCalledOnce();
  expect(reload).toHaveBeenCalledOnce();
});
