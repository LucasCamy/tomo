# Tomo depois da 2.8.0

A [fase 16](release-2.9.0.md) foi antecipada para a 2.9.0. As propostas restantes continuam em discussão, sem datas ou compromisso de lançamento.

| Fase | O que a pessoa poderá fazer | Como validar |
| --- | --- | --- |
| 15 · Sugestões de links | Sugerir uma obra sem receber acesso de edição. O dono escolhe se ela entra na estante. | Usar duas contas para aprovar, recusar e retirar sugestões. Conferir autoria e revogação. |
| 17 · Metas pessoais | Definir uma meta semanal de dias de leitura e acompanhar o andamento no calendário existente. | Testar sem login, offline, na virada da semana e com vários avanços no mesmo dia. |
| 18 · Desafios entre amigos | Aceitar um desafio por convite e escolher se deseja mostrar apenas o total de dias de leitura. | Conferir que recusar, sair ou bloquear encerra o acesso e que títulos e URLs ficam privados. |

## Proposta para a fase 15

Em **Social → Estantes → Colaboração**, um leitor com convite aceito poderia sugerir um título e um endereço. Antes de enviar, veria exatamente o que o proprietário receberia. A sugestão ficaria visível apenas para os dois até a aprovação.

- **Leitor** poderia acompanhar o resultado e retirar uma sugestão pendente.
- **Proprietário** poderia aprovar ou recusar. A aprovação adicionaria a obra uma única vez, com autoria e histórico. A recusa manteria a publicação intacta.
- **Avisos** apareceriam no Social. Quem já optou pelo push receberia um aviso genérico conforme suas preferências.
- **Proteções** incluiriam validar endereços HTTP e HTTPS, limitar envios, verificar duplicatas e conferir novamente o acesso ao decidir. Se a estante mudar, o dono revisaria a versão atual antes de aprovar. Revogar o convite ou mudar a visibilidade encerraria as sugestões pendentes.

Sugiro começar apenas com inclusões em estantes para pessoas específicas. Editar ou remover links continuaria reservado a donos e editores. A primeira decisão de produto é se o dono precisa ativar sugestões por estante. Recomendo começar com a opção desligada nas estantes existentes.

## Critérios para cada lançamento

1. Validar os mesmos fluxos na extensão e na PWA, incluindo celular, teclado e temas claro e escuro.
2. Testar a atualização a partir da versão anterior com cópia de segurança, mesmo ID e conferência de links e capas. Manter o uso local, o JSON e a sincronização opcional com o Drive independentes do Social.
3. Para alterações no homelab, conferir permissões com duas contas, compatibilidade com clientes anteriores, backup e recuperação. Usar dados fictícios e limpar os testes.
4. Rever o resultado de cada fase antes de definir a próxima.
