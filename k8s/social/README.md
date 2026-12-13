# Supabase privado do Tomo

Na fase 5.3 usamos o namespace `tomo` do K3s. Os serviços são ClusterIP. A política de entrada permite ao pod `tomo-web` alcançar `auth:9999` e `rest:3000`. Só Auth, REST e o backup podem acessar `db:5432` pela rede dos pods. Na instalação base, cadastro e provedores estão desativados. Com as fases 5.4 e 5.5 o Nginx encaminha o login e as três funções de compartilhamento. A API só expõe o esquema `tomo_social`.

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
kubectl apply -f k8s/social/backup.yaml
```

O gerador usa aleatoriedade criptográfica e preserva o Secret existente. A imagem inicializa postgres e supabase_admin com a senha do banco do Tomo. Auth, REST e backup usam senhas próprias. A chave de assinatura do piloto é exclusiva do Tomo. Guarde o Secret no cofre do operador conforme a política do homelab, separado do dump. Em caso de perda com PVC existente, recupere o Secret original antes de reaplicar. Não copie valores em manifests, logs ou clientes.

O script de esquema instala a migração 001 somente se o esquema ainda não existe. Evoluções precisam de migrações adicionais. O banco usa o subdiretório `cluster` do PVC de 5 GiB. Os serviços de aplicação não montam esse volume.

## Fase 5.4

Crie um cliente OAuth Web exclusivo no Google, com retorno exato em https://tomo.cloudlane.com.br/auth/v1/callback. No namespace tomo, provisione o Secret tomo-google-social com as chaves GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID e GOTRUE_EXTERNAL_GOOGLE_SECRET pelo cofre do operador. Nunca passe o segredo no build ou no repositório.

Depois que o Auth executar as migrações, aplique a proteção no banco antes de permitir a criação de identidades. Não aplique a pasta inteira de uma vez.

```powershell
node scripts/provision-social.mjs login
Read-Host 'E-mail convidado' | node scripts/social-invite.mjs
kubectl apply -f k8s/social/google.yaml
kubectl -n tomo rollout restart deployment/tomo-auth
kubectl -n tomo rollout status deployment/tomo-auth
```

O ConfigMap opcional habilita somente o Google. O Auth precisa aceitar o primeiro cadastro OAuth e os gatilhos da migração 002 restringem o cadastro e a criação de sessões. Para suspender entradas, altere as opções do ConfigMap para desabilitar o provedor e o cadastro e reinicie o Auth. Para recuperar o banco, restaure os dados antes de instalar os gatilhos da migração 002. Reconstitua os convites separadamente, pois a lista não entra no dump.

## Validação antes do primeiro login e da migração 003

```powershell
npm --prefix social test
node scripts/test-social-cluster.mjs
kubectl -n tomo create job --from=cronjob/tomo-backup tomo-backup-manual
kubectl -n tomo wait --for=condition=complete job/tomo-backup-manual --timeout=180s
kubectl -n tomo logs job/tomo-backup-manual
```

O teste remoto exige banco de usuários vazio e privilégios administrativos. Usa túneis locais temporários, três identidades fictícias e tokens de 90 segundos. Remove as identidades no fim. Verifica as regras do PostgREST, sem exercitar OAuth. Para repetir o backup use um nome de Job novo.

## Fase 5.5

Com a migração 002 instalada, execute `node scripts/provision-social.mjs sharing` antes de publicar o novo Nginx. Confira também GOTRUE_JWT_DEFAULT_GROUP_NAME com o valor authenticated no serviço Auth. Reinicie o Auth após trocar o ConfigMap e renove sessões antigas. A migração 003 substitui o acesso direto à tabela por três funções. O teste de cluster anterior exige uma base vazia sem a migração 003. Para o piloto ativo use `npm --prefix social test` e o [roteiro de convite](../../README.md#compartilhar-uma-coleção-privada) com duas contas habilitadas. Não inclua dados reais em ensaios.

## Fase 5.6

Siga a [migração de coleções e leitores](../../docs/adr/0010-colecoes-e-leitores.md). O proxy inclui shelf_publish e shelf_remove. A partir da migração 004, a tabela tomo_private.readers guarda os convites de leitura e integra o dump. Não confunda essa tabela com tomo_private.invites, que autoriza as contas do piloto.

## Recuperação

O CronJob roda às 03h45 de São Paulo. Mantém os 14 últimos dumps concluídos em PVC local de 2 GiB. Cada dump inclui usuários, identidades, participantes e coleções, sem sessões, esquema ou Secret. Inclua novas tabelas persistentes nas permissões e no dump ao evoluir o piloto. Monitore espaço e falhas. Os dois volumes ficam no mesmo nó e uma perda do nó pode atingir ambos.

Na fase 6, após a 004, execute `node scripts/provision-social.mjs community`, aplique `k8s/social/backup.yaml` e publique o proxy atualizado. Verifique no dump as tabelas profiles, friendships e blocks. Para recuperar dumps dessa versão inclua a migração 005 após a 004 e antes de importar os dados.

Para ensaiar a recuperação, prepare uma instância isolada vazia com as mesmas versões e papéis. Para dumps da 5.6, aplique as migrações 001, 003 e 004 antes de carregar os dados, criando previamente o esquema tomo_private e a tabela de convites da 002. Instale os gatilhos da 002 depois da carga. Monte a cópia somente para leitura. No diretório da cópia execute `sha256sum -c SHA256SUMS` e `pg_restore -l pilot.dump`. Confirme o destino isolado e use `pg_restore --single-transaction --exit-on-error --data-only --no-owner -d postgres pilot.dump` com conexão administrativa nesse destino. Confira as tabelas da versão correspondente, as referências e os acessos antes de promover o destino. Exija nova autenticação. Antes de convidar pessoas, valide a recuperação com dados representativos e defina uma cópia fora do nó.
