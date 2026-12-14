# 0016 Descoberta social autenticada

## Contexto

A busca por identificador exato dificultava encontrar pessoas e publicações disponíveis para a comunidade. Consultar perfis completos para montar um catálogo transferiria listas de links e outros dados desnecessários.

## Decisão

A função social_explore atende apenas à sessão autenticada. Para pessoas, exige dois caracteres do nome ou identificador, sem contar o @ inicial. Para publicações, permite uma consulta vazia e filtra por título ou autor. A busca literal ignora maiúsculas e acentos comuns em português. A função exclui a própria conta, bloqueios nos dois sentidos e contas suspensas. A descoberta de estantes exige visibilidade pública.

Cada página traz até 12 resumos. Destaques vêm primeiro e a data de entrada em Pública ordena cada grupo. Publicações anteriores sem data vêm ao final do grupo, por identificador. A consulta do perfil verifica o acesso antes de exibir links. A busca mantém a página em memória enquanto a pessoa abre e fecha um perfil em Explorar.

## Alternativas e consequências

O PostgreSQL existente atende o volume inicial. A busca parcial poderá exigir índices adicionais com o crescimento da comunidade. Uma mudança de visibilidade pode alterar a ordem entre páginas. Os resumos não contêm fotos, endereços, e-mails ou dados de convites. Não existe pesquisa anônima.
