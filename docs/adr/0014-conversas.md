# 0014 Conversas e notificações de publicações privadas

## Contexto

O mesmo endereço pode aparecer em cópias diferentes e mudar de posição em uma atualização. O acesso à publicação pode ser revogado a qualquer momento.

## Decisão

As funções do PostgreSQL conferem sessão, acesso e revisão. A conversa geral pertence à publicação. A de uma obra acompanha a URL publicada única na reordenação. Duplicatas exigem posição e multiplicidade compatíveis. Uma obra removida perde a conversa. Desativar comentários oculta as conversas até a reativação. A moderação do comentário denunciado permite consultar seu texto.

Cada conta mantém até 100 notificações recentes com referências revalidadas na consulta. A interface consulta durante a sessão, a cada 30 segundos com a PWA visível ou a extensão aberta. O worker da extensão recebe apenas contagem e sinal de alerta. A autorização para avisos é opcional.

## Alternativas e consequências

Identificar obras só pela posição poderia associar spoilers à obra errada. Push exigiria manter mais identificadores e infraestrutura. A consulta periódica implica atraso e depende de uma aba aberta. Não são persistidos tokens sociais no worker nem cópias de comentários no cache offline.
