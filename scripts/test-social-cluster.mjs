// Somente no piloto fechado. Não imprimir credenciais, respostas ou dados do banco.
import { spawn, spawnSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const args = ['-n','tomo'];
const tunnels = [];
const ids = [randomUUID(), randomUUID(), randomUUID()];
const [owner, reader, other] = ids;
const values = ids.map(id => "('" + id + "')").join(',');
function kube(params, input) {
  const r = spawnSync('kubectl', [...args, ...params], {input, encoding:'utf8'});
  if (r.status !== 0) throw new Error('Falha no kubectl. Confira o contexto e o banco do piloto.');
  return r.stdout.trim();
}
function sql(input) {
  return kube(['exec','-i','deploy/tomo-db','-c','db','--','psql','-XAtq','-h','127.0.0.1','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1'], input);
}
function tunnel(service, port) {
  return new Promise((resolve, reject) => {
    const child = spawn('kubectl', [...args, 'port-forward','--address','127.0.0.1','svc/'+service, ':'+port], {windowsHide:true});
    tunnels.push(child);
    const fail = () => reject(new Error('Falha no túnel de ' + service));
    const timer = setTimeout(fail, 15000);
    child.on('exit', () => { clearTimeout(timer); fail(); });
    child.stdout.on('data', chunk => {
      const match = String(chunk).match(/127\.0\.0\.1:(\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve('http://127.0.0.1:' + match[1]);
      }
    });
  });
}
const secret = Buffer.from(kube(['get','secret','tomo-social-secrets','-o','jsonpath={.data.JWT_SECRET}']), 'base64');
const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
function token(sub) {
  const body = encode({alg:'HS256',typ:'JWT'}) + '.' + encode({
    sub, aud:'authenticated', role:'authenticated', exp:Math.floor(Date.now()/1000)+90
  });
  return body + '.' + createHmac('sha256',secret).update(body).digest('base64url');
}
let seeded = false;
try {
  const auth = await tunnel('auth',9999);
  const rest = await tunnel('rest',3000);
  const request = (url, options) => fetch(url, {signal:AbortSignal.timeout(7000), redirect:'error', ...options});
  assert.equal((await request(auth+'/health')).status,200);
  const settings = await (await request(auth+'/settings')).json();
  const social = settings.external.google;
  assert.equal(settings.disable_signup,!social);
  assert.equal(settings.external.email,false);
  console.log('Auth saudável. Login Google ativo?',social);
  assert.equal(sql('select count(*) from auth.users;'),'0','Requer um piloto vazio.');
  const seed = social ? ids.map(id => {
    const hash = "sha256(convert_to('" + id + "@example.invalid','UTF8'))";
    return `insert into tomo_private.invites values (${hash});
      insert into auth.users(id,email,raw_app_meta_data)
        values ('${id}','${id}@example.invalid','{"provider":"google"}');
      delete from tomo_private.invites where email_hash = ${hash};`;
  }).join('\n') : 'insert into auth.users(id) values '+values+';';
  sql('begin; '+seed+' insert into tomo_social.participants(id) values '+values+'; commit;');
  seeded = true;
  async function api(sub, method='GET', data, path='shared_shelves') {
    const headers = {'Content-Type':'application/json', Prefer:'return=representation'};
    if (sub) headers.Authorization = 'Bearer '+token(sub);
    return request(rest+'/'+path, {method, headers, body:JSON.stringify(data)});
  }
  const payload = {reader_id:reader,title:'Teste',items:[{title:'Exemplo',url:'https://example.org/'}]};
  const created = await api(owner,'POST',payload);
  assert.equal(created.status,201,'Publicação pelo dono');
  const [row] = await created.json();
  assert.equal(row.owner_id,owner);
  const path = 'shared_shelves?id=eq.'+row.id;
  assert.deepEqual(await (await api(reader)).json(),[row]);
  assert.deepEqual(await (await api(other)).json(),[]);
  assert.ok([401,403].includes((await api(null)).status));
  assert.equal((await api(reader,'GET',undefined,'participants')).status,403);
  assert.equal((await api(owner,'PATCH',{reader_id:other},path)).status,403);
  assert.deepEqual(await (await api(reader,'PATCH',{title:'Negado'},path)).json(),[]);
  assert.deepEqual(await (await api(reader,'DELETE',undefined,path)).json(),[]);
  assert.deepEqual(await (await api(owner,'DELETE',undefined,path)).json(),[row]);
  assert.deepEqual(await (await api(reader)).json(),[]);
  console.log('API aprovada para dono, leitor, terceiro, anônimo e revogação.');
} finally {
  for (const child of tunnels) child.kill();
  if (seeded) {
    sql('delete from auth.users where id in ('+values+');');
    assert.equal(sql('select count(*) from tomo_social.participants;'),'0');
    console.log('Participantes de teste removidos.');
  }
}
