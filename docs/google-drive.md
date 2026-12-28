# Google Drive opcional no Tomo

A sincronização é opcional. Sem ativação o Tomo mantém o uso local e o JSON. O projeto OAuth do Tomo está em produção para contas externas desde 13 de dezembro de 2026. Não é necessário cadastrar e-mails de testadores. Cada pessoa autoriza o acesso à pasta privada do Tomo na própria conta. A verificação de marca do Google é separada e o consentimento pode exibir o domínio em vez do nome do app. Confira a [apresentação](https://tomo.cloudlane.com.br/sobre.html) e a [política de privacidade](https://tomo.cloudlane.com.br/privacidade.html).

## Atualização de dispositivos

Na 2.12.0, as cópias pessoais incluem o endereço de origem para que **Já salvo** acompanhe a obra. Atualize a extensão em todos os computadores e reabra a PWA online antes de sincronizar. Uma versão antiga pode recusar o novo campo. As fixações e as novidades das estantes recebidas sincronizam pela conta do Social. A autorização de publicação automática permanece no dispositivo.

Antes de usar notas em estrelas, etiquetas ou os novos estados da 2.5.0, exporte um JSON e atualize o Tomo em cada computador. Reabra a PWA online. Clientes anteriores podem recusar uma réplica com campos desconhecidos. Atualize esses clientes antes de tentar sincronizar novamente. O histórico registra mudanças no progresso salvo e acompanha o cartão na cópia do Drive. A conta social não recebe esses registros.

## Conexão direta a partir da versão 1.5.0

No perfil do Google Chrome com a conta desejada, abra **Drive e manutenção → Drive → Conectar Google**. Confira a conta e confirme **Ativar sincronização direta**. No celular, conecte a mesma conta no Tomo Web sem informar um código. A extensão consulta o Drive a cada minuto com o Chrome em execução, inclusive com a página web fechada. A suspensão do computador pode atrasar as mudanças. **Sincronizar agora** antecipa a consulta. Se o Google pedir nova autorização, use **Reconectar Google**. Desativar interrompe as consultas e preserva as cópias locais e remotas.

Ao migrar do pareamento, a ativação direta invalida o código antigo. Se a web ainda tentar consultar a extensão, desative a sincronização na web e reative sem código. Em perfis com outro ID, use o [guia de atualização](../README.md#atualizar). Na extensão, **Incorporar capas externas** solicita permissão temporária apenas para os domínios das imagens listadas, sem cookies ou referência da página. Imagens indisponíveis conservam o endereço. O JSON e o Drive incluem as capas incorporadas.

Use clientes OAuth do tipo Extensão do Chrome no mesmo projeto da PWA, com o escopo drive.appdata. O cliente em public/manifest.json atende ao ID original registrado, e o empacotador fornece a chave pública e o cliente do ID fixo. Para o ID da loja, `npm run pack:store` injeta o cliente de `src/lib/store.json` sem incluir a chave dos ZIPs. Apenas o Chrome administra as credenciais de login nativo.

## Alternativa com pareamento na web

1. No computador, abra a extensão 1.4 ou posterior, escolha **Drive e manutenção → Drive → Gerar código de pareamento**. Copie o código. Ele vale dez minutos para iniciar o vínculo. Não compartilhe.
2. Abra [Tomo Web](https://tomo.cloudlane.com.br/) no mesmo perfil, em uma janela normal. Se a nova interface não aparecer, feche as abas antigas do Tomo Web e abra novamente. Entre em **Backup e manutenção → Drive → Carregar conexão com o Google → Escolher conta para sincronizar**.
3. Confira a conta e as contagens da web e da sincronização. As cópias manuais e os links ainda não pareados da extensão não entram nessa contagem. Cole o código e confirme. Se precisar parear depois, use **Parear extensão** na web. Para usar só a web, deixe o código vazio.
4. No celular, repita a conexão na PWA com a mesma conta, sem código. Em outro computador use um código gerado pela extensão daquele perfil.
5. A página consulta o Drive e a extensão a cada 45 segundos quando o navegador permite. Uma alteração na PWA, o retorno da rede ou o foco da janela antecipam a consulta. O navegador pode suspender abas. É preciso manter a PWA aberta e autorizada no computador para integrar a extensão. Com a reconexão de até 30 dias, a PWA retoma a sincronização ao abrir. Se o Google não conceder renovação ou revogar o acesso, reconecte. **Sincronizar agora** força a consulta.
6. Em **Desativar sem apagar dados**, a PWA para de sincronizar. Na extensão, **Desparear** invalida o vínculo local. Nenhuma opção remove cópias do Drive. A conta original permanece associada à estante para impedir troca acidental. Use perfis separados para contas diferentes.

## Preservação dos dados

O Tomo guarda localmente um JSON anterior à primeira ativação em cada origem. Baixe-o pela guia Drive. Faça também suas próprias exportações. Para restaurar, pause a sincronização e confira a cópia antes de importar. Substituir o JSON local não limpa os dados remotos. Uma nova conexão pode trazer de volta registros remotos.

A sincronização une os registros por ID. Dois registros distintos com a mesma URL são preservados. Exclusões de itens já sincronizados se propagam. Se um aparelho editar o link enquanto outro exclui, prevalece a edição. Duas edições simultâneas diferentes podem criar um segundo cartão para revisão. Uma cópia manual antiga não é importada automaticamente. Para incluí-la use a leitura manual e confirme a mesclagem.

## Configuração do proprietário

1. Entre no [Google Cloud Console](https://console.cloud.google.com/) e crie ou selecione o projeto **Tomo**. Confira o projeto selecionado em cada tela.
2. Abra [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) e clique em **Ativar**.
3. Acesse [Google Auth Platform](https://console.cloud.google.com/auth/overview). Em **Branding**, informe o nome Tomo, o e-mail de suporte e o contato. Para uma conta pessoal escolha público **Externo**. Se estiver criando um projeto separado para desenvolvimento, mantenha-o em teste e cadastre seu e-mail em [Público → Usuários de teste](https://console.cloud.google.com/auth/audience).
4. Em [Acesso a dados](https://console.cloud.google.com/auth/scopes), adicione apenas `https://www.googleapis.com/auth/drive.appdata`. Essa permissão limita o acesso à pasta privada do aplicativo.
5. Em [Clientes](https://console.cloud.google.com/auth/clients), crie um cliente **Aplicativo da Web** com nome **Tomo Web**. Em **Origens JavaScript autorizadas**, adicione `https://tomo.cloudlane.com.br` sem caminho. Opcionalmente adicione `http://localhost:4174` para testes. O fluxo de token via janela do navegador não usa URI de redirecionamento.
6. Copie somente o ID público terminado em `.apps.googleusercontent.com`. Guarde qualquer segredo fora do código, do navegador e das conversas. O pareamento atual usa somente o cliente web.

Consulte a documentação do Google para [configuração do consentimento](https://developers.google.com/workspace/guides/configure-oauth-consent), [cliente web](https://developers.google.com/workspace/drive/api/quickstart/js) e [pasta de dados do app](https://developers.google.com/workspace/drive/api/guides/appdata).

## Habilitação e teste

Configure o ID público como variável de repositório do GitHub Actions `TOMO_GOOGLE_CLIENT_ID` e execute o workflow **Publicar Tomo Web no GHCR** na main. O Docker usa o argumento `VITE_TOMO_GOOGLE_CLIENT_ID`. Para testar na prévia, defina essa variável de ambiente antes de `npm run build:web` e rode `npm run preview:web`. Remover a variável e gerar nova imagem desativa a integração nas novas versões. Uma versão offline anterior pode permanecer em uso até ser atualizada.

1. Feche todas as janelas do Tomo após o download da atualização e reabra o app. Use uma estante de teste e exporte o JSON antes de mesclar.
2. Abra **Backup e manutenção → Drive**. A biblioteca de autenticação só é solicitada ao clicar em **Carregar conexão com o Google**. Escolha **Revisar cópia para envio** e confirme o envio na conta desejada.
3. Em outro perfil, escolha a mesma conta e leia a última cópia. Confira a prévia e teste cancelar antes de mesclar. Valide links, capítulos, notas e capas após reabrir.
4. Teste também cancelamento do login, ausência de rede e outra conta sem cópias. O Tomo não grava tokens do Drive em IndexedDB, JSON ou cache offline.

Cada envio manual cria um novo JSON com todos os links, capas, progresso e notas. As cópias consomem espaço na conta e não recebem criptografia adicional do Tomo. Mesclar preserva os itens locais ausentes na cópia e atualiza links por ID ou URL conforme a data de edição. Exclusões não se propagam. A autorização da conta pode ser revista nas [conexões do Google](https://myaccount.google.com/connections).

## Renovação da PWA

O cliente Web precisa da origem HTTPS exata da PWA. No primeiro deploy, rode `pwsh -File scripts/configurar-drive.ps1` com o contexto do homelab. O script cria o Secret uma única vez. Preserve a chave do cookie ao atualizar. Publique o serviço antes da imagem web e repita ao alterar o script.

```powershell
kubectl -n tomo create configmap tomo-drive-auth --from-file=drive.mjs=scripts/drive.mjs --dry-run=client -o yaml | kubectl apply -f -
kubectl apply -f k8s/deploy.yaml
kubectl -n tomo rollout restart deployment/tomo-web
kubectl -n tomo rollout status deployment/tomo-web
```
