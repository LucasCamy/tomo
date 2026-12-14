**Já usa o Tomo? Mantenha a extensão instalada.** O Chrome associa a estante ao perfil do navegador e ao ID da extensão. Guarde um backup antes de trocar arquivos.

[Primeira instalação](https://github.com/LucasCamy/tomo/blob/main/docs/instalacao.md#vou-instalar-pela-primeira-vez) · [Escolher o ZIP](https://github.com/LucasCamy/tomo/blob/main/docs/instalacao.md#qual-arquivo-baixar) · [Migrar para o ID fixo](https://github.com/LucasCamy/tomo/blob/main/docs/instalacao.md#quero-migrar-para-o-id-fixo)

**No celular**, abra o [Tomo Web](https://tomo.cloudlane.com.br/). Os ZIPs são para a extensão no computador.

## Como atualizar pelo painel sem perder os links

1. **Guarde a estante.** No perfil do Chrome em que usa o Tomo, abra a estante com `Alt+Shift+O`. Anote os totais de abas e links. Abra **Configurações → Versão → Exportar backup JSON** (ou **Exportar** na barra lateral). Confira se o arquivo foi salvo fora da pasta do Tomo.
2. **Consulte a versão.** Em **Configurações → Versão**, clique em **Verificar nova versão**. Se aparecer **Você já usa a versão publicada**, não é preciso atualizar. Se houver uma atualização, anote o ID exibido no painel.
3. **Baixe um ZIP.** Para a 2.9.0, clique em **Baixar ZIP instalar v2.9.0** ou **Baixar ZIP atualizar v2.9.0**, conforme o painel oferecer. Se o painel antigo não tiver esse botão, confira o ID e use a tabela abaixo.
4. **Substitua os arquivos.** Em `chrome://extensions/`, ative **Modo do desenvolvedor** e confira a pasta em **Detalhes** do Tomo. Guarde uma cópia dessa pasta. Extraia o ZIP em uma pasta temporária. Copie todo o conteúdo extraído para a **mesma pasta** usada pelo Chrome, aceitando substituir os arquivos. O novo `manifest.json` deve ficar exatamente onde estava o antigo. Evite criar uma subpasta. O painel não extrai o ZIP sozinho.
5. **Recarregue o Tomo.** Volte a **Configurações → Versão**, marque **Já substituí os arquivos na pasta original** e clique em **Recarregar extensão**. Na 2.2.0, use **Aplicar e recarregar extensao**. A sessão social da aba será encerrada.
6. **Confira o resultado.** Abra a estante, confirme a versão indicada no painel, o mesmo ID, os totais, as capas e os capítulos. Se tudo estiver certo, guarde o JSON. Não é necessário importá-lo.

**Não encontrou o painel ou ele fechou?** Após substituir os arquivos, abra `chrome://extensions/` e clique na seta circular **Recarregar** do cartão existente. Durante uma atualização, evite **Remover** e **Carregar sem compactação**.

## Qual arquivo baixar?

Se já usa o Tomo, abra `chrome://extensions/` no mesmo perfil do Chrome, ative **Modo do desenvolvedor** e anote o **ID** no cartão do Tomo. Se não conseguir identificar o ID, pare antes de substituir os arquivos.

| Sua situação | Baixe apenas este ZIP |
| --- | --- |
| Vou instalar pela primeira vez | [**Instalar com ID fixo**](https://github.com/LucasCamy/tomo/releases/download/v2.9.0/tomo-chrome-instalar-v2.9.0.zip) |
| Já uso o ID `dimiioaaioepjhilifencdkphicimkah` | [**Atualizar meu ID fixo** · pacote instalar](https://github.com/LucasCamy/tomo/releases/download/v2.9.0/tomo-chrome-instalar-v2.9.0.zip) |
| Já uso o Tomo carregado por pasta com outro ID | [**Manter meu ID atual** · pacote atualizar](https://github.com/LucasCamy/tomo/releases/download/v2.9.0/tomo-chrome-atualizar-v2.9.0.zip) |

**Atenção ao nome do ZIP.** Quem já usa o ID fixo continua usando o pacote **instalar**, inclusive para atualizar. Ignore os arquivos **Source code**.

> **A estante apareceu vazia?** Antes de sincronizar ou importar, confira o perfil do Chrome, o ID e o caminho da pasta. Se o ID mudou, restaure os arquivos anteriores no caminho original e recarregue. Se precisar recuperar dados pelo JSON em uma estante com links, exporte o estado atual e use **Importar → Mesclar com minha estante atual**. Evite **Substituir** se houver dados que deseja manter.

## Vou instalar pela primeira vez

1. Na [tabela de downloads](https://github.com/LucasCamy/tomo/blob/main/docs/instalacao.md#qual-arquivo-baixar), baixe **Instalar com ID fixo** e use **Extrair tudo**. Escolha uma pasta permanente, como `Documentos/Tomo`. Mantenha essa pasta no lugar depois da instalação.
2. Em `chrome://extensions/`, ative **Modo do desenvolvedor** e clique em **Carregar sem compactação**.
3. Selecione a pasta que contém `manifest.json` diretamente dentro dela. No menu de extensões do Chrome, fixe o Tomo.
4. Use `Alt+Shift+S` para salvar um site e `Alt+Shift+O` para abrir a estante. O uso local e o backup JSON funcionam sem conta.

## Quero migrar para o ID fixo

Você pode atualizar sem migrar. O login direto pelo Google funciona com o ID fixo e o ID legado autorizado. Se o seu ID for diferente, você pode continuar usando a extensão local e entrar pelo [Tomo Web](https://tomo.cloudlane.com.br/). O Chrome separa os dados de cada ID. Para manter a instalação anterior disponível, faça o backup JSON, desative o cartão antigo sem removê-lo e siga a primeira instalação em **outra pasta**.

- **Se já sincronizava**, confira a última sincronização antes de desativar a extensão antiga. Na nova, conecte a mesma conta do Drive e compare a biblioteca antes de importar qualquer arquivo.
- **Se usava apenas a estante local**, confira o ID fixo e importe o JSON. Use **Substituir** somente na nova estante vazia para preservar inclusive cartões diferentes com a mesma URL.

Confira abas, links, capítulos e capas. Se faltar algo, interrompa a sincronização, desative a nova instalação e reative a anterior.