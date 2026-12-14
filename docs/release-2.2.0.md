## Tomo 2.2.0 · Explorar pessoas e estantes públicas

Em **Social → Explorar**, pesquise pessoas por nome ou @usuário e encontre estantes públicas por título ou autor. Abra uma estante para ver os links e volte à pesquisa sem perder a página.

> [Primeira instalação](https://github.com/LucasCamy/tomo/blob/v2.2.0/docs/release-2.2.0.md#vou-instalar-pela-primeira-vez) · [Atualizar sem perder links](https://github.com/LucasCamy/tomo/blob/v2.2.0/docs/release-2.2.0.md#já-uso-o-tomo-e-quero-manter-meus-links) · [Migrar para o ID fixo](https://github.com/LucasCamy/tomo/blob/v2.2.0/docs/release-2.2.0.md#quero-migrar-para-o-id-fixo)

**Já usa o Tomo? Mantenha a extensão instalada.** Exporte um backup JSON antes de começar. Para manter o acesso à sua estante, use o mesmo perfil do Chrome, o mesmo ID e a mesma pasta da extensão.

**No celular**, abra o [Tomo Web](https://tomo.cloudlane.com.br/). Os ZIPs abaixo são para a extensão no computador.

## Qual arquivo baixar?

Se já usa o Tomo, abra `chrome://extensions/` no mesmo perfil do Chrome, ative **Modo do desenvolvedor** e anote o **ID** no cartão do Tomo. Se não conseguir identificar o ID, pare antes de substituir os arquivos.

| Sua situação | Baixe apenas este ZIP |
| --- | --- |
| Vou instalar pela primeira vez | [**Instalar com ID fixo**](https://github.com/LucasCamy/tomo/releases/download/v2.2.0/tomo-chrome-instalar-v2.2.0.zip) |
| Já uso o ID `dimiioaaioepjhilifencdkphicimkah` | [**Atualizar meu ID fixo** · pacote instalar](https://github.com/LucasCamy/tomo/releases/download/v2.2.0/tomo-chrome-instalar-v2.2.0.zip) |
| Já uso o Tomo carregado por pasta com outro ID | [**Manter meu ID atual** · pacote atualizar](https://github.com/LucasCamy/tomo/releases/download/v2.2.0/tomo-chrome-atualizar-v2.2.0.zip) |

**Atenção ao nome do ZIP.** Quem já usa o ID fixo continua usando o pacote **instalar**, inclusive para atualizar. Ignore os arquivos **Source code**.

## Já uso o Tomo e quero manter meus links

1. Abra a estante com `Alt+Shift+O`, clique em **Exportar** e confira se o JSON foi salvo fora da pasta do Tomo. Anote a quantidade de links e abas. Se já fez isso, siga para o próximo passo.
2. Feche as abas do Tomo. Em `chrome://extensions/`, abra **Detalhes** do Tomo e localize a pasta de origem. Copie essa pasta para outro local se quiser guardar a versão anterior. A cópia da pasta guarda o programa. O JSON guarda a estante.
3. Escolha o ZIP pelo ID na [tabela de downloads](https://github.com/LucasCamy/tomo/blob/v2.2.0/docs/release-2.2.0.md#qual-arquivo-baixar). Extraia o ZIP em uma pasta temporária. Abra a pasta extraída e copie **todo o conteúdo**, incluindo `manifest.json`, para a **pasta original**. Aceite substituir os arquivos. O novo `manifest.json` deve ficar no mesmo lugar do anterior, sem uma subpasta extra.
4. Volte a `chrome://extensions/` e clique em **Recarregar** (seta circular) no cartão existente. **Não clique em Remover nem em Carregar sem compactação** durante a atualização.
5. Confira a versão **2.2.0** e o mesmo ID de antes. Abra a estante e compare os totais, capas e capítulos. Se estiver tudo certo, guarde o JSON. Não é preciso importá-lo.

> **A estante apareceu vazia?** Antes de sincronizar ou importar, confira o perfil do Chrome, o ID e o caminho da pasta. Se o ID mudou, restaure os arquivos anteriores no caminho original e recarregue. Se precisar recuperar dados pelo JSON em uma estante com links, exporte o estado atual e use **Importar → Mesclar com minha estante atual**. Evite **Substituir** se houver dados que deseja manter.

## Vou instalar pela primeira vez

1. Na [tabela de downloads](https://github.com/LucasCamy/tomo/blob/v2.2.0/docs/release-2.2.0.md#qual-arquivo-baixar), baixe **Instalar com ID fixo** e use **Extrair tudo**. Escolha uma pasta permanente, como `Documentos/Tomo`. Mantenha essa pasta no lugar depois da instalação.
2. Em `chrome://extensions/`, ative **Modo do desenvolvedor** e clique em **Carregar sem compactação**.
3. Selecione a pasta que contém `manifest.json` diretamente dentro dela. No menu de extensões do Chrome, fixe o Tomo.
4. Use `Alt+Shift+S` para salvar um site e `Alt+Shift+O` para abrir a estante. O uso local e o backup JSON funcionam sem conta.

## Quero migrar para o ID fixo

Você pode atualizar sem migrar. O login direto pelo Google funciona com o ID fixo e o ID legado autorizado. Se o seu ID for diferente, você pode continuar usando a extensão local e entrar pelo [Tomo Web](https://tomo.cloudlane.com.br/). O Chrome separa os dados de cada ID. Para manter a instalação anterior disponível, faça o backup JSON, desative o cartão antigo sem removê-lo e siga a primeira instalação em **outra pasta**.

- **Se já sincronizava**, confira a última sincronização antes de desativar a extensão antiga. Na nova, conecte a mesma conta do Drive e compare a biblioteca antes de importar qualquer arquivo.
- **Se usava apenas a estante local**, confira o ID fixo e importe o JSON. Use **Substituir** somente na nova estante vazia para preservar inclusive cartões diferentes com a mesma URL.

Confira abas, links, capítulos e capas. Se faltar algo, interrompa a sincronização, desative a nova instalação e reative a anterior.

## O que aparece em Explorar?

- **Pessoas** permite buscar parte do nome ou @usuário a partir de dois caracteres. Outras pessoas conectadas também podem encontrar seu perfil dessa forma.
- **Estantes públicas** mostra destaques e publicações recentes de outras pessoas. Suas publicações públicas aparecem para elas. Você pode gerenciar a visibilidade em **Meu perfil**.
- O acesso a Explorar exige login no Tomo. Estantes privadas, para amigos ou por convite ficam fora da busca. Atualizar a extensão mantém a visibilidade atual das suas publicações.

A estante local e o backup JSON continuam disponíveis sem login. O Google Drive é opcional e independente do Social.

[Política de privacidade](https://tomo.cloudlane.com.br/privacidade.html)
