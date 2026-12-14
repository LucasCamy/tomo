import { generateRequestDetails } from 'web-push';

const providers = /^https:\/\/(?:fcm\.googleapis\.com\/(?:fcm\/send|wp)\/|updates\.push\.services\.mozilla\.com\/wpush\/v2\/|web\.push\.apple\.com\/)[a-zA-Z0-9_.:~%+=/-]+$/;
const windows = /^https:\/\/[a-z0-9-]{1,63}\.notify\.windows\.com\/w\/\?token=[a-zA-Z0-9_.:~%+=/&-]+$/;

export function validEndpoint(endpoint) {
  return typeof endpoint === 'string' && endpoint.length <= 2048 &&
    (providers.test(endpoint) || windows.test(endpoint)) &&
    URL.canParse(endpoint) && new URL(endpoint).href === endpoint;
}

export async function deliver({ endpoint, p256dh, auth }, vapidDetails, send = fetch) {
  if (!validEndpoint(endpoint)) return 'expired';
  let request;
  try {
    request = generateRequestDetails(
      { endpoint, keys: { p256dh, auth } },
      '{"type":"tomo-social"}',
      { vapidDetails, TTL: 900, topic: 'tomo-social' }
    );
  } catch {
    // Chaves de dispositivo inválidas não devem interromper o restante do lote.
    return 'expired';
  }
  try {
    const result = await send(endpoint, {
      method: request.method, headers: request.headers, body: request.body,
      redirect: 'manual', signal: AbortSignal.timeout(8000),
    });
    await result.body?.cancel();
    if (result.ok) return 'sent';
    return [404, 410].includes(result.status) ? 'expired' : 'retry';
  } catch {
    return 'retry';
  }
}

export async function processBatch(db, vapidDetails, send, stopping = () => false) {
  const { rows } = await db.query('select * from tomo_private.claim_push(10)');
  for (const row of rows) {
    if (stopping()) return;
    const status = await deliver(row, vapidDetails, send);
    await db.query('select tomo_private.finish_push($1,$2)', [row.id, status]);
  }
}
