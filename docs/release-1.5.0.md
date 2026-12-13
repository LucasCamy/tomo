## Qual arquivo baixar?

| O que você quer fazer | Pacote |
| --- | --- |
| Instalar pela primeira vez no Chrome | [Instalar com ID fixo](https://github.com/LucasCamy/tomo/releases/download/v1.5.0/tomo-chrome-instalar-v1.5.0.zip) |
| Migrar da versão antiga para o login direto | [Instalar com ID fixo em outra pasta](https://github.com/LucasCamy/tomo/releases/download/v1.5.0/tomo-chrome-instalar-v1.5.0.zip) |
| Atualizar uma instalação antiga sem trocar de ID | [Atualizar na mesma pasta](https://github.com/LucasCamy/tomo/releases/download/v1.5.0/tomo-chrome-atualizar-v1.5.0.zip) |

> **Já tem links salvos?** Exporte o JSON antes de começar. Guarde o arquivo fora da pasta da extensão. Não clique em **Remover** e não extraia o pacote **instalar** por cima de uma instalação antiga com outro ID.

## Primeira instalação

1. Baixe **Instalar com ID fixo** e extraia o ZIP em uma pasta permanente, como `Documentos/Tomo-Fixo`. Ignore os arquivos **Source code** do GitHub.
2. Digite `chrome://extensions/` na barra de endereço do Chrome e ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta que contém o arquivo `manifest.json`.
4. No menu de extensões do Chrome, fixe o Tomo. Abra a estante com **Alt+Shift+O**. O uso local e o backup JSON funcionam sem login.

## Como migrar sem perder os links

O Chrome separa os dados de cada ID. A instalação nova pode começar vazia. A antiga continua guardando sua estante.

1. Na estante antiga, anote o número de links e abas. Se usa o Drive, sincronize e confira a última troca. Clique em **Exportar** e confira se o JSON foi salvo. Evite editar as duas cópias durante a migração.
2. Em `chrome://extensions/`, anote o ID antigo. Se já for `dimiioaaioepjhilifencdkphicimkah`, você já tem o ID fixo. Mantenha o pacote **instalar** nas próximas atualizações e pule a migração.
3. Desative a extensão antiga pela chave do cartão. Guarde a pasta original. Siga a **Primeira instalação** acima em **outra pasta**. Confira se o novo ID é `dimiioaaioepjhilifencdkphicimkah`.
4. **Se já sincronizava com o Drive**, conecte a mesma conta na nova instalação e aguarde a primeira troca. Compare os dados antes de importar qualquer arquivo.
5. **Se só usava dados locais**, clique em **Importar** e escolha o JSON. Só use **Substituir** na estante **nova, vazia e com o ID fixo confirmado**. Assim, até cartões com a mesma URL são preservados. Se a nova estante já tem dados, exporte uma cópia dela e prefira **Mesclar**.
6. Compare links, abas, capítulos e capas. Guarde o backup. Se algo faltar, pare a sincronização, desative a nova extensão e reative a antiga no mesmo perfil. Nenhuma remoção é necessária.

## Só quero atualizar e continuar como antes

Use **Atualizar na mesma pasta** para versões por pasta até a 1.4.0. Extraia o conteúdo onde já está o `manifest.json`, substitua os arquivos e clique em **Recarregar** no cartão existente em `chrome://extensions/`. Confira o ID e a quantidade de links. Se não aparecer **Conectar Google**, você pode continuar usando o pareamento web ou migrar para o ID fixo.

## O que mudou na 1.5.0

- **Google opcional**. Na extensão com ID registrado, abra **Drive e manutenção → Drive → Conectar Google**. Confira a conta e os totais antes de ativar a sincronização direta. A extensão verifica alterações aproximadamente a cada minuto com o Chrome em execução, mesmo com a página web fechada.
- **Celular**. Abra o [Tomo Web](https://tomo.cloudlane.com.br/), acesse **Backup e manutenção → Drive** e conecte a mesma conta sem código. A sincronização também propaga exclusões.
- **Capas offline**. Na extensão, use **Drive → Incorporar capas externas** e confira os sites solicitados. Se um site recusar o download, o endereço da imagem fica preservado.

[Guia do Drive](https://github.com/LucasCamy/tomo/blob/main/docs/google-drive.md) · [Política de privacidade](https://tomo.cloudlane.com.br/privacidade.html)
