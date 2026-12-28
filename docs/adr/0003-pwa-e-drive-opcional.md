# ADR-0003 · PWA local e piloto manual do Drive

## Contexto

A [estante web](0002-estante-web-local.md) precisa abrir sem internet. O usuário solicitou iniciar a integração com o Drive mantendo a extensão, o uso sem login e o intercâmbio por JSON.

## Decisão

O build web gera um worker por versão a partir do HTML, código do worker e hashes dos arquivos locais. A instalação verifica a marca de versão do HTML e a integridade dos arquivos. A partir da 2.12.1, a [ADR-0026](0026-atualizacao-web.md) permite também ativar uma atualização pelo aviso da PWA. Só recursos locais enumerados entram no Cache Storage. A estante continua no IndexedDB.

O piloto manual só é compilado com ID OAuth público configurado. Ele acrescenta uma exceção explícita à política local exclusivamente para o usuário que aciona a conexão e autoriza o Drive na web. A biblioteca de identidade é carregada sob demanda. O Tomo pede apenas o escopo de dados do app. A estante só é enviada após confirmação e a leitura não grava dados até confirmar a mesclagem. Não há trânsito da estante pelo homelab. A extensão conserva as restrições anteriores.

## Alternativas e consequências

Armazenar todas as respostas poderia reter dados externos. Ativar uma atualização com abas antigas abertas poderia misturar builds. Sobrescrever um único JSON no Drive poderia apagar edições concorrentes. As cópias independentes preservam as anteriores, mas ocupam espaço. Até haver política de retenção, registro de exclusões e tratamento de conflitos, o piloto permanece manual e desativado por padrão.
