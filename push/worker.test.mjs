import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { generateVAPIDKeys } from 'web-push';
import { deliver, processBatch, validEndpoint } from './worker.mjs';

const vapid = { ...generateVAPIDKeys(), subject: 'https://tomo.cloudlane.com.br' };
const device = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc:123',
  p256dh: generateVAPIDKeys().publicKey,
  auth: randomBytes(16).toString('base64url'),
};

test('restringe provedores, caminho, protocolo, porta, tamanho e credenciais', () => {
  for (const url of [device.endpoint, 'https://fcm.googleapis.com/wp/xyz',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc', 'https://wns.notify.windows.com/w/?token=a%2Bb']) {
    assert.equal(validEndpoint(url), true);
  }
  for (const url of ['http://fcm.googleapis.com/wp/a', 'https://fcm.googleapis.com.evil.com/wp/x',
    'https://fcm.googleapis.com/wp/%2e%2e/x', 'https://fcm.googleapis.com:123/wp/a',
    'https://web.push.apple.com@localhost/x', 'https://127.0.0.1/wp/x', device.endpoint + '#fragment',
    device.endpoint + 'x'.repeat(2048)]) {
    assert.equal(validEndpoint(url), false);
  }
});

test('assina e cifra apenas o aviso genérico sem redirecionamento', async () => {
  let observed;
  const result = await deliver(device, vapid, async (endpoint, request) => {
    observed = { endpoint, ...request };
    return new Response(null, {status:201});
  });
  assert.equal(result, 'sent');
  assert.equal(observed.endpoint, device.endpoint);
  assert.equal(observed.redirect, 'manual');
  assert.equal(observed.method, 'POST');
  assert.equal(observed.headers.TTL, 900);
  assert.equal(observed.headers['Content-Encoding'], 'aes128gcm');
  assert.ok(observed.headers.Authorization.startsWith('vapid '));
  assert.ok(!observed.body.toString().includes('tomo-social'));
});

test('renova falhas transitórias e remove inscrições expiradas', async () => {
  for (const status of [301, 404, 410, 429, 503]) {
    assert.equal(await deliver(device, vapid, async () => new Response(null, {status})),
      [404, 410].includes(status) ? 'expired' : 'retry');
  }
  assert.equal(await deliver(device, vapid, async () => { throw new Error(); }), 'retry');
});

test('confirma reservas individualmente e ignora dispositivos inválidos sem enviar', async () => {
  const rows = [{ ...device, id: 'a', endpoint: 'http://localhost/' }, { ...device, id: 'b' }];
  const confirmed = [];
  const db = { query: async (sql, values) => {
    if (!values) {
      assert.match(sql, /claim_push\(10\)/);
      return { rows };
    }
    assert.match(sql, /finish_push/);
    confirmed.push(values);
  }};
  let sends = 0;
  await processBatch(db, vapid, async () => { sends++; return new Response(); });
  assert.equal(sends, 1);
  assert.deepEqual(confirmed, [['a','expired'], ['b','sent']]);
});
