# ADR-0027 · Distribuição pela Chrome Web Store

## Contexto

Os dois pacotes por pasta precisam preservar o ID e os dados locais das instalações existentes. A loja atribuiu o ID `ifigphemkonogbpfppiccjcdlfdpbnnn` ao rascunho do Tomo.

## Decisão

Gerar um terceiro pacote com `npm run pack:store`, sem chave ou servidor de atualização próprio. Enviar novas versões ao mesmo item, com visibilidade não listada. Quem tiver o link poderá instalar após a publicação. O Chrome gerencia as atualizações. A estante aberta escuta `onUpdateAvailable` e permite aplicar uma versão já baixada. A verificação manual no GitHub continua nos ZIPs.

Os cinco clientes OAuth do projeto têm funções distintas.

| Cliente | Uso |
| --- | --- |
| Tomo Web | Drive na PWA e renovação no serviço drive-auth |
| Tomo Social - Supabase | Entrada no Social via GoTrue, tanto na PWA quanto na extensão |
| Tomo Chrome - instalacao existente | Drive no ID legado registrado, pacote atualizar |
| Tomo Chrome - ID fixo | Drive no pacote instalar |
| Tomo Chrome - Chrome Web Store | Drive no pacote da loja, configurado em `src/lib/store.json` |

O proxy mantém origens e retornos explícitos para a PWA e as três extensões. GoTrue permite os três retornos de extensão. O login do Social permanece independente da autorização do Drive.

## Alternativas e consequências

Substituir um cliente antigo interromperia o login de instalações existentes. Um atualizador externo exigiria instalar e manter outro programa. Mantemos os ZIPs disponíveis. A mudança para a loja é voluntária e exige conferir o backup e a restauração uma vez, pois o IndexedDB pertence ao ID da instalação. A ausência de atividade recente por si só não justifica excluir um cliente.
