# 0011. Perfis e amizades no piloto privado

## Contexto

Convidar um leitor exigia conhecer o e-mail Google. Expor um diretório público ou compartilhar automaticamente toda a biblioteca ampliaria o acesso além do necessário.

## Decisão

Usar a identidade social existente e um perfil opcional com nome e identificador único. A migração 005 mantém perfis, relações e bloqueios em tabelas privadas. O cliente solicita uma amizade pelo identificador exato. O servidor resolve o destinatário e permite convidar pelo identificador apenas após o aceite. O convite por e-mail continua disponível. A sessão é independente do Drive.

## Consequências

Trocar o identificador preserva os vínculos da conta. Remover uma amizade mantém permissões de leitura existentes. Bloquear revoga a relação e os acessos mútuos, inclusive pendentes, sem excluir cópias locais. Desbloquear exige novos convites. O backup inclui as três tabelas privadas.
