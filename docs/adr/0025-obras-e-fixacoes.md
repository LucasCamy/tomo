# ADR-0025 · Identidade da obra e fixações por conta

## Contexto

Na [ADR-0024](0024-estantes-vinculadas.md), cada navegador mantinha suas fixações e reconhecia links por endereço. Avançar um capítulo podia ocultar o atalho da cópia pessoal. A Web também desconhecia as fixações feitas na extensão.

## Decisão

O cliente reconhece séries pelo site e pelo caminho da obra quando há padrões conhecidos. Para links comuns, compara o endereço normalizado. Novas cópias pessoais guardam o endereço de origem em `originalUrl`. O índice local, a prévia e a transação de gravação comparam tanto o endereço atual como o de origem. Este campo opcional acompanha o cartão no JSON e na réplica pessoal do Drive. A publicação continua limitada aos títulos e endereços atuais revisados.

A migração 017 acrescenta a escolha de fixação, a revisão vista e resumos das obras vistas ao convite aceito. A função `shelf_pins` consulta o ator autenticado e o acesso vigente. Ela deriva os resumos dos links já publicados e devolve os índices das novidades. A marcação de leitura exige a revisão atual. Desafixar apaga a revisão e os resumos, mantendo o convite. Revogar o convite elimina as preferências associadas.

Uma fixação local antiga só é importada quando ainda não há escolha na conta. A revisão atual inicia a contagem. A autorização de publicação automática e o arquivo de leitura da 2.10 permanecem locais.

## Alternativas e consequências

Usar o título uniria obras homônimas. Copiar publicações para o Drive dificultaria revogações e exigiria outra conta para acompanhar uma estante. Manter as fixações no Social exige conexão e a mesma conta na extensão e na Web. A consulta se repete a cada 30 segundos com o painel visível e ao recuperar a conexão ou a visibilidade.

O reconhecimento depende do formato do endereço. Cópias antigas sem origem dependem do endereço atual. As regras de `workKey` e `work_key` devem evoluir juntas. Clientes anteriores podem rejeitar uma réplica pessoal com o campo novo e precisam ser atualizados.
