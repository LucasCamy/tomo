# 0015 Perfis e visibilidade das publicações

## Contexto

Consultar o perfil de um colega deve mostrar as publicações disponíveis e os convites entre as duas contas. As versões anteriores do Tomo só conhecem convites diretos. A biblioteca local e o Drive permanecem independentes.

## Decisão

A consulta pelo @usuário exato exige sessão social. O servidor filtra as publicações, bloqueios e suspensões. Na leitura de um convite pendente, a lista de links permanece oculta. A biografia e a foto são opcionais. O navegador recorta e converte a foto para JPEG de 96 por 96 pixels com até 16 KiB antes do envio. As listas de amigos usam iniciais ou ícones para limitar o tráfego.

A visibilidade pertence à cópia publicada. Pessoas específicas continua sendo o padrão das publicações anteriores. Privada restringe a cópia ao dono. Amigos consulta a amizade aceita no momento da leitura. Pública exige login no Tomo. Só o autor decide sobre destaques e mudanças de visibilidade, com controle de versão. Mudanças no conteúdo de cópias sem convites exigem que o cliente informe a visibilidade esperada.

Ao sair de Pessoas específicas, a publicação perde os convites e as conversas ficam inacessíveis. Para novos convites, crie outra cópia. Não há publicação automática de links ou comentários antigos.

## Alternativas e consequências

Uma página anônima permitiria acesso sem considerar bloqueios. A consulta autenticada mantém o controle no servidor. Pessoas que já leram uma publicação podem ter salvo cópias. A navegação reutiliza as listas da sessão com atualização silenciosa periódica. Cada ação administrativa continua passando pela autorização no banco.
