# ADR-0024 · Estantes vinculadas e publicação automática

> A [ADR-0025](0025-obras-e-fixacoes.md) substitui a decisão sobre fixações locais e identificação de novidades na 2.12.
>
> A partir da 2.11, a leitura individual fica nos cartões pessoais. Os registros de leitura da 2.10 continuam disponíveis para download local. As regras de fixação, autorização e publicação automática permanecem em vigor.

## Contexto

A [ADR-0010](0010-colecoes-e-leitores.md) define cópias independentes e a [ADR-0022](0022-colaboracao.md) protege alterações concorrentes. Leitores também querem acompanhar publicações recebidas sem importar cada revisão. Proprietários querem publicar alterações futuras de uma aba específica mediante autorização.

## Decisão

Manter a cópia manual e acrescentar uma visualização vinculada para convites diretos aceitos. Consultar a lista autorizada ao abrir, ao recuperar a conexão ou a visibilidade e a cada 30 segundos com o painel visível. Ocultar conteúdo sem confirmação de acesso. Descartar vínculos ausentes apenas após resposta válida. Usar as permissões de colaboração existentes.

Armazenar fixações e dados de leitura no repositório local de metadados do IndexedDB por identidade social. A chave da obra deriva da publicação e do endereço com SHA-256. Esse resumo identifica a obra e não garante anonimato. Não guardar uma réplica das publicações nem incluir vínculos ou dados de leitura no JSON ou Drive. Conservar o progresso ao desafixar. Uma cópia manual guarda apenas os campos publicados.

O proprietário pode autorizar uma aba inteira após revisar destino, audiência e conteúdo. Reaplicar a validação da prévia em cada envio. Preservar o nome da publicação, enviar somente título e endereço sanitizado de cada obra e usar as operações e revisões do Social existentes. Serializar gravações entre janelas com Web Locks. Vincular a autorização à sessão restaurável. Uma importação JSON ou alteração recebida pelo Drive troca um identificador na mesma transação da biblioteca. A publicação automática exige que esse identificador, a sessão, a revisão e a visibilidade ainda coincidam com a autorização. Conflitos exigem revisão do proprietário.

## Alternativas e consequências

Transformar cópias antigas em vínculos poderia apagar dados de leitores. Replicar a coleção no backup pessoal dificultaria a revogação. Um ID permanente por obra dependeria de mudança no servidor e nos clientes antigos. Com a chave atual, endereços repetidos na mesma publicação compartilham progresso e uma troca de endereço inicia outra leitura. O leitor precisa de conexão. A publicação automática depende de um painel visível. Se a aba ficar vazia ou inválida, o servidor mantém a última versão. Não há migração SQL nem permissão nova de navegador.
