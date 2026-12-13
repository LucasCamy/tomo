# ADR-0009 · Convites privados de leitura

## Contexto

O piloto exige uma cópia independente da estante e da sincronização. A sessão social identifica o dono ou leitor. A extensão e a PWA usam a mesma caixa de convites.

## Decisão

O dono escolhe de 1 a 50 itens, revisa os títulos e endereços e informa um único destinatário. A confirmação envia somente o nome da coleção, os pares de título e endereço e o SHA-256 do e-mail normalizado. Não há serviço de correspondência. O endereço digitado precisa corresponder à conta Google habilitada e confirmada. Um erro de digitação pode deixar o convite pendente ou destiná-lo a outra conta. A resposta não informa se a conta existe.

A migração 003 mantém a restrição de uma cópia por dono. Enquanto pendente, a cópia tem o resumo do destinatário e nenhum leitor. O destinatário vê apenas o nome e a contagem. Aceitar troca o resumo pelo ID do participante. Recusar apaga a cópia pendente. Só o dono pode revogar e apagar uma cópia aceita. A alteração da estante original não modifica essa cópia.

O cliente perdeu os privilégios diretos sobre a tabela. O Nginx só expõe as três funções do piloto por POST. Cada função de acesso verifica o usuário, a sessão ativa e a permissão do piloto no servidor. Nenhuma página pública, pesquisa de usuários ou link de acesso anônimo foi criada.

## Alternativas

Um link público permitiria repasse. Enviar e-mails exigiria configurar remetente e políticas de entrega. Um perfil público revelaria informações além das necessárias para este piloto.

## Consequências

O painel consulta novamente quando volta a ficar visível e a cada 15 segundos enquanto aberto e online. A revogação bloqueia novas leituras no servidor imediatamente. Não é possível recolher o que já foi exibido ou salvo. Backups concluídos podem conter a cópia até a rotação. Antes de promover uma restauração, verificar exclusões posteriores, revogações e destinatários. O resumo do e-mail não impede tentativas de adivinhar o endereço.
