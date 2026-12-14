## Tomo 2.3.0 · Feed, recomendações e atualização pelo painel

**Já usa o Tomo? Mantenha a extensão instalada.** O Chrome associa a estante ao perfil do navegador e ao ID da extensão. Guarde um backup antes de trocar arquivos.

[Primeira instalação](https://github.com/LucasCamy/tomo/blob/v2.3.0/docs/release-2.3.0.md#vou-instalar-pela-primeira-vez) · [Escolher o ZIP](https://github.com/LucasCamy/tomo/blob/v2.3.0/docs/release-2.3.0.md#qual-arquivo-baixar) · [Migrar para o ID fixo](https://github.com/LucasCamy/tomo/blob/v2.3.0/docs/release-2.3.0.md#quero-migrar-para-o-id-fixo)

**No celular**, abra o [Tomo Web](https://tomo.cloudlane.com.br/). Os ZIPs são para a extensão no computador.

## Como atualizar pelo painel sem perder os links

1. **Guarde a estante.** No perfil do Chrome em que usa o Tomo, abra a estante com `Alt+Shift+O`. Anote os totais de abas e links. Clique em **Exportar** e confira se o JSON foi salvo fora da pasta do Tomo.
2. **Consulte a versão.** Na estante, abra a engrenagem **Configurações → Versão** e clique em **Verificar nova versão**. Confira se o painel oferece a **2.3.0**. Em versões antigas, o botão aparece sem acentos.
3. **Baixe um ZIP.** Confira o ID em `chrome://extensions/` com **Modo do desenvolvedor** ativo. Em **Detalhes** do Tomo, localize a pasta original. Use o botão de download do painel se o nome do arquivo corresponder à tabela abaixo. Se o botão não aparecer, use a tabela.
4. **Substitua os arquivos.** Extraia o ZIP em uma pasta temporária. Copie todo o conteúdo extraído para a **mesma pasta** usada pelo Chrome, aceitando substituir os arquivos. O novo `manifest.json` deve ficar exatamente onde estava o antigo. Evite criar uma subpasta. O painel não extrai o ZIP sozinho.
5. **Recarregue o Tomo.** Se ainda está no painel da 2.2.0, clique em **Aplicar e recarregar extensao**. No painel novo, marque **Já substituí os arquivos na pasta original** e clique em **Recarregar extensão**. A sessão social da aba será encerrada.
6. **Confira o resultado.** Abra a estante, confirme a versão **2.3.0**, o mesmo ID, os totais, as capas e os capítulos. Se tudo estiver certo, guarde o JSON. Não é necessário importá-lo.

**Não encontrou o painel ou ele fechou?** Após substituir os arquivos, abra `chrome://extensions/` e clique na seta circular **Recarregar** do cartão existente. Durante uma atualização, evite **Remover** e **Carregar sem compactação**.

**Já aparece 2.3.0?** O painel compara números de versão. Se você instalou uma prévia local 2.3.0 e quer os ajustes finais de responsividade, baixe o ZIP correto na tabela e siga os mesmos passos de backup, substituição e recarga. Quem já usa o pacote final pode ignorar esta etapa.

## Qual arquivo baixar?

Se já usa o Tomo, abra `chrome://extensions/` no mesmo perfil do Chrome, ative **Modo do desenvolvedor** e anote o **ID** no cartão do Tomo. Se não conseguir identificar o ID, pare antes de substituir os arquivos.

| Sua situação | Baixe apenas este ZIP |
| --- | --- |
| Vou instalar pela primeira vez | [**Instalar com ID fixo**](https://github.com/LucasCamy/tomo/releases/download/v2.3.0/tomo-chrome-instalar-v2.3.0.zip) |
| Já uso o ID `dimiioaaioepjhilifencdkphicimkah` | [**Atualizar meu ID fixo** · pacote instalar](https://github.com/LucasCamy/tomo/releases/download/v2.3.0/tomo-chrome-instalar-v2.3.0.zip) |
| Já uso o Tomo carregado por pasta com outro ID | [**Manter meu ID atual** · pacote atualizar](https://github.com/LucasCamy/tomo/releases/download/v2.3.0/tomo-chrome-atualizar-v2.3.0.zip) |

**Atenção ao nome do ZIP.** Quem já usa o ID fixo continua usando o pacote **instalar**, inclusive para atualizar. Ignore os arquivos **Source code**.

> **A estante apareceu vazia?** Antes de sincronizar ou importar, confira o perfil do Chrome, o ID e o caminho da pasta. Se o ID mudou, restaure os arquivos anteriores no caminho original e recarregue. Se precisar recuperar dados pelo JSON em uma estante com links, exporte o estado atual e use **Importar → Mesclar com minha estante atual**. Evite **Substituir** se houver dados que deseja manter.

## Vou instalar pela primeira vez

1. Na [tabela de downloads](https://github.com/LucasCamy/tomo/blob/v2.3.0/docs/release-2.3.0.md#qual-arquivo-baixar), baixe **Instalar com ID fixo** e use **Extrair tudo**. Escolha uma pasta permanente, como `Documentos/Tomo`. Mantenha essa pasta no lugar depois da instalação.
2. Em `chrome://extensions/`, ative **Modo do desenvolvedor** e clique em **Carregar sem compactação**.
3. Selecione a pasta que contém `manifest.json` diretamente dentro dela. No menu de extensões do Chrome, fixe o Tomo.
4. Use `Alt+Shift+S` para salvar um site e `Alt+Shift+O` para abrir a estante. O uso local e o backup JSON funcionam sem conta.

## Quero migrar para o ID fixo

Você pode atualizar sem migrar. O login direto pelo Google funciona com o ID fixo e o ID legado autorizado. Se o seu ID for diferente, você pode continuar usando a extensão local e entrar pelo [Tomo Web](https://tomo.cloudlane.com.br/). O Chrome separa os dados de cada ID. Para manter a instalação anterior disponível, faça o backup JSON, desative o cartão antigo sem removê-lo e siga a primeira instalação em **outra pasta**.

- **Se já sincronizava**, confira a última sincronização antes de desativar a extensão antiga. Na nova, conecte a mesma conta do Drive e compare a biblioteca antes de importar qualquer arquivo.
- **Se usava apenas a estante local**, confira o ID fixo e importe o JSON. Use **Substituir** somente na nova estante vazia para preservar inclusive cartões diferentes com a mesma URL.

Confira abas, links, capítulos e capas. Se faltar algo, interrompa a sincronização, desative a nova instalação e reative a anterior.

## Novidades da versão

- **Social → Feed → Atividades** mostra a publicação ou atualização mais recente de cada estante que seus amigos publicaram para amigos ou para a comunidade.
- **Recomendações** reúne apenas estantes públicas. A seleção considera destaques, recência e variedade de autores. Seus links locais e seu histórico de leitura ficam de fora.
- **Tomo Social** ganhou atalhos compactos no celular e no computador. Use a pessoa para abrir seu perfil, o lápis para editar e o sino para notificações. O escudo aparece apenas para a conta administradora.
- **Configurações → Versão** agora informa o ID, permite exportar o JSON e confere se o ZIP corresponde à instalação. A consulta ao GitHub é opcional.

O uso local e o backup JSON continuam disponíveis sem login. O Google Drive continua independente do Social.

[Política de privacidade](https://tomo.cloudlane.com.br/privacidade.html)
