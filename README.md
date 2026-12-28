# Tomo · Estante Visual de Links

Extensao para **Google Chrome**, **Microsoft Edge** e **Brave** (Manifest V3) criada para salvar e organizar sites, mangas, leituras e referencias separados por abas visuais, sem precisar deixar dezenas de abas abertas consumindo memoria.

A estante funciona sem conta. Seus dados ficam no navegador (IndexedDB). Exportar e importar JSON continua disponível com ou sem o Google. Para compartilhar mudanças entre dispositivos, ative o [Google Drive opcional](docs/google-drive.md) na extensão e na web com a mesma conta.

> **Tomo antigo sem login no Social ou no Drive?** [Confira seu ID e migre com backup](#quero-migrar-para-o-id-fixo). Para trocar de ID, use o ZIP **instalar** em outra pasta e mantenha a extensão antiga até conferir seus links.
>
> **Já usa um ZIP com ID autorizado?** [Atualize na mesma pasta](#atualizar).
>
> **Primeira instalação** · [**Baixe o pacote instalar na última versão**](https://github.com/LucasCamy/tomo/releases/latest)

---

## Estante web local

Acesse [Tomo Web](https://tomo.cloudlane.com.br/) sem login. Com internet, toque em **Instalar app** sob o nome Tomo. Aguarde **Pronto para uso offline** e confirme a instalação.

- **Android** — Se o botão de instalação não aparecer no painel, abra o menu do Chrome e escolha **Adicionar à tela inicial** ou **Instalar aplicativo**.
- **iPhone e iPad** — No Safari, use **Compartilhar → Adicionar à Tela de Início**. Se aparecer a opção de abrir como app da web, mantenha-a ativa e toque em **Adicionar**.

Abra o ícone uma vez com internet e confira o estado pelo painel **App**. Sem rede, a estante, as capas incorporadas, a busca, o progresso e o JSON continuam disponíveis. Abrir os sites salvos requer conexão. O navegador pode remover o cache e os dados locais ao liberar espaço. Mantenha uma cópia do JSON fora do aplicativo.

**Atualizações do Tomo Web a partir da 2.12.1.** Confira sua versão em **Configurações → App**. Quando uma nova versão estiver pronta, salve suas edições e clique em **Atualizar agora**. Só a aba atual recarrega. As outras podem atualizar depois. Se escolher **Mais tarde**, use **Configurações → App** para retomar. A verificação ocorre ao abrir, ao voltar à rede, ao retornar à janela e a cada 15 minutos com o app visível. A atualização já baixada pode ser aplicada sem internet.

**Ainda usa a 2.12.0 ou anterior?** Abra o Tomo Web com internet para baixar a nova versão. Salve suas edições, feche todas as abas e janelas do Tomo Web, inclusive o aplicativo instalado, e abra de novo. O aviso estará disponível para as próximas atualizações. Mantenha os dados do site para preservar a estante.

Após instalar as dependências com `npm ci`, rode `npm run dev` e abra a raiz do endereço exibido pelo Vite. Para testar o build de produção, rode `npm run build:web` e depois `npm run preview:web`. Abra [a prévia local](http://localhost:4174/). Sirva a pasta `dist-web/` via HTTP ou HTTPS.

Cada origem (protocolo, endereço e porta) e perfil do navegador tem seu próprio IndexedDB. Por isso a extensão, o servidor de desenvolvimento e a prévia podem mostrar estantes diferentes. Para transferir os dados sem conta, use **Exportar** na origem e **Importar → Mesclar** no destino. **Substituir** troca toda a estante local. Guarde um backup antes de limpar os dados do navegador.

A web permite criar coleções, cadastrar links, atualizar capítulos, pesquisar e usar o mesmo JSON da extensão. Capas incorporadas aparecem normalmente. URLs de imagens externas ficam preservadas no arquivo, sem carregamento automático na web. O backup em arquivo fixo depende do suporte do navegador. Captura de abas, auditoria de sites, popup, atalhos globais e atualização da extensão continuam exclusivos da extensão.

O comando `npm run build` continua gerando a extensão em `dist/`. O pacote da extensão não inclui a pasta web. O modo offline requer o build web servido em HTTPS ou localhost. Consulte o [guia do Google Drive](docs/google-drive.md) e a [política de privacidade](https://tomo.cloudlane.com.br/privacidade.html). A [fase 5](docs/plano-homelab.md) já tem [infraestrutura privada](k8s/social/README.md) no homelab. O login social está na PWA e na extensão com cadastro automático pelo Google. A versão 1.5.0 não inclui a aba Social.

### Entrar no Tomo Social

Abra **Social** no menu da estante e clique em **Entrar com Google**. Na PWA também é possível abrir **Meu app** e escolher **Social**. Escolha uma conta Google com e-mail verificado. O primeiro acesso cria sua conta social. Não é necessário cadastrar o e-mail antes. A sessão pode ser lembrada por até 30 dias. **Sair do social** mantém o Drive conectado. Usar a estante e importar ou exportar JSON continuam disponíveis sem login. Consulte a [decisão sobre o login](docs/adr/0023-sessoes.md).

Crie um perfil com nome e @usuário. Em **Amigos**, digite o @usuário exato e envie um pedido. Em **Pedidos**, aceite, recuse ou cancele. Amigos atuais e futuros podem ler publicações para amigos. Remover a amizade encerra esse acesso e mantém os convites diretos. Bloquear revoga todos os convites e acessos entre vocês. Desbloquear não os restaura. Consulte a [decisão sobre perfis e amizades](docs/adr/0011-perfis-e-amizades.md).

O login direto aceita os IDs dos dois ZIPs e o ID da Chrome Web Store. Se o seu ID for diferente, entre pelo [Tomo Web](https://tomo.cloudlane.com.br/) ou [migre com backup](docs/instalacao.md#quero-migrar-para-o-id-fixo).

Cada conta pode ter 200 amigos, enviar 30 pedidos de amizade e 100 convites de leitura por dia UTC e publicar 20 estantes com até 50 convites diretos e 2 MiB cada. Esses limites não alteram sua estante local. Consulte a [decisão sobre cadastro e proteção](docs/adr/0012-cadastro-social.md).

Para apagar sua conta, vá a **Social → Mais ações de minha conta → Editar perfil → Excluir conta social**. Se ainda não criou o perfil, use **Meu perfil**. Confira a conta exibida e leia os efeitos da exclusão antes de confirmar.

## Estantes vinculadas na 2.12.0

Em **Social → Estantes**, escolha **Minhas publicações**, **Compartilhadas comigo**, **Seguindo** ou **Favoritas**. As duas últimas seções também continuam no Feed.

### Acompanhar uma estante recebida

1. Entre em **Compartilhadas comigo**, aceite o convite direto e escolha **Fixar**. A aba com o ícone de pessoas aparece na lateral ou na faixa de abas do celular. Desafixar mantém o convite aceito.
2. Abra a aba para conferir o acesso e ver a publicação atual. O Tomo verifica as mudanças a cada 30 segundos com o painel visível. **Ver novidades** filtra as obras incluídas desde a última visita. O menu **Mais ações** reúne comentários, perfil do autor e a opção de desafixar. Em **Mais ações → Colaboração**, editores podem alterar a publicação para todos.
3. Use **Abrir** para visitar o site ou **Salvar** para escolher uma aba pessoal ou criar outra. **Salvar uma cópia** mostra o total de obras, quantas já estão no destino e quantas podem ser adicionadas. Em **Revisar seleção**, marque as desejadas. As cópias são independentes e continuam disponíveis se o acesso mudar. Registre seus capítulos, status, avaliações, tags e notas na sua cópia pessoal.
4. **Já salvo** indica que a obra está em alguma aba sua. **Minha cópia** abre a aba, limpa a busca e os filtros e destaca o cartão. Se houver várias cópias, **Minhas cópias** permite escolher a desejada. Use **+** para guardar o link em outra aba. O mesmo atalho aparece em **Ver links** no Social.

O Tomo compara a série no mesmo site quando reconhece o caminho da obra, como `/manga/kingdom/cap-100` e `/ler/kingdom/chapter/125`. As novas cópias também preservam o endereço original, mesmo se você trocar o título e o site da sua leitura. Links comuns usam o endereço completo. Duas obras com título igual podem ser diferentes.

**O que sincroniza?** Entre na mesma conta do Social na extensão e na Web. Fixações e novidades vistas acompanham a conta, sem precisar do Drive. Abra a versão atualizada no navegador em que fixou suas estantes para migrá-las. A versão disponível nesse momento é a referência inicial de novidades. Uma estante já desafixada no Social continua desafixada. As cópias pessoais e o progresso vão para o Drive se a sincronização estiver ativa. Atualize seus dispositivos antes de sincronizar os novos cartões. [Entenda a decisão](docs/adr/0025-obras-e-fixacoes.md).

Se você registrou leituras em uma estante fixada na 2.10.0, abra a mesma estante com a mesma conta no mesmo navegador e escolha **Baixar leituras da 2.10** para guardar o registro em texto. Esses dados continuam locais, fora do JSON e do Drive. O Tomo não altera suas cópias pessoais ao atualizar.

### Publicar uma aba automaticamente

Crie uma publicação com **Preparar compartilhamento**. Em **Social → Estantes → Minhas publicações**, abra **Mais ações → Publicação automática** na publicação desejada. Escolha a aba, confira a visibilidade e a prévia, marque a autorização e clique em **Ativar publicação automática**.

O vínculo substitui o conteúdo da publicação pela aba inteira e mantém o nome e a audiência da publicação. Entram os títulos e endereços atuais e futuros, inclusive os salvos pelo popup e pelos atalhos. Verifique se o caminho ou o título contém dados pessoais. Credenciais, parâmetros, fragmentos, capas, progresso e notas ficam de fora. Remover uma obra ou mudar seu endereço pode excluir a conversa associada.

O envio ocorre com o painel aberto, visível, online e conectado à sessão que ativou o vínculo. Uma aba vazia ou inválida preserva a última versão. Outra sessão, alterações na publicação por fora do vínculo, importação JSON ou entrada de mudanças pelo Drive exigem nova revisão. Escolha **Desativar** para interromper o envio e manter a publicação atual. Consulte a [decisão sobre vínculos](docs/adr/0024-estantes-vinculadas.md).

## O que mudou na 2.9.1

Na extensão e na PWA, **Manter conectado por 30 dias** vem marcado no Social. Entre uma vez depois da atualização. O Tomo renova o acesso e recupera a sessão ao dar F5 ou reabrir a estante. Em um dispositivo compartilhado, desmarque a opção. **Sair do social** encerra a sessão salva.

O **Drive** continua independente. Na extensão, o Chrome renova o acesso automaticamente quando possível. Na PWA, escolha a conta novamente e confirme a sincronização com **Reconectar por até 30 dias**. Se o Google não conceder renovação, o Tomo avisa que a conexão é temporária. Você pode continuar usando a estante local e o backup JSON sem entrar.

## O que mudou na 2.9.0

1. Abra uma estante pelo perfil de outra pessoa, pelo Feed ou por Explorar. Para um convite privado, aceite primeiro em **Social → Estantes**.
2. Em **Salvar uma cópia → Destino da cópia**, escolha **Nova aba** ou uma aba que você já usa. Você pode escolher inclusive uma cópia feita antes da 2.9.0.
3. Confira os endereços, marque as obras desejadas e confirme. Para buscar novidades depois, repita a operação e escolha a mesma aba.

Desde a 2.12.0, a comparação na aba de destino também reconhece obras em capítulos diferentes. O Tomo mantém os cartões antigos com suas capas, notas, avaliações e progresso, mesmo se o autor retirar links da publicação.

## O que mudou na 2.8.0

- No celular, os botões do Social ocupam o espaço do conteúdo. Ações próximas ficam lado a lado quando há espaço. Os painéis se expandem ao abrir.
- Em **Social → Estantes**, abra **Mais ações → Colaboração** em uma publicação para **Pessoas específicas**. Depois que o convite for aceito, o proprietário pode tornar o leitor um editor e voltar atrás quando quiser.
- Proprietários e editores podem adicionar, alterar e remover links da publicação. Confira os endereços antes de confirmar. Se a versão tiver mudado, atualize a estante antes de repetir a edição.
- Consulte a autoria e o histórico recente. O proprietário pode recuperar itens removidos enquanto estiverem disponíveis. O histórico guarda até 50 eventos. A restauração inclui o título, o endereço e a autoria. Conversas removidas não são recuperadas.
- Os convites existentes continuam com acesso de leitura. As alterações ficam na publicação social. Sua estante local, o JSON e o Google Drive continuam independentes.

## O que mudou na 2.7.0

- No sino do Social, consulte o histórico e configure os avisos deste dispositivo. Escolha os tipos de atividade e a frequência. Autorize o navegador apenas se quiser receber alertas mesmo com a aba fechada.
- Os alertas exibem uma mensagem genérica. Clique para abrir o Social e entre novamente quando necessário. A entrega depende de conexão, suporte do navegador e permissões do sistema.
- A extensão mantém a permissão opcional. A PWA e o Chrome continuam funcionando sem alertas e sem conta.

### O aviso aparece no Tomo, mas não no Windows

1. Em **Social → Notificações → Avisos**, confira se os avisos estão ativos para a conta atual, se o tipo de atividade está marcado e qual frequência foi escolhida. Sair do Social desativa os avisos nesse dispositivo.
2. No Windows 11, abra **Configurações → Sistema → Notificações**. Confira se as notificações do **Google Chrome** e os banners estão habilitados. O modo **Não incomodar** pode silenciar banners. Consulte a [orientação da Microsoft](https://support.microsoft.com/pt-br/windows/experience/notifications-and-do-not-disturb-in-windows).
3. Deixe a aba do Tomo em segundo plano e peça um novo convite privado. O aviso mostra **Tomo Social** sem expor links ou nomes. Clique nele para abrir o Social.

## O que mudou na 2.6.0

- Abra **Social → Meu perfil** para personalizar a capa e a cor, editar a foto e a biografia e conferir a prévia.
- Escolha até seis obras das suas estantes públicas para destacar. Os favoritos do Feed continuam privados.
- Ative as estatísticas se quiser mostrar os totais de estantes públicas, obras e curtidas. Essa opção começa desligada e nunca consulta sua biblioteca local.

## O que mudou na 2.5.0

- Avalie obras com até cinco estrelas, adicione tags e filtre sua estante. Os estados Quero ler e Abandonado se juntam aos anteriores.
- Consulte o calendário e o histórico de progresso, veja estatísticas e retome leituras. Abrir um link não marca automaticamente um capítulo como lido.
- Antes de sincronizar os novos campos, exporte um JSON e atualize todos os dispositivos. As versões antigas podem recusar os campos novos. O histórico guarda até 100 registros de progresso por cartão.

## O que mudou na 2.4.0

- No Social, abra uma estante pública para curtir, guardar nos favoritos ou seguir. Os totais de curtidas e seguidores ficam visíveis. Favoritos são privados.
- No Feed, filtre as estantes seguidas e as favoritas. Seguir permite receber avisos de novas obras sem precisar adicionar o autor como amigo.
- Recomendações passam a considerar sua interação com autores. A biblioteca local, a navegação e o progresso de leitura continuam privados.

## O que mudou na 2.3.0

- Os ícones de pessoa, lápis e sino abrem o perfil, a edição e as notificações. A conta administradora também vê um escudo. Passe o mouse ou use Tab para identificar cada ação.

- Em **Social → Feed → Atividades**, acompanhe a última publicação ou alteração de cada estante pública ou para amigos das suas amizades atuais. **Abrir estante** mostra os links na aba correta do perfil.
- Em **Recomendações**, veja apenas estantes públicas de outras pessoas. As sugestões priorizam destaques, alternam autores e consideram a data da publicação ou atualização. A biblioteca local e o histórico de navegação não participam da seleção.
- Na extensão, **Configurações → Versão** mostra o ID, permite exportar o JSON e identifica o pacote compatível. O botão **Verificar nova versão** consulta a última versão estável publicada no GitHub. Uma instalação local mais recente continua instalada.

## O que mudou na 2.2.0

Em **Social → Explorar**, entre com sua conta e escolha onde buscar. A pesquisa funciona na extensão e na PWA.

- **Estantes públicas** mostra publicações de outras pessoas, com destaques primeiro. Pesquise por título, nome ou @usuário. **Abrir estante** leva aos links no perfil do autor.
- **Pessoas** aceita parte do nome ou do @usuário a partir de dois caracteres. Pressione Enter ou **Buscar**. Abra um perfil e use **Voltar a Explorar** para retomar os resultados.
- As páginas têm até 12 resultados. As próprias publicações ficam em **Meu perfil**. Para retirar uma publicação de Explorar, altere sua visibilidade. As cópias já salvas pelos leitores permanecem com eles.

Consulte os [critérios de descoberta e privacidade](docs/adr/0016-descoberta.md).

## O que mudou na 2.1.0

- Em **Social → Amigos**, abra o perfil de um amigo ou procure o @usuário exato. Confira as publicações que você pode ler e os convites enviados e recebidos entre vocês. Para compartilhar, escolha uma aba local e revise a cópia.
- Em **Meu perfil**, personalize a biografia e o avatar, confira o que os visitantes veem e gerencie suas publicações. A foto é opcional. Em **Editar perfil**, altere o nome e o @usuário.
- Ao preparar uma publicação, escolha entre uma cópia privada no servidor, pessoas específicas, amigos atuais e futuros ou usuários autenticados no Tomo. Nada muda nas estantes anteriores sem sua confirmação. Conversas continuam exclusivas de convites diretos. Consulte a [decisão sobre visibilidade](docs/adr/0015-perfis-e-visibilidade.md).
- As abas sociais reutilizam os dados da sessão. A atualização periódica é silenciosa e o botão Administração não acompanha o carregamento da lista.

## O que mudou na 2.0.0

- **Social → Estantes → Comentários** abre uma conversa para toda a estante ou para uma obra. Você pode responder, reagir, editar e excluir seus comentários, esconder spoilers e denunciar abusos. O dono pode desativar as conversas da publicação.
- **Social → Notificações** reúne pedidos de amizade, convites, atualizações de estantes, comentários, respostas e reações. Abra um aviso para ir ao destino ou marque as notificações como lidas.
- **Na extensão e na PWA**, o sino do Social permite configurar mensagens em segundo plano por dispositivo. O contador na interface é atualizado durante a sessão. Em páginas salvas, o indicador de capítulo tem prioridade sobre o contador social.

O login continua opcional. A estante local, o backup JSON e o Google Drive continuam independentes do Social.

Ao atualizar uma publicação, os comentários gerais permanecem. A conversa de cada obra acompanha o endereço publicado. Remover ou trocar esse endereço pode apagar a conversa. Confira a prévia antes de atualizar.

### Administração e denúncias na extensão e na web

Em **Social**, use **Denunciar** ao lado do perfil ou **Bloqueios → Denunciar por @usuário** e escolha o motivo. Bloquear e denunciar são ações independentes.

A única conta autorizada no servidor encontra **Social → Administração** na extensão e no [Tomo Web](https://tomo.cloudlane.com.br/). O painel mostra contas com login nos últimos sete dias, suspensões, denúncias e o espaço ocupado pelos itens compartilhados no banco. Esse total exclui arquivos locais, Drive, backups e o restante do banco. A busca usa o @usuário. Suspender encerra as sessões sociais e reativar permite entrar novamente. Consulte o [guia de operação](k8s/social/README.md) e a [decisão de acesso](docs/adr/0013-administracao.md).

### Compartilhar uma coleção privada

Abra uma aba com links, use **Preparar compartilhamento** ao lado da engrenagem, marque os itens e edite os títulos ou endereços da cópia. A prévia remove credenciais, parâmetros e fragmentos. Confira se os endereços ainda funcionam e se o caminho tem informações pessoais. **Copiar texto** usa a área de transferência do dispositivo. A estante original permanece intacta.

Entre em **Social** e prepare a cópia em uma aba. **Selecionar todos** inclui todos os links dessa aba, mesmo os ocultos pelo filtro. Revise os caminhos antes de publicar. O limite é 2 MiB por coleção.

- Para criar uma publicação, escolha **Nova coleção privada** na prévia, use **Escolher amigos** ou informe @usuários de amigos e e-mails Google separados por vírgulas ou linhas e clique em **Convidar para leitura**. Os convites aparecem no Tomo na conta correspondente. Não há envio externo nem confirmação de que o endereço existe.
- Para atualizar, prepare a seleção que vai substituir a anterior. Escolha **Atualizar** e o nome da publicação na prévia, confirme a substituição e clique em **Atualizar coleção**. Todos os leitores mantêm seus acessos.
- Em **Social → Estantes → Minhas publicações → Gerenciar leitores**, adicione ou remova acessos individuais. **Excluir publicação → Excluir para todos** remove a coleção e os convites.
- Depois de **Aceitar convite**, use **Fixar** para acompanhar as mudanças ou **Salvar uma cópia** para guardar os links. Os links salvos continuam acessíveis após uma revogação. O Drive e o JSON passam a incluí-los de acordo com as suas configurações.

Consulte a [decisão sobre coleções e leitores](docs/adr/0010-colecoes-e-leitores.md).

### Contas e backup ou Configurações

**Contas e backup** reúne Drive, Social e backup JSON. **Sincronizar agora com o Drive** troca as alterações da estante com a conta conectada. **Configurações** reúne Domínios, Auditoria e Versão na extensão, e App e Domínios na PWA. A auditoria abre os sites selecionados em segundo plano para verificar os links e recuperar capas. O Drive pode sincronizar as alterações depois.

Para testar as regras de acesso em um PostgreSQL descartável, execute `npm --prefix social ci` e `npm --prefix social test`. O banco de teste é independente da extensão, da PWA e do homelab.

### Publicação da web

O [workflow de deploy](.github/workflows/deploy.yml) publica a imagem Linux AMD64 no GHCR em pushes de código na `main`. O Nginx serve apenas a pasta `dist-web/` na porta 8080. A rota `/health` verifica se o arquivo inicial está presente. A publicação da extensão continua separada, por tag de versão.

Para provisionar o K3s, aplique `kubectl apply -f k8s/namespace.yaml`, disponibilize o segredo de leitura do GHCR chamado `keel` no namespace `tomo` e aplique `kubectl apply -f k8s/deploy.yaml`. Verifique com `kubectl rollout status -n tomo deployment/tomo-web`. O Keel acompanha a imagem `latest` a cada minuto. Alterações nos manifestos precisam ser reaplicadas.

Use a origem HTTPS definitiva ao importar sua estante. Dados gravados em uma prévia por IP ou em localhost permanecem separados dos dados do domínio.

## Previa da Extensao

### Estante completa (Tema Escuro e Tema Claro)
![Estante do Tomo no tema escuro](docs/screenshots/estante-dark.png)

![Estante do Tomo no tema claro](docs/screenshots/estante-light.png)

### Popup rapido na barra do navegador
<img src="docs/screenshots/popup.png" alt="Popup rapido do Tomo" width="380" />

---

## Primeira instalação no computador

Se já usa o Tomo, siga o [guia de atualização](#atualizar) para manter o ID e os links.

Funciona no **Google Chrome**, **Brave**, **Microsoft Edge**, **Opera** e **Vivaldi** no computador:

### 1. Baixe e extraia o pacote pronto
1. Acesse a pagina de [**Releases do Tomo**](https://github.com/LucasCamy/tomo/releases/latest).
2. Em **Assets** (no fim da nota da versao), clique em **`tomo-chrome-instalar-v*.zip`** (ID fixo a partir de 1.5.0) da versão desejada, evitando os pacotes de código-fonte para baixar.
3. Clique com o botao direito no arquivo `.zip` baixado e escolha **Extrair Tudo...** (*Extract All*).
4. Salve a pasta extraida em um local fixo do seu PC (por exemplo: `Documentos/Tomo`).
   > **Importante:** nao apague nem mova essa pasta depois de instalar, pois o navegador carrega a extensao diretamente dela.

### 2. Carregue no seu navegador
1. Abra uma nova aba, digite o endereco abaixo conforme seu navegador e aperte `Enter`:
   - **Chrome:** `chrome://extensions/`
   - **Edge:** `edge://extensions/`
   - **Brave:** `brave://extensions/`
2. Ative a chave **Modo do desenvolvedor** (*Developer mode*), que fica no canto superior direito (ou esquerdo, no Edge).
3. Clique no botao **Carregar sem compactacao** (*Load unpacked*).
4. Selecione a pasta que voce extraiu (certifique-se de selecionar a pasta que tem o arquivo `manifest.json` diretamente dentro dela).

### 3. Fixe o icone na barra para usar em 1 clique
1. Clique no icone de **quebra-cabeca** (Extensoes) no canto superior direito do navegador.
2. Clique no icone de **alfinete (Fixar)** ao lado de **Tomo · Estante Visual de Links**.
3. Pronto! Agora basta clicar no icone do **Tomo** em qualquer site para salvar ou apertar `Alt+Shift+S`.

---

## Chrome Web Store (rascunho não listado)

Para gerar o pacote da loja, use `npm run pack:store`. Envie apenas `release/tomo-cws-v*.zip` ao item existente. O comando `npm run pack` continua gerando só os dois pacotes de instalação manual. Veja a [configuração de distribuição e login](docs/adr/0027-chrome-web-store.md).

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

<a id="atualizar"></a>

## Atualizar sem perder o acesso à estante

**O ID define qual arquivo baixar.** [Confira a tabela com os dois downloads e o passo a passo](docs/instalacao.md).

1. **Guarde a estante.** No perfil do Chrome em que usa o Tomo, abra a estante com `Alt+Shift+O`. Anote os totais de abas e links. Abra **Configurações → Versão → Exportar backup JSON** (ou **Exportar** na barra lateral). Confira se o arquivo foi salvo fora da pasta do Tomo.
2. **Consulte a versão.** Em **Configurações → Versão**, clique em **Verificar nova versão**. Se aparecer **Você já usa a versão publicada**, não é preciso atualizar. Se houver uma atualização, anote o ID exibido no painel.
3. **Baixe um ZIP.** Para a 2.12.1, clique em **Baixar ZIP instalar v2.12.1** ou **Baixar ZIP atualizar v2.12.1**, conforme o painel oferecer. Se o painel antigo não tiver esse botão, confira o ID e use a [tabela de downloads](docs/instalacao.md#qual-arquivo-baixar).
4. **Substitua os arquivos.** Em `chrome://extensions/`, ative **Modo do desenvolvedor** e confira a pasta em **Detalhes** do Tomo. Guarde uma cópia dessa pasta. Extraia o ZIP em uma pasta temporária. Copie todo o conteúdo extraído para a **mesma pasta** usada pelo Chrome, aceitando substituir os arquivos. O novo `manifest.json` deve ficar exatamente onde estava o antigo. Evite criar uma subpasta. O painel não extrai o ZIP sozinho.
5. **Recarregue o Tomo.** Volte a **Configurações → Versão**, marque **Já substituí os arquivos na pasta original** e clique em **Recarregar extensão**. Na 2.2.0, use **Aplicar e recarregar extensao**. Se você vem da 2.9.0 ou anterior, entre uma vez no Social para iniciar a sessão de até 30 dias.
6. **Confira o resultado.** Abra a estante, confirme a versão indicada no painel, o mesmo ID, os totais, as capas e os capítulos. Se tudo estiver certo, guarde o JSON. Não é necessário importá-lo.

**Não encontrou o painel ou ele fechou?** Após substituir os arquivos, abra `chrome://extensions/` e clique na seta circular **Recarregar** do cartão existente. Durante uma atualização, evite **Remover** e **Carregar sem compactação**.

Uma instalação pela loja ou em outra pasta pode receber outro ID. Trate-a como um navegador separado. Mantenha a antiga até conferir todos os registros na nova.

## Sincronizar com o celular

Na extensão, abra **Contas e backup → Drive → Conectar Google**. Confira a conta do perfil do Chrome e os totais, depois escolha **Ativar sincronização direta**. A extensão verifica alterações aproximadamente uma vez por minuto com o Chrome em execução. No celular, abra [Tomo Web](https://tomo.cloudlane.com.br/) e use **Contas e backup → Drive** com a mesma conta, sem código. A PWA precisa estar aberta e autorizada para atualizar a própria cópia.

**Capas offline** ficam dentro da estante e do JSON. Para converter endereços de imagens antigas, use **Drive → Incorporar capas externas** no Chrome e confira os domínios pedidos. Se um site recusar o acesso, edite o cartão e escolha uma imagem do dispositivo.

**Não apareceu Conectar Google?** O login nativo requer Chrome com um ID registrado. O ZIP de atualização sem chave mantém os IDs por pasta. Para outros IDs, continue com **Parear pelo Tomo Web** ou migre sem sobrescrever a pasta antiga. Exporte o JSON, extraia o ZIP **instalar** em outra pasta e carregue essa instalação em paralelo. Em uma estante nova e vazia, importe o JSON usando **Substituir** para preservar até cartões distintos que apontem para a mesma URL. Confira os links antes de desativar a versão antiga. Se já usa a sincronização, confirme a última troca na instalação antiga e conecte a nova à mesma conta. Veja [limites, recuperação e privacidade](docs/google-drive.md).

---

## Principais Recursos

- **Salvamento e reconhecimento inteligente:**
  - **Capas offline resilientes (WebP):** a imagem `og:image` do site e capturada e comprimida localmente dentro da propria origem da aba ativa (evitando bloqueios de hotlink do Cloudflare ou links quebrados se o leitor mudar de servidor).
  - **Envio do computador e colar capa:** botao para enviar imagem de capa do PC e suporte a colar (`Ctrl+V`) direto no formulario.
  - **Limpeza avancada de titulos:** remove automaticamente sufixos de leitores e scans (`- Scan`, marcas de site e tracos soltos), mantendo o nome limpo da obra.
  - Detecta automaticamente o capitulo ou episodio pelo titulo/URL (`Cap. 142`, `Cap. 375.5`, `Ep. 08`).
  - Se voce ja salvou uma obra no `Cap. 142` e abrir o popup lendo o `Cap. 148`, o Tomo reconhece a obra e oferece **Atualizar parada** em 1 clique sem duplicar card.
  - Opcao **Salvar e fechar** para guardar onde parou e ja fechar a aba do navegador na hora.
- **Badge inteligente na barra e Menu de contexto (Botao direito):**
  - O icone do Tomo na barra do navegador mostra o numero do capitulo salvo para a aba ativa e acende em tom de destaque quando a pagina aberta estiver em um capitulo mais avancado do que o salvo.
  - Clique com o botao direito em qualquer pagina, link ou imagem:
    - *Salvar ou atualizar esta pagina no Tomo*
    - *Salvar link no Tomo em... (com submenu sincronizado com suas abas)*
    - *Usar esta imagem como capa no Tomo*
- **Estante visual organizada por abas:**
  - Crie, renomeie, escolha icones e reordene quantas abas/colecoes quiser (`Mangas`, `Leituras & Estudos`, `Para ver depois`, etc.).
  - **Controles no card:** alterne status de leitura (`Quero ler, Lendo, Em dia, Pausado, Concluído e Abandonado`) em 1 clique sobre o emblema do card e use os botoes `-1` e `+1` na pilula de capitulo.
  - **Guardar abas abertas:** importa varias abas abertas da janela do Chrome de uma so vez e fecha todas automaticamente.
  - Busca instantanea, filtros por status, ordenacao, modo Galeria ou Compacto e alternancia entre **Tema Escuro** e **Tema Claro**.
- **Troca de dominio em massa ("Trocar Dominio"):**
  - Quando um site de manga ou blog mudar de dominio (por exemplo, de `site.com` para `site.org`), atualize todos os links salvos daquele site de uma so vez pela janela de atualizacao, preservando capitulos, notas, capas e abas.
- **Backup 100% local e sincronizacao automatica (`.json`):**
  - Vincule um arquivo `tomo-backup.json` fixo no seu computador (por exemplo em `Documentos`, OneDrive ou Google Drive) para que toda mudanca na Estante atualize esse arquivo sozinha, sem gerar copias repetidas em `Downloads`.
  - Exporte ou importe backups a qualquer momento escolhendo entre **Mesclar** ou **Substituir**.
- **Verificacao de nova versao em 1 clique:**
  - Confira direto na Estante se saiu versao nova em GitHub Releases e recarregue a extensao em 1 clique apos atualizar a pasta.

---

## Atalhos de Teclado

### Em qualquer site no navegador (Globais)

| Atalho padrao | O que faz |
|---|---|
| `Alt+Shift+S` | Salva o site atual (ou atualiza o capitulo se ja estiver salvo) sem abrir o popup |
| `Alt+Shift+X` | Salva/atualiza o site atual e ja fecha a aba |
| `Alt+Shift+Q` | Abre o Popup rapido do Tomo |
| `Alt+Shift+O` | Abre ou foca a Estante completa |

> Voce pode personalizar qualquer tecla global acessando `chrome://extensions/shortcuts`.

### Dentro do Popup rapido

| Atalho | O que faz |
|---|---|
| `Enter` ou `Ctrl+Enter` | Confirma o salvamento ou atualizacao da parada |
| `Alt+Enter` | Salva/atualiza e fecha a aba atual |
| `Alt+Seta Cima / Baixo` | Soma `+1` ou diminui `-1` no numero do capitulo |
| `Alt+1` ate `Alt+9` | Escolhe rapidamente a aba de destino |

### Dentro da Estante

| Atalho | O que faz |
|---|---|
| `/` | Foca o campo de busca |
| `N` | Abre o modal de Novo link |
| `G` | Abre o modal de Guardar abas abertas |
| `0` | Mostra `Todos os links` |
| `1` ate `9` | Alterna entre suas abas na ordem da barra lateral |
| `?` | Abre o guia completo de atalhos |

---

## Privacidade e Seguranca

- **Armazenamento local:** o Tomo guarda a estante no navegador. A extensão pode carregar capas e ícones externos e visitar os sites durante uma auditoria solicitada. A consulta de nova versão no GitHub ocorre apenas ao clicar em **Verificar nova versao**, sem enviar credenciais nem links salvos (veja [ADR-0001](docs/adr/0001-sincronizacao-local-e-verificacao-de-atualizacao.md)).
- **Validacao local:** backups `.json` importados passam por validacao de estrutura e bloqueio de esquemas inseguros (aceitando apenas links `http://` e `https://`).

---

## Para Desenvolvedores (rodar pelo codigo-fonte e publicar Releases)

Pre-requisito: [Node.js 20+](https://nodejs.org/).

```bash
# 1. Clonar o repositorio e instalar dependencias
git clone https://github.com/LucasCamy/tomo.git
cd tomo
npm install

# 2. Rodar testes unitarios e verificacao de contraste WCAG AA
npm test
npm run verify:contrast

# 3. Gerar a pasta dist/ pronta para carregar em chrome://extensions
npm run build

# 4. Gerar tambem o pacote release/tomo-chrome-{atualizar,instalar}-vX.Y.Z.zip
npm run pack
```

### Como lancar uma nova versao publica no GitHub Releases
O repositorio ja possui **GitHub Actions** configurado em [`.github/workflows/release.yml`](.github/workflows/release.yml):
1. Atualize o campo `"version"` em `public/manifest.json` e `package.json` (ex.: `"1.2.0"`).
2. Faca commit e crie uma tag comecando com `v`:
   ```bash
   git add .
   git commit -m "chore: prepara versao 1.2.0"
   git tag v1.2.0
   git push origin main --tags
   ```
3. O GitHub vai rodar os testes automaticamente, gerar o `.zip` e publicar a nova pagina em **Releases** pronta para seus amigos baixarem!
