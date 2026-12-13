import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const email = readFileSync(0,'utf8').trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Informe um e-mail pela entrada padrão.');
const digest = createHash('sha256').update(email).digest('hex');
const sql = "insert into tomo_private.invites values(decode('" + digest + "', 'hex')) on conflict do nothing;";
const result = spawnSync('kubectl',['-n','tomo','exec','-i','deploy/tomo-db','-c','db','--','psql','-X','-h','127.0.0.1','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1'],{input:sql});
if (result.status !== 0) throw new Error('Falha ao cadastrar convite.');
console.log('Convite habilitado no banco privado.');
