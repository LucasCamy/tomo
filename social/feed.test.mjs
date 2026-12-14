import test from 'node:test';
import assert from 'node:assert/strict';
import { migration, setup } from './community-fixture.mjs';

const migrations = ['009_notifications.sql','010_profiles.sql','011_discovery.sql','012_feed.sql'];
const empty = { items: [], more: false };
const entries = JSON.stringify([{title:'Somente no perfil',url:'https://example.org/leitura'}]);

async function fixture(t, files=migrations) {
  const context = await setup(t, files);
  // O clock_timestamp() do PGlite pode coincidir no mesmo milissegundo.
  // Avançar apenas quando a ordem cronológica fizer parte da expectativa.
  t.mock.timers.enable({apis:['Date'], now:Date.now()});
  const { login, rpc, owner, guest } = context;
  const feed = (section='friends',page=0) => rpc('social_feed($1,$2)',[section,page]);
  async function connect() {
    await login(owner);
    assert.ok(await rpc("social_action('guest','request')"));
    await login(guest);
    assert.ok(await rpc("social_action('owner','accept')"));
  }
  return {
    ...context, feed, connect,
    titles: async section => (await feed(section)).items.map(item => item.title),
    create: (title,visibility='public') => rpc('shelf_create($1,$2,$3)',[title,entries,visibility]),
    set: (id,revision,visibility,featured=false) =>
      rpc('shelf_visibility($1,$2,$3,$4)',[id,revision,visibility,featured]),
  };
}

test('atividade é restrita a amigos aceitos e à audiência atual, sem links ou convites', async t => {
  const { db, rpc, owner, guest, third, login, publish, create, feed, titles } = await fixture(t);
  const direct = await publish();
  assert.ok(await create('Privada','private'));
  assert.ok(await create('Grupo','friends'));
  t.mock.timers.tick(1000);
  assert.ok(await create('Comunidade'));
  assert.ok(await rpc("social_action('guest','request')"));
  assert.deepEqual(await feed(),empty);
  assert.deepEqual(await feed('recommended'),empty);
  await login(guest);
  assert.ok(await rpc("shelf_action($1,'accept')",[direct]));
  assert.deepEqual(await feed(),empty);
  assert.deepEqual(await titles('recommended'),['Comunidade']);
  assert.ok(await rpc("social_action('owner','accept')"));
  assert.deepEqual(await titles(),['Comunidade','Grupo']);
  assert.deepEqual(await titles('recommended'),['Comunidade']);
  assert.ok(await create('Do convidado','friends'));
  await login(owner);
  assert.deepEqual(await titles(),['Do convidado']);
  await login(third);
  assert.deepEqual(await feed(),empty);
  assert.deepEqual(await titles('recommended'),['Comunidade']);
  await db.exec('reset role');
  await db.query("update tomo_private.profiles set avatar='data:image/jpeg;base64,exemplo' where id=$1",[owner]);
  await login(guest);
  const [row] = (await feed()).items;
  assert.ok(Number.isFinite(Date.parse(row.occurredAt)));
  assert.deepEqual(row,{
    id:row.id,title:'Comunidade',count:1,featured:false,visibility:'public',
    owner:{handle:'owner',name:'owner',avatar:''},activity:'published',occurredAt:row.occurredAt,
  });
  assert.ok(await rpc("social_action('owner','remove')"));
  assert.deepEqual(await feed(),empty);
  assert.deepEqual(await titles('recommended'),['Comunidade']);
});

test('a última mudança de conteúdo substitui a anterior, sem revelar mudanças privadas', async t => {
  const { db, rpc, owner, guest, login, connect, create, feed, set, titles } = await fixture(t,migrations.slice(0,3));
  assert.ok(await create('Antiga','friends'));
  assert.ok(await create('Pública'));
  const id = (await rpc('shelf_list()')).find(s => s.title==='Antiga').id;
  const install = async () => {
    await db.exec('reset role');
    await db.exec(await migration('012_feed.sql'));
  };
  await install();
  await connect();
  const [known,legacy] = (await feed()).items;
  assert.ok(Number.isFinite(Date.parse(known.occurredAt)));
  assert.equal(legacy.occurredAt,null);
  const read = async () => {
    await login(guest);
    const result = await feed();
    await login(owner);
    return result.items;
  };
  await login(owner);
  const update = (rev,title,items=entries) => rpc("shelf_update($1,$2,$3,$4,'friends')",[id,rev,title,items]);
  t.mock.timers.tick(1000);
  assert.ok(await update(1,'Novo título'));
  const [updated] = await read();
  assert.equal(updated.activity,'updated');
  assert.equal(updated.id,id);
  assert.ok(Number.isFinite(Date.parse(updated.occurredAt)));
  t.mock.timers.tick(1000);
  assert.ok(await update(2,'Novo título'));
  assert.ok(await set(id,3,'friends',true));
  await install();
  assert.deepEqual(await read(),[{...updated,featured:true},known]);
  assert.ok(await update(4,'Novo título',entries.replace('leitura','outra')));
  assert.ok(Date.parse((await read())[0].occurredAt) > Date.parse(updated.occurredAt));
  assert.ok(await set(id,5,'private'));
  assert.deepEqual(await read(),[known]);
  assert.ok(await rpc("shelf_update($1,6,'Rascunho',$2,'private')",[id,entries]));
  assert.deepEqual(await read(),[known]);
  assert.ok(await set(id,7,'public'));
  const [changed] = await read();
  assert.equal(changed.activity,'published');
  assert.equal(changed.title,'Rascunho');
  assert.equal(changed.visibility,'public');
  await login(guest);
  assert.deepEqual(await titles('recommended'),['Rascunho','Pública']);
  await login(owner);
  assert.ok(await rpc("shelf_action($1,'revoke')",[id]));
  assert.deepEqual(await read(),[known]);
});

test('recomendações priorizam destaques, alternam autores e paginam de modo estável', async t => {
  const { rpc, owner, guest, third, login, create, feed, set } = await fixture(t);
  assert.ok(await create('Destaque'));
  const [shelf] = await rpc('shelf_list()');
  assert.ok(await set(shelf.id,1,'public',true));
  await login(third);
  assert.ok(await create('Outro autor'));
  await login(owner);
  // Forçar um empate que cruza o limite da página e conferir o desempate por UUID.
  for (let i=1; i<10; i++) assert.ok(await create('Coleção ' + i));
  t.mock.timers.tick(1000);
  assert.ok(await create('Coleção 10'));
  await login(guest);
  assert.equal((await feed('recommended')).more,false);
  await login(owner);
  t.mock.timers.tick(1000);
  assert.ok(await create('Recente'));
  await login(guest);
  const first = await feed('recommended');
  const last = await feed('recommended',1);
  assert.equal(first.more,true);
  assert.equal(first.items.length,12);
  assert.deepEqual(first.items.slice(0,4).map(i => i.title),['Destaque','Recente','Outro autor','Coleção 10']);
  assert.equal(last.more,false);
  assert.equal(last.items.length,1);
  assert.equal(new Set([...first.items,...last.items].map(i => i.id)).size,13);
  const tied = [...first.items.slice(4),...last.items];
  assert.equal(new Set(tied.map(i => i.occurredAt)).size,1);
  const ids = tied.map(i => i.id);
  assert.deepEqual(ids,[...ids].sort());
  assert.deepEqual(await feed('recommended',2),empty);
  for (const page of [null,-1,100,2147483647]) assert.deepEqual(await feed('recommended',page),empty);
  for (const section of [null,'','other']) assert.deepEqual(await feed(section),empty);
});

test('bloqueio nos dois sentidos, suspensão e sessão inválida retiram o acesso', async t => {
  const { db, rpc, owner, guest, third, login, create, connect, feed } = await fixture(t);
  assert.ok(await create('Pública'));
  await connect();
  assert.ok(await create('Outra'));
  assert.ok(await rpc("social_action('owner','block')"));
  for (const user of [owner,guest]) {
    await login(user);
    assert.deepEqual(await feed(),empty);
    assert.deepEqual(await feed('recommended'),empty);
  }
  await login(third);
  assert.equal((await feed('recommended')).items.length,2);
  await db.exec('reset role');
  await db.query('select tomo_private.set_suspended($1,true)', [owner]);
  await login(third);
  assert.equal((await feed('recommended')).items.length,1);
  await db.exec('reset role');
  await db.query('delete from auth.sessions where user_id=$1',[guest]);
  for (const user of [null,owner,guest]) {
    await login(user);
    await assert.rejects(feed(),{code:'42501'});
    await assert.rejects(feed('recommended'),{code:'42501'});
  }
});
