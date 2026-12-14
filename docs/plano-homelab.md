# Tomo no homelab

A [estante web local](adr/0002-estante-web-local.md) e o deploy interno no K3s estão implementados. A página está disponível em [tomo.cloudlane.com.br](https://tomo.cloudlane.com.br/). A sincronização opcional pelo Drive está em produção. A fase 5.4 integra o [login opcional](adr/0008-login-social.md) ao piloto privado do K3s. A [fase 5.6](adr/0010-colecoes-e-leitores.md) permite várias coleções, leitores, atualizações e cópias locais.

## Escolhas independentes

| Escolha | Onde ficam os dados | O que precisa de conta |
| --- | --- | --- |
| Estante local e JSON | IndexedDB e arquivo escolhido pelo usuário | Nada |
| Sincronização privada | Cópia da estante no Google Drive do usuário | Autorização do Drive |
| Compartilhamento | Cópia dos campos publicados no Supabase do Tomo | Perfil social |

Permitir usar só o Drive, só o social, ambos ou nenhum. A tela inicial continua abrindo a estante local. Oferecer as duas conexões nas configurações, com ações separadas de ativação, desconexão e exclusão remota. Nunca incluir credenciais ou permissões sociais no JSON. Importar um arquivo não publica dados.

## Ordem de entrega

1. **Base local.** Banco e JSON compatíveis entre extensão e web, com armazenamento independente por origem.
2. **Publicar a web.** Nginx sem privilégios serve apenas `dist-web/` no namespace `tomo` do K3s. O deploy usa GHCR e Keel, com verificações interna e pública do endpoint de saúde pelo Uptime Kuma. O acesso HTTPS pelo Cloudflare Tunnel foi validado em navegador com largura móvel.
3. **Instalar como PWA.** Manifesto, ícones, instalação e cache versionado da interface implementados. O teste no Chromium inclui abertura, edição e exportação sem rede. Validar também em aparelhos físicos Android e iOS.
4. **Conectar o Drive por escolha do usuário.** Disponível na PWA e na extensão 1.5.0. O Chrome com ID registrado sincroniza em segundo plano. A web precisa estar aberta e autorizada. O pareamento antigo segue como alternativa. A verificação de marca do Google é independente do funcionamento da sincronização.
5. **Piloto social privado.** A prévia local e as permissões do banco foram testadas. Consulte a [ADR-0007](adr/0007-supabase-privado.md) e o [guia de implantação e recuperação](../k8s/social/README.md). A fase 5.4 habilita a identidade social por convite. Começar com dois usuários convidados e uma coleção somente leitura. A autorização do Google para o social é separada da autorização do Drive. Não encaminhar tokens do Drive ao homelab. Manter chaves administrativas fora dos clientes.
6. **Amizades e perfis.** Pedidos, aceite, remoção e bloqueio estão disponíveis na área Social. Como proposta, liberar comentários apenas depois de implementar denúncia, moderação, limites de uso e exclusão de conta.

Veja o [guia de sincronização e cópias manuais](google-drive.md).

## Histórico do compartilhamento

Na extensão e na PWA locais, abra uma aba com links e escolha **Preparar compartilhamento**. O rascunho fica em memória. A seleção começa vazia, permite marcar a aba inteira e permite revisar uma cópia antes de copiar o texto. Ao fechar, o rascunho é descartado. Copiar não envia dados ao homelab nem concede permissões. Texto copiado não pode ser revogado.

A [migração 004](../social/004_many_shelves.sql) separa os convites das coleções. Os [testes de permissões](../social/verify-permissions.mjs) simulam as identidades em PostgreSQL local. A [ADR-0006](adr/0006-piloto-social.md) descreve os limites e os próximos testes.

A [fase 6](adr/0011-perfis-e-amizades.md) adiciona perfis privados, pedidos de amizade, bloqueio e convites por @usuário na extensão e na PWA.

A [fase 6.1](adr/0012-cadastro-social.md) libera o cadastro Google sem convite, com cotas por conta, suspensão e pausa administrativa de novos cadastros.

A [fase 6.2](adr/0013-administracao.md) inclui o painel na PWA e na extensão 1.9.0 com uma conta administradora e denúncias por motivo.

As [fases 6.3 e 6.4](adr/0014-conversas.md) acrescentam conversas privadas por publicação e obra, moderação e notificações na extensão e na PWA 2.0.0.

As [fases 6.5 e 7](adr/0015-perfis-e-visibilidade.md) trazem navegação social sem recarregar listas a cada clique, perfis consultáveis por @usuário, convites entre duas pessoas e controle de audiência por publicação.

A [fase 8](adr/0016-descoberta.md) permite pesquisar perfis e explorar estantes públicas com login.

A [fase 9](adr/0017-feed.md) mostra atividades de amigos e recomendações de publicações públicas.

**Fase 10 · 2.4.0**. Interações com estantes públicas. Consulte as [notas](release-2.4.0.md).

**Fase 11 · 2.5.0**. Leitura e organização pessoal. Consulte as [notas](release-2.5.0.md).

**Fase 12 · 2.6.0**. Personalização do perfil. Consulte as [notas](release-2.6.0.md).

**Fase 13 · 2.7.0**. Avisos em segundo plano. Consulte as [notas](release-2.7.0.md).

**Fase 14 · 2.8.0**. Estantes colaborativas. Consulte as [notas](release-2.8.0.md).

**Fase 16 · 2.9.0**. Cópias seletivas em abas novas ou existentes, antecipadas por escolha do usuário. A comparação é local e não exige migração do servidor. Consulte as [notas](release-2.9.0.md).

As demais propostas estão em [planejamento](proximas-fases.md).

## Compartilhamento privado

O dono escolhe uma coleção, marca itens, revisa os títulos e endereços e escolhe os destinatários. Sinalizar parâmetros de URL que possam conter dados pessoais. Permitir editar a URL publicada sem mudar a privada. Não enviar notas, progresso, capturas, ícones, outras abas ou o JSON completo. Mostrar uma prévia exata antes de publicar.

Criar uma cópia com identificadores sociais próprios. Novas leituras e edições locais permanecem privadas até o dono atualizar a publicação. O destinatário pode guardar os endereços por conta própria. Revogar acesso interrompe consultas futuras, sem apagar cópias que o destinatário já guardou. Se o servidor estiver indisponível, indicar que a revogação ainda não foi confirmada.

## Modelo proposto e validação

| Tabela | Regra de acesso a validar no banco com RLS |
| --- | --- |
| `profiles` | O titular edita seu perfil. Expor apenas os campos escolhidos, sem e-mail. |
| `friendships`, `blocks` | Só o destinatário aceita o pedido. Bloqueio prevalece sobre amizade e convite privado. |
| `shared_shelves`, `shared_items` | Apenas o dono publica ou altera. Leitura dos itens herda a autorização da coleção. |
| `shelf_grants` | O dono concede e revoga leitura para pessoas específicas. Amizade não libera toda a estante. |
| `comments` | Leitura e criação dependem de acesso à coleção e da configuração de comentários. |

O [teste da API inicial](../scripts/test-social-cluster.mjs) se aplica antes da migração 003. Os testes de banco também cobrem as novas funções de acesso por sessão. Revisar periodicamente a recuperação, o consumo do cluster e os limites por conta.

O cadastro social dispensa convite e funciona independentemente do Drive. Uma queda do homelab interrompe o social e o primeiro acesso à página. A extensão deve continuar utilizável localmente.
