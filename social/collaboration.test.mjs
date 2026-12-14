import assert from 'node:assert/strict';
import { test } from 'node:test';
import { digest, migration, setup } from './community-fixture.mjs';

const files = ['009_notifications.sql','010_profiles.sql','011_discovery.sql','012_feed.sql',
  '013_interactions.sql','014_showcase.sql','015_push.sql'];
const original = {title:'Original',url:'https://example.org/1'};
const added = {title:'Adicionada',url:'https://example.org/2'};
const edited = {...added,title:'Revisada'};
const denied = {code:'42501'};

async function fixture(t, pending = false) {
  const context = await setup(t,files);
  const {rpc,db,owner,guest,login,publish} = context;
  // Uma publicação e um convite já existentes precisam sobreviver à migração.
  const id = await publish([guest],[original]);
  const shelf = async () => (await rpc('shelf_list()')).find(row=>row.id===id);
  const invitation = (await shelf()).readers[0].id;
  const accept = async () => {
    await login(guest);
    assert.ok(await rpc("shelf_action($1,'accept')",[id]));
    await login(owner);
  };
  if (!pending) await accept();
  const install = async () => {
    await db.exec('reset role');
    await db.exec(await migration('016_collaboration.sql'));
    await login(owner);
  };
  await install();
  const team = (target=id) => rpc('shelf_team($1)',[target]);
  const editor = (enabled=true,reader=invitation) => rpc('shelf_editor($1,$2,$3)',[id,reader,enabled]);
  const change = (revision,action='add',index=null,entry=null,recovery=null) =>
    rpc('shelf_change($1,$2,$3,$4,$5,$6)',[id,revision,action,index,entry,recovery]);
  const add = (revision=1,entry=added) => change(revision,'add',null,entry);
  const legacy = (revision,items) =>
    rpc("shelf_publish($1,$2,'Coleção',$3,'[]')",[id,revision,JSON.stringify(items)]);
  return {...context,id,invitation,accept,install,shelf,team,editor,change,add,legacy};
}

test('somente o dono promove leitores aceitos da própria estante e revoga o acesso',async t=>{
  const {id,owner,guest,third,login,publish,rpc,invitation,accept,team,editor,add,legacy,shelf}=await fixture(t,true);
  assert.equal((await team()).role,'owner');
  assert.equal(await editor(),false);
  await login(guest);
  assert.equal(await team(),null);
  assert.equal(await add(),false);
  await login(third);
  assert.equal(await team(),null);
  assert.equal(await add(),false);
  await accept();
  await login(guest);
  assert.equal((await team()).role,'reader');
  assert.equal(await editor(),false);
  assert.equal(await add(),false);
  const another = await publish();
  await login(guest);
  assert.ok(await rpc("shelf_action($1,'accept')",[another]));
  await login(owner);
  const foreign = (await rpc('shelf_list()')).find(row=>row.id===another).readers[0].id;
  assert.equal(await editor(true,foreign),false);
  assert.ok(await editor());
  assert.deepEqual((await team()).editors,[invitation]);
  await login(guest);
  assert.equal((await team()).role,'editor');
  assert.equal((await team(another)).role,'reader');
  assert.deepEqual((await team()).editors,[]);
  assert.equal(await editor(false),false);
  assert.equal(await legacy(1,[added]),false);
  assert.equal(await rpc("shelf_visibility($1,1,'public',false)",[id]),false);
  assert.equal(await rpc("shelf_action($1,'revoke')",[id]),false);
  await login(owner);
  assert.ok(await editor(false));
  assert.deepEqual((await team()).editors,[]);
  await login(guest);
  assert.equal((await team()).role,'reader');
  assert.equal(await add(),false);
  assert.deepEqual((await shelf()).items,[original]);
  await login(owner);
  assert.ok(await editor());
  assert.ok(await rpc('shelf_remove($1,$2)',[id,invitation]));
  await login(guest);
  assert.equal(await team(),null);
  assert.equal(await add(),false);
});

test('sessões, bloqueios e suspensão prevalecem sobre o papel de editor',async t=>{
  const {rpc,db,login,owner,guest,editor,team,add}=await fixture(t);
  assert.ok(await editor());
  await login(null);
  await assert.rejects(team(),denied);
  await assert.rejects(editor(),denied);
  await assert.rejects(add(),denied);
  await db.exec('reset role');
  await db.query('select tomo_private.set_suspended($1,true)',[owner]);
  await login(guest);
  assert.equal(await team(),null);
  assert.equal(await add(),false);
  await db.exec('reset role');
  await db.query('select tomo_private.set_suspended($1,false)',[owner]);
  await login(guest);
  assert.ok(await rpc("social_action('owner','block')"));
  assert.equal(await team(),null);
  assert.equal(await add(),false);
  assert.ok(await rpc("social_action('owner','unblock')"));
  assert.equal(await team(),null);
  await db.exec('reset role');
  await db.query('select tomo_private.set_suspended($1,true)',[guest]);
  await login(guest);
  await assert.rejects(team(),denied);
  await assert.rejects(add(),denied);
});

test('validação de itens e de revisões impede sobrescrita e registros indevidos',async t=>{
  const {guest,login,editor,team,change,add,shelf}=await fixture(t);
  assert.ok(await editor());
  await login(guest);
  const before = await team();
  for (const entry of [original,null,{...added,notes:'privada'},{...added,url:'javascript:void(0)'},{}]) {
    assert.equal(await add(1,entry),false);
  }
  assert.equal(await change(1,'remove',0),false);
  assert.equal(await change(1,'edit',-1,added),false);
  assert.equal(await change(1,'edit',1,added),false);
  assert.equal(await change(1,'promote'),false);
  assert.equal(await add(null),false);
  assert.deepEqual(await team(),before);
  assert.ok(await add());
  assert.equal(await change(1,'remove',0),false);
  assert.equal(await change(1,'edit',1,edited),false);
  assert.equal(await change(2,'remove',2),false);
  assert.deepEqual((await shelf()).items,[original,added]);
  assert.equal((await team()).revision,2);
});

test('atribuição acompanha edição e recuperação pelo dono sem revelar obras removidas ao editor',async t=>{
  const {id,owner,guest,login,editor,team,change,add,shelf,install,rpc}=await fixture(t);
  t.mock.timers.enable({apis:['Date'],now:Date.now()});
  assert.deepEqual((await team()).authors,['owner']);
  assert.ok(await editor());
  await login(guest);
  t.mock.timers.tick(1000);
  assert.ok(await add());
  assert.deepEqual((await team()).authors,['owner','guest']);
  assert.deepEqual((await rpc('social_notifications()')).items,[]);
  await login(owner);
  const updates = (await rpc('social_notifications()')).items;
  assert.deepEqual(updates.map(n=>[n.kind,n.handle,n.shelf]),[['update','guest',id]]);
  t.mock.timers.tick(1000);
  assert.ok(await change(2,'edit',1,edited));
  assert.deepEqual((await team()).authors,['owner','guest']);
  await login(guest);
  t.mock.timers.tick(1000);
  assert.ok(await change(3,'remove',1));
  assert.deepEqual((await shelf()).items,[original]);
  const shared = await team();
  assert.ok(shared.history.every(event => event.title===null && event.removed===null));
  const removal = shared.history.find(event=>event.action==='remove');
  assert.equal(removal.actor,'guest');
  assert.equal(await change(4,'restore',null,null,removal.id),false);
  await login(owner);
  const log = (await team()).history;
  assert.deepEqual(log.map(event=>event.action),['remove','edit','add','grant']);
  assert.deepEqual(log.map(event=>event.actor),['guest','owner','guest','owner']);
  assert.deepEqual(log[0].removed,edited);
  assert.ok(log.every(event=>Number.isFinite(Date.parse(event.at))));
  assert.equal(await change(3,'restore',null,null,removal.id),false);
  assert.equal(await change(4,'restore',null,null,log[1].id),false);
  t.mock.timers.tick(1000);
  assert.ok(await change(4,'restore',null,null,removal.id));
  assert.deepEqual((await shelf()).items,[original,edited]);
  const restored = await team();
  assert.equal(restored.history[0].action,'restore');
  assert.deepEqual(restored.authors,['owner','guest']);
  await install();
  assert.deepEqual(await team(),restored);
  assert.ok(await change(5,'remove',1));
  assert.equal(await change(6,'restore',null,null,removal.id),false);
  assert.ok(await rpc("shelf_visibility($1,6,'public',false)",[id]));
  await login(guest);
  assert.equal(await team(),null);
  assert.equal(await add(7),false);
  assert.doesNotMatch(JSON.stringify(await rpc("profile_view('owner')")),/Revisada|guest|history|editors/);
});

test('a substituição pela versão antiga preserva autoria por URL e permite recuperar remoções',async t=>{
  const {owner,guest,login,editor,team,legacy,shelf,add,change}=await fixture(t);
  assert.ok(await editor());
  await login(guest);
  assert.ok(await add());
  await login(owner);
  assert.equal(await legacy(1,[original]),false);
  assert.ok(await legacy(2,[edited,original]));
  assert.deepEqual((await team()).authors,['guest','owner']);
  assert.ok(await legacy(3,[original]));
  const {history}=await team();
  const removal = history.find(row=>row.action==='remove');
  assert.deepEqual(removal.removed,edited);
  assert.equal(history.filter(event=>event.action==='update').length,2);
  assert.ok(await change(4,'restore',null,null,removal.id));
  assert.deepEqual((await team()).authors,['owner','guest']);
  assert.deepEqual((await shelf()).items,[original,edited]);
});

test('bloqueio entre leitores e suspensão ocultam a identidade de quem contribuiu',async t=>{
  const {id,guest,third,owner,login,editor,team,rpc,db,add}=await fixture(t);
  const targets = JSON.stringify([{target:digest(third),hint:'Teste'}]);
  assert.ok(await rpc('shelf_publish($1,1,null,null,$2)',[id,targets]));
  assert.ok(await editor());
  await login(guest);
  assert.ok(await add());
  await login(third);
  assert.ok(await rpc("shelf_action($1,'accept')",[id]));
  assert.deepEqual((await team()).authors,['owner','guest']);
  assert.ok(await rpc("social_action('guest','block')"));
  const blocked = await team();
  assert.deepEqual(blocked.authors,['owner',null]);
  assert.equal(blocked.history.find(event=>event.action==='add').actor,null);
  assert.ok(await rpc("social_action('guest','unblock')"));
  await db.exec('reset role');
  await db.query('select tomo_private.set_suspended($1,true)',[guest]);
  await login(owner);
  const suspended = await team();
  assert.deepEqual(suspended.authors,['owner',null]);
  assert.equal(suspended.history.find(event=>event.action==='add').actor,null);
  await login(guest);
  await assert.rejects(add(3,edited),denied);
});

test('histórico privado limitado, cota diária e exclusão com a publicação',async t=>{
  const {db,id,rpc,editor,team,guest,login,add,change}=await fixture(t);
  for (const table of ['team_history','team_credits','team_usage']) {
    await assert.rejects(db.exec('select * from tomo_private.' + table),denied);
  }
  // Evitar empates do relógio no PGlite e a virada do dia UTC.
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2027,0,1,12)});
  assert.ok(await editor());
  for (let i=1; i<=99; i++) {
    t.mock.timers.tick(1000);
    assert.ok(await change(i,'edit',0,{...original,title:'Versão '+i}));
  }
  const {history}=await team();
  assert.equal(history.length,50);
  assert.equal(new Set(history.map(row=>row.id)).size,50);
  assert.deepEqual(history.map(row=>row.title),Array.from({length:50},(_,i)=>'Versão '+(99-i)));
  assert.equal(await add(100),false);
  assert.deepEqual((await team()).history,history);
  t.mock.timers.tick(1000);
  assert.ok(await editor(false));
  assert.equal((await team()).history[0].action,'revoke');
  assert.equal(await editor(),false);
  assert.ok(await rpc("shelf_action($1,'revoke')",[id]));
  await login(guest);
  assert.equal(await team(),null);
  await db.exec('reset role');
  for (const table of ['team_history','team_credits']) {
    assert.deepEqual((await db.query('select * from tomo_private.' + table)).rows,[]);
  }
});
