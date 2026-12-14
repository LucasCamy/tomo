## Tomo 2.1.0 · Perfis e novas opções de compartilhamento

**Já usa o Tomo? Mantenha a extensão instalada.** Antes de baixar o ZIP, abra a estante com `Alt+Shift+O`, anote os totais de links e abas e clique em **Exportar**. Confira se o arquivo JSON foi salvo fora da pasta da extensão. Essa é a cópia de segurança dos seus links.

**No celular**, abra o [Tomo Web](https://tomo.cloudlane.com.br/). Os ZIPs abaixo são para a extensão no computador.

## Qual arquivo baixar?

Se já usa o Tomo, abra `chrome://extensions/` no mesmo perfil do Chrome, ative **Modo do desenvolvedor** e anote o **ID** no cartão do Tomo. Se não conseguir identificar o ID, pare antes de substituir os arquivos.

| Sua situação | Baixe apenas este ZIP |
| --- | --- |
| Vou instalar pela primeira vez | [**Instalar com ID fixo**](https://github.com/LucasCamy/tomo/releases/download/v2.1.0/tomo-chrome-instalar-v2.1.0.zip) |
| Já uso o ID `dimiioaaioepjhilifencdkphicimkah` | [**Atualizar meu ID fixo** · pacote instalar](https://github.com/LucasCamy/tomo/releases/download/v2.1.0/tomo-chrome-instalar-v2.1.0.zip) |
| Já uso o Tomo carregado por pasta com outro ID | [**Manter meu ID atual** · pacote atualizar](https://github.com/LucasCamy/tomo/releases/download/v2.1.0/tomo-chrome-atualizar-v2.1.0.zip) |

**Atenção ao nome do ZIP.** Quem já usa o ID fixo continua usando o pacote **instalar**, inclusive para atualizar. Ignore os arquivos **Source code**.

## Já uso o Tomo e quero manter meus links

1. Com o JSON salvo, feche as abas do Tomo. Em `chrome://extensions/`, abra **Detalhes** do Tomo e localize a pasta de origem. Copie essa pasta para outro local se quiser guardar a versão anterior. A cópia da pasta guarda o programa. O JSON guarda a estante.
2. Extraia o ZIP escolhido acima em uma pasta temporária. Abra a pasta extraída e copie **todo o conteúdo**, incluindo `manifest.json`, para a **pasta original**. Aceite substituir os arquivos. O novo `manifest.json` deve ficar no mesmo lugar do anterior, sem uma subpasta extra.
3. Volte a `chrome://extensions/` e clique em **Recarregar** (seta circular) no cartão existente. **Não clique em Remover nem em Carregar sem compactação** durante a atualização.
4. Confira a versão **2.1.0** e o mesmo ID de antes. Abra a estante e compare os totais, capas e capítulos. Se estiver tudo certo, guarde o JSON. Não é preciso importá-lo.

> **A estante apareceu vazia?** Antes de sincronizar ou importar, confira o perfil do Chrome, o ID e o caminho da pasta. Se o ID mudou, restaure os arquivos anteriores no caminho original e recarregue. Se precisar recuperar dados pelo JSON em uma estante com links, exporte o estado atual e use **Importar → Mesclar com minha estante atual**. Evite **Substituir** se houver dados que deseja manter.

## Vou instalar pela primeira vez

1. Baixe **Instalar com ID fixo** e use **Extrair tudo**. Escolha uma pasta permanente, como `Documentos/Tomo`. Mantenha essa pasta no lugar depois da instalação.
2. Em `chrome://extensions/`, ative **Modo do desenvolvedor** e clique em **Carregar sem compactação**.
3. Selecione a pasta que contém `manifest.json` diretamente dentro dela. No menu de extensões do Chrome, fixe o Tomo.
4. Use `Alt+Shift+S` para salvar um site e `Alt+Shift+O` para abrir a estante. O uso local e o backup JSON funcionam sem conta.

## Quero migrar para o ID fixo

Você pode atualizar sem migrar. O login direto pelo Google funciona com o ID fixo e o ID legado autorizado. Se o seu ID for diferente, você pode continuar usando a extensão local e entrar pelo [Tomo Web](https://tomo.cloudlane.com.br/). O Chrome separa os dados de cada ID. Para manter a instalação anterior disponível, faça o backup JSON, desative o cartão antigo sem removê-lo e siga a primeira instalação em **outra pasta**.

- **Se já sincronizava**, confira a última sincronização antes de desativar a extensão antiga. Na nova, conecte a mesma conta do Drive e compare a biblioteca antes de importar qualquer arquivo.
- **Se usava apenas a estante local**, confira o ID fixo e importe o JSON. Use **Substituir** somente na nova estante vazia para preservar inclusive cartões diferentes com a mesma URL.

Confira abas, links, capítulos e capas. Se faltar algo, interrompa a sincronização, desative a nova instalação e reative a anterior.

## Novidades da versão

- **Meu perfil** permite escolher foto ou avatar, escrever uma biografia, destacar estantes e conferir o que um visitante vê.
- **Amigos** permite abrir um perfil pelo @usuário, consultar estantes enviadas e recebidas e compartilhar uma cópia diretamente com a pessoa.
- **Visibilidade** permite escolher entre Privada, Pessoas específicas, Amigos e Pública. Pública exige login no Tomo. Suas abas locais e publicações anteriores mantêm o acesso atual.
- **Navegação** mantém o botão Administração estável ao trocar de aba.

Ao sair de **Pessoas específicas**, os convites são revogados e as conversas privadas ficam inacessíveis. Para convidar pessoas novamente, publique outra cópia.

O uso local e o backup JSON continuam disponíveis sem login. A sincronização opcional com o Google Drive continua independente do Social.

[Política de privacidade](https://tomo.cloudlane.com.br/privacidade.html)
