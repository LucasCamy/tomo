import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { setup, migration } from './community-fixture.mjs';

const files = ['009_notifications.sql','010_profiles.sql','011_discovery.sql','012_feed.sql',
  '013_interactions.sql','014_showcase.sql'];
// JPEG baseline de 720 x 240 pixels, quadro preto.
const banner = 'data:image/jpeg;base64,' + inflateSync(Buffer.from('eJz7f+P/AwYBLzdPNwZGRkaGBCBk+H+bwZmBmYkJhICABYhYOVhZWVhYudjZ2Th4uHh4uLm4uXn5hAR4+QT5uLkFxAQEhUVERUV5+MUlxEQkhERERUCGMDID9bCwcrKycorwcvOKkAz+H2AQ5GD4wHSBmVGJgUmQkVmQ8f8RBnkGBkZWRjBggAJGJqAb2dg5OLm4gQq2CjAwMTIzM7Ewg1wNlK0FyjOwCLIKKRo6sgkHJrIrFYoYNU5cyKHstPGgaNDFDyrGSUVNnFxi4hKSUqpq6hqaWiamZuYWllbOLq5u7h6eXsEhoWHhEZFRySmpaekZmVnFJaVl5RWVVc0trW3tHZ1dkyZPmTpt+oyZsxYtXrJ02fIVK1dt2rxl67btO3buOnT4yNFjx0+cPHXp8pWr167fuHnr4aPHT54+e/7i5auPnz5/+frt+4+fv0D+YmRgZoQBrP4SBPqLiYWFmYUd5C9GpnKQAkEWVkVDNiHHQPbEQmElo0YOEaeJCzce5FQ2DvogmlR0kUtMxeSh6keQ18A+I85jTWT5DO4xhL9uMfAwMwIjj1mQwZ7hz6pFXRoMo3gUj+JRPIpH8SgexaN4FA8AZv5/EwDd70UB','base64')).toString('base64');
const item = (n,title='Obra '+n) => ({title,url:'https://example.org/'+n});
const entries = JSON.stringify([item(1),item(2),item(2,'Outro título')]);

async function fixture(t) {
  const data = await setup(t,files);
  const { rpc } = data;
  const create = async (title, visibility='public') => {
    assert.ok(await rpc('shelf_create($1,$2,$3)',[title,entries,visibility]));
    return (await rpc('shelf_list()')).find(s=>s.title===title).id;
  };
  const shelf = await create('Pública');
  const pair = (n,id=shelf) => ({shelf:id,url:item(n).url});
  return {
    ...data, create, pair, shelf,
    page: () => rpc("profile_view('owner')"),
    edit: ({bio='Leitor',avatar='cat',image=banner,accent='blue',stats=true,favorites=[pair(2),pair(1)]}={}) =>
      rpc('profile_showcase($1,$2,$3,$4,$5,$6)',[bio,avatar,image,accent,stats,JSON.stringify(favorites)]),
  };
}

test('personalização opcional, compatibilidade da edição antiga e estatísticas estritamente públicas',async t=>{
  const {db,owner,guest,third,login,rpc,shelf,page,edit,create,pair,publish}=await fixture(t);
  await create('Só eu','private');
  await create('Amigos','friends');
  await publish();
  const initial=(await page()).profile;
  assert.equal(initial.showStats,false);
  assert.equal(initial.stats,null);
  assert.equal(initial.banner,'');
  assert.deepEqual(initial.favorites,[]);
  assert.ok(await edit());
  await db.exec('reset role');
  await db.exec(await migration(files.at(-1)));
  await login(owner);
  assert.ok(await rpc("profile_edit('Atualizado','book')"));
  assert.equal((await rpc('social_state()')).profile.banner,undefined);
  await login(guest);
  assert.ok(await rpc("social_set_interaction($1,'like',true)",[shelf]));
  await login(third);
  const profile=(await page()).profile;
  assert.deepEqual(profile,{...initial,bio:'Atualizado',avatar:'book',banner,accent:'blue',showStats:true,
    favorites:[{...pair(2),title:item(2).title},{...pair(1),title:item(1).title}],stats:{shelves:1,works:3,likes:1}});
  assert.ok(await rpc("social_action('guest','block')"));
  assert.equal((await page()).profile.stats.likes,0);
  await login(owner);
  assert.ok(await edit({stats:false,image:'',accent:'default',favorites:[]}));
  await login(third);
  assert.equal((await page()).profile.stats,null);
  assert.ok(await rpc("social_action('owner','block')"));
  assert.equal(await page(),null);
});

test('rejeita URLs externas, imagens incorretas, metadados injetados e obras privadas ou de terceiros',async t=>{
  const {create,owner,guest,login,edit,page,pair,db}=await fixture(t);
  const hidden=await create('Amigos','friends');
  await login(guest);
  const other=await create('Outra');
  await login(owner);
  const before=await page();
  for (const image of [null,'book','https://example.org/image','data:image/svg+xml;base64,QQ==',
    'data:image/jpeg;base64,AA','data:image/jpeg;base64,'+'A'.repeat(65536),banner.slice(0,-4)]) {
    assert.equal(await edit({image}),false);
  }
  for (const favorites of [null,{},'x',[null],[1],[{}],[pair(1,hidden)],[pair(1,other)],[pair(9)],
    [pair(1),pair(1)],[{...pair(1),title:'Injetado'}],Array(7).fill(pair(1))]) {
    assert.equal(await edit({favorites}),false);
  }
  for (const args of [{avatar:banner},{avatar:'https://example.org/'},{accent:'red'},{bio:'X'.repeat(161)},{stats:null}]) {
    assert.equal(await edit(args),false);
  }
  assert.deepEqual(await page(),before);
  await assert.rejects(db.exec('select * from tomo_private.profiles'),{code:'42501'});
  await login(null);
  await assert.rejects(edit(),{code:'42501'});
  await assert.rejects(page(),{code:'42501'});
});

test('favoritas acompanham o título e são removidas ao retirar obra, restringir audiência ou excluir estante',async t=>{
  const {shelf,rpc,edit,page,pair,create}=await fixture(t);
  const other=await create('Outra');
  assert.ok(await edit({favorites:[pair(1),pair(2),pair(1,other)]}));
  const update=(rev,items)=>rpc("shelf_update($1,$2,'Pública',$3,'public')",[shelf,rev,JSON.stringify(items)]);
  assert.ok(await update(1,[item(2,'Novo')]));
  assert.ok(await update(2,[item(1),item(2,'Novo')]));
  assert.deepEqual((await page()).profile.favorites,[{...pair(2),title:'Novo'},{...pair(1,other),title:'Obra 1'}]);
  assert.ok(await rpc("shelf_visibility($1,3,'friends',false)",[shelf]));
  assert.ok(await rpc("shelf_visibility($1,4,'public',false)",[shelf]));
  assert.deepEqual((await page()).profile.favorites,[{...pair(1,other),title:'Obra 1'}]);
  assert.ok(await rpc("shelf_action($1,'revoke')",[other]));
  assert.deepEqual((await page()).profile.favorites,[]);
});
