import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup, migration } from './community-fixture.mjs';

test('Notificações internas acompanham o acesso atual', async t => {
  const file = '009_notifications.sql';
  const {db,owner,guest,third,login,register,publish,rpc} = await setup(t,[file]);
  t.mock.timers.enable({apis:['Date'], now:Date.now()});
  const inbox = () => rpc('social_notifications()');
  const kinds = async () => (await inbox()).items.map(n => n.kind);
  const mark = id => rpc('social_mark_read($1)',[id]);
  const friend = (name,action) => rpc('social_action($1,$2)',[name,action]);
  const act = (shelf,action) => rpc('shelf_action($1,$2)',[shelf,action]);

  await db.exec('reset role');
  await db.exec(await migration(file));
  await login(null);
  await assert.rejects(inbox(),{code:'42501'});
  await assert.rejects(mark(null),{code:'42501'});
  await login(owner);
  await assert.rejects(db.query('select * from tomo_private.notifications'),{code:'42501'});

  assert.equal(await friend('guest','request'),true);
  assert.deepEqual(await kinds(),[]);
  await login(guest);
  assert.deepEqual(await kinds(),['friend']);
  const request = (await inbox()).items[0];
  assert.equal(request.handle,'owner');
  assert.equal(request.read,false);
  await login(third);
  assert.equal(await mark(request.id),false);
  await login(guest);
  assert.equal((await inbox()).unread,1);
  assert.equal(await mark(request.id),true);
  assert.equal((await inbox()).unread,0);
  assert.equal((await inbox()).items[0].read,true);
  assert.equal(await friend('owner','accept'),true);
  assert.deepEqual(await kinds(),[]);

  const late = randomUUID();
  const shelf = await publish([third,late]);
  assert.equal(await rpc('shelf_publish($1,1,null,null,$2)',[shelf,JSON.stringify([{handle:'guest'}])]),true);
  await register('late',late);
  assert.deepEqual(await kinds(),['invite']);
  assert.equal(await act(shelf,'decline'),true);
  assert.deepEqual(await kinds(),[]);
  for (const id of [third,guest]) {
    await login(id);
    assert.deepEqual(await kinds(),['invite']);
    assert.equal(await act(shelf,'accept'),true);
    assert.deepEqual(await kinds(),[]);
  }

  const action = (op,id,body) => rpc('discussion_action($1,1,0,$2,$3,$4,true)',[shelf,op,id,body]);
  assert.equal(await action('add',null,'Spoiler privado'),true);
  assert.deepEqual(await kinds(),[]);
  const comment = (await rpc('discussion_list($1,1,0)',[shelf])).comments[0].id;
  await login(owner);
  assert.deepEqual(await kinds(),['comment']);
  assert.equal(await action('add',comment,'Resposta privada'),true);
  t.mock.timers.tick(1000);
  assert.equal(await action('react',comment,'like'),true);
  assert.equal(await action('react',comment,'love'),true);
  await login(third);
  assert.deepEqual(await kinds(),['comment']);
  assert.equal(await friend('guest','block'),true);
  assert.deepEqual(await kinds(),[]);
  await login(guest);
  const news = await inbox();
  assert.deepEqual(await kinds(),['reaction','reply']);
  assert.equal(news.unread,2);
  for (const n of news.items) {
    assert.equal(n.shelf,shelf);
    assert.equal(n.item,0);
    assert.equal(n.handle,'owner');
    assert.ok(Date.parse(n.createdAt));
  }
  assert.doesNotMatch(JSON.stringify(news),/privad|example.org|Spoiler|Resposta/i);
  assert.equal(await mark(null),true);
  assert.equal((await inbox()).unread,0);

  await login(owner);
  assert.equal(await action('react',comment,''),true);
  await login(guest);
  assert.deepEqual(await kinds(),['reply']);
  await login(owner);
  assert.equal(await rpc("discussion_action($1,1,null,'disable',null,'',false)",[shelf]),true);
  const items = [{title:'Novo',url:'https://example.org/item'}];
  assert.equal(await rpc("shelf_publish($1,1,'Coleção',$2,'[]')",[shelf,JSON.stringify(items)]),true);
  await login(guest);
  assert.deepEqual(await kinds(),['update']);

  await db.exec('reset role');
  await db.query("select tomo_private.push_notification($1,$2,'update',$3) from generate_series(1,110)",[guest,owner,shelf]);
  await login(guest);
  assert.equal((await inbox()).items.length,100);
  await db.exec('reset role');
  await db.query('insert into tomo_private.suspended(id) values($1)',[owner]);
  await login(guest);
  assert.deepEqual(await kinds(),[]);
  await login(owner);
  await assert.rejects(inbox(),{code:'42501'});
  await db.exec('reset role');
  await db.query('delete from tomo_private.suspended where id=$1',[owner]);
  await login(owner);
  assert.equal(await act(shelf,'revoke'),true);
  await login(guest);
  assert.deepEqual(await kinds(),[]);

  const another = await publish();
  await login(guest);
  assert.equal(await act(another,'accept'),true);
  await login(owner);
  for (const index of [null,0]) {
    assert.equal(await rpc("discussion_action($1,1,$2,'add',null,'Leitura',false)",[another,index]),true);
    t.mock.timers.tick(1000);
  }
  const reordered = [{title:'Outra',url:'https://example.org/new'},...items];
  assert.equal(await rpc("shelf_publish($1,1,'Coleção',$2,'[]')",[another,JSON.stringify(reordered)]),true);
  await login(guest);
  assert.deepEqual((await inbox()).items.map(n => [n.kind,n.item]),[
    ['update',null],['comment',1],['comment',null]
  ]);
});
