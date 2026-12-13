import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';

// Nenhuma credencial em argumentos, arquivos, stdout ou anotações last-applied.
function kubectl(args, input) {
  const result = spawnSync('kubectl', ['-n', 'tomo', ...args], { input, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('Falha no kubectl. Confira o contexto e os Secrets do namespace tomo antes de repetir.');
  return result.stdout.trim();
}
const name = 'tomo-social-secrets';
const fields = ['POSTGRES_PASSWORD','JWT_SECRET','AUTH_PASSWORD','REST_PASSWORD','BACKUP_PASSWORD','GOTRUE_DB_DATABASE_URL','PGRST_DB_URI'];
const found = kubectl(['get','secret',name,'--ignore-not-found','-o','name']);
if (!found) {
  if (kubectl(['get','pvc','tomo-db-pvc','--ignore-not-found','-o','name'])) {
    throw new Error('Banco existente. Recupere o Secret original antes de continuar.');
  }
  const generate = () => randomBytes(40).toString('hex');
  const uri = (role, pass) => 'postgresql://' + role + ':' + pass + '@db.tomo.svc.cluster.local:5432/postgres';
  const auth = generate(), rest = generate();
  const stringData = {
    POSTGRES_PASSWORD: generate(), JWT_SECRET: generate(), BACKUP_PASSWORD: generate(),
    AUTH_PASSWORD: auth, REST_PASSWORD: rest,
    GOTRUE_DB_DATABASE_URL: uri('supabase_auth_admin',auth),
    PGRST_DB_URI: uri('authenticator',rest)
  };
  kubectl(['create','-f','-'], JSON.stringify({ apiVersion:'v1', kind:'Secret',
    metadata:{ name, namespace:'tomo' }, type:'Opaque', stringData }));
  console.log('Secret exclusivo do Tomo criado.');
} else {
  const keys = kubectl(['get','secret',name,'-o','go-template={{range $k,$v := .data}}{{$k}}{{" "}}{{end}}']).split(' ');
  if (!fields.every(key => keys.includes(key))) throw new Error('Secret existente incompleto. Nenhuma alteração aplicada.');
  console.log('Secret existente preservado.');
}
