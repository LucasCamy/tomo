import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const origin = 'https://tomo.cloudlane.com.br';
const scope = 'https://www.googleapis.com/auth/drive.appdata';
const cookie = '__Host-tomo-drive';
const lifetime = 30 * 86400;

function config() {
  try {
    const read = name => readFileSync('/secrets/' + name,'utf8').trim();
    const key = Buffer.from(read('COOKIE_KEY'),'base64');
    const client_id = read('CLIENT_ID'), client_secret = read('CLIENT_SECRET');
    if (key.length === 32 && client_secret && client_id) return { key, client_id, client_secret };
  } catch { /* Secret opcional. A autorização temporária continua disponível. */ }
}

function seal(data, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',key,iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(data)),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64url');
}

function open(raw, key) {
  try {
    const buf = Buffer.from(raw,'base64url');
    const decipher = createDecipheriv('aes-256-gcm',key,buf.subarray(0,12));
    decipher.setAuthTag(buf.subarray(12,28));
    const data = JSON.parse(Buffer.concat([decipher.update(buf.subarray(28)),decipher.final()]).toString());
    if (data.until > Date.now() && data.refresh && data.id) return data;
  } catch { /* Cookie inválido ou chave substituída. */ }
}

function setCookie(res, name, value, seconds) {
  res.appendHeader('Set-Cookie',name+'='+value+'; Max-Age='+seconds+'; Path=/; Secure; HttpOnly; SameSite=Strict');
}

export function driveServer(getConfig = config, send = fetch) {
  return createServer(async (req,res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Type','application/json');
    const reply = (status, data = {}) => { res.writeHead(status); res.end(JSON.stringify(data)); };
    try {
      if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-tomo-drive'] !== '1' ||
          req.headers['content-type'] !== 'application/json') return reply(403);
      const action = req.url;
      const pending = cookie+'-pending';
      const cfg = getConfig();
      if (action === '/status') return reply(200,{client:cfg?.client_id ?? null});
      if (action === '/stop') {
        setCookie(res,cookie,'',0);
        setCookie(res,pending,'',0);
        return reply(200);
      }
      if (!cfg) return reply(503);
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 4096) return reply(413);
      }
      let body;
      try { body = JSON.parse(raw); } catch { return reply(400); }
      const { client_id, client_secret, key } = cfg;
      const read = name => open(req.headers.cookie?.split(/; */).find(s=>s.startsWith(name+'='))?.slice(name.length+1),key);
      if (action === '/activate') {
        const draft = read(pending);
        if (!draft || draft.id !== body?.id) return reply(401);
        setCookie(res,pending,'',0);
        setCookie(res,cookie,seal({...draft,until:Date.now()+lifetime*1000},key),lifetime);
        return reply(200);
      }
      let grant, saved;
      if (action === '/exchange') {
        if (typeof body?.code !== 'string' || !body.code || body.code.length > 2048) return reply(400);
        grant = {code:body.code,redirect_uri:origin,grant_type:'authorization_code'};
      } else if (action === '/refresh') {
        saved = read(cookie);
        if (!saved || saved.id !== body?.id) return reply(401);
        grant = {refresh_token:saved.refresh,grant_type:'refresh_token'};
      } else return reply(404);
      const auth = await send('https://oauth2.googleapis.com/token',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
        body:new URLSearchParams({client_id,client_secret,...grant}),
      });
      if (!auth.ok) return reply(auth.status === 400 ? 401 : 503);
      const {access_token,refresh_token,expires_in,scope:granted} = await auth.json();
      if (!access_token || !Number.isFinite(expires_in) || expires_in <= 0 ||
          (granted !== scope && !(saved && granted === undefined))) return reply(403);
      let id = saved?.id;
      if (!saved && refresh_token) {
        id = randomBytes(18).toString('base64url');
        setCookie(res,pending,seal({id,refresh:refresh_token,until:Date.now()+600000},key),600);
      } else if (saved && refresh_token) {
        setCookie(res,cookie,seal({...saved,refresh:refresh_token},key),Math.floor((saved.until-Date.now())/1000));
      }
      reply(200,{token:access_token,expires:expires_in,id});
    } catch { reply(503); }
  });
}

if (import.meta.main || process.argv[1] === '/app/drive.mjs') driveServer().listen(8091,'127.0.0.1');
