# ADR-0002 · Estante local em dois ambientes

Decisão adotada na fase 1.

## Contexto

A página inicial já usa a entrada React do painel da extensão. O build de distribuição só empacotava o Manifest V3 e a interface pressupunha acesso às abas do Chrome. A [ADR-0001](0001-sincronizacao-local-e-verificacao-de-atualizacao.md) mantém os dados locais.

## Decisão

Usar a mesma estante, componentes, IndexedDB e JSON v1 nos dois ambientes. Manter o build da extensão em `dist/` e gerar a página em `dist-web/` sem copiar o diretório público da extensão. Detectar a disponibilidade das APIs de extensão em tempo de execução. Na web, exibir somente imagens incorporadas ao abrir a estante e preservar referências externas no backup.

## Alternativas

Duplicar o painel exigiria manter duas implementações de importação e progresso. Servir a pasta da extensão publicaria artefatos sem função na web. Integrar contas agora acrescentaria uma dependência externa antes de validar a experiência local.

## Consequências

As origens isolam os bancos. A transferência é manual por JSON. O usuário atual não precisa migrar, entrar ou conceder permissões. O [plano futuro](../plano-homelab.md) não autoriza tráfego de dados. Integrações externas exigirão revisão explícita da política local e uma nova decisão antes da implementação.
