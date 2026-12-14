## O que mudou na 2.0.0

- **Social → Estantes → Comentários** abre uma conversa para toda a estante ou para uma obra. Você pode responder, reagir, editar e excluir seus comentários, esconder spoilers e denunciar abusos. O dono pode desativar as conversas da publicação.
- **Social → Notificações** reúne pedidos de amizade, convites, atualizações de estantes, comentários, respostas e reações. Abra um aviso para ir ao destino ou marque as notificações como lidas.
- **Na extensão**, ative os avisos do Chrome se quiser recebê-los enquanto a aba do Tomo estiver aberta e a sessão social ativa. A permissão é opcional e a preferência vale só para a sessão. Em páginas salvas, o indicador de capítulo tem prioridade sobre o contador social.

O login continua opcional. A estante local, o backup JSON e o Google Drive continuam independentes do Social.

O login direto funciona com o ID fixo e o ID legado autorizado. Se a sua instalação tiver outro ID, use o [Tomo Web](https://tomo.cloudlane.com.br/) ou siga a migração opcional no fim desta página. O celular usa a versão web, sem ZIP.

## Qual arquivo baixar?

**Já usa o Tomo?** Primeiro, abra a estante com `Alt+Shift+O`, anote quantos links e abas você tem e clique em **Exportar**. Confira se o arquivo JSON foi salvo **fora da pasta do Tomo**. Mantenha a extensão instalada.

No mesmo perfil do Chrome, digite `chrome://extensions/` na barra de endereço, ative **Modo do desenvolvedor** e confira o **ID** no cartão do Tomo.

| Sua situação | Baixe apenas este ZIP |
| --- | --- |
| Vou instalar pela primeira vez | [**Instalar com ID fixo**](https://github.com/LucasCamy/tomo/releases/download/v2.0.0/tomo-chrome-instalar-v2.0.0.zip) |
| Já uso o ID `dimiioaaioepjhilifencdkphicimkah` | [**Atualizar meu ID fixo** · pacote instalar](https://github.com/LucasCamy/tomo/releases/download/v2.0.0/tomo-chrome-instalar-v2.0.0.zip) |
| Já uso o Tomo carregado por pasta com outro ID | [**Manter meu ID atual** · pacote atualizar](https://github.com/LucasCamy/tomo/releases/download/v2.0.0/tomo-chrome-atualizar-v2.0.0.zip) |

Ignore os arquivos **Source code**. Se não conseguiu identificar a instalação, guarde o backup e confira o ID antes de substituir arquivos.

## Já uso o Tomo e quero manter meus links

1. Em `chrome://extensions/`, abra **Detalhes** do Tomo e localize a pasta de origem. Faça uma cópia dessa pasta para poder voltar à versão anterior.
2. Extraia o ZIP escolhido acima em uma pasta temporária. Abra a pasta extraída e copie **todo o conteúdo**, incluindo `manifest.json`, para a **pasta original**. Aceite substituir os arquivos. O novo `manifest.json` deve ficar no mesmo lugar do anterior, sem uma subpasta extra.
3. Volte a `chrome://extensions/` e clique em **Recarregar** (seta circular) no cartão existente. **Não clique em Remover nem em Carregar sem compactação** durante a atualização.
4. Confira a versão **2.0.0** e o mesmo ID de antes. Abra a estante e compare os totais, capas e capítulos. Se estiver tudo certo, guarde o JSON. Não é preciso importá-lo.

> **A estante apareceu vazia?** Antes de sincronizar ou importar, confira o perfil do Chrome, o ID e o caminho da pasta. Se o ID mudou, restaure os arquivos anteriores no caminho original e recarregue. Se precisar recuperar dados pelo JSON em uma estante com links, exporte o estado atual e use **Importar → Mesclar**. Evite **Substituir** se houver dados que deseja manter.

## Vou instalar pela primeira vez

1. Baixe **Instalar com ID fixo** e use **Extrair tudo**. Escolha uma pasta permanente, como `Documentos/Tomo`. Mantenha essa pasta no lugar depois da instalação.
2. Em `chrome://extensions/`, ative **Modo do desenvolvedor** e clique em **Carregar sem compactação**.
3. Selecione a pasta que contém `manifest.json` diretamente dentro dela. No menu de extensões do Chrome, fixe o Tomo.
4. Use `Alt+Shift+S` para salvar um site e `Alt+Shift+O` para abrir a estante. O uso local e o backup JSON funcionam sem conta.

## Quero migrar para o ID fixo

Essa troca é opcional. O Chrome separa os dados de cada ID. Para manter a instalação anterior disponível, faça o backup JSON, desative o cartão antigo sem removê-lo e siga a primeira instalação em **outra pasta**.

- **Se já sincronizava**, confira a última sincronização antes de desativar a extensão antiga. Na nova, conecte a mesma conta do Drive e compare a biblioteca antes de importar qualquer arquivo.
- **Se usava apenas a estante local**, confira o ID fixo e importe o JSON. Use **Substituir** somente na nova estante vazia para preservar inclusive cartões diferentes com a mesma URL.

Confira abas, links, capítulos e capas. Se faltar algo, interrompa a sincronização, desative a nova instalação e reative a anterior.

## Privacidade e limites

- Cada conta pode ter 200 amigos e publicar até 20 estantes de 2 MiB com 50 leitores cada. Os limites diários são 30 pedidos de amizade e 100 convites de leitura, com virada à meia-noite UTC.
- A exclusão da conta social exige confirmação. Ela preserva sua biblioteca local, os backups JSON e o Google Drive. Cópias guardadas por outros leitores também permanecem.
- Sua estante local continua funcionando sem login e sem essas cotas.

[Política de privacidade](https://tomo.cloudlane.com.br/privacidade.html)
