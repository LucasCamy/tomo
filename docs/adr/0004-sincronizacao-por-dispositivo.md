# ADR-0004 · Sincronização opcional por dispositivo

Decisão adotada na versão 1.4.0.

## Contexto

A extensão é distribuída por ZIP. Mudar a identidade de uma instalação existente pode separar o usuário do seu IndexedDB. A [ADR-0003](0003-pwa-e-drive-opcional.md) introduziu cópias manuais na pasta do app no Drive. A nova necessidade é sincronizar alterações sem tornar o login obrigatório.

## Decisão

A PWA coordena as trocas com o Google Drive enquanto aberta e autorizada. A integração depende da variável de build e de confirmação do usuário em cada perfil. A autorização usa somente drive.appdata e fica em memória. A conta é identificada pelo permissionId do Drive. A sessão não é retomada automaticamente quando o navegador perde o token.

A extensão mantém o ID e as permissões anteriores. Somente a página principal da origem HTTPS do Tomo pode abrir o canal externo. O usuário gera um segredo aleatório na extensão e o informa na web no mesmo perfil. O segredo expira em dez minutos antes do primeiro uso e se transforma em uma credencial local persistente após o pareamento. Desparear invalida a credencial na extensão. A página autorizada recebe dados da estante para mesclar e enviar diretamente ao Drive. O homelab serve arquivos estáticos. O token OAuth não passa à extensão.

A primeira ativação em cada origem preserva uma cópia local da estante em meta. O protocolo tomo-sync-1 usa um arquivo por navegador web, separado dos JSON manuais. Cada registro tem um vetor de versões e exclusões deixam marcadores. O commit relê os dados na mesma transação IndexedDB que atualiza a réplica. Não há substituição global da estante na sincronização. O arquivo JSON v1 permanece portátil e sem credenciais.

## Alternativas

Forçar uma chave de extensão comum alteraria a identidade de instalações por pasta. Um arquivo compartilhado com sobrescrita concorrente pode perder dados. Um serviço central de renovação de tokens exigiria confiar segredos ao servidor e mudar a política de operação local.

## Consequências

Consultas em intervalos de 45 segundos e ao receber eventos locais. Abas suspensas podem atrasar a sincronização. Sem a página no computador não ocorre troca com a extensão. As alterações persistem localmente e são reconciliadas ao reconectar. Edições divergentes geram cartões separados. A exclusão concorrente com edição privilegia a edição. Não se compactam marcadores de exclusão nesta versão. Cada réplica contém a estante completa, incluindo capas. O custo em espaço cresce com a quantidade de perfis e a sincronização exige espaço para uma cópia de recuperação. O vínculo de conta é conservador e a troca de conta exige outro perfil.
