import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function run(args, input) {
  const result = spawnSync('kubectl', ['-n', 'tomo', ...args], { encoding: 'utf8', input });
  if (result.status !== 0) throw new Error('Falha ao provisionar o Tomo. Verifique o Secret, o banco e as migrações do Auth.');
  return result.stdout;
}
const sql = ['exec','-i','deploy/tomo-db','-c','db','--','psql','-X','-h','127.0.0.1','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1'];
const command = process.argv[2];
function readAccountId() {
  if (process.stdin.isTTY) throw new Error('Informe o UUID da conta pela entrada padrão.');
  const id = readFileSync(0, 'utf8').trim();
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new Error('UUID de conta inválido.');
  return id;
}
function query(statement) {
  return run([...sql, '-qAt'], statement).trim();
}
if (command === 'admin' && query("select to_regclass('tomo_private.comments') is not null;") === 't') {
  throw new Error('Não reaplique a migração 007 depois da 008.');
}
if (command === 'public' && query("select to_regclass('tomo_private.admin_owner') is not null;") === 't') {
  throw new Error('A fase 6.2 já está instalada. Não reaplique a migração 006.');
}
if (['login', 'sharing', 'collections', 'community'].includes(command) &&
    query("select to_regclass('tomo_private.registration') is not null;") === 't') {
  throw new Error('A fase 6.1 já está instalada. Aplicar uma etapa anterior pode desativar as proteções.');
}
if (command === 'roles') {
  const data = JSON.parse(run(['get','secret','tomo-social-secrets','-o','json'])).data;
  function password(key) {
    const value = Buffer.from(data[key], 'base64').toString();
    if (!/^[a-f0-9]{80}$/.test(value)) throw new Error('Formato de senha inesperado');
    return value;
  }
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
} else if (command === 'schema') {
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
} else if (command === 'login') {
  run(sql, readFileSync(new URL('../social/002_social_login.sql', import.meta.url),'utf8'));
} else if (command === 'sharing') {
  run(sql, readFileSync(new URL('../social/003_private_sharing.sql', import.meta.url),'utf8'));
} else if (command === 'collections') {
  const migration = readFileSync(new URL('../social/004_many_shelves.sql',import.meta.url),'utf8');
  run(sql, String.raw`
select to_regclass('tomo_private.readers') is null as install \gset
\if :install
${migration}
\endif
grant usage on schema tomo_private to tomo_backup;
grant select on tomo_private.readers to tomo_backup;`);
} else if (command === 'community') {
  run(sql, readFileSync(new URL('../social/005_friends.sql',import.meta.url),'utf8'));
  run(sql, 'grant select on tomo_private.profiles,tomo_private.friendships,tomo_private.blocks to tomo_backup;');
} else if (command === 'public') {
  run(sql, readFileSync(new URL('../social/006_open.sql', import.meta.url), 'utf8'));
  run(sql, 'grant select on tomo_private.registration, tomo_private.suspended, tomo_private.daily_usage to tomo_backup;');
} else if (command === 'admin') {
  run(sql, readFileSync(new URL('../social/007_admin.sql', import.meta.url), 'utf8'));
  run(sql, 'grant select on tomo_private.admin_owner, tomo_private.reports, tomo_private.admin_audit to tomo_backup;');
} else if (command === 'pins') {
  run(sql, readFileSync(new URL('../social/017_shelf_pins.sql', import.meta.url), 'utf8'));
} else if (command === 'collaboration') {
  run(sql, readFileSync(new URL('../social/016_collaboration.sql', import.meta.url), 'utf8'));
} else if (command === 'push') {
  run(sql, readFileSync(new URL('../social/015_push.sql', import.meta.url), 'utf8'));
} else if (command === 'showcase') {
  run(sql, readFileSync(new URL('../social/014_showcase.sql', import.meta.url), 'utf8'));
} else if (command === 'interactions') {
  run(sql, readFileSync(new URL('../social/013_interactions.sql', import.meta.url), 'utf8'));
} else if (command === 'feed') {
  run(sql, readFileSync(new URL('../social/012_feed.sql', import.meta.url), 'utf8'));
} else if (command === 'discovery') {
  run(sql, readFileSync(new URL('../social/011_discovery.sql', import.meta.url), 'utf8'));
} else if (command === 'profiles') {
  run(sql, readFileSync(new URL('../social/010_profiles.sql', import.meta.url), 'utf8'));
} else if (command === 'discussions') {
  if (query("select to_regprocedure('tomo_social.profile_view(text)') is not null;") === 't') {
    throw new Error('Não reaplique as migrações 008 e 009 depois da 010.');
  }
  for (const migration of ['008_discussion.sql', '009_notifications.sql']) {
    run(sql, readFileSync(new URL('../social/' + migration, import.meta.url), 'utf8'));
  }
  run(sql, 'grant select on tomo_private.comments, tomo_private.comment_reactions, tomo_private.discussion_usage, tomo_private.notifications to tomo_backup;');
} else if (command === 'owner') {
  const id = readAccountId();
  const confirmed = query(`insert into tomo_private.admin_owner(id)
    select id from tomo_social.participants where id='${id}' and tomo_private.verified(id)
    on conflict do nothing;
    select count(*)=1 and bool_and(id='${id}') from tomo_private.admin_owner;`);
  if (confirmed !== 't') throw new Error('Conta inválida ou administrador já definido. Nenhuma substituição foi feita.');
} else if (command === 'open' || command === 'pause') {
  if (query(`select tomo_private.set_registration(${command === 'open'});`) !== 't') {
    throw new Error('A alteração do cadastro não foi confirmada.');
  }
} else if (command === 'suspend' || command === 'resume') {
  const id = readAccountId();
  if (query(`select tomo_private.set_suspended('${id}'::uuid, ${command === 'suspend'});`) !== 't') {
    throw new Error('A alteração não foi confirmada. Confira a conta.');
  }
} else if (command !== 'status') {
  throw new Error('Use roles, schema, login, sharing, collections, community, public, admin, discussions, profiles, discovery, feed, interactions, showcase, push, collaboration, pins, owner, status, open, pause, suspend ou resume.');
}
if (['public', 'status', 'open', 'pause', 'suspend', 'resume'].includes(command)) {
  console.log(query(`select json_build_object(
    'cadastroAberto', coalesce((select enabled from tomo_private.registration where singleton), false),
    'participantes', (select count(*) from tomo_social.participants),
    'suspensos', (select count(*) from tomo_private.suspended),
    'colecoes', (select count(*) from tomo_social.shared_shelves)
  );`));
}
console.log('Etapa concluída', command);
