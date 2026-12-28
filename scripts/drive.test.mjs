import {test} from 'node:test';
import assert from 'node:assert/strict';
import {driveServer} from './drive.mjs';

test('Drive exige origem, confirmação, cookie protegido e identificador correspondente', async t => {
  const config = {key:Buffer.alloc(32),client_id:'web',client_secret:'test-only'};
  const server = driveServer(()=>config, async (_,options)=>{
    const isRefresh = options.body.get('grant_type') === 'refresh_token';
    if (isRefresh) assert.equal(options.body.get('refresh_token'),'private');
    return Response.json({access_token:'temporary',expires_in:3600,refresh_token:isRefresh?undefined:'private',
      scope:'https://www.googleapis.com/auth/drive.appdata'});
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const post = (path,body={},cookie='',origin='https://tomo.cloudlane.com.br') =>
    fetch('http://127.0.0.1:'+server.address().port+'/'+path,{method:'POST',body:JSON.stringify(body),
      headers:{origin,cookie,'X-Tomo-Drive':'1','Content-Type':'application/json'}});
  assert.equal((await post('status',{},'','https://example.org')).status,403);
  const draft = await post('exchange',{code:'code'});
  const data = await draft.json();
  assert.deepEqual(Object.keys(data).sort(),['expires','id','token']);
  const pending = draft.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('refresh',data,pending)).status,401);
  const active = await post('activate',{id:data.id},pending);
  const cookie = active.headers.getSetCookie()[1];
  assert.match(cookie,/Max-Age=2592000; Path=\/; Secure; HttpOnly; SameSite=Strict/);
  assert.ok(!cookie.includes('private'));
  assert.equal((await post('refresh',{id:'wrong'},cookie)).status,401);
  assert.equal((await post('refresh',{id:data.id},cookie)).status,200);
  assert.match((await post('stop')).headers.get('set-cookie'),/Max-Age=0/);
});
