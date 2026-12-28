> **Tomo antigo sem login no Social ou no Drive?** [Confira seu ID e migre com backup](#quero-migrar-para-o-id-fixo). Para trocar de ID, use o ZIP **instalar** em outra pasta e mantenha a extensão antiga até conferir seus links.

**Já usa o Tomo? Mantenha a extensão instalada.** O Chrome associa a estante ao perfil do navegador e ao ID da extensão. Guarde um backup antes de trocar arquivos.

[Primeira instalação](https://github.com/LucasCamy/tomo/blob/main/docs/instalacao.md#vou-instalar-pela-primeira-vez) · [Escolher o ZIP](https://github.com/LucasCamy/tomo/blob/main/docs/instalacao.md#qual-arquivo-baixar) · [Migrar para o ID fixo](https://github.com/LucasCamy/tomo/blob/main/docs/instalacao.md#quero-migrar-para-o-id-fixo)

**No celular**, abra o [Tomo Web](https://tomo.cloudlane.com.br/). Os ZIPs são para a extensão no computador.

## Como atualizar pelo painel sem perder os links

1. **Guarde a estante.** No perfil do Chrome em que usa o Tomo, abra a estante com `Alt+Shift+O`. Anote os totais de abas e links. Abra **Configurações → Versão → Exportar backup JSON** (ou **Exportar** na barra lateral). Confira se o arquivo foi salvo fora da pasta do Tomo.
2. **Consulte a versão.** Em **Configurações → Versão**, clique em **Verificar nova versão**. Se aparecer **Você já usa a versão publicada**, não é preciso atualizar. Se houver uma atualização, anote o ID exibido no painel.
3. **Baixe um ZIP.** Para a 2.12.1, clique em **Baixar ZIP instalar v2.12.1** ou **Baixar ZIP atualizar v2.12.1**, conforme o painel oferecer. Se o painel antigo não tiver esse botão, confira o ID e use a tabela abaixo.
4. **Substitua os arquivos.** Em `chrome://extensions/`, ative **Modo do desenvolvedor** e confira a pasta em **Detalhes** do Tomo. Guarde uma cópia dessa pasta. Extraia o ZIP em uma pasta temporária. Copie todo o conteúdo extraído para a **mesma pasta** usada pelo Chrome, aceitando substituir os arquivos. O novo `manifest.json` deve ficar exatamente onde estava o antigo. Evite criar uma subpasta. O painel não extrai o ZIP sozinho.
5. **Recarregue o Tomo.** Volte a **Configurações → Versão**, marque **Já substituí os arquivos na pasta original** e clique em **Recarregar extensão**. Na 2.2.0, use **Aplicar e recarregar extensao**. Se você vem da 2.9.0 ou anterior, entre uma vez no Social para iniciar a sessão de até 30 dias.
6. **Confira o resultado.** Abra a estante, confirme a versão indicada no painel, o mesmo ID, os totais, as capas e os capítulos. Se tudo estiver certo, guarde o JSON. Não é necessário importá-lo.

**Não encontrou o painel ou ele fechou?** Após substituir os arquivos, abra `chrome://extensions/` e clique na seta circular **Recarregar** do cartão existente. Durante uma atualização, evite **Remover** e **Carregar sem compactação**.

## Qual arquivo baixar?

Se já usa o Tomo, abra `chrome://extensions/` no mesmo perfil do Chrome, ative **Modo do desenvolvedor** e anote o **ID** no cartão do Tomo. Se não conseguir identificar o ID, pare antes de substituir os arquivos.

| Sua situação | Baixe apenas este ZIP |
| --- | --- |
| Vou instalar pela primeira vez | [**Instalar com ID fixo**](https://github.com/LucasCamy/tomo/releases/download/v2.12.1/tomo-chrome-instalar-v2.12.1.zip) |
| Já uso o ID `dimiioaaioepjhilifencdkphicimkah` | [**Atualizar meu ID fixo** · pacote instalar](https://github.com/LucasCamy/tomo/releases/download/v2.12.1/tomo-chrome-instalar-v2.12.1.zip) |
| Quero manter meu ID por pasta, mesmo que ele não permita login direto | [**Manter meu ID atual** · pacote atualizar](https://github.com/LucasCamy/tomo/releases/download/v2.12.1/tomo-chrome-atualizar-v2.12.1.zip) |

**Atenção ao nome do ZIP.** Quem já usa o ID fixo continua usando o pacote **instalar**, inclusive para atualizar. Ignore os arquivos **Source code**.

> **A estante apareceu vazia?** Antes de sincronizar ou importar, confira o perfil do Chrome, o ID e o caminho da pasta. Se o ID mudou, restaure os arquivos anteriores no caminho original e recarregue. Se precisar recuperar dados pelo JSON em uma estante com links, exporte o estado atual e use **Importar → Mesclar com minha estante atual**. Evite **Substituir** se houver dados que deseja manter.

## Vou instalar pela primeira vez

1. Na [tabela de downloads](https://github.com/LucasCamy/tomo/blob/main/docs/instalacao.md#qual-arquivo-baixar), baixe **Instalar com ID fixo** e use **Extrair tudo**. Escolha uma pasta permanente, como `Documentos/Tomo`. Mantenha essa pasta no lugar depois da instalação.
2. Em `chrome://extensions/`, ative **Modo do desenvolvedor** e clique em **Carregar sem compactação**.
3. Selecione a pasta que contém `manifest.json` diretamente dentro dela. No menu de extensões do Chrome, fixe o Tomo.
4. Use `Alt+Shift+S` para salvar um site e `Alt+Shift+O` para abrir a estante. O uso local e o backup JSON funcionam sem conta.

## Chrome Web Store (rascunho não listado)

O item ainda não foi publicado. Quando o link estiver disponível, exporte o JSON e confirme a última sincronização antes de desativar a extensão antiga. Mantenha a pasta e a instalação antiga até conferir o resultado.

Instale pelo link da loja e confira o ID `ifigphemkonogbpfppiccjcdlfdpbnnn`. O Chrome separa os dados por ID. Se usava o Drive, reconecte a mesma conta e confira a estante antes de importar qualquer arquivo. Se usava apenas o armazenamento local, importe o JSON na estante nova e vazia. Entre novamente no Social e confira abas, obras, capítulos e capas. Se algo faltar, interrompa a sincronização e volte à instalação antiga.

Nas atualizações seguintes, o Chrome instala a nova versão quando a extensão fica inativa. Se o Chrome avisar enquanto a estante estiver aberta, salve as edições e use **Configurações → Versão → Atualizar agora**.

## Quero migrar para o ID fixo

**Usa o Tomo antigo e quer entrar no Social e sincronizar pelo Google Drive na extensão?** Abra `chrome://extensions/`, ative **Modo do desenvolvedor** e confira o ID do Tomo no perfil do Chrome em que estão seus links.

| ID atual | O que fazer |
| --- | --- |
| `ifigphemkonogbpfppiccjcdlfdpbnnn` | Chrome Web Store. O Chrome cuida das atualizações. Não use os ZIPs. |
| `dimiioaaioepjhilifencdkphicimkah` | Já tem o ID fixo. Use **instalar** na mesma pasta para atualizar. |
| `dbeeajlbgjoljicnnoekfbjoofiagfco` | ID antigo autorizado para Social e Drive. Pode usar **atualizar** na mesma pasta, sem migrar. |
| Outro ID gerado pela pasta | Para os dois logins diretos, migre com **instalar** em **outra pasta**. O ZIP **atualizar** preserva o ID antigo e suas limitações. |

### Migrar com uma cópia de segurança

1. **Exporte antes de mudar.** Na extensão antiga, abra a estante com `Alt+Shift+O`, anote os totais de links e abas e clique em **Exportar**. Confirme que o JSON foi salvo fora da pasta da extensão. Se já usa o Drive, confira a última sincronização.
2. **Guarde a instalação antiga.** Em `chrome://extensions/`, desative o Tomo antigo pela chave do cartão. Mantenha a pasta e o cartão antigo para poder voltar. Não clique em **Remover**.
3. **Instale em outra pasta.** Baixe o [ZIP instalar com ID fixo](https://github.com/LucasCamy/tomo/releases/download/v2.12.1/tomo-chrome-instalar-v2.12.1.zip). Extraia em uma pasta permanente nova, como `Documentos/Tomo-Fixo`. Clique em **Carregar sem compactação** e selecione a pasta que contém `manifest.json`. Confirme o ID fixo acima. É normal a nova estante abrir vazia porque cada ID tem dados próprios.
4. **Recupere os links.** Se usava só a estante local, abra **Importar**, selecione o JSON e use **Substituir toda a estante atual** somente na nova estante vazia. Se já usava o Drive, conecte primeiro a mesma conta pelo passo 5 e confira o resultado antes de importar. Se faltarem links e já houver dados, exporte o estado atual e escolha **Mesclar com minha estante atual**.
5. **Conecte cada serviço.** Para sincronizar, abra **Contas e backup → Drive → Conectar Google**, confira a conta e escolha **Ativar sincronização direta**. Para entrar no **Social**, clique em **Entrar com Google** e escolha a conta associada ao seu perfil. Cada serviço é opcional e tem autorização própria.
6. **Confira antes de descartar qualquer coisa.** Compare abas, links, capítulos e capas. Se faltar algo, interrompa a sincronização, desative a extensão nova e reative a antiga. Guarde o JSON. Nas próximas atualizações do ID fixo, use **instalar** na mesma pasta nova.
