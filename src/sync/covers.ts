import { compressImageBlobToCoverDataUrl } from '../lib/chromeBridge';
import { embedCovers } from '../lib/db';

export function coverOrigin(source?: string) {
  if (!source?.startsWith('https://')) return;
  try {
    const url = new URL(source);
    if (url.username || url.password || url.port || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) ||
        /\.(local|localhost|internal|lan|home|arpa)$/i.test(url.hostname)) return;
    return url.origin + '/*';
  } catch { return; }
}

const limit = 8 * 1024 * 1024;
async function download(url: string) {
  const result = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer',
    redirect: 'error', signal: AbortSignal.timeout(12000) });
  const type = result.headers.get('content-type')?.split(';')[0] ?? '';
  if (!result.ok || !/^image\/(webp|png|jpe?g|avif|gif)$/i.test(type) ||
      Number(result.headers.get('content-length')) > limit || !result.body) return;
  const reader = result.body.getReader();
  const chunks: BlobPart[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); return; }
    chunks.push(new Uint8Array(value));
  }
  return compressImageBlobToCoverDataUrl(new Blob(chunks, { type }));
}

export async function saveCovers(urls: string[], progress: (done: number) => void) {
  const pending = [...new Set(urls.filter(url => coverOrigin(url)))];
  if (!pending.length) return 0;
  const origins = [...new Set(pending.map(url => coverOrigin(url)!))];
  const previous = chrome.permissions.getAll();
  const granted = await chrome.permissions.request({ origins });
  if (!granted) throw new Error('Permissão recusada. Capas originais preservadas.');
  const held = (await previous).origins ?? [];
  const temporary = origins.filter(origin => !held.includes(origin));
  const images = new Map<string, string>();
  let done = 0;
  try {
    async function worker() {
      while (pending.length) {
        const url = pending.pop()!;
        try {
          const image = await download(url);
          if (image) images.set(url, image);
        } catch { /* O site pode bloquear a imagem. Preserve a referência. */ }
        progress(++done);
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    return await embedCovers(images);
  } finally {
    if (temporary.length) await chrome.permissions.remove({ origins: temporary });
  }
}
