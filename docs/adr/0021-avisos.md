# 0021 Entrega opcional de avisos em segundo plano

## Contexto
A consulta periódica do Social depende de uma aba aberta. Guardar a sessão Google no processo em segundo plano ampliaria o acesso aos dados da conta.

## Decisão
Usar Web Push com VAPID e uma inscrição por dispositivo. Limitar a cinco inscrições por conta e entregar apenas uma mensagem genérica. Revalidar notificações visíveis, não lidas e posteriores à ativação. Agrupar por dispositivo conforme os tipos e o intervalo escolhidos. O histórico do sino permanece no banco e continua disponível sem Web Push.

O processo de entrega tem acesso a duas funções privadas de reserva e confirmação, sem leitura direta de tabelas. Aceitar somente destinos conhecidos de navegadores. Descartar inscrições expiradas e limitar tentativas. O clique abre o Social. As permissões para ler os detalhes continuam vinculadas ao login.

## Alternativas e consequências
A consulta com a aba aberta continua adequada ao contador. A entrega opcional depende do serviço do navegador. O endereço de entrega e as chaves de inscrição ficam fora dos backups. Após uma recuperação, os leitores podem precisar reativar os avisos. O segredo de assinatura fica no Kubernetes.
