# 0013. Administração na PWA

## Contexto

O cadastro aberto exige moderação e acompanhamento de uso sem dar acesso à estante privada dos participantes. A extensão 1.8.1 publicada deve continuar funcionando.

## Decisão

Uma tabela privada com uma única linha associa o UUID de uma conta verificada ao papel administrativo. Somente o operador do banco pode vinculá-la. Cada chamada administrativa confere a sessão e a associação. A restrição de origem à web complementa a autorização no banco. O painel recebe contagens, perfis e atividade de login. Os links e e-mails não fazem parte do retorno.

Denúncias têm motivo estruturado, uma pendência por par e limite de cinco registros por autor em 24 horas. A resolução é separada da suspensão. O painel pede confirmação, impede autossuspensão e grava até 500 ações. A lista apresenta as 20 mais recentes. A fila mostra até 50 pendências, começando pelas mais antigas.

## Alternativas e consequências

Verificar um e-mail na interface permitiria contornar a autorização. O UUID impede herdar privilégios ao recriar o cadastro ou reutilizar um nome. Se o titular excluir a conta, o operador precisa autorizar uma nova identidade. A administração depende de uma sessão online. O backup inclui o vínculo e o histórico e requer conferência antes da restauração.
