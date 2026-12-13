# ADR-0007 · Supabase privado no K3s

## Contexto

O piloto da ADR-0006 exige que o servidor aplique as regras mesmo quando um cliente ignora a interface. O Drive continua opcional e independente.

## Decisão

Implantar PostgreSQL, Supabase Auth e PostgREST exclusivos no namespace tomo. Separar as credenciais dos serviços e limitar a entrada pela rede dos pods. Manter cadastro e provedores desativados até a integração. Usar o esquema tomo_social com RLS. O backup tem permissão de leitura das quatro tabelas e ignora RLS para preservar todas as cópias. O dump diário exclui sessões. Manter até 14 cópias concluídas.

## Alternativas

Compartilhar o banco ou a chave de outro projeto acoplaria restauração e rotação de segredos. Studio, Kong, Storage e Realtime não são necessários para esse piloto. A publicação da API aguarda a etapa de login.

## Consequências

A fase 5.3 validou permissões pela API com identidades sintéticas, bloqueio de rede para um pod sem autorização e recuperação de dados fictícios em tabelas temporárias. Isso não valida o fluxo Google nem a recuperação completa do nó. A exclusão revoga a consulta ativa, mas registros podem permanecer nas cópias até a rotação. Antes de abrir convites, revisar privacidade, restauração, logs e expiração das sessões. Consulte o [procedimento operacional](../../k8s/social/README.md).
