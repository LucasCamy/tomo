# 0022 Edição colaborativa por convite

## Contexto
Até a 2.7.0 o proprietário atualizava a publicação por substituição. Atribuir permissão de escrita por amizade ampliaria o acesso além do necessário.

## Decisão
O convite aceito mantém leitura por padrão. O dono pode promover e rebaixar individualmente cada leitor. Conferir sessão, suspensão, bloqueios, convite, papel e revisão no PostgreSQL antes de editar a lista. A revisão vale para a publicação inteira. Não sobrescrever uma versão mais nova. O limite diário é de 100 alterações e promoções por pessoa, permitindo retirar permissões mesmo após o limite.

Guardar os últimos 50 eventos por publicação. Atribuir cada inclusão ao perfil responsável e manter a autoria nas edições. Ocultar identificadores quando a relação de acesso impede exibição. Restringir títulos antigos, dados de recuperação e restauração ao proprietário. A substituição integral registra até 49 endereços removidos e um evento da substituição. A recuperação acrescenta a obra ao final e não recria comentários. Ao sair de Pessoas específicas, apagar histórico e atribuições.

## Alternativas e consequências
A revisão da coleção pode exigir nova tentativa até quando as edições foram em obras diferentes. Evita aplicar uma remoção ao índice errado. Atribuições por endereço preservam o formato usado pelos clientes antigos. A autoria de endereços duplicados em substituições integrais pode ser ambígua. Os backups incluem as novas tabelas e a sequência do histórico.
