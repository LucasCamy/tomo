import test from 'node:test';
import assert from 'node:assert/strict';
import { migration, setup } from './community-fixture.mjs';

const migrations = ['009_notifications.sql', '010_profiles.sql', '011_discovery.sql'];
const empty = { items: [], more: false };
const entries = JSON.stringify([{ title: 'Somente no perfil', url: 'https://example.org/leitura' }]);

async function fixture(t, files = migrations) {
  const context = await setup(t, files);
  const { rpc } = context;
  return {
    ...context,
    explore: (term = '', section = 'shelves', page = 0) =>
      rpc('social_explore($1,$2,$3)', [term, section, page]),
    create: (title, visibility = 'public') =>
      rpc('shelf_create($1,$2,$3)', [title, entries, visibility]),
  };
}

test('pesquisa autenticada, literal e limitada, sem listar pessoas com termo vazio', async t => {
  const { db, rpc, login, owner, guest, explore, create } = await fixture(t);
  await login(null);
  await assert.rejects(explore(), { code: '42501' });
  await login(owner);
  assert.ok(await rpc("social_profile('leitor_1','João da Conceição')"));
  assert.ok(await rpc("profile_edit('Biografia','cat')"));
  assert.ok(await create('Ficção 100%'));
  assert.deepEqual(await explore(), empty);
  assert.deepEqual(await explore('leitor','people'), empty);
  await login(guest);
  const person = { name: 'João da Conceição', handle: 'leitor_1', avatar: 'cat' };
  for (const term of ['@LEITOR_1','ItOr','  JOAO ', 'ceiçÃO', '_1']) {
    assert.deepEqual(await explore(term,'people'), { items: [person], more: false });
  }
  for (const term of ['', ' ', 'a', '@a', '%%', '__', 'Bio', 'x'.repeat(81), null]) {
    assert.deepEqual(await explore(term,'people'), empty);
  }
  const [shelf] = (await explore()).items;
  assert.deepEqual(shelf, {
    id: shelf.id, title: 'Ficção 100%', count: 1, featured: false, owner: person,
  });
  for (const term of ['%', 'ficcao', 'JOÃO', '@leitor']) {
    assert.deepEqual(await explore(term), { items: [shelf], more: false });
  }
  for (const term of ['Somente no perfil', 'example.org', '@', 'x'.repeat(81), null]) {
    assert.deepEqual(await explore(term), empty);
  }
  for (const section of [null, '', 'other']) assert.deepEqual(await explore('',section), empty);
  for (const page of [null, -1, 99, 100, 2147483647]) assert.deepEqual(await explore('','shelves',page), empty);
  await db.exec('reset role');
  await db.query("update tomo_private.profiles set avatar='data:image/jpeg;base64,exemplo' where id=$1",[owner]);
  await login(guest);
  assert.equal((await explore()).items[0].owner.avatar, '');
  assert.equal((await explore('joao','people')).items[0].avatar, '');
  await db.exec('reset role');
  await db.query('delete from auth.sessions where user_id=$1',[guest]);
  await login(guest);
  await assert.rejects(explore(), { code: '42501' });
});

test('apenas públicas, inclusive entre amigos e com convite aceito, sem bloqueados ou suspensos', async t => {
  const { db, rpc, login, owner, guest, third, explore, create, publish } = await fixture(t);
  const direct = await publish();
  assert.ok(await create('Privada','private'));
  assert.ok(await create('Amigos','friends'));
  assert.ok(await create('Pública'));
  assert.ok(await rpc("social_action('guest','request')"));
  await login(guest);
  assert.ok(await rpc("social_action('owner','accept')"));
  assert.ok(await rpc("shelf_action($1,'accept')",[direct]));
  assert.deepEqual((await explore()).items.map(item => item.title), ['Pública']);
  assert.ok(await create('Outra'));
  assert.ok(await rpc("social_action('owner','block')"));
  assert.deepEqual(await explore(), empty);
  assert.deepEqual(await explore('owner','people'), empty);
  await login(owner);
  assert.deepEqual(await explore(), empty);
  assert.deepEqual(await explore('guest','people'), empty);
  await login(third);
  assert.equal((await explore()).items.length, 2);
  await db.exec('reset role');
  await db.query('select tomo_private.set_suspended($1,true)', [owner]);
  await login(third);
  assert.deepEqual((await explore()).items.map(item => item.title), ['Outra']);
  assert.deepEqual(await explore('owner','people'), empty);
  await login(owner);
  await assert.rejects(explore(), { code: '42501' });
});

test('migração reaplicável, ordem de destaques e atualização da visibilidade', async t => {
  const { rpc, login, owner, guest, explore, create, db } = await fixture(t, migrations.slice(0,2));
  assert.ok(await create('Anterior'));
  await db.exec('reset role');
  await db.exec(await migration('011_discovery.sql'));
  await login(owner);
  t.mock.timers.enable({apis:['Date'], now:Date.now()});
  assert.ok(await create('Primeira'));
  t.mock.timers.tick(1000);
  assert.ok(await create('Segunda'));
  const id = (await rpc('shelf_list()')).find(s => s.title === 'Primeira').id;
  const set = (revision, visibility, featured) =>
    rpc('shelf_visibility($1,$2,$3,$4)', [id, revision, visibility, featured]);
  const titles = async () => {
    await login(guest);
    const result = (await explore()).items.map(item => item.title);
    await login(owner);
    return result;
  };
  assert.deepEqual(await titles(), ['Segunda', 'Primeira', 'Anterior']);
  t.mock.timers.tick(1000);
  assert.ok(await set(1, 'public', true));
  await db.exec('reset role');
  await db.exec(await migration('011_discovery.sql'));
  assert.deepEqual(await titles(), ['Primeira', 'Segunda', 'Anterior']);
  assert.ok(await set(2, 'public', false));
  assert.deepEqual(await titles(), ['Segunda', 'Primeira', 'Anterior']);
  assert.ok(await set(3, 'private', false));
  assert.deepEqual(await titles(), ['Segunda', 'Anterior']);
  assert.ok(await set(4, 'public', false));
  assert.deepEqual(await titles(), ['Primeira', 'Segunda', 'Anterior']);
});

test('paginação de estantes e pessoas sem duplicação ou página extra', async t => {
  const { guest, login, explore, register, create } = await fixture(t);
  t.mock.timers.enable({apis:['Date'], now:Date.now()});
  for (let i=0; i<12; i++) {
    await register('leitor_' + String(i).padStart(2,'0'));
    assert.ok(await create('Estante ' + i));
  }
  await login(guest);
  for (const section of ['shelves','people']) {
    const result = await explore('leitor',section);
    assert.equal(result.items.length, 12);
    assert.equal(result.more, false);
  }
  t.mock.timers.tick(1000);
  await register('leitor');
  assert.ok(await create('Mais recente'));
  await login(guest);
  for (const section of ['shelves','people']) {
    const first = await explore('leitor',section);
    const next = await explore('leitor',section,1);
    assert.equal(first.items.length, 12);
    assert.equal(first.more, true);
    assert.equal(next.items.length, 1);
    assert.equal(next.more, false);
    const handles = [...first.items,...next.items].map(item => (item.owner ?? item).handle);
    assert.equal(handles[0], 'leitor');
    assert.equal(new Set(handles).size, 13);
    assert.deepEqual(await explore('leitor',section,2), empty);
  }
});
