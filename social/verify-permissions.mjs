import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createHash } from 'node:crypto';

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
  await login(null);
  await db.exec(`
    reset role;
    alter table auth.users add column email text, add column email_confirmed_at timestamptz,
      add column raw_app_meta_data jsonb;
    create table auth.identities(user_id uuid, provider text, identity_data jsonb);
    create table auth.sessions(user_id uuid);
  `);
  await db.exec(await readFile(new URL('002_social_login.sql',import.meta.url),'utf8'));
  const email = 'pilot@example.org';
  const signup = provider => db.query(`insert into auth.users values
    (gen_random_uuid(),$1,now(),jsonb_build_object('provider',$2::text)) returning id`,[email,provider]);
  const invite = "sha256(convert_to('pilot@example.org','UTF8'))";
  await t.test('cadastro exige convite e provedor Google',async()=>{
    await assert.rejects(signup('google'),{code:'42501'});
    await db.exec('insert into tomo_private.invites values ('+invite+')');
    await assert.rejects(signup('email'),{code:'42501'});
  });
  await t.test('sessão exige identidade confirmada e convite ainda ativo',async()=>{
    const id = (await signup('google')).rows[0].id;
    const connect = () => db.query('insert into auth.sessions values ($1)',[id]);
    await assert.rejects(connect(),{code:'42501'});
    await db.query("insert into auth.identities values ($1,'google',$2)",[id,{email,email_verified:false}]);
    await assert.rejects(connect(),{code:'42501'});
    await db.query('update auth.identities set identity_data=$1',[{email,email_verified:true}]);
    await connect();
    await connect();
    assert.equal((await db.query('select id from tomo_social.participants where id=$1',[id])).rows.length,1);
    await db.exec('delete from tomo_private.invites');
    await assert.rejects(connect(),{code:'42501'});
  });
  await db.exec('alter table auth.sessions add column id uuid default gen_random_uuid(); alter table auth.users add column role text, add column aud text;');
  await db.query(`update auth.users set aud='authenticated',role='',raw_app_meta_data='{"provider":"google"}'
    where id in ($1,$2)`,[owner,outside]);
  await db.exec(await readFile(new URL('003_private_sharing.sql',import.meta.url),'utf8'));
  await t.test('corrige o papel vazio apenas para participante do piloto',async()=>{
    const role = async id => (await db.query('select role from auth.users where id=$1',[id])).rows[0].role;
    assert.equal(await role(owner),'authenticated');
    assert.equal(await role(outside),'');
  });
  const addr = id => id+'@example.org';
  const digest = id => createHash('sha256').update(addr(id)).digest('hex');
  for (const id of [owner,guest,third]) {
    await db.query('update auth.users set email=$2,email_confirmed_at=now() where id=$1',[id,addr(id)]);
    await db.query("insert into tomo_private.invites values(decode($1,'hex'))",[digest(id)]);
    await db.query("insert into auth.identities values($1,'google',$2)",[id,{email:addr(id),email_verified:true}]);
    await db.query('insert into auth.sessions values($1,$1)',[id]);
  }
  const as = async id => {
    await login(id);
    await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:id})]);
  };
  const rpc = async (query,params=[]) => (await db.query('select tomo_social.'+query+' as result',params)).rows[0].result;
  const list = () => rpc('shelf_list()');
  const send = (to=guest,data=entries) => rpc('shelf_invite($1,$2,$3)',[digest(to),'Teste',JSON.stringify(data)]);
  const action = (id,op) => rpc('shelf_action($1,$2)',[id,op]);
  await t.test('convite privado, aceite, leitura e revogação',async()=>{
    await as(owner);
    assert.equal(await send(owner),false);
    assert.equal(await send(guest,[{...entries[0],notes:'private'}]),false);
    assert.equal(await send(),true);
    assert.equal(await send(third),false);
    const [{id}] = await list();
    await as(third);
    assert.deepEqual(await list(),[]);
    assert.equal(await action(id,'accept'),false);
    await as(guest);
    await assert.rejects(read(id),{code:'42501'});
    assert.deepEqual(await list(),[{id,title:'Teste',count:1,pending:true,mine:false,items:[]}]);
    assert.equal(await action(id,'accept'),true);
    assert.deepEqual((await list())[0].items,entries);
    assert.equal(await action(id,'revoke'),false);
    assert.equal(await action(id,'decline'),false);
    await as(owner);
    assert.equal(await action(id,'revoke'),true);
    await as(guest);
    assert.deepEqual(await list(),[]);
    assert.equal(await action(id,'accept'),false);
  });
  await t.test('recusa elimina a cópia e uma sessão encerrada perde acesso',async()=>{
    await as(owner);
    assert.equal(await send(),true);
    const [{id}] = await list();
    await as(guest);
    assert.equal(await action(id,'decline'),true);
    await as(owner);
    assert.deepEqual(await list(),[]);
    await db.exec("select set_config('request.jwt.claims','{}',false)");
    await assert.rejects(list(),{code:'42501'});
    await login(null);
    await assert.rejects(list(),{code:'42501'});
  });
  await as(owner);
  await send();
  const [{id:old}] = await list();
  await as(guest);
  await action(old,'accept');
  await db.exec('reset role');
  await db.exec(await readFile(new URL('004_many_shelves.sql',import.meta.url),'utf8'));
  const publish = (shelf,version,data,users=[]) => rpc('shelf_publish($1,$2,$3,$4,$5)',
    [shelf,version,'Nova',data && JSON.stringify(data),JSON.stringify(users.map(id=>({target:digest(id),hint:id.slice(-4)})))]);
  await t.test('migra cópia aceita, cria outra com 60 links e dois leitores',async()=>{
    await as(guest);
    assert.equal((await list())[0].id,old);
    await as(owner);
    assert.equal(await publish(null,null,Array(60).fill(entries[0]),[guest,third,guest]),true);
    const rows=await list();
    assert.equal(rows.length,2);
    const copy=rows.find(r=>r.id!==old);
    assert.equal(copy.readers.length,2);
    assert.equal(copy.items.length,60);
    await as(guest);
    assert.equal(await action(copy.id,'accept'),true);
    assert.equal(await publish(copy.id,1,entries),false);
    await as(third);
    assert.equal((await list())[0].items.length,0);
    assert.equal(await action(copy.id,'accept'),true);
    await as(owner);
    assert.equal(await publish(copy.id,1,entries),true);
    assert.equal(await publish(copy.id,1,entries),false);
    await as(guest);
    const updated=(await list()).find(r=>r.id===copy.id);
    assert.deepEqual(updated.items,entries);
    assert.deepEqual(updated.readers,[]);
    assert.equal(updated.revision,2);
    const remove=()=>rpc('shelf_remove($1,$2)',[copy.id,copy.readers[0].id]);
    assert.equal(await remove(),false);
    await as(owner);
    assert.equal(await remove(),true);
    await as(guest);
    assert.deepEqual((await list()).map(r=>r.id),[old]);
    await as(third);
    assert.equal((await list())[0].id,copy.id);
    await as(owner);
    assert.equal(await publish(copy.id,2,null,[guest]),true);
    await as(guest);
    assert.equal((await list()).find(r=>r.id===copy.id).pending,true);
    await as(owner);
    assert.equal(await action(copy.id,'revoke'),true);
    await as(third);
    assert.deepEqual(await list(),[]);
  });
  await db.exec('reset role');
  const community=await readFile(new URL('005_friends.sql',import.meta.url),'utf8');
  await db.exec(community);
  await db.exec(community);
  const state=()=>rpc('social_state()');
  const profile=(handle,name)=>rpc('social_profile($1,$2)',[handle,name]);
  const act=(handle,op)=>rpc('social_action($1,$2)',[handle,op]);
  const share=(...handles)=>rpc('shelf_publish($1,$2,$3,$4,$5)',
    [null,null,'Amigos',JSON.stringify(entries),JSON.stringify(handles.map(handle=>({handle})))]);
  const ana={handle:'ana',name:'Ana'};
  const bia={handle:'bia',name:'Bia'};
  const empty={profile:null,friends:[],incoming:[],outgoing:[],blocked:[]};
  await t.test('perfil opcional, único e privado, com sessão obrigatória',async()=>{
    await login(null);
    await assert.rejects(state(),{code:'42501'});
    await as(owner);
    await assert.rejects(db.query('select * from tomo_private.profiles'),{code:'42501'});
    assert.deepEqual(await state(),empty);
    for(const invalid of ['ab','a'.repeat(25),'ana.b','ana@b','a b']) assert.equal(await profile(invalid,'Ana'),false);
    for(const invalid of [' ','a'.repeat(51),'a\nb']) assert.equal(await profile('ana',invalid),false);
    assert.equal(await profile(' @AnA ',' Ana '),true);
    assert.deepEqual(await state(),{...empty,profile:ana});
    await as(guest);
    assert.deepEqual((await list())[0].owner,ana);
    assert.deepEqual((await list())[0].items,entries);
    assert.equal(await act('ana','request'),false);
    assert.equal(await profile('ANA','Bia'),false);
    assert.equal(await profile('bia','Bia'),true);
    await as(third);
    assert.equal(await profile('cai','Caio'),true);
    await db.exec("select set_config('request.jwt.claims','{}',false)");
    await assert.rejects(state(),{code:'42501'});
  });
  await t.test('só o destinatário decide sobre a amizade e só amigos recebem por usuário',async()=>{
    await as(owner);
    assert.equal(await act('ana','request'),false);
    assert.equal(await act('bi','request'),false);
    assert.equal(await act('@Bia','request'),true);
    assert.equal(await act('bia','cancel'),true);
    assert.equal(await act('bia','request'),true);
    assert.deepEqual(await state(),{...empty,profile:ana,outgoing:[bia]});
    assert.equal(await act('bia','accept'),false);
    assert.equal(await share('bia'),false);
    await as(third);
    assert.deepEqual((await state()).incoming,[]);
    assert.equal(await act('ana','accept'),false);
    await as(guest);
    assert.deepEqual(await state(),{...empty,profile:bia,incoming:[ana]});
    assert.equal(await act('ana','request'),false);
    assert.equal(await act('ana','decline'),true);
    assert.equal(await act('ana','request'),true);
    await as(owner);
    assert.equal(await act('bia','accept'),true);
    assert.deepEqual(await state(),{...empty,profile:ana,friends:[bia]});
    assert.equal(await share('bia','cai'),false);
    assert.equal((await list()).length,1);
    assert.equal(await share('bia'),true);
    const copy=(await list()).find(r=>r.id!==old);
    assert.equal(copy.readers[0].hint,'@bia');
    await as(third);
    assert.equal(await action(copy.id,'accept'),false);
    await as(guest);
    assert.equal(await profile('bia_2','Bia'),true);
    assert.equal(await action(copy.id,'accept'),true);
    assert.equal(await act('ana','remove'),true);
    await as(owner);
    assert.equal((await list()).find(r=>r.id===copy.id).readers[0].hint,'@bia_2');
    assert.equal(await share('bia_2'),false);
  });
  await t.test('bloqueio revoga acesso mútuo e impede pedidos e convites, inclusive por e-mail',async()=>{
    await as(guest);
    assert.equal(await send(owner),true);
    assert.equal(await act('ana','request'),true);
    await as(owner);
    assert.equal(await act('bia_2','block'),true);
    assert.deepEqual(await state(),{...empty,profile:ana,blocked:[{...bia,handle:'bia_2'}]});
    assert.equal((await list()).length,2);
    assert.ok((await list()).every(r=>r.mine && r.readers.length===0));
    assert.equal(await publish(null,null,entries,[third,guest]),false);
    assert.equal(await send(guest),false);
    await as(third);
    assert.deepEqual(await list(),[]);
    await as(guest);
    assert.ok((await list()).every(r=>r.mine && r.readers.length===0));
    assert.equal(await send(owner),false);
    assert.equal(await act('ana','request'),false);
    assert.equal(await act('ana','unblock'),false);
    await as(owner);
    assert.equal(await act('bia_2','unblock'),true);
    assert.deepEqual(await state(),{...empty,profile:ana});
    assert.ok((await list()).every(r=>r.readers.length===0));
    assert.equal(await send(),true);
  });
  await t.test('coleção com amigo e e-mail preserva o outro leitor ao bloquear',async()=>{
    await as(guest);
    assert.equal(await act('ana','request'),true);
    await as(owner);
    assert.equal(await act('bia_2','accept'),true);
    const targets=[{handle:'bia_2'},{target:digest(guest),hint:'duplicado'},{target:digest(third),hint:'Caio'}];
    assert.equal(await rpc('shelf_publish($1,$2,$3,$4,$5)',
      [null,null,'Mista',JSON.stringify(entries),JSON.stringify(targets)]),true);
    const mixed=(await list()).find(r=>r.title==='Mista');
    assert.equal(mixed.readers.length,2);
    await db.exec('reset role');
    await db.exec(community);
    await as(third);
    assert.equal(await action(mixed.id,'accept'),true);
    await as(guest);
    assert.deepEqual((await state()).friends,[ana]);
    assert.equal(await act('ana','block'),true);
    assert.deepEqual((await state()).friends,[]);
    assert.equal(await action(mixed.id,'accept'),false);
    await as(owner);
    assert.deepEqual((await state()).friends,[]);
    assert.equal(await share('bia_2'),false);
    assert.equal((await list()).find(r=>r.id===mixed.id).readers.length,1);
    await as(third);
    assert.deepEqual((await list())[0].items,entries);
  });
  await db.exec(`
    reset role;
    create table auth.flow_state(user_id uuid);
    alter table auth.sessions add foreign key (user_id) references auth.users(id) on delete cascade;
    alter table auth.identities add foreign key (user_id) references auth.users(id) on delete cascade;
    delete from tomo_private.invites;
  `);
  const open=await readFile(new URL('006_open.sql',import.meta.url),'utf8');
  await db.exec(open);
  const admin = async (sql,args=[])=>{
    await db.exec('reset role');
    return (await db.query(sql,args)).rows;
  };
  const registration = enabled=>admin('select tomo_private.set_registration($1)',[enabled]);
  const suspend = enabled=>admin('select tomo_private.set_suspended($1,$2)',[third,enabled]);
  const connect = id=>db.query('insert into auth.sessions values ($1,$1)',[id]);
  const fresh = '00000000-0000-4000-8000-000000000005';
  const enroll = () => db.query(`insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
      values($1,$2,now(),'{"provider":"google"}')`,[fresh,addr(fresh)]);
  await t.test('pausa só impede novos cadastros e a reaplicação mantém o modo escolhido',async()=>{
    await assert.rejects(enroll(),{code:'42501'});
    await as(owner);
    assert.deepEqual((await state()).profile,ana);
    assert.ok((await list()).length>0);
    await assert.rejects(db.query('select tomo_private.set_registration(true)'),{code:'42501'});
    await assert.rejects(db.query('select tomo_private.set_suspended($1,true)',[owner]),{code:'42501'});
    await registration(true);
    await db.exec(open);
    await assert.rejects(signup('email'),{code:'42501'});
    await enroll();
    await assert.rejects(connect(fresh),{code:'42501'});
    await admin("insert into auth.identities values($1,'google',$2)",[fresh,{email:addr(fresh),email_verified:false}]);
    await assert.rejects(connect(fresh),{code:'42501'});
    await admin("update auth.identities set identity_data=$2 where user_id=$1",[fresh,{email:addr(fresh),email_verified:true}]);
    await registration(false);
    await connect(fresh);
    await as(fresh);
    assert.deepEqual(await state(),empty);
    assert.equal(await profile('novo','Novo'),true);
    assert.equal(await act('ana','request'),true);
    await as(owner);
    assert.equal(await act('novo','accept'),true);
    assert.equal(await share('novo'),true);
    await as(fresh);
    assert.equal((await list())[0].pending,true);
  });
  await t.test('suspensão revoga a sessão e impede nova entrada até reativação',async()=>{
    await suspend(true);
    await suspend(true);
    await assert.rejects(connect(third),{code:'42501'});
    await as(third);
    await assert.rejects(state(),{code:'42501'});
    await as(fresh);
    assert.equal(await act('cai','request'),false);
    await suspend(false);
    await suspend(false);
    await as(third);
    await assert.rejects(state(),{code:'42501'});
    await admin('insert into auth.sessions values($1,$1)',[third]);
    await as(third);
    assert.deepEqual((await list())[0].items,entries);
  });
  const limit = message=>({code:'P0001',message});
  await t.test('30 pedidos por dia UTC, sem devolver cota no cancelamento',async()=>{
    await as(fresh);
    for(let i=1;i<30;i++) {
      assert.equal(await act('cai','request'),true);
      assert.equal(await act('cai','cancel'),true);
    }
    await assert.rejects(act('cai','request'),limit('request_limit'));
    assert.deepEqual((await state()).outgoing,[]);
    await admin('update tomo_private.daily_usage set day=day-1 where id=$1',[fresh]);
    await as(fresh);
    assert.equal(await act('cai','request'),true);
    assert.equal(await act('cai','cancel'),true);
  });
  const ids=Array.from({length:51},(_,i)=>'leitor'+i);
  await t.test('máximo de 50 leitores, 100 convites diários e 2 MiB, com reversão integral',async()=>{
    await as(fresh);
    await assert.rejects(publish(null,null,entries,ids),limit('reader_limit'));
    assert.equal(await publish(null,null,entries,ids.slice(0,50)),true);
    const copy=(await list()).find(r=>r.mine);
    assert.equal(copy.readers.length,50);
    await assert.rejects(publish(copy.id,1,entries,[guest]),limit('reader_limit'));
    assert.equal((await list()).find(r=>r.mine).revision,1);
    assert.equal(await publish(null,null,entries,ids.slice(0,50)),true);
    await assert.rejects(send(),limit('invite_limit'));
    assert.equal((await list()).filter(r=>r.mine).length,2);
    const large=Array(1200).fill({title:'Teste',url:'https://example.org/'+'a'.repeat(1950)});
    assert.equal(await publish(copy.id,1,large),false);
    assert.equal((await list()).find(r=>r.id===copy.id).revision,1);
  });
  await t.test('20 estantes por autor incluindo chamadas do cliente antigo',async()=>{
    await admin('update tomo_private.daily_usage set day=day-1 where id=$1',[fresh]);
    await as(fresh);
    for(let i=2;i<20;i++) assert.equal(await send(),true);
    await assert.rejects(send(),limit('shelf_limit'));
    assert.equal((await list()).filter(r=>r.mine).length,20);
  });
  await t.test('limite de 200 amizades em ambos os lados, inclusive no aceite',async()=>{
    await registration(true);
    await as(owner);
    assert.equal(await act('cai','request'),true);
    await admin(`with accounts as (
      insert into auth.users(id,email,raw_app_meta_data)
        select gen_random_uuid(),'fake'||n||'@example.org','{"provider":"google"}' from generate_series(1,199) n
        returning id
    ), people as (
      insert into tomo_social.participants select id from accounts returning id
    ), profiles as (
      insert into tomo_private.profiles select id,'fake'||row_number() over(),'Fake' from people returning id
    )
    insert into tomo_private.friendships select $1,id,true from profiles`,[owner]);
    await as(owner);
    assert.equal((await state()).friends.length,200);
    await as(third);
    await assert.rejects(act('ana','accept'),limit('friend_limit'));
    await assert.rejects(act('ana','request'),limit('friend_limit'));
    assert.deepEqual((await state()).friends,[]);
  });
  await t.test('exclusão limitada ao titular, com confirmação, cascatas e remoção de convites pendentes',async()=>{
    const remove=msg=>rpc('social_delete($1)',[msg]);
    await login(null);
    await assert.rejects(remove('EXCLUIR'),{code:'42501'});
    await as(third);
    assert.equal(await send(fresh),true);
    await as(fresh);
    assert.equal(await remove(null),false);
    assert.equal(await remove('cancelar'),false);
    assert.equal((await list()).filter(r=>!r.mine).length,2);
    assert.equal(await remove('EXCLUIR'),true);
    await assert.rejects(state(),{code:'42501'});
    await as(owner);
    assert.equal((await state()).friends.length,199);
    assert.deepEqual((await state()).profile,ana);
    assert.ok((await list()).filter(r=>r.title==='Amigos').every(r=>!r.readers.length));
    for (const [table,col] of [['auth.users','id'],['auth.sessions','user_id'],['auth.identities','user_id'],
      ['tomo_private.daily_usage','id'],['tomo_social.shared_shelves','owner_id'],['tomo_private.profiles','id']]) {
      assert.deepEqual(await admin('select 1 from '+table+' where '+col+'=$1',[fresh]),[]);
    }
    assert.deepEqual(await admin("select 1 from tomo_private.readers where target=decode($1,'hex')",[digest(fresh)]),[]);
  });
  const moderation=await readFile(new URL('007_admin.sql',import.meta.url),'utf8');
  await db.exec('alter table auth.users add column last_sign_in_at timestamptz');
  await db.exec(moderation);
  const dashboard=(search='',page=1)=>rpc('admin_dashboard($1,$2)',[search,page]);
  const moderate=(action,target)=>rpc('admin_action($1,$2)',[action,target]);
  const report=(handle,reason='spam')=>rpc('social_report($1,$2)',[handle,reason]);
  const denied={code:'42501'};
  await t.test('admin exige UUID provisionado, sessão válida e impede autorização pelo próprio usuário',async()=>{
    await login(null);
    await assert.rejects(dashboard(),denied);
    await assert.rejects(report('ana'),denied);
    await as(owner);
    assert.equal((await state()).admin,false);
    await assert.rejects(dashboard(),denied);
    await assert.rejects(db.query('insert into tomo_private.admin_owner(id) values($1)',[owner]),denied);
    await admin('insert into tomo_private.admin_owner(id) values($1)',[owner]);
    await assert.rejects(admin('insert into tomo_private.admin_owner(id) values($1)',[guest]),{code:'23505'});
    await db.exec(moderation);
    await as(guest);
    assert.equal((await state()).admin,false);
    await assert.rejects(dashboard(),denied);
    await assert.rejects(moderate('suspend',owner),denied);
    await assert.rejects(db.query('select * from tomo_private.reports'),denied);
    await as(owner);
    assert.equal((await state()).admin,true);
    assert.equal(await moderate('suspend',owner),false);
    assert.equal(await moderate('promote',guest),false);
    await db.exec("select set_config('request.jwt.claims','{}',false)");
    await assert.rejects(dashboard(),denied);
    await assert.rejects(moderate('suspend',guest),denied);
  });
  await t.test('painel pagina, busca por identificador literal e limita a resposta a metadados',async()=>{
    await admin('update auth.users set last_sign_in_at=now() where id=$1',[owner]);
    await admin("update auth.users set last_sign_in_at=now()-interval '9 days' where id=$1",[guest]);
    await as(owner);
    const first=await dashboard();
    assert.ok(first.stats.users>=202);
    assert.equal(first.total,first.stats.users);
    assert.equal(first.stats.active7d,1);
    assert.equal(first.stats.suspended,0);
    assert.ok(first.stats.shelves>0);
    assert.ok(first.stats.bytes>0);
    assert.equal(first.users.length,20);
    const second=await dashboard('',2);
    assert.equal(second.users.length,20);
    assert.ok(!first.users.some(u=>second.users.some(other=>other.id===u.id)));
    const me=(await dashboard(' @AnA ')).users[0];
    assert.deepEqual(Object.keys(me).sort(),['handle','id','lastLogin','name','self','shelves','suspended']);
    assert.equal(me.id,owner);
    assert.equal(me.self,true);
    assert.ok(Date.parse(me.lastLogin));
    assert.equal((await dashboard('_')).total,1);
    assert.equal((await dashboard('%')).total,0);
    assert.doesNotMatch(JSON.stringify(first),/example.org|https?:|email|token/i);
    await assert.rejects(dashboard('',0),{code:'22023'});
  });
  await t.test('denúncia limitada por autor, motivo, pendência e janela móvel de 24h',async()=>{
    await as(third);
    assert.equal(await report('cai'),false);
    assert.equal(await report('ana','texto livre'),false);
    assert.equal(await report('bia_2','abuse'),true);
    assert.equal(await report('bia_2'),false);
    assert.equal(await report('ana'),true);
    for(let i=1;i<=3;i++) assert.equal(await report('fake'+i),true);
    await assert.rejects(report('fake4'),limit('report_limit'));
    await as(owner);
    const data=await dashboard();
    assert.equal(data.stats.openReports,5);
    assert.equal(data.reports.find(r=>r.target===owner).self,true);
    const caseRow=data.reports.find(r=>r.target===guest);
    assert.equal(caseRow.reporter,'cai');
    assert.equal(caseRow.handle,'bia_2');
    assert.equal(caseRow.reason,'abuse');
    await as(guest);
    await assert.rejects(moderate('resolve',caseRow.id),denied);
    await as(owner);
    assert.equal(await moderate('resolve',caseRow.id),true);
    assert.equal(await moderate('resolve',caseRow.id),false);
    assert.equal((await dashboard()).stats.openReports,4);
    await as(third);
    await assert.rejects(report('bia_2'),limit('report_limit'));
    await admin("update tomo_private.reports set created_at=now()-interval '25 hours' where id=$1",[caseRow.id]);
    await as(third);
    assert.equal(await report('bia_2'),true);
  });
  await t.test('moderação revoga sessão, exige novo login após reativação e audita só mudanças',async()=>{
    await as(owner);
    assert.equal(await moderate('suspend',guest),true);
    assert.equal(await moderate('suspend',guest),false);
    const data=await dashboard('bia');
    assert.equal(data.users[0].suspended,true);
    assert.equal(data.stats.suspended,1);
    assert.equal(data.reports.find(r=>r.target===guest).suspended,true);
    await as(guest);
    await assert.rejects(state(),denied);
    await as(owner);
    assert.equal(await moderate('resume',guest),true);
    assert.equal(await moderate('resume',guest),false);
    assert.deepEqual((await dashboard()).audit.map(a=>a.action),['resume','suspend','resolve']);
    await as(guest);
    await assert.rejects(state(),denied);
    await admin('insert into auth.sessions values($1,$1)',[guest]);
    await as(guest);
    assert.equal((await state()).profile.handle,'bia_2');
  });
  await t.test('excluir o titular remove acesso administrativo sem herança por e-mail ou @usuário',async()=>{
    await as(owner);
    assert.equal(await rpc('social_delete($1)',['EXCLUIR']),true);
    await assert.rejects(dashboard(),denied);
    assert.deepEqual(await admin('select * from tomo_private.admin_owner'),[]);
    await admin(`insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
      values($1,$2,now(),'{"provider":"google"}')`,[fresh,addr(owner)]);
    await admin("insert into auth.identities values($1,'google',$2)",[fresh,{email:addr(owner),email_verified:true}]);
    await connect(fresh);
    await as(fresh);
    assert.equal(await profile('ana','Ana'),true);
    assert.equal((await state()).admin,false);
    await assert.rejects(dashboard(),denied);
  });
});
