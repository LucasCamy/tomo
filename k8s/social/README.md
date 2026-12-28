# Operação do Supabase do Tomo

## 2.12.0

Faça um backup da 016 e execute `node scripts/provision-social.mjs pins` antes de publicar a imagem Web com a rota `shelf_pins`. A migração 017 é transacional e pode ser reaplicada. As preferências ficam em `tomo_private.readers`, já incluída no backup. Restaure dumps da 2.12 com o esquema atualizado. A migração preserva convites existentes e dispensa alterações no serviço de notificações.

## 2.8.0

Após o backup da 015 execute `node scripts/provision-social.mjs collaboration`. A migração 016 mantém os convites existentes como leitores e acrescenta atribuição, histórico e contadores de edição. Atualize o CronJob com `kubectl apply -f k8s/social/backup.yaml` e verifique as 22 tabelas e a sequência de ordenação do histórico no banco e na cópia protegida. Aplique o esquema completo antes de restaurar os dados. O serviço de avisos continua usando a imagem da 2.7.0.

## 2.7.0

1. Faça o backup da 014. Execute `node scripts/provision-social.mjs push` e depois `node scripts/provision-push.mjs`. A configuração da assinatura e as inscrições dos navegadores são efêmeras e ficam fora das 19 tabelas do backup. Após restauração repita o provisionamento. Não registre senhas, inscrições ou chaves em logs.
2. Aplique a política de rede do banco em `database.yaml` permitindo o processo tomo-push. Valide a cópia das tabelas de negócio.
3. Em `push/`, use `npm ci --ignore-scripts` e `npm test`. O workflow push.yml publica uma imagem com a etiqueta `tomo:push-sha-REVISION` para cada alteração nessa pasta na main. Substitua REVISION em push.yaml pelos sete primeiros caracteres do commit dessa imagem antes de aplicar o manifesto. Confira o rollout e a conexão à fila.
4. Em caso de indisponibilidade, reduza o Deployment tomo-push a zero réplicas. A central do Social funciona separadamente. Restaure uma réplica após validar as chaves e a conexão.

## 2.6.0

Depois do backup da 013 execute `node scripts/provision-social.mjs showcase`. A 014 amplia a tabela de perfis. Verifique uma nova cópia das mesmas 19 tabelas antes de publicar a interface.

## 2.4.0

Após a 012 e o backup, execute `node scripts/provision-social.mjs interactions`. A 013 acrescenta tomo_private.shelf_interactions. Atualize o CronJob com `kubectl apply -f k8s/social/backup.yaml`, verifique as 19 tabelas e repita a cópia local antes de publicar.

## Atualização de 2.2.0 para 2.3.0

Após a 011, faça o backup das 18 tabelas. Aplique `node scripts/provision-social.mjs feed` e confirme um novo backup. A 012 inclui dois campos em shared_shelves, o gatilho de atividade e a função social_feed. Use o mesmo CronJob. Em recuperação instale o esquema até a 012 antes de restaurar o dump da 2.3.0. Publique a web e o proxy antes da extensão.

## Atualização de 2.1.0 para 2.2.0

Com a 010 instalada, valide o backup das 18 tabelas, rode `node scripts/provision-social.mjs discovery` e valide um novo dump. A 011 instala a função social_explore, uma coluna de data, um gatilho e um índice de publicações. Mantenha o mesmo CronJob. Na recuperação, aplique as migrações até a 011 antes de importar o dump da 2.2.0. Publique o proxy e a PWA antes da extensão. A extensão anterior continua compatível.

## Atualização de 2.0.0 para 2.1.0

Valide o backup das 18 tabelas antes de aplicar `node scripts/provision-social.mjs profiles`. A 010 acrescenta colunas de perfil e visibilidade, preserva as cópias anteriores em Pessoas específicas e substitui funções de leitura. A lista de tabelas do CronJob continua igual. Teste um novo backup e aplique o esquema até a 010 antes de restaurar um dump desta versão. Publique web e proxy antes de atualizar extensões. Um cliente antigo não pode atualizar uma cópia pública. Não reaplique migrações anteriores sobre o esquema atual.

## Atualização de 1.9.0 para 2.0.0

Com a 007 instalada, faça um backup antes de migrar. Rode `node scripts/provision-social.mjs discussions` para aplicar 008 e 009 e liberar leitura das quatro novas tabelas para backup. Atualize o CronJob com `kubectl apply -f k8s/social/backup.yaml` e valide novo dump com 18 tabelas, incluindo comments, comment_reactions, discussion_usage e notifications. Na recuperação instale o esquema da versão do dump antes de restaurar os dados. Publique o proxy e a web antes da extensão. Em caso de regressão, volte a imagem web mantendo as tabelas. Não reaplique a 007.


## Fase 6.2 · Administração no Tomo Web e na extensão

1. Com a fase 6.1 ativa, valide um dump antes da alteração. Execute `node scripts/provision-social.mjs admin` para aplicar a 007 e conceder leitura ao papel de backup.
2. No banco administrativo, confirme a conta Google verificada com o titular e identifique seu UUID em auth.users. Evite registrar e-mails e IDs no repositório. No PowerShell, com o UUID em $id, execute `$id | node scripts/provision-social.mjs owner`. O comando aceita só um titular e recusa substituições. A exclusão da conta exige novo provisionamento explícito.
3. Aplique `kubectl apply -f k8s/social/backup.yaml`. Verifique as 14 tabelas do dump, incluindo admin_owner, reports e admin_audit. Para recuperar um dump 6.2, instale a 007 após a 006 antes de importar e reconfira o único vínculo administrativo antes de liberar o tráfego.
4. Publique a PWA e o proxy antes de distribuir a extensão 1.9.0. O proxy aceita a PWA e os IDs registrados para os dois ZIPs e a Chrome Web Store. Confira **Social → Administração** na conta autorizada e a ausência em uma conta comum. A autorização é validada no banco em cada chamada. Nunca atribua acesso pelo @usuário. A suspensão pela CLI permanece uma operação de contingência separada do histórico do painel.

Na fase 5.3 usamos o namespace `tomo` do K3s. Os serviços são ClusterIP. A política de entrada permite ao pod `tomo-web` alcançar `auth:9999` e `rest:3000`. Só Auth, REST e o backup podem acessar `db:5432` pela rede dos pods. Na instalação base, cadastro e provedores estão desativados. Com as fases 5.4 e 5.5 o Nginx encaminha o login e as três funções de compartilhamento. A API só expõe o esquema `tomo_social`.

## Cadastro pelo Google na fase 6.1

Para atualizar a partir da 1.8.0, confira o contexto do K3s e faça um backup **com o CronJob anterior**. O CronJob 2.0.0 exige migrações até a 009. Aplique a 007 antes de atualizar o CronJob ou use a versão do CronJob correspondente à 006. O comando `public` instala a migração com o cadastro inicialmente pausado. Reaplicá-la preserva o estado escolhido. Não reaplique as fases antigas a um banco migrado.

```powershell
kubectl config current-context
node scripts/provision-social.mjs public
node scripts/provision-social.mjs status
kubectl apply -f k8s/social/backup.yaml
$job = 'tomo-pos-006-' + (Get-Date -Format yyyyMMddHHmmss)
kubectl -n tomo create job --from=cronjob/tomo-backup $job
kubectl -n tomo wait --for=condition=complete job/$job --timeout=180s
kubectl -n tomo logs job/$job
```

Valide o dump, publique o proxy e os clientes atualizados e teste o acesso existente. A ativação requer `GOTRUE_DISABLE_SIGNUP=false` e Google habilitado no Auth, como no piloto. A política no banco controla a abertura sem reiniciar serviços. O cadastro exige identidade Google verificada para iniciar uma sessão. A lista antiga de e-mails do piloto deixa de autorizar participantes.

| Operação administrativa | Comando |
| --- | --- |
| Conferir estado e totais sem expor identidades | `node scripts/provision-social.mjs status` |
| Permitir novos cadastros | `node scripts/provision-social.mjs open` |
| Pausar apenas novos cadastros | `node scripts/provision-social.mjs pause` |
| Suspender o acesso de uma conta e revogar sessões | `Read-Host 'UUID da conta' \| node scripts/provision-social.mjs suspend` |
| Permitir nova entrada dessa conta | `Read-Host 'UUID da conta' \| node scripts/provision-social.mjs resume` |

Os comandos usam o contexto administrativo atual e o namespace `tomo`. Para suspender, confira a identidade no banco administrativo e use o UUID de `auth.users.id`, estável mesmo se o @usuário mudar. A suspensão preserva os dados e a reativação exige nova autenticação. Os comandos de provisionamento permanecem fora da API. Em incidente, pause novos cadastros antes de investigar. Uma reversão do cliente deve preservar as proteções da migração 006.

O Nginx aplica orçamentos separados de 30 requisições por minuto ao início do login e à troca do código, com rajada de 10 por rota e endereço de origem imediato. O retorno OAuth tem limite próprio de três requisições por segundo, com rajada de 12. O limite geral da API também se aplica à troca do código. Excesso retorna HTTP 429. Um proxy ou NAT pode agregar vários usuários no mesmo endereço. Monitore recusas e avalie limites adicionais na borda. Cabeçalhos de IP enviados pelo cliente não são confiáveis.

## Instalação

Confirme o contexto e o namespace antes de executar na raiz do repositório. Aguarde cada etapa e pare em caso de falha. O Auth precisa terminar suas migrações antes da concessão de leitura ao backup.

```powershell
kubectl config current-context
kubectl get namespace tomo
node scripts/create-social-secret.mjs
kubectl apply -f k8s/social/database.yaml
kubectl -n tomo rollout status deployment/tomo-db
node scripts/provision-social.mjs roles
kubectl apply -f k8s/social/services.yaml
kubectl -n tomo rollout status deployment/tomo-auth
node scripts/provision-social.mjs schema
kubectl -n tomo rollout status deployment/tomo-rest
```

O gerador usa aleatoriedade criptográfica e preserva o Secret existente. A imagem inicializa postgres e supabase_admin com a senha do banco do Tomo. Auth, REST e backup usam senhas próprias. A chave de assinatura do piloto é exclusiva do Tomo. Guarde o Secret no cofre do operador conforme a política do homelab, separado do dump. Em caso de perda com PVC existente, recupere o Secret original antes de reaplicar. Não copie valores em manifests, logs ou clientes.

O script de esquema instala a migração 001 somente se o esquema ainda não existe. Evoluções precisam de migrações adicionais. O banco usa o subdiretório `cluster` do PVC de 5 GiB. Os serviços de aplicação não montam esse volume.

## Fase 5.4

Crie um cliente OAuth Web exclusivo no Google, com retorno exato em https://tomo.cloudlane.com.br/auth/v1/callback. No namespace tomo, provisione o Secret tomo-google-social com as chaves GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID e GOTRUE_EXTERNAL_GOOGLE_SECRET pelo cofre do operador. Nunca passe o segredo no build ou no repositório.

Depois que o Auth executar as migrações, aplique a proteção no banco antes de permitir a criação de identidades. Não aplique a pasta inteira de uma vez.

```powershell
node scripts/provision-social.mjs login
kubectl apply -f k8s/social/google.yaml
kubectl -n tomo rollout restart deployment/tomo-auth
kubectl -n tomo rollout status deployment/tomo-auth
```

O ConfigMap opcional habilita somente o Google. O Auth precisa aceitar o primeiro cadastro OAuth e os gatilhos da migração 002 restringem o cadastro e a criação de sessões. Para suspender entradas, altere as opções do ConfigMap para desabilitar o provedor e o cadastro e reinicie o Auth. Para recuperar o banco, restaure os dados antes de instalar os gatilhos da migração 002. Reconstitua os convites separadamente, pois a lista não entra no dump.

## Validação opcional da instalação inicial antes da migração 003

```powershell
npm --prefix social test
node scripts/test-social-cluster.mjs
```

O teste remoto exige banco de usuários vazio e privilégios administrativos. Usa túneis locais temporários, três identidades fictícias e tokens de 90 segundos. Remove as identidades no fim. Verifica as regras do PostgREST, sem exercitar OAuth.

## Fase 5.5

Com a migração 002 instalada, execute `node scripts/provision-social.mjs sharing` antes de publicar o novo Nginx. Confira também GOTRUE_JWT_DEFAULT_GROUP_NAME com o valor authenticated no serviço Auth. Reinicie o Auth após trocar o ConfigMap e renove sessões antigas. A migração 003 substitui o acesso direto à tabela por três funções. O teste de cluster anterior exige uma base vazia sem a migração 003. Para o piloto ativo use `npm --prefix social test` e o [roteiro de convite](../../README.md#compartilhar-uma-coleção-privada) com duas contas habilitadas. Não inclua dados reais em ensaios.

## Fase 5.6

Siga a [migração de coleções e leitores](../../docs/adr/0010-colecoes-e-leitores.md). O proxy inclui shelf_publish e shelf_remove. A partir da migração 004, a tabela tomo_private.readers guarda os convites de leitura e integra o dump. Não confunda essa tabela com tomo_private.invites, que autoriza as contas do piloto.

## Fase 6

Após a 004, execute `node scripts/provision-social.mjs community` para instalar a 005. Em uma instalação nova, siga agora a seção de cadastro da fase 6.1 e só então configure o CronJob atual.

## Recuperação

O CronJob roda às 03h45 de São Paulo. Mantém os 14 últimos dumps concluídos em PVC local de 2 GiB. Cada dump inclui usuários, identidades, participantes e coleções, sem sessões, esquema ou Secret. Inclua novas tabelas persistentes nas permissões e no dump ao evoluir o piloto. Monitore espaço e falhas. Os dois volumes ficam no mesmo nó e uma perda do nó pode atingir ambos.

Na fase 6.1 verifique as 11 tabelas do dump, incluindo `registration`, `suspended` e `daily_usage`. A lista histórica de convidados, sessões e credenciais operacionais ficam de fora. Um backup anterior à exclusão de uma conta pode conter seus dados. Concilie exclusões e suspensões posteriores ao dump antes de voltar a atender usuários. Mantenha também uma cópia criptografada fora do nó, com retenção e acesso controlados.

Em um computador Windows separado com PowerShell 7.4 ou posterior e acesso administrativo ao cluster, execute `./scripts/backup-social-windows.ps1` para gerar e verificar uma cópia manual em `%LOCALAPPDATA%\Tomo\Backups`. Para verificar novamente, use o parâmetro `-Verify` com o caminho do arquivo. A verificação envia o dump decifrado ao `pg_restore` do pod do banco para conferir a listagem e a leitura, sem restaurar registros. Confirme o mesmo contexto autorizado do K3s antes de usá-la. O DPAPI depende do perfil do Windows que criou o arquivo. Copiar somente o arquivo para outro computador não garante recuperação. Restrinja o acesso e aplique a política de retenção também a essas cópias.

Para um dump da fase 6.1, use um banco isolado e vazio com Auth migrado, sem tráfego de usuários. Aplique 001 a 006 em ordem. Desabilite temporariamente os gatilhos `tomo_private_signup` em `auth.users` e `tomo_private_session` em `auth.sessions` apenas no destino isolado. Antes da carga, esvazie a tabela inicial de configuração com `truncate tomo_private.registration`. Restaure os dados como abaixo. Pause o cadastro com `select tomo_private.set_registration(false)`, reabilite os dois gatilhos e confira o acesso com uma nova sessão antes de expor o serviço. Para dumps da fase 6, aplique até a 005 antes da carga e faça a atualização para 006 em seguida.

Para recuperar pelo DPAPI sem gravar o dump em claro, execute no perfil original com `pg_restore` compatível instalado e credenciais próprias do destino em `pgpass.conf`. No exemplo, confirme primeiro que a porta local 55432 aponta **somente para o banco isolado** já preparado. A restauração local independe de acesso ao cluster original.

```powershell
$file = Read-Host 'Caminho completo do arquivo .dump.dpapi'
$bytes = [Security.Cryptography.ProtectedData]::Unprotect(
  [IO.File]::ReadAllBytes($file), $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
$start = [Diagnostics.ProcessStartInfo]::new('pg_restore',
  '-h 127.0.0.1 -p 55432 -U supabase_admin -w -d postgres --single-transaction --exit-on-error --data-only --no-owner')
$start.UseShellExecute = $false
$start.RedirectStandardInput = $true
$restore = [Diagnostics.Process]::Start($start)
try {
  $restore.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
  $restore.StandardInput.Close()
  $restore.WaitForExit()
  if ($restore.ExitCode -ne 0) { throw 'Falha na restauração isolada' }
} finally {
  $restore.Dispose()
  [Array]::Clear($bytes, 0, $bytes.Length)
}
```

Para ensaiar a recuperação, prepare uma instância isolada vazia com as mesmas versões e papéis. Para dumps da 5.6, aplique as migrações 001, 003 e 004 antes de carregar os dados, criando previamente o esquema tomo_private e a tabela de convites da 002. Instale os gatilhos da 002 depois da carga. Monte a cópia somente para leitura. No diretório da cópia execute `sha256sum -c SHA256SUMS` e `pg_restore -l pilot.dump`. Confirme o destino isolado e use `pg_restore --single-transaction --exit-on-error --data-only --no-owner -d postgres pilot.dump` com conexão administrativa nesse destino. Confira as tabelas da versão correspondente, as referências e os acessos antes de promover o destino. Exija nova autenticação. Antes de convidar pessoas, valide a recuperação com dados representativos e defina uma cópia fora do nó.
