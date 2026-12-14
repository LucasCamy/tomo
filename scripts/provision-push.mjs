import { createECDH, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';

// Sempre por stdin, sem credenciais na linha de comando, no disco ou na saída.
function run(args, input) {
  const result = spawnSync('kubectl', ['-n', 'tomo', ...args], { encoding: 'utf8', input });
  if (result.status !== 0) throw new Error('Confira o contexto, a migração 015 e o Secret tomo-push.');
  return result.stdout.trim();
}
const query = statement => run(['exec', '-i', 'deploy/tomo-db', '-c', 'db', '--', 'psql', '-X',
  '-h', '127.0.0.1', '-U', 'supabase_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt'], statement);
const current = query('select public_key from tomo_private.push_config;');
const lookup = ['get', 'secret', 'tomo-push'];
const key = createECDH('prime256v1');
if (!run([...lookup, '--ignore-not-found', '-o', 'name'])) {
  if (current || query("select 1 from pg_roles where rolname='tomo_push';")) {
    throw new Error('Recupere o Secret tomo-push original antes de continuar.');
  }
  key.generateKeys();
  const padded = Buffer.alloc(32);
  const privateKey = key.getPrivateKey();
  privateKey.copy(padded, 32 - privateKey.length);
  run(['create', '-f', '-'], JSON.stringify({
    apiVersion: 'v1', kind: 'Secret', metadata: { name: 'tomo-push', namespace: 'tomo' },
    type: 'Opaque', stringData: {
      VAPID_PUBLIC: key.getPublicKey('base64url'), VAPID_PRIVATE: padded.toString('base64url'),
      PGPASSWORD: randomBytes(40).toString('hex'),
    },
  }));
}
const data = JSON.parse(run([...lookup, '-o', 'json'])).data;
const read = name => Buffer.from(data[name] ?? '', 'base64').toString();
const password = read('PGPASSWORD');
const publicKey = read('VAPID_PUBLIC');
key.setPrivateKey(Buffer.from(read('VAPID_PRIVATE'), 'base64url'));
if (!/^[a-f0-9]{80}$/.test(password) || key.getPublicKey('base64url') !== publicKey ||
    (current && current !== publicKey)) {
  throw new Error('Secret inconsistente. Nenhuma chave foi substituída.');
}
query(`begin;
  set local log_statement='none';
  set local log_min_error_statement='panic';
  set local password_encryption='scram-sha-256';
  do $$ begin
    if not exists(select from pg_roles where rolname='tomo_push') then
      create role tomo_push login noinherit;
    elsif exists(select from pg_roles where rolname='tomo_push' and
      (rolsuper or rolbypassrls or rolcreatedb or rolcreaterole or rolreplication or rolinherit or
       oid in (select member from pg_auth_members))) then
      raise exception 'Perfil de serviço incompatível';
    end if;
  end $$;
  alter role tomo_push login connection limit 2 password '${password}';
  grant usage on schema tomo_private to tomo_push;
  grant execute on function tomo_private.claim_push(integer),tomo_private.finish_push(uuid,text) to tomo_push;
  insert into tomo_private.push_config(singleton,public_key) values(true,'${publicKey}') on conflict do nothing;
  commit;`);
console.log('Fila de avisos configurada. Chaves preservadas.');
