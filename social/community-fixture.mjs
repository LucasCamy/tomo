import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

export const migration = file => readFile(new URL(file, import.meta.url), 'utf8');
export const digest = id => createHash('sha256').update(id+'@example.org').digest('hex');

export async function setup(t, extraMigrations = []) {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz,
      raw_app_meta_data jsonb, role text, aud text, last_sign_in_at timestamptz default now());
    create table auth.identities(user_id uuid references auth.users on delete cascade, provider text, identity_data jsonb);
    create table auth.sessions(user_id uuid references auth.users on delete cascade, id uuid primary key);
    create table auth.flow_state(user_id uuid);
    create function auth.uid() returns uuid language sql stable as $$
      select (current_setting('request.jwt.claims', true)::jsonb->>'sub')::uuid
    $$;
  `);
  for (const file of ['001_private_pilot.sql','002_social_login.sql','003_private_sharing.sql',
    '004_many_shelves.sql','005_friends.sql','006_open.sql','007_admin.sql','008_discussion.sql',...extraMigrations]) {
    await db.exec(await migration(file));
  }
  await db.exec('select tomo_private.set_registration(true)');
  async function login(id) {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,session_id:id})]);
    await db.exec(id ? 'set role authenticated' : 'set role anon');
  }
  const rpc = async (query,params=[]) =>
    (await db.query('select tomo_social.'+query+' as result',params)).rows[0].result;
  async function register(handle, id=randomUUID()) {
    await db.exec('reset role');
    const email = id+'@example.org';
    await db.query(`insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,role,aud)
      values ($1,$2,now(),'{"provider":"google"}','authenticated','authenticated')`, [id,email]);
    await db.query("insert into auth.identities values ($1,'google',$2)", [id,{email,email_verified:true}]);
    await db.query('insert into auth.sessions values ($1,$1)',[id]);
    await login(id);
    if (handle && !await rpc('social_profile($1,$2)',[handle,handle])) throw new Error('Perfil inválido.');
    return id;
  }
  const owner = await register('owner');
  const guest = await register('guest');
  const third = await register('third');
  await db.exec('reset role');
  await db.query('insert into tomo_private.admin_owner(id) values($1)',[owner]);
  await login(owner);
  async function publish(readers=[guest], items=[{title:'Exemplo',url:'https://example.org/item'}]) {
    await login(owner);
    const title = randomUUID();
    const targets = readers.map(id => ({target:digest(id),hint:'Teste'}));
    if (!await rpc('shelf_publish(null,null,$1,$2,$3)',[title,JSON.stringify(items),JSON.stringify(targets)])) {
      throw new Error('Erro ao publicar.');
    }
    return (await rpc('shelf_list()')).find(row => row.title===title).id;
  }
  return {db, owner, guest, third, login, register, rpc, publish};
}
