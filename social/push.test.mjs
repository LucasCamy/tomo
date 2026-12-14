import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createECDH, randomBytes } from 'node:crypto';
import { migration, setup } from './community-fixture.mjs';

const files=['009_notifications.sql','010_profiles.sql','011_discovery.sql','012_feed.sql',
  '013_interactions.sql','014_showcase.sql','015_push.sql'];
const key=()=>createECDH('prime256v1').generateKeys().toString('base64url');
const publicKey=key(),p256dh=key(),auth=randomBytes(16).toString('base64url');
const endpoint='https://fcm.googleapis.com/fcm/send/opaque:token';
const kinds=['friend','invite','update','comment','reply','reaction'];

async function fixture(t) {
  const data=await setup(t,files);
  const {rpc,db,login,guest}=data;
  await db.exec('reset role; create role tomo_push; grant usage on schema tomo_private to tomo_push; '+
    'grant execute on function tomo_private.claim_push(integer),tomo_private.finish_push(uuid,text) to tomo_push');
  await db.query('insert into tomo_private.push_config(public_key) values($1)',[publicKey]);
  await login(guest);
  const worker=async(sql,args=[])=>{
    await db.exec('reset role; set role tomo_push');
    return (await db.query(sql,args)).rows;
  };
  return {
    ...data,
    settings:(url=endpoint)=>rpc('social_push_settings($1)',[url]),
    save:(url=endpoint,enabled=kinds,interval=0,point=p256dh,secret=auth)=>
      rpc('social_push_save($1,$2,$3,$4,$5)',[url,point,secret,enabled,interval]),
    remove:()=>rpc('social_push_remove($1)',[endpoint]),
    claim:(n=20)=>worker('select * from tomo_private.claim_push($1)',[n]),
    finish:(id,status)=>worker('select tomo_private.finish_push($1,$2)',[id,status]),
    advance:()=>db.exec("reset role; update tomo_private.push_devices set next_at=now()-interval '1 minute'"),
  };
}

test('inscrição explícita com limite por conta, configuração isolada, troca segura e saída',async t=>{
  const {save,settings,remove,guest,third,login,db,rpc}=await fixture(t);
  const defaults={publicKey,subscribed:false,kinds,intervalMinutes:0};
  assert.deepEqual(await settings(''),defaults);
  for (const url of [null,'','http://fcm.googleapis.com/fcm/send/foo','https://example.org/',
      endpoint+'/../a',endpoint+'/%2e./a',endpoint+'@example.org/',endpoint+'?query',endpoint+'a'.repeat(2048)]) {
    assert.equal(await save(url),false);
  }
  for(const enabled of [[],null,['friend','friend'],['fake'],[null],[['friend']]]) {
    assert.equal(await save(endpoint,enabled),false);
  }
  assert.equal(await save(endpoint,kinds,3),false);
  assert.equal(await save(endpoint,kinds,0,'abc'),false);
  assert.equal(await save(endpoint,kinds,0,p256dh,'abc'),false);
  assert.ok(await save());
  for(const url of ['https://fcm.googleapis.com/wp/token','https://updates.push.services.mozilla.com/wpush/v2/token',
      'https://web.push.apple.com/abc','https://wns.notify.windows.com/w/?token=q%3D&test=x']) {
    assert.ok(await save(url));
  }
  assert.equal(await save(endpoint+'six'),false);
  assert.ok(await save(endpoint,['update'],1440));
  assert.deepEqual(await settings(),{publicKey,subscribed:true,kinds:['update'],intervalMinutes:1440});
  await login(third);
  assert.deepEqual(await settings(),defaults);
  assert.ok(await remove());
  assert.equal(await save(endpoint,kinds,0,key()),false);
  await login(guest);
  assert.equal((await settings()).subscribed,true);
  await login(third);
  assert.ok(await save());
  assert.equal((await settings()).subscribed,true);
  assert.ok(await remove());
  assert.ok(await remove());
  await assert.rejects(db.exec('select * from tomo_private.push_devices'),{code:'42501'});
  await assert.rejects(db.exec('select * from tomo_private.claim_push(10)'),{code:'42501'});
  await login(null);
  for(const call of [save,settings,remove]) await assert.rejects(call(),{code:'42501'});
  await login(guest);
  assert.ok(await rpc("social_delete('EXCLUIR')"));
  await db.exec('reset role');
  assert.deepEqual((await db.query('select * from tomo_private.push_devices')).rows,[]);
});

test('envio agrupa alertas sem conteúdo, respeita tipos e frequência e ignora confirmações atrasadas',async t=>{
  const {save,claim,finish,advance,db,guest,owner,third,login,publish,rpc}=await fixture(t);
  await publish();
  await login(guest);
  assert.ok(await save(endpoint,['invite'],60));
  await login(owner);
  assert.ok(await rpc("social_action('guest','request')"));
  assert.deepEqual(await claim(),[]);
  await publish();
  await publish();
  assert.deepEqual(await claim(0),[]);
  const [first]=await claim();
  assert.deepEqual(first,{id:first.id,endpoint,p256dh,auth});
  await assert.rejects(db.exec('select * from tomo_private.push_devices'),{code:'42501'});
  assert.deepEqual(await claim(),[]);
  await advance();
  const [second]=await claim();
  assert.notEqual(first.id,second.id);
  await finish(first.id,'expired');
  await finish(second.id,'sent');
  await advance();
  assert.deepEqual(await claim(),[]);
  await publish();
  const [thirdEvent]=await claim();
  await finish(thirdEvent.id,'sent');
  await publish();
  assert.deepEqual(await claim(),[]);
  await advance();
  assert.equal((await claim()).length,1);
  await login(guest);
  assert.equal((await rpc('social_notifications()')).unread,6);
  await login(third);
  assert.equal((await rpc('social_notifications()')).unread,0);
});

test('revalida sessão social, leitura, bloqueio e remoção em cada tentativa e elimina inscrições inválidas',async t=>{
  const {save,settings,claim,finish,advance,guest,owner,login,publish,rpc}=await fixture(t);
  assert.ok(await save());
  const shelf=await publish();
  const [event]=await claim();
  await finish(event.id,'retry');
  assert.deepEqual(await claim(),[]);
  await login(owner);
  assert.ok(await rpc("shelf_action($1,'revoke')",[shelf]));
  await advance();
  assert.deepEqual(await claim(),[]);
  await publish();
  await login(guest);
  assert.ok(await rpc('social_mark_read(null)'));
  assert.deepEqual(await claim(),[]);
  await publish();
  await login(guest);
  assert.ok(await rpc("social_action('owner','block')"));
  assert.deepEqual(await claim(),[]);
  await login(guest);
  assert.ok(await rpc("social_action('owner','unblock')"));
  await publish();
  const [last]=await claim();
  await finish(last.id,'expired');
  await login(guest);
  assert.equal((await settings()).subscribed,false);
});

test('limita tentativas, suspende entregas de conta suspensa e descarta inscrições obsoletas',async t=>{
  const {save,settings,claim,finish,advance,guest,login,publish,db}=await fixture(t);
  assert.ok(await save());
  await publish();
  for (let n=0;n<4;n++) {
    const [attempt]=await claim();
    await finish(attempt.id,'retry');
    await advance();
  }
  assert.deepEqual(await claim(),[]);
  await publish();
  await db.exec('reset role');
  await db.exec(await migration(files.at(-1)));
  await db.query('select tomo_private.set_suspended($1,true)',[guest]);
  assert.deepEqual(await claim(),[]);
  await db.exec("reset role; update tomo_private.push_devices set active_at=now()-interval '91 days'");
  await claim();
  await db.exec('reset role');
  assert.deepEqual((await db.query('select * from tomo_private.push_devices')).rows,[]);
  await db.query('select tomo_private.set_suspended($1,false)',[guest]);
  await db.query('insert into auth.sessions values($1,$1) on conflict do nothing',[guest]);
  await login(guest);
  assert.ok(await save());
  await db.exec('reset role');
  await db.query('update tomo_private.push_config set public_key=$1',[key()]);
  await login(guest);
  assert.equal((await settings()).subscribed,false);
});
