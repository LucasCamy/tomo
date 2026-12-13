import { afterEach, expect, test, vi } from 'vitest';
import { extractOpenGraphFromTab } from '../pageMetadata';

afterEach(() => vi.unstubAllGlobals());

function mockTab(inPage: boolean) {
  const url = 'https://example.org/cover.jpg';
  const drawImage = vi.fn();
  const close = vi.fn();
  const image = { src: url, naturalWidth: 1040, naturalHeight: 650 };
  vi.stubGlobal('document', {
    title: ' Título ',
    querySelector: (key: string) => key.includes('og:image') ? { content: '/cover.jpg' } : null,
    images: inPage ? [image] : [],
    createElement: () => ({getContext: () => ({drawImage}), toDataURL: () => 'data:image/webp;base64,YQ=='}),
  });
  vi.stubGlobal('window', {location: {href: 'https://example.org/page'}, setTimeout, clearTimeout});
  vi.stubGlobal('chrome', {scripting: {
    executeScript: async ({func}: {func: () => Promise<unknown>}) => [{result: await func()}],
  }});
  vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, blob: async () => ({size: 300, type: 'image/jpeg'})})));
  vi.stubGlobal('createImageBitmap', async () => ({width: 1040, height: 650, close}));
  return { drawImage, close, url };
}

test.each([true, false])('gera a mesma capa com imagem já carregada ou baixada, DOM = %s', async inPage => {
  const { drawImage, close, url } = mockTab(inPage);
  expect(await extractOpenGraphFromTab(1)).toEqual({pageTitle: 'Título', ogImage: 'data:image/webp;base64,YQ=='});
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1040, 650, 0, 0, 520, 325);
  if (inPage) expect(fetch).not.toHaveBeenCalled();
  else {
    expect(fetch).toHaveBeenCalledWith(url, expect.objectContaining({credentials: 'omit'}));
    expect(close).toHaveBeenCalledOnce();
  }
});

test('mantém o endereço absoluto quando a imagem não pode ser lida', async () => {
  const { url } = mockTab(false);
  vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'));
  expect(await extractOpenGraphFromTab(1)).toEqual({pageTitle: 'Título', ogImage: url});
});
