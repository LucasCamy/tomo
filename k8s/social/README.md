# Supabase privado do Tomo

Na fase 5.3 usamos o namespace `tomo` do K3s. Os serviços são ClusterIP. A política de entrada permite ao pod `tomo-web` alcançar `auth:9999` e `rest:3000`. Só Auth, REST e o backup podem acessar `db:5432` pela rede dos pods. O Nginx ainda não encaminha requisições à API. Cadastro, login anônimo e provedores estão desativados. A API só expõe o esquema `tomo_social`.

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

## Validação antes do primeiro convite

```powershell
npm --prefix social test
node scripts/test-social-cluster.mjs
kubectl -n tomo create job --from=cronjob/tomo-backup tomo-backup-manual
kubectl -n tomo wait --for=condition=complete job/tomo-backup-manual --timeout=180s
kubectl -n tomo logs job/tomo-backup-manual
```

O teste remoto exige banco de usuários vazio e privilégios administrativos. Usa túneis locais temporários, três identidades fictícias e tokens de 90 segundos. Remove as identidades no fim. Verifica as regras do PostgREST, sem exercitar OAuth. Para repetir o backup use um nome de Job novo.

## Recuperação

O CronJob roda às 03h45 de São Paulo. Mantém os 14 últimos dumps concluídos em PVC local de 2 GiB. Cada dump inclui usuários, identidades, participantes e coleções, sem sessões, esquema ou Secret. Inclua novas tabelas persistentes nas permissões e no dump ao evoluir o piloto. Monitore espaço e falhas. Os dois volumes ficam no mesmo nó e uma perda do nó pode atingir ambos.

Para ensaiar a recuperação, prepare uma instância isolada vazia com as mesmas versões, migrações e papéis. Monte a cópia somente para leitura. No diretório da cópia execute `sha256sum -c SHA256SUMS` e `pg_restore -l pilot.dump`. Confirme o destino isolado e use `pg_restore --single-transaction --exit-on-error --data-only --no-owner -d postgres pilot.dump` com conexão administrativa nesse destino. Confira as quatro tabelas, as referências e os acessos antes de promover o destino. Exija nova autenticação. Antes de convidar pessoas, valide a recuperação com dados representativos e defina uma cópia fora do nó.
