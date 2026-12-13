import { validateReplica, type Replica } from '../sync/replica';
import { BackupValidationError, parseAndValidateBackupJson } from './backup';

const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FIELDS = 'id,name,createdTime';
const SNAPSHOT_TYPE = 'shelf-v1';

export interface DriveSnapshot {
  id: string;
  name: string;
  createdTime: string;
}

function validatedJson(rawJson: string): string {
  const backup = parseAndValidateBackupJson(rawJson);
  // O importador local também aceita arquivos legados. O Drive usa apenas v1.
  if (JSON.parse(rawJson).schemaVersion !== 1) {
    throw new BackupValidationError('Versão de backup incompatível com o Drive.');
  }
  return JSON.stringify(backup);
}

function validId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id);
}

function snapshot(value: unknown): DriveSnapshot {
  const file = value as Partial<DriveSnapshot> | null;
  if (
    !validId(file?.id) ||
    typeof file.name !== 'string' || !file.name ||
    typeof file.createdTime !== 'string' || Number.isNaN(Date.parse(file.createdTime))
  ) {
    throw new Error('O Google Drive devolveu dados de arquivo inválidos.');
  }
  return { id: file.id, name: file.name, createdTime: file.createdTime };
}

async function request(accessToken: string, url: string, init: RequestInit = {}) {
  if (!accessToken.trim()) throw new Error('Conecte o Google Drive para continuar.');
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetch(url, {
    ...init,
    headers,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(90000),
    redirect: 'error',
    cache: 'no-store',
  });
  if (response.status === 401) throw new Error('Reconecte o Google Drive para continuar.');
  if (!response.ok) throw new Error(`Falha no Google Drive (HTTP ${response.status}).`);
  return response;
}

export async function findLatestDriveSnapshot(accessToken: string): Promise<DriveSnapshot | null> {
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `trashed = false and appProperties has { key='tomo' and value='${SNAPSHOT_TYPE}' }`,
    fields: `nextPageToken,files(${FIELDS})`,
    orderBy: 'createdTime desc',
    pageSize: '1',
  });
  // O Drive pode devolver páginas vazias antes do fim da consulta.
  while (true) {
    const response = await request(accessToken, `${FILES}?${params}`);
    const page = await response.json();
    if (!Array.isArray(page?.files)) throw new Error('Lista de backups inválida.');
    if (page.files.length) return snapshot(page.files[0]);
    if (!page.nextPageToken) return null;
    params.set('pageToken', page.nextPageToken);
  }
}

export async function downloadDriveSnapshot(accessToken: string, fileId: string): Promise<string> {
  if (!validId(fileId)) throw new Error('Identificador de backup inválido.');
  const response = await request(accessToken, `${FILES}/${fileId}?alt=media`);
  return validatedJson(await response.text());
}

export async function uploadDriveSnapshot(accessToken: string, rawJson: string): Promise<DriveSnapshot> {
  const body = validatedJson(rawJson);
  // Uma nova sessão de criação por envio, inclusive para JSON com mais de 5 MB de capas.
  const start = await request(accessToken, `${UPLOAD}?uploadType=resumable&fields=${FIELDS}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: `tomo-${new Date().toISOString()}.json`,
      parents: ['appDataFolder'],
      appProperties: { tomo: SNAPSHOT_TYPE },
      mimeType: 'application/json',
    }),
  });
  const location = start.headers.get('Location');
  if (!location?.startsWith(`${UPLOAD}?`) || !new URL(location).searchParams.get('upload_id')) {
    throw new Error('Sessão de envio do Google Drive inválida.');
  }
  const result = await request(accessToken, location, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  return snapshot(await result.json());
}



export async function driveIdentity(token: string) {
  const res = await request(token, 'https://www.googleapis.com/drive/v3/about?fields=user(permissionId,emailAddress)');
  const { user } = await res.json();
  if (!user?.permissionId || typeof user.permissionId !== 'string') throw new Error('Conta do Drive não identificada.');
  return { owner: user.permissionId as string, label: String(user.emailAddress || user.permissionId) };
}

type SyncFile = { id: string; version: string; appProperties: { node: string } };
const syncType = 'tomo-sync-1';

export async function listReplicas(token: string) {
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: "trashed = false and appProperties has { key='tomo' and value='tomo-sync-1' }",
    fields: 'nextPageToken,files(id,version,appProperties)',
    pageSize: '100',
  });
  const files: SyncFile[] = [];
  do {
    const page = await (await request(token, FILES + '?' + params)).json();
    if (!Array.isArray(page.files)) throw new Error('Lista de dispositivos inválida.');
    for (const file of page.files) {
      if (!validId(file.id) || !file.version || !file.appProperties?.node) throw new Error('Réplica inválida.');
      files.push(file);
    }
    if (!page.nextPageToken) return files;
    params.set('pageToken', page.nextPageToken);
  } while (true);
}

export async function readReplica(token: string, file: SyncFile) {
  const res = await request(token, FILES + '/' + file.id + '?alt=media');
  return validateReplica(await res.json());
}

// Cada navegador escreve apenas no próprio arquivo. Cópias manuais ficam separadas.
export async function writeReplica(token: string, node: string, doc: Replica, previous?: SyncFile) {
  if (previous && (!validId(previous.id) || previous.appProperties.node !== node)) {
    throw new Error('Réplica pertence a outro dispositivo.');
  }
  const target = previous ? UPLOAD + '/' + previous.id : UPLOAD;
  const start = await request(token, target + '?uploadType=resumable&fields=id,version,appProperties', {
    method: previous ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Upload-Content-Type': 'application/json' },
    body: JSON.stringify(previous ? {} : {
      name: 'tomo-sync-' + node + '.json', parents: ['appDataFolder'],
      appProperties: { tomo: syncType, node }, mimeType: 'application/json',
    }),
  });
  const location = start.headers.get('Location');
  if (!location || !(location.startsWith(target + '?') || location.startsWith(UPLOAD + '?')) ||
      !new URL(location).searchParams.get('upload_id')) {
    throw new Error('Sessão de envio inválida.');
  }
  const result = await request(token, location, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(doc),
  });
  const saved = await result.json();
  if (!validId(saved.id) || !saved.version) throw new Error('Gravação não confirmada.');
  return saved as SyncFile;
}
