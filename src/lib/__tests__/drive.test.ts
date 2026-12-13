import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupValidationError, createBackupPayload } from '../backup';
import { downloadDriveSnapshot, findLatestDriveSnapshot, uploadDriveSnapshot, listReplicas, writeReplica } from '../drive';
import { emptyReplica } from '../../sync/replica';

const api = vi.fn<typeof fetch>();
const file = { id: 'abc_1-2', name: 'tomo.json', createdTime: '2026-12-13T12:00:00Z' };
const token = 'token-de-teste';
const upload = 'https://www.googleapis.com/upload/drive/v3/files';
const session = `${upload}?uploadType=resumable&upload_id=123`;
const payload = createBackupPayload([], []);
const raw = JSON.stringify({ ...payload, extra: 'ignorar' });

describe('backups e sincronização no Google Drive', () => {
  beforeEach(() => {
    api.mockReset();
    vi.stubGlobal('fetch', api);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('separa réplicas de backups e atualiza apenas o arquivo deste dispositivo', async () => {
    const replica = { id: file.id, version: '1', appProperties: { node: 'pc' } };
    api.mockResolvedValueOnce(Response.json({ files: [replica] }))
      .mockResolvedValueOnce(new Response(null, { headers: { Location: session } }))
      .mockResolvedValueOnce(Response.json({ ...replica, version: '2' }));
    const [previous] = await listReplicas(token);
    expect(new URL(String(api.mock.calls[0][0])).searchParams.get('q')).toContain("value='tomo-sync-1'");
    await expect(writeReplica(token, 'celular', emptyReplica(), previous)).rejects.toThrow('outro dispositivo');
    expect((await writeReplica(token, 'pc', emptyReplica(), previous)).version).toBe('2');
    expect(String(api.mock.calls[1][0]).split('?')[0]).toBe(upload + '/' + file.id);
    expect(api.mock.calls[1][1]?.method).toBe('PATCH');
    expect(api.mock.calls[2][1]?.method).toBe('PUT');
  });

  it('recusa enviar a réplica para uma sessão fora do Drive', async () => {
    api.mockResolvedValueOnce(new Response(null, { headers: { Location: 'https://example.org/?upload_id=123' } }));
    await expect(writeReplica(token, 'pc', emptyReplica())).rejects.toThrow('Sessão');
    expect(api).toHaveBeenCalledTimes(1);
  });

  it('consulta o backup mais recente na pasta privada e aceita páginas vazias', async () => {
    api.mockResolvedValueOnce(Response.json({ files: [], nextPageToken: 'p2' }))
      .mockResolvedValueOnce(Response.json({ files: [file] }));
    expect(await findLatestDriveSnapshot(token)).toEqual(file);
    const query = new URL(String(api.mock.calls[1][0])).searchParams;
    expect(query.get('spaces')).toBe('appDataFolder');
    expect(query.get('q')).toContain("key='tomo' and value='shelf-v1'");
    expect(query.get('orderBy')).toBe('createdTime desc');
    expect(query.get('pageToken')).toBe('p2');
  });

  it('distingue pasta vazia de autorização expirada', async () => {
    api.mockResolvedValueOnce(Response.json({ files: [] }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    expect(await findLatestDriveSnapshot(token)).toBeNull();
    await expect(findLatestDriveSnapshot(token)).rejects.toThrow('Reconecte');
  });

  it('baixa somente o conteúdo do ID escolhido e devolve JSON sanitizado', async () => {
    api.mockResolvedValueOnce(new Response(raw));
    const result = await downloadDriveSnapshot(token, file.id);
    expect(JSON.parse(result)).not.toHaveProperty('extra');
    expect(api.mock.calls[0][0]).toBe(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`);
  });

  it.each([
    JSON.stringify({ ...payload, schemaVersion: 2 }),
    JSON.stringify({ ...payload, items: [{ url: 'javascript:alert(1)' }] }),
    'inválido',
  ])('valida o JSON antes de enviar e após receber', async (invalid) => {
    await expect(uploadDriveSnapshot(token, invalid)).rejects.toThrow(BackupValidationError);
    expect(api).not.toHaveBeenCalled();
    api.mockResolvedValueOnce(new Response(invalid));
    await expect(downloadDriveSnapshot(token, file.id)).rejects.toThrow(BackupValidationError);
  });

  it('cria um arquivo privado sem atualizar anteriores, enviar cookies ou incluir campos extras', async () => {
    api.mockResolvedValueOnce(new Response(null, { headers: { Location: session } }))
      .mockResolvedValueOnce(Response.json(file));
    expect(await uploadDriveSnapshot(token, raw)).toEqual(file);
    const [[url, start], [target, send]] = api.mock.calls;
    expect(String(url).split('?')[0]).toBe(upload);
    expect(start?.method).toBe('POST');
    expect(JSON.parse(String(start?.body))).toMatchObject({
      parents: ['appDataFolder'],
      appProperties: { tomo: 'shelf-v1' },
      mimeType: 'application/json',
    });
    expect(target).toBe(session);
    expect(send?.method).toBe('PUT');
    expect(JSON.parse(String(send?.body))).not.toHaveProperty('extra');
    for (const [endpoint, init] of api.mock.calls) {
      expect(String(endpoint)).not.toContain(token);
      expect(init).toMatchObject({ credentials: 'omit', redirect: 'error', cache: 'no-store' });
      expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${token}`);
    }
  });

  it('rejeita IDs, sessões externas e tokens vazios antes de transmitir dados', async () => {
    await expect(downloadDriveSnapshot(token, '../files')).rejects.toThrow('Identificador');
    await expect(findLatestDriveSnapshot('')).rejects.toThrow('Conecte');
    expect(api).not.toHaveBeenCalled();
    api.mockResolvedValueOnce(new Response(null, { headers: { Location: 'https://example.org/' } }));
    await expect(uploadDriveSnapshot(token, raw)).rejects.toThrow('Sessão');
    expect(api).toHaveBeenCalledTimes(1);
  });
});
