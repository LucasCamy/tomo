import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { migration, setup } from './community-fixture.mjs';

const files = ['009_notifications.sql', '010_profiles.sql', '011_discovery.sql', '012_feed.sql', '013_interactions.sql'];
const entries = (...ids) => JSON.stringify(ids.map(id => ({ title: 'Obra '+id, url: 'https://example.org/'+id })));

async function fixture(t) {
  const data = await setup(t, files);
  t.mock.timers.enable({apis:['Date'], now:Date.now()});
  const { rpc } = data;
  const create = async (title, visibility='public') => {
    assert.ok(await rpc('shelf_create($1,$2,$3)', [title, entries(1,2), visibility]));
    return (await rpc('shelf_list()')).find(row => row.title===title).id;
  };
  const id = await create('Primeira');
  return {
    ...data, id, create,
    summary: (ids=[id]) => rpc('social_interactions($1)', [ids]),
    set: (action='follow', enabled=true, target=id) => rpc('social_set_interaction($1,$2,$3)',[target,action,enabled]),
    list: async section => (await rpc('social_feed($1,0)',[section])).items.map(row=>row.id),
    update: (rev,...ids) => rpc("shelf_update($1,$2,'Renomeada',$3,'public')",[id,rev,entries(...ids)]),
    notifications: async () => (await rpc('social_notifications()')).items,
  };
}

test('interações são idempotentes, favoritas são privadas e afinidade só reordena recomendações do titular', async t=>{
  const {id,guest,owner,third,login,set,create,list,summary,db} = await fixture(t);
  const base = {shelf_id:id,liked:false,following:false,favorited:false,likes:0,followers:0};
  assert.deepEqual(await summary(),[base]);
  assert.equal(await set(),null);
  await login(third);
  t.mock.timers.tick(1000);
  const other = await create('Outra');
  await login(guest);
  assert.deepEqual(await list('recommended'),[other,id]);
  for (const action of ['follow','favorite','like']) {
    const first = await set(action);
    assert.deepEqual(await set(action),first);
  }
  assert.deepEqual(await list('recommended'),[id,other]);
  assert.deepEqual(await list('friends'),[]);
  assert.deepEqual(await list('following'),[id]);
  assert.deepEqual(await list('favorites'),[id]);
  assert.deepEqual(await summary([id,id]),[{...base,liked:true,favorited:true,following:true,likes:1,followers:1}]);
  await db.exec('reset role');
  await db.exec(await migration(files.at(-1)));
  for (const user of [owner,third]) {
    await login(user);
    assert.deepEqual(await summary(),[{...base,likes:1,followers:1}]);
    assert.deepEqual(await list('favorites'),[]);
    assert.deepEqual(await list('following'),[]);
  }
  await login(guest);
  for (const action of ['follow','favorite','like']) await set(action,false);
  assert.deepEqual(await summary(),[base]);
  assert.deepEqual(await list('recommended'),[other,id]);
});

test('seguidores recebem um alerta por lote de URLs novas, sem alerta na remoção ou reordenação', async t=>{
  const {db,id,owner,guest,third,login,set,notifications,update,rpc} = await fixture(t);
  await login(guest);
  await set();
  await login(third);
  await set('favorite');
  await login(owner);
  assert.ok(await update(1,2,1));
  assert.ok(await update(2,2));
  assert.ok(await update(3,2,3,4));
  await login(third);
  assert.deepEqual(await notifications(),[]);
  await login(guest);
  const events=await notifications();
  assert.equal(events.length,1);
  const [event] = events;
  assert.equal(event.public,true);
  assert.equal(event.shelf,id);
  assert.equal(event.kind,'update');
  assert.equal(event.handle,'owner');
  assert.ok(await rpc('social_mark_read($1)',[event.id]));
  assert.ok((await notifications())[0].read);
  await set('follow',false);
  assert.deepEqual(await notifications(),[]);
  await set();
  await login(owner);
  assert.ok(await update(4,5));
  assert.ok(await rpc("shelf_visibility($1,5,'friends',false)",[id]));
  assert.ok(await rpc("shelf_visibility($1,6,'public',false)",[id]));
  await login(guest);
  assert.deepEqual(await notifications(),[]);
  await db.exec('reset role');
  assert.deepEqual((await db.query('select * from tomo_private.shelf_interactions')).rows,[]);
});

test('bloqueios, remoção da conta e revogação excluem vínculos sem reaparecer ao desbloquear', async t=>{
  const {id,owner,guest,third,login,set,summary,list,rpc,db} = await fixture(t);
  await login(guest);
  await set();
  await login(owner);
  assert.ok(await rpc("social_action('guest','block')"));
  await login(guest);
  assert.equal(await set(),null);
  assert.deepEqual(await summary(),[]);
  assert.deepEqual(await list('following'),[]);
  await login(owner);
  assert.ok(await rpc("social_action('guest','unblock')"));
  assert.equal((await summary())[0].followers,0);
  await login(guest);
  await set();
  assert.ok(await rpc("social_action('owner','block')"));
  assert.equal(await set('like'),null);
  await login(third);
  await set();
  assert.ok(await rpc("social_delete('EXCLUIR')"));
  await login(owner);
  assert.equal((await summary())[0].followers,0);
  await login(guest);
  assert.ok(await rpc("social_action('owner','unblock')"));
  await set('favorite');
  await login(owner);
  assert.ok(await rpc("shelf_action($1,'revoke')",[id]));
  await db.exec('reset role');
  assert.deepEqual((await db.query('select * from tomo_private.shelf_interactions')).rows,[]);
});

test('nega ações inválidas, acesso direto, estantes não públicas, sessões ausentes e suspensos', async t=>{
  const {db,id,owner,create,guest,login,publish,set,summary,list} = await fixture(t);
  const hidden=[await create('Grupo','friends'),await create('Privada','private'),await publish(),randomUUID()];
  await login(guest);
  await assert.rejects(db.exec('select * from tomo_private.shelf_interactions'),{code:'42501'});
  for (const target of hidden) assert.equal(await set('like',true,target),null);
  assert.deepEqual(await summary(hidden),[]);
  assert.deepEqual(await summary(new Array(101).fill(id)),[]);
  assert.equal(await set('bogus'),null);
  assert.equal(await set(null),null);
  assert.equal(await set('follow',null),null);
  await set();
  await db.exec('reset role');
  await db.query('select tomo_private.set_suspended($1,true)', [owner]);
  await login(guest);
  assert.deepEqual(await summary(),[]);
  assert.deepEqual(await list('following'),[]);
  assert.equal(await set(),null);
  await db.exec('reset role');
  await db.query('delete from auth.sessions where user_id=$1',[guest]);
  for (const user of [null,guest,owner]) {
    await login(user);
    await assert.rejects(set(),{code:'42501'});
    await assert.rejects(summary(),{code:'42501'});
  }
});
