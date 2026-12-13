# Tomo no homelab

A [estante web local](adr/0002-estante-web-local.md) e o deploy interno no K3s estão implementados. A página está disponível em [tomo.cloudlane.com.br](https://tomo.cloudlane.com.br/). As integrações abaixo são propostas.

## Escolhas independentes

| Escolha | Onde ficam os dados | O que precisa de conta |
| --- | --- | --- |
| Estante local e JSON | IndexedDB e arquivo escolhido pelo usuário | Nada |
| Sincronização privada | Cópia da estante no Google Drive do usuário | Autorização do Drive |
| Compartilhamento | Cópia dos campos publicados no Supabase do Tomo | Perfil social |

Permitir usar só o Drive, só o social, ambos ou nenhum. A tela inicial continua abrindo a estante local. Oferecer as duas conexões nas configurações, com ações separadas de ativação, desconexão e exclusão remota. Nunca incluir credenciais ou permissões sociais no JSON. Importar um arquivo não publica dados.

## Ordem de entrega

1. **Publicar a web.** Nginx sem privilégios serve apenas `dist-web/` no namespace `tomo` do K3s. O deploy usa GHCR e Keel, com verificações interna e pública do endpoint de saúde pelo Uptime Kuma. O acesso HTTPS pelo Cloudflare Tunnel foi validado em navegador com largura móvel.
2. **Instalar como PWA.** Manifesto, ícones, instalação e cache versionado da interface implementados. O teste no Chromium inclui abertura, edição e exportação sem rede. Validar também em aparelhos físicos Android e iOS.
3. **Conectar o Drive por escolha do usuário.** Prototipar clientes OAuth da web e extensão no mesmo projeto Google, com acesso restrito a `drive.appdata`. Provar leitura cruzada entre ambos antes de migrar dados. Exibir conta e resumo da primeira mesclagem. Separar capas por conteúdo e registrar revisões, operações pendentes e exclusões por ID. Detectar edições divergentes, inclusive regressões intencionais de capítulo. Testar dois aparelhos offline, exclusão concorrente, autorização expirada e troca de conta sem misturar estantes. Manter a fila local até confirmação, sem prometer execução com a página fechada.
4. **Piloto social privado.** Criar uma instalação independente de Auth, PostgREST e PostgreSQL no homelab, reaproveitando os modelos de deploy existentes com banco, segredos e backups separados. Começar com dois usuários convidados e uma coleção somente leitura. Login Google para identidade social com consentimento separado do Drive. Não encaminhar tokens do Drive ao homelab. Manter chaves administrativas fora dos clientes.
5. **Amizades e perfis.** Adicionar pedidos, aceite, remoção e bloqueio. Perfil privado por padrão. Nome de exibição e identificador público opcionais. Autorizar publicação pública separadamente para cada coleção. Liberar comentários apenas depois de implementar denúncia, moderação, limites de uso e exclusão de conta.

O primeiro passo da integração com o Drive é um [piloto manual na web](google-drive.md). A validação com conta real, a integração da extensão e a sincronização automática ainda estão pendentes.

## Primeiro compartilhamento

O dono escolhe uma coleção, marca itens, revisa os títulos e endereços e escolhe um destinatário. Sinalizar parâmetros de URL que possam conter dados pessoais. Permitir editar a URL publicada sem mudar a privada. Não enviar notas, progresso, capturas, ícones, outras abas ou o JSON completo. Mostrar uma prévia exata antes de publicar.

Criar uma cópia com identificadores sociais próprios. Novas leituras e edições locais permanecem privadas até o dono atualizar a publicação. O destinatário pode salvar uma cópia local. Revogar acesso interrompe consultas futuras, sem apagar cópias que o destinatário já guardou. Se o servidor estiver indisponível, indicar que a revogação ainda não foi confirmada.

## Modelo proposto e validação

| Tabela | Regra de acesso a validar no banco com RLS |
| --- | --- |
| `profiles` | O titular edita seu perfil. Expor apenas os campos escolhidos, sem e-mail. |
| `friendships`, `blocks` | Só o destinatário aceita o pedido. Bloqueio prevalece sobre amizade e convite privado. |
| `shared_shelves`, `shared_items` | Apenas o dono publica ou altera. Leitura dos itens herda a autorização da coleção. |
| `shelf_grants` | O dono concede e revoga leitura para pessoas específicas. Amizade não libera toda a estante. |
| `comments` | Leitura e criação dependem de acesso à coleção e da configuração de comentários. |

Antes do piloto, testar diretamente na API com dono, convidado, terceiro e visitante anônimo. Verificar tentativas de trocar IDs, editar como convidado, consultar após revogação e acessar itens sem permissão sobre a coleção. Testar também restauração dos backups e definir retenção, remoção de publicações e tratamento de logs. Avaliar consumo do cluster e custo de operação antes de abrir cadastro público.

O primeiro piloto pode começar depois da publicação web, independentemente do Drive. Uma queda do homelab interrompe o social e o primeiro acesso à página. A extensão deve continuar utilizável localmente.
