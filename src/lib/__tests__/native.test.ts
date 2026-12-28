import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { storeId, storeClientId } from '../extensionIds';
import { coverOrigin } from '../../sync/covers';
import { auth, stableId, supported } from '../../sync/native';
import { validateGitHubReleasePayload } from '../updater';

const ext = (id: string, key?: string, clientId?: string) => {
  const identity = { getAuthToken: vi.fn().mockResolvedValue({ token: 'test' }) };
  vi.stubGlobal('chrome', { runtime: { id, getManifest: () => ({ key, oauth2: { client_id: clientId } }) }, identity });
  return identity;
};
afterEach(() => vi.unstubAllGlobals());

describe('instalação e Drive nativo', () => {
  it('gera o ID registrado e conserva a distribuição antiga sem chave', () => {
    const key = readFileSync('scripts/extension-public-key.txt','utf8').trim();
    const id = createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0,32)
      .replace(/./g, x => String.fromCharCode(97 + parseInt(x,16)));
    expect(id).toBe(stableId);
    const manifest = JSON.parse(readFileSync('public/manifest.json','utf8'));
    expect(manifest.key).toBeUndefined();
    expect(manifest.oauth2.scopes).toEqual(['https://www.googleapis.com/auth/drive.appdata']);
    expect(manifest.host_permissions).toBeUndefined();
  });
  it('exige o cliente da loja para o Drive com o ID da loja', async () => {
    ext(storeId, undefined, 'outro');
    expect(supported()).toBe(false);
    for (const key of [undefined, 'public']) {
      ext(storeId, key, storeClientId);
      expect(await auth(true)).toBe('test');
    }
  });
  it('não pede login em IDs desconhecidos', async () => {
    const api = ext('outro');
    expect(supported()).toBe(false);
    await expect(auth(true)).rejects.toThrow('compatível');
    expect(api.getAuthToken).not.toHaveBeenCalled();
  });
  it('não abre uma janela de autorização durante a consulta periódica', async () => {
    const api = ext(stableId, 'public');
    expect(await auth(false)).toEqual('test');
    expect(api.getAuthToken).toHaveBeenCalledWith({interactive:false});
  });
  it('escolhe o pacote de atualização pelo tipo de identidade', () => {
    const assets = ['instalar','atualizar'].map(t => {
      const name = 'tomo-chrome-' + t + '-v1.5.0.zip';
      return { name, browser_download_url: 'https://github.com/LucasCamy/tomo/releases/download/v1.5.0/'+name };
    });
    const update = () => validateGitHubReleasePayload({assets,tag_name:'v1.5.0'}, '1.4.0');
    ext('outro');
    expect(update().zipAssetName).toBe(assets[1].name);
    ext(stableId, 'public');
    expect(update().zipAssetName).toBe(assets[0].name);
  });
  it('limita a permissão ao domínio HTTPS da imagem', () => {
    expect(coverOrigin('https://cdn.example.org/path/file.jpg?q=1')).toBe('https://cdn.example.org/*');
    for (const v of ['http://example.org/a','https://127.0.0.1/a','https://intranet.local/a',
      'https://user@example.org/a','data:image/webp;base64,AA','https://[::1]/']) expect(coverOrigin(v)).toBeUndefined();
  });
});
