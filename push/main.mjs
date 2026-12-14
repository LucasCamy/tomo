import { createECDH } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import { processBatch } from './worker.mjs';

const { VAPID_PUBLIC: publicKey, VAPID_PRIVATE: privateKey } = process.env;
const vapidDetails = { subject: 'https://tomo.cloudlane.com.br', publicKey, privateKey };
const key = createECDH('prime256v1');
key.setPrivateKey(Buffer.from(privateKey, 'base64url'));
if (key.getPublicKey('base64url') !== publicKey) throw new Error('Chaves VAPID inconsistentes.');

const db = new pg.Pool({ max: 1, connectionTimeoutMillis: 5000, statement_timeout: 10000 });
const controller = new AbortController();
const { signal } = controller;
process.once('SIGTERM', () => controller.abort());
process.once('SIGINT', () => controller.abort());
db.on('error', () => console.error('Conexão de avisos interrompida.'));

// Confirmar o acesso antes de informar prontidão ao cluster.
try {
  const { rows } = await db.query(`select has_function_privilege('tomo_private.claim_push(integer)', 'execute')
    and has_function_privilege('tomo_private.finish_push(uuid,text)', 'execute') as allowed`);
  if (!rows[0]?.allowed) throw new Error('Acesso negado à fila.');
} catch {
  console.error('Falha ao conectar à fila do Tomo.');
  process.exit(1);
}
console.log('Fila do Tomo conectada.');
while (!signal.aborted) {
  try {
    await processBatch(db, vapidDetails, fetch, () => signal.aborted);
  } catch {
    console.error('Fila temporariamente indisponível.');
  }
  await delay(10000, null, { signal }).catch(() => {});
}
await db.end();
