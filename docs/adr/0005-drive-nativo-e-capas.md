# ADR-0005 · Login nativo opcional e capas portáteis

## Contexto

A ADR-0004 usa uma página aberta para intermediar trocas com a extensão. O OAuth nativo exige um ID registrado. Acrescentar uma chave ao manifesto de uma instalação por pasta pode separar a extensão do IndexedDB existente. Endereços de imagens externas não funcionam offline.

## Decisão

Distribuir um ZIP de atualização sem chave e outro para instalação com chave pública fixa. Ambos usam a mesma base. O ID original registrado usa um cliente próprio. Demais IDs por pasta mantêm uso local e pareamento até uma migração explícita. A atualização nunca injeta uma chave na versão por pasta.

Usar chrome.identity com drive.appdata e confirmação da conta antes de ativar. O worker executa o protocolo da ADR-0004 por chrome.alarms, em série, sem abrir telas de login durante a consulta. O Chrome administra tokens. O worker guarda versões e resumo SHA-256 da última réplica confirmada para evitar transferências repetidas. A conta é validada antes de acessar as réplicas. A ativação direta invalida o pareamento local antigo.

Converter imagens HTTPS em WebP por ação explícita. Pedir permissão para as origens das capas, liberar as permissões novas ao concluir e preservar URLs que falharem. A gravação relê a estante na transação e só altera cartões que ainda usam aquela imagem.

## Alternativas e consequências

Uma chave única aplicada a todos impediria o acesso às estantes por pasta. Manter exclusivamente a ponte exigiria uma página sempre aberta. Baixar imagens através do homelab revelaria os endereços ao servidor. A conversão local aumenta o JSON e as réplicas. O Chrome pode atrasar alarmes, solicitar nova autenticação ou interromper downloads quando a janela fecha. A PWA continua com autorização própria.
