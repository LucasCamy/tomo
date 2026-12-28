# ADR-0026 · Atualização explícita do Tomo Web

## Contexto

A [ADR-0003](0003-pwa-e-drive-opcional.md) mantém a interface disponível offline. Uma janela aberta podia impedir a ativação de uma versão baixada, inclusive após recarregar a página. Forçar a recarga de todas as janelas descartaria edições em andamento.

## Decisão

O worker continua validando o HTML e a integridade dos recursos durante a instalação. A página compara a marca de build do documento com a informada pelo worker em espera ou já ativo na mesma instalação. O número da versão serve para exibição. Verificações periódicas usam o registro do próprio site, sem consultar o GitHub.

**Atualizar agora** solicita a ativação do build exibido. A aba que recebeu o clique aguarda a ativação antes de recarregar. As demais conservam seus formulários e oferecem a ação localmente. Na ausência de confirmação, a página permanece aberta. O adiamento dura enquanto o documento estiver aberto e o build oferecido for o mesmo.

Módulos com nome versionado de abas antigas podem ser carregados dos caches anteriores do Tomo. O worker limpa esses caches quando encontra a estante sem outras janelas durante a ativação ou uma nova navegação. A limpeza fica limitada aos caches da interface anteriores ao atual. O IndexedDB, as sessões, o Drive e os recursos da extensão permanecem independentes.

## Alternativas e consequências

Exigir que todas as abas fossem fechadas dificultava descobrir atualizações. Ativar e recarregar automaticamente poderia interromper o usuário. Manter temporariamente os recursos das abas anteriores consome espaço adicional. A primeira migração de um cliente anterior à 2.12.1 pode exigir fechar e reabrir o app.
