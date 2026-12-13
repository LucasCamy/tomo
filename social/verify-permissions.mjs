import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const [owner, guest, third, outside] = [1,2,3,4].map(n => '00000000-0000-4000-8000-00000000000' + n);
const shelf = 'tomo_social.shared_shelves';
const entries = [{ title:'Exemplo', url:'https://example.org/book' }];
test('piloto privado em PostgreSQL descartável', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid
    $$;
  `);
  await db.exec(await readFile(new URL('001_private_pilot.sql',import.meta.url),'utf8'));
  for (const id of [owner,guest,third,outside]) {
    await db.query('insert into auth.users values ($1)',[id]);
    if (id !== outside) await db.query('insert into tomo_social.participants values ($1)',[id]);
  }
  async function login(id) {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id ?? '']);
    await db.exec(id ? 'set role authenticated' : 'set role anon');
  }
  const create = (items=entries, reader=guest) => db.query(
    'insert into '+shelf+' (reader_id,title,items) values ($1,$2,$3) returning id',
    [reader,'Leituras',JSON.stringify(items)]);
  const read = id => db.query('select items from '+shelf+' where id=$1',[id]);
  await login(owner);
  await t.test('recusa campos privados e endereços inadequados', async () => {
    const entry=entries[0];
    for(const data of [[],[{}],[{...entry,notes:'privado'}],[{...entry,coverImage:'x'}],
      [{...entry,url:'javascript:alert(1)'}],[{...entry,url:'https://host/?secret=x'}],
      [{...entry,url:'https://user:pass@host/'}],Array(51).fill(entry)]) {
      await assert.rejects(create(data),{code:'23514'});
    }
  });
  const id=(await create()).rows[0].id;
  await t.test('dono lê e altera a própria coleção', async () => {
    assert.deepEqual((await read(id)).rows,[{items:entries}]);
    assert.equal((await db.query("update "+shelf+" set title='Nova'")).affectedRows,1);
    await assert.rejects(create(),{code:'23505'});
  });
  await t.test('convidado lê sem editar, excluir ou trocar proprietário',async()=>{
    await login(guest);
    assert.equal((await read(id)).rows.length,1);
    assert.equal((await db.query("update "+shelf+" set title='Outra'")).affectedRows,0);
    assert.equal((await db.query('delete from '+shelf)).affectedRows,0);
    await assert.rejects(db.query('update '+shelf+' set owner_id=$1',[guest]),{code:'42501'});
    await assert.rejects(db.query('insert into '+shelf+' (owner_id) values ($1)',[owner]),{code:'42501'});
  });
  await t.test('terceiro não lê por ID nem lista participantes',async()=>{
    await login(third);
    assert.deepEqual((await read(id)).rows,[]);
    await assert.rejects(db.query('select * from tomo_social.participants'),{code:'42501'});
    await assert.rejects(create(entries,outside),{code:'23503'});
    await login(outside);
    await assert.rejects(create(),{code:'23503'});
    await login(null);
    await assert.rejects(read(id),{code:'42501'});
  });
  await t.test('revogação pelo dono encerra o acesso',async()=>{
    await login(owner);
    assert.equal((await db.query('delete from '+shelf)).affectedRows,1);
    await login(guest);
    assert.deepEqual((await read(id)).rows,[]);
  });
});
