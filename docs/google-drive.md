# Google Drive opcional no Tomo

O piloto é exclusivo da web e depende de configuração. A versão padrão funciona sem conta. O piloto permite salvar uma cópia manual e ler a cópia mais recente. Ainda não há atualização automática, histórico navegável, remoção de cópias pelo Tomo ou sincronização com a extensão.

## Configuração do proprietário

1. Entre no [Google Cloud Console](https://console.cloud.google.com/) e crie ou selecione o projeto **Tomo**. Confira o projeto selecionado em cada tela.
2. Abra [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) e clique em **Ativar**.
3. Acesse [Google Auth Platform](https://console.cloud.google.com/auth/overview). Em **Branding**, informe o nome Tomo, o e-mail de suporte e o contato. Para uma conta pessoal escolha público **Externo**. Mantenha o app em teste e cadastre seu e-mail em [Público → Usuários de teste](https://console.cloud.google.com/auth/audience).
4. Em [Acesso a dados](https://console.cloud.google.com/auth/scopes), adicione apenas `https://www.googleapis.com/auth/drive.appdata`. Essa permissão limita o acesso à pasta privada do aplicativo.
5. Em [Clientes](https://console.cloud.google.com/auth/clients), crie um cliente **Aplicativo da Web** com nome **Tomo Web**. Em **Origens JavaScript autorizadas**, adicione `https://tomo.cloudlane.com.br` sem caminho. Opcionalmente adicione `http://localhost:4174` para testes. O fluxo de token via janela do navegador não usa URI de redirecionamento.
6. Copie somente o ID público terminado em `.apps.googleusercontent.com`. Guarde qualquer segredo fora do código, do navegador e das conversas. A extensão precisará de um cliente próprio em etapa futura.

Consulte a documentação do Google para [configuração do consentimento](https://developers.google.com/workspace/guides/configure-oauth-consent), [cliente web](https://developers.google.com/workspace/drive/api/quickstart/js) e [pasta de dados do app](https://developers.google.com/workspace/drive/api/guides/appdata).

## Habilitação e teste

Configure o ID público como variável de repositório do GitHub Actions `TOMO_GOOGLE_CLIENT_ID` e execute o workflow **Publicar Tomo Web no GHCR** na main. O Docker usa o argumento `VITE_TOMO_GOOGLE_CLIENT_ID`. Para testar na prévia, defina essa variável de ambiente antes de `npm run build:web` e rode `npm run preview:web`. Remover a variável e gerar nova imagem desativa a integração nas novas versões. Uma versão offline anterior pode permanecer em uso até ser atualizada.

1. Feche todas as janelas do Tomo após o download da atualização e reabra o app. Use uma estante de teste e exporte o JSON antes de mesclar.
2. Abra **Backup e manutenção → Drive**. A biblioteca de autenticação só é solicitada ao clicar em **Carregar conexão com o Google**. Escolha **Revisar cópia para envio** e confirme o envio na conta desejada.
3. Em outro perfil, escolha a mesma conta e leia a última cópia. Confira a prévia e teste cancelar antes de mesclar. Valide links, capítulos, notas e capas após reabrir.
4. Teste também cancelamento do login, ausência de rede e outra conta sem cópias. O Tomo não grava tokens em IndexedDB, JSON ou cache offline.

Cada envio cria um novo JSON com todos os links, capas, progresso e notas. As cópias consomem espaço na conta e não recebem criptografia adicional do Tomo. Mesclar preserva os itens locais ausentes na cópia e atualiza links por ID ou URL conforme a data de edição. Exclusões não se propagam. A autorização da conta pode ser revista nas [conexões do Google](https://myaccount.google.com/connections).
