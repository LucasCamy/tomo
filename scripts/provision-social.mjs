import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function run(args, input) {
  const result = spawnSync('kubectl', ['-n', 'tomo', ...args], { encoding: 'utf8', input });
  if (result.status !== 0) throw new Error('Falha ao provisionar o Tomo. Verifique o Secret, o banco e as migrações do Auth.');
  return result.stdout;
}
const data = JSON.parse(run(['get','secret','tomo-social-secrets','-o','json'])).data;
function password(key) {
  const value = Buffer.from(data[key], 'base64').toString();
  if (!/^[a-f0-9]{80}$/.test(value)) throw new Error('Formato de senha inesperado');
  return value;
}
const sql = ['exec','-i','deploy/tomo-db','-c','db','--','psql','-X','-h','127.0.0.1','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1'];
if (process.argv[2] === 'roles') {
  run(sql, `begin;
    set local log_statement='none';
    set local log_min_error_statement='panic';
    set local password_encryption='scram-sha-256';
    alter role supabase_auth_admin login password '${password('AUTH_PASSWORD')}';
    alter role authenticator login noinherit password '${password('REST_PASSWORD')}';
    do $$ begin
      if not exists(select from pg_roles where rolname='tomo_backup') then
        create role tomo_backup login bypassrls;
      end if;
    end $$;
    alter role tomo_backup password '${password('BACKUP_PASSWORD')}';
    commit;`);
} else if (process.argv[2] === 'schema') {
  const migration = readFileSync(new URL('../social/001_private_pilot.sql', import.meta.url),'utf8');
  run(sql, String.raw`
select to_regnamespace('tomo_social') is null as install \gset
\if :install
${migration}
\endif
begin;
grant usage on schema auth, tomo_social to tomo_backup;
grant select on auth.users, auth.identities, tomo_social.participants, tomo_social.shared_shelves to tomo_backup;
notify pgrst, 'reload schema';
commit;`);
} else if (process.argv[2] === 'login') {
  run(sql, readFileSync(new URL('../social/002_social_login.sql', import.meta.url),'utf8'));
} else if (process.argv[2] === 'sharing') {
  run(sql, readFileSync(new URL('../social/003_private_sharing.sql', import.meta.url),'utf8'));
} else if (process.argv[2] === 'collections') {
  const migration = readFileSync(new URL('../social/004_many_shelves.sql',import.meta.url),'utf8');
  run(sql, String.raw`
select to_regclass('tomo_private.readers') is null as install \gset
\if :install
${migration}
\endif
grant usage on schema tomo_private to tomo_backup;
grant select on tomo_private.readers to tomo_backup;`);
} else if (process.argv[2] === 'community') {
  run(sql, readFileSync(new URL('../social/005_friends.sql',import.meta.url),'utf8'));
  run(sql, 'grant select on tomo_private.profiles,tomo_private.friendships,tomo_private.blocks to tomo_backup;');
} else throw new Error('Use roles, schema, login, sharing, collections ou community.');
console.log('Etapa concluída', process.argv[2]);
