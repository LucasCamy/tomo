import test from 'node:test';
import assert from 'node:assert/strict';
import { migration, setup } from './community-fixture.mjs';

const entries = JSON.stringify([{title:'Teste',url:'https://example.org/teste'}]);
const migrations = ['009_notifications.sql','010_profiles.sql'];
const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCABgAGADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8qqKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA//Z';

test('perfil requer login, minimiza dados e admite apenas foto pequena ou avatar local',async t=>{
  const {rpc,db,owner,guest,login}=await setup(t,migrations);
  await login(null);
  await assert.rejects(rpc("profile_view('owner')"),{code:'42501'});
  await login(owner);
  const edit=(bio,avatar)=>rpc('profile_edit($1,$2)',[bio,avatar]);
  for(const invalid of ['https://example.org/','data:image/svg+xml;base64,YWJj','data:image/jpeg;base64,ABCD','data:image/jpeg;base64,AB','x'.repeat(25000)]) {
    assert.equal(await edit('',invalid),false);
  }
  assert.equal(await edit('a'.repeat(161),'book'),false);
  assert.equal(await edit('texto\nquebrado','book'),false);
  assert.ok(await edit('Leitor',jpeg));
  const state=await rpc('social_state()');
  assert.ok(state.admin);
  assert.equal(state.profile.avatar,jpeg);
  assert.ok(await rpc("social_action('guest','request')"));
  assert.equal((await rpc("profile_view('guest')")).relation,'outgoing');
  await login(guest);
  assert.equal((await rpc('social_state()')).incoming[0].avatar,'');
  const page=await rpc("profile_view('@owner')");
  assert.equal(page.relation,'incoming');
  assert.deepEqual(page.profile,{handle:'owner',name:'owner',avatar:jpeg,bio:'Leitor',friendCount:0});
  assert.ok(await edit('','cat'));
  await login(owner);
  assert.equal((await rpc('social_state()')).outgoing[0].avatar,'cat');
  await assert.rejects(db.exec('select * from tomo_private.profiles'),{code:'42501'});
});

test('público autenticado, amizade dinâmica, bloqueio e suspensão',async t=>{
  const {db,rpc,login,owner,guest,third}=await setup(t,migrations);
  const create=visibility=>rpc('shelf_create($1,$2,$1)',[visibility,entries]);
  for (const scope of ['private','public','friends']) assert.ok(await create(scope));
  for (const scope of ['specific','invalid',null]) assert.equal(await create(scope),false);
  const view=()=>rpc("profile_view('owner')");
  const scopes=async()=> (await view()).shelves.map(s=>s.visibility);
  assert.deepEqual(await scopes(),['friends','private','public']);
  await login(guest);
  assert.deepEqual(await scopes(),['public']);
  assert.deepEqual(await rpc('shelf_list()'),[]);
  assert.ok(await rpc("social_action('owner','request')"));
  assert.deepEqual(await scopes(),['public']);
  await login(owner);
  assert.ok(await rpc("social_action('guest','accept')"));
  await login(guest);
  assert.equal((await view()).relation,'friend');
  assert.equal((await view()).profile.friendCount,1);
  assert.deepEqual(await scopes(),['friends','public']);
  assert.ok(await rpc("social_action('owner','remove')"));
  assert.deepEqual(await scopes(),['public']);
  assert.ok(await rpc("social_action('owner','block')"));
  assert.equal(await view(),null);
  await login(owner);
  assert.equal(await rpc("profile_view('guest')"),null);
  await db.exec('reset role');
  await db.query('select tomo_private.set_suspended($1,true)',[owner]);
  await login(third);
  assert.equal(await view(),null);
});

test('convites anteriores preservados, direção entre dois perfis e conversa isolada',async t=>{
  const {db,rpc,login,owner,guest,third,publish}=await setup(t,['009_notifications.sql']);
  const id=await publish();
  await db.exec('reset role');
  for (let i=0;i<2;i++) await db.exec(await migration('010_profiles.sql'));
  await login(guest);
  const view=()=>rpc("profile_view('owner')");
  const [pending]=(await view()).shelves;
  assert.ok(pending.pending && pending.direction==='received');
  assert.deepEqual(pending.items,[]);
  assert.equal(pending.visibility,'specific');
  assert.ok(await rpc("shelf_action($1,'accept')",[id]));
  assert.ok(await rpc("discussion_action($1,1,null,'add',null,'Confidencial',false)",[id]));
  const change=(revision,visibility,featured=false)=>rpc('shelf_visibility($1,$2,$3,$4)',[id,revision,visibility,featured]);
  assert.equal(await change(1,'public'),false);
  await login(third);
  assert.deepEqual((await view()).shelves,[]);
  await login(owner);
  const [sent]=(await rpc("profile_view('guest')")).shelves;
  assert.ok(sent.mine && sent.direction==='sent');
  assert.equal(await change(2,'public'),false);
  assert.ok(await change(1,'public',true));
  assert.equal(await change(2,'specific'),false);
  assert.equal(await rpc("shelf_publish($1,2,'Antigo',$2,'[]')",[id,entries]),false);
  assert.equal(await rpc("shelf_update($1,2,'Errado',$2,'friends')",[id,entries]),false);
  assert.ok(await rpc("shelf_update($1,2,'Novo',$2,'public')",[id,entries]));
  for (const user of [third,guest,owner]) {
    await login(user);
    const [row]=(await view()).shelves;
    assert.ok(row.featured && row.direction==='published' && row.revision===3);
    assert.deepEqual(row.readers,[]);
    assert.equal(row.title,'Novo');
    if(user!==owner) assert.equal(row.owner.handle,'owner');
    await assert.rejects(rpc('discussion_list($1,3,null)',[id]),/discussion_unavailable/);
    assert.deepEqual((await rpc('social_notifications()')).items,[]);
  }
  assert.ok(await change(3,'private'));
  await login(guest);
  assert.deepEqual((await view()).shelves,[]);
  assert.deepEqual(await rpc('shelf_list()'),[]);
});

test('convites por usuário não revelam terceiros nem confundem direção ou associação por e-mail',async t=>{
  const {db,rpc,login,owner,guest,third}=await setup(t,migrations);
  await login(guest);
  assert.ok(await rpc("social_action('owner','request')"));
  await login(owner);
  assert.ok(await rpc("social_action('guest','accept')"));
  const publish=()=>rpc("shelf_publish(null,null,'Direta',$1,$2)",[entries,JSON.stringify([{handle:'guest'}])]);
  assert.ok(await publish());
  const [shelf]=(await rpc("profile_view('guest')")).shelves;
  assert.equal(shelf.direction,'sent');
  await login(guest);
  assert.deepEqual((await rpc("profile_view('third')")).shelves,[]);
  assert.ok(await rpc("shelf_publish(null,null,'De volta',$1,$2)",[entries,JSON.stringify([{handle:'owner'}])]));
  const {shelves}=await rpc("profile_view('owner')");
  assert.equal(shelves.length,2);
  const received=shelves.find(x=>x.direction==='received');
  assert.equal(received.id,shelf.id);
  assert.deepEqual(received.items,[]);
  assert.deepEqual(received.readers,[]);
  assert.ok(shelves.find(x=>x.direction==='sent').mine);
  await login(third);
  assert.deepEqual((await rpc("profile_view('owner')")).shelves,[]);
  assert.deepEqual((await rpc("profile_view('guest')")).shelves,[]);
  await assert.rejects(db.exec("select tomo_private.publish_direct(null,null,'Tentativa','[]','[]')"),{code:'42501'});
  await login(guest);
  assert.ok(await rpc("social_action('owner','block')"));
  assert.deepEqual((await rpc('shelf_list()')).map(x=>x.title),['De volta']);
});

test('mesmo limite de publicações em todas as audiências e validação de links',async t=>{
  const {rpc,publish,register}=await setup(t,migrations);
  await publish();
  const create=(copy=entries)=>rpc("shelf_create('Estante',$1,'public')",[copy]);
  assert.equal(await create(JSON.stringify([{title:'Inválido',url:'javascript:void(0)'}])),false);
  for(let i=0;i<19;i++) assert.ok(await create());
  await assert.rejects(create(),/shelf_limit/);
  await register(null);
  assert.equal(await create(),false);
  assert.ok((await rpc("profile_view('owner')")).shelves.every(row=>row.visibility==='public'));
});
