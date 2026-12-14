import test from 'node:test';
import assert from 'node:assert/strict';
import { migration, setup } from './community-fixture.mjs';

async function conversation(t) {
  const fixture = await setup(t);
  const { rpc, publish, guest, third } = fixture;
  const items = ['one', 'two'].map(title => ({ title, url: 'https://example.org/' + title }));
  const id = await publish([guest,third], items);
  const list = (item = null, revision = 1) => rpc('discussion_list($1,$2,$3)', [id,revision,item]);
  const act = (action,target = null,body = null,spoiler = false,item = null,revision = 1) =>
    rpc('discussion_action($1,$2,$3,$4,$5,$6,$7)', [id,revision,item,action,target,body,spoiler]);
  const accept = () => rpc('shelf_action($1,$2)',[id,'accept']);
  return { ...fixture, id, list, act, accept, items };
}

test('somente participantes aceitos leem a conversa, mesmo após mudanças de acesso', async t => {
  const { db, rpc, owner, guest, third, login, list, act, id, accept } = await conversation(t);
  t.mock.timers.enable({apis:['Date'], now:Date.now()});
  await login(null);
  await assert.rejects(list(), {code:'42501'});
  await login(guest);
  await assert.rejects(db.query('select * from tomo_private.comments'), {code:'42501'});
  await assert.rejects(list(), /discussion_unavailable/);
  assert.equal(await act('add',null,'teste'),false);
  assert.ok(await accept());
  assert.equal(await act('disable'),false);
  for (const body of ['  \n', null, 'a'.repeat(1001), 'x\u0007']) assert.equal(await act('add',null,body),false);
  assert.ok(await act('add',null,' primeiro ',true));
  const [comment] = (await list()).comments;
  assert.equal(comment.body,'primeiro');
  assert.equal(comment.spoiler,true);
  assert.equal(comment.handle,'guest');
  assert.equal(comment.mine,true);
  assert.ok(await act('edit',comment.id,'editado'));
  await login(owner);
  const [edited] = (await list()).comments;
  assert.ok(edited.edited && !edited.mine && !edited.spoiler);
  assert.equal(edited.body,'editado');
  assert.equal(await act('delete',comment.id),false);
  assert.equal(await act('edit',comment.id,'troca'),false);
  t.mock.timers.tick(1000);
  assert.ok(await act('add',comment.id,'resposta'));
  const reply = (await list()).comments[1];
  assert.equal(reply.parent,comment.id);
  assert.equal(await act('add',reply.id,'aninhada'),false);
  assert.ok(await act('disable'));
  await login(guest);
  assert.deepEqual(await list(),{enabled:false,canPost:true,comments:[]});
  assert.equal(await act('edit',comment.id,'teste'),false);
  await login(owner);
  assert.ok(await act('enable'));
  await login(third);
  assert.ok(await accept());
  assert.ok(await rpc('social_action($1,$2)',['guest','block']));
  assert.deepEqual((await list()).comments,[]);
  assert.equal(await act('react',comment.id,'like'),false);
  await login(guest);
  assert.ok(await act('delete',comment.id));
  assert.equal((await list()).comments[0].parent,null);
  await login(owner);
  assert.ok(await rpc('shelf_action($1,$2)',[id,'revoke']));
  await login(guest);
  await assert.rejects(list(), /discussion_unavailable/);
  assert.equal(await act('add',null,'teste'),false);
});

test('reordenar obras conserva apenas conversas identificadas e invalida telas antigas', async t => {
  const { rpc, id, items, list, act } = await conversation(t);
  const update = (revision,entries) => rpc('shelf_publish($1,$2,$3,$4,$5)',
    [id,revision,'Estante',JSON.stringify(entries),'[]']);
  await assert.rejects(list(-1),/discussion_unavailable/);
  assert.equal(await act('add',null,'fora',false,2),false);
  assert.ok(await act('add',null,'geral'));
  assert.ok(await act('add',null,'primeiro',false,0));
  const [first] = (await list(0)).comments;
  assert.equal(await act('react',first.id,'like',false,1),false);
  assert.equal(await act('add',first.id,'outra obra'),false);
  assert.ok(await update(1,[items[1],items[0]]));
  await assert.rejects(list(0), /discussion_unavailable/);
  assert.equal(await act('add',null,'atrasado',false,0),false);
  assert.deepEqual((await list(0,2)).comments,[]);
  assert.equal((await list(1,2)).comments[0].id,first.id);
  assert.ok(await update(2,[items[1]]));
  assert.ok(await update(3,items));
  assert.deepEqual((await list(0,4)).comments,[]);
  assert.equal((await list(null,4)).comments[0].body,'geral');
});

test('reação única por autor, remoção, bloqueio e limites diários', async t => {
  const { db, rpc, owner, guest, third, login, list, act, accept } = await conversation(t);
  assert.ok(await act('add',null,'teste'));
  const [comment] = (await list()).comments;
  const react = reaction => act('react',comment.id,reaction);
  assert.equal(await react('bad'),false);
  assert.ok(await react('like'));
  await login(guest);
  await accept();
  assert.ok(await react('like'));
  assert.equal((await list()).comments[0].reactions.like,2);
  assert.ok(await react('love'));
  const entry = (await list()).comments[0];
  assert.deepEqual(entry.reactions,{like:1,love:1,insightful:0});
  assert.equal(entry.reaction,'love');
  assert.ok(await react(''));
  assert.equal((await list()).comments[0].reaction,null);
  assert.ok(await react('insightful'));
  await login(third);
  await accept();
  assert.ok(await rpc('social_action($1,$2)',['guest','block']));
  assert.equal((await list()).comments[0].reactions.insightful,0);
  await db.exec('reset role');
  await db.query('update tomo_private.discussion_usage set posts=100,reactions=300 where id=$1',[owner]);
  await login(owner);
  await assert.rejects(act('add',null,'extra'),/discussion_limit/);
  await assert.rejects(react('love'),/discussion_limit/);
  assert.ok(await react(''));
});

test('denúncias distintas de perfil e comentário, moderação apenas pelo administrador', async t => {
  const { rpc, owner, guest, third, login, list, act, accept } = await conversation(t);
  const dashboard = () => rpc('admin_dashboard($1,$2)',['',1]);
  const remove = id => rpc('admin_action($1,$2)',['remove_comment',id]);
  await login(guest);
  await accept();
  assert.ok(await act('add',null,'mensagem',true));
  const [comment] = (await list()).comments;
  assert.equal(await act('report',comment.id,'spam'),false);
  await login(third);
  await accept();
  assert.ok(await rpc('social_report($1,$2)',['guest','abuse']));
  assert.ok(await act('report',comment.id,'spam'));
  assert.equal(await act('report',comment.id,'spam'),false);
  await assert.rejects(dashboard(), {code:'42501'});
  await login(owner);
  const { reports } = await dashboard();
  assert.equal(reports.length,2);
  const report = reports.find(row => row.commentId===comment.id);
  assert.equal(report.commentBody,'mensagem');
  assert.equal(report.commentSpoiler,true);
  await login(third);
  await assert.rejects(remove(report.id),{code:'42501'});
  await login(owner);
  assert.ok(await remove(report.id));
  assert.equal(await remove(report.id),false);
  assert.deepEqual((await list()).comments,[]);
  const remaining = await dashboard();
  assert.equal(remaining.reports.length,1);
  assert.equal(remaining.audit[0].action,'remove_comment');
  assert.ok(await rpc('admin_action($1,$2)',['resolve',remaining.reports[0].id]));
  for (let i=0; i<3; i++) {
    await login(guest);
    assert.ok(await act('add',null,'comentário ' + i));
    const [entry] = (await list()).comments;
    await login(third);
    assert.ok(await act('report',entry.id,'spam'));
    await login(guest);
    assert.ok(await act('delete',entry.id));
  }
  await login(third);
  await assert.rejects(rpc('social_report($1,$2)',['guest','spam']),/report_limit/);
});

test('reaplicar a migração mantém comentários e leitor sem perfil tem apenas leitura', async t => {
  const { db, login, register, publish, rpc } = await setup(t);
  const reader = await register(null);
  const id = await publish([reader]);
  const post = () => rpc("discussion_action($1,1,null,'add',null,'Mensagem',false)",[id]);
  assert.ok(await post());
  await db.exec('reset role');
  await db.exec(await migration('008_discussion.sql'));
  await login(reader);
  assert.ok(await rpc("shelf_action($1,'accept')",[id]));
  const result = await rpc('discussion_list($1,1,null)',[id]);
  assert.equal(result.comments[0].body,'Mensagem');
  assert.equal(result.canPost,false);
  assert.equal(await post(),false);
});
