# ADR-0010 · Coleções, leitores e cópias independentes

## Contexto

A fase 5.5 limitava cada participante a uma única publicação e um único leitor. Duplicar os links para cada convite complicaria atualizações e revogações. A atualização deve respeitar a seleção revisada e preservar os convites.

## Decisão

A migração 004 move os convites para tomo_private.readers. Uma publicação tem ID estável e uma revisão. Aceitar, recusar ou remover um convite afeta apenas o leitor correspondente. Excluir a publicação remove todos os convites. Depois de uma recusa ou da última remoção, a publicação fica acessível somente ao dono até ele excluí-la ou conceder novos acessos.

O dono vê uma indicação parcial do endereço e seis caracteres do resumo criptográfico para distinguir convites parecidos. O leitor não recebe a lista. O resumo não garante anonimato. O servidor confirma a identidade e a sessão a cada chamada. Cada atualização compara a revisão antes de substituir o título e os links. A ação de adicionar leitores não reescreve o conteúdo. A publicação aceita até 2 MiB de itens JSON e a requisição inteira tem limite de 3 MiB no proxy.

Salvar uma cópia verifica novamente o acesso e a revisão. Uma transação IndexedDB cria a aba e os novos cartões com IDs locais. Não há vínculo com a publicação. Capas, notas, dados da conta e progresso do dono ficam fora da cópia. A nova aba participa dos backups e da sincronização configurados pelo leitor.

## Alternativas

Conectar uma publicação diretamente a uma aba privada poderia revelar futuras edições sem revisão. Uma cópia por destinatário multiplicaria os dados e permitiria versões divergentes da mesma publicação.

## Consequências

O compartilhamento exige publicação explícita. Revogar não recolhe cópias locais. O backup precisa incluir a nova tabela de leitores. Para restaurar, use o esquema da versão que produziu o dump e reavalie os acessos antes de reabrir o serviço. Não reaplique a migração 003 sobre a 004.

## Operação

Depois das migrações 001 a 003 e do backup, execute na raiz do projeto

```powershell
node scripts/provision-social.mjs collections
kubectl apply -f k8s/social/backup.yaml
```

Verifique o dump das cinco tabelas, publique a PWA com as rotas shelf_publish e shelf_remove e atualize a extensão. A lista de contas habilitadas continua separada do backup.
