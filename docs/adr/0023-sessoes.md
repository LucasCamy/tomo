# 0023. Sessões independentes nos dispositivos de confiança

## Contexto

A sessão em memória da decisão 0008 exigia login após recarga. O Drive Web também dependia de nova autorização ao expirar o acesso.

## Decisão

O Social guarda a credencial rotativa do Supabase e o e-mail no IndexedDB do perfil por até 30 dias desde a entrada, salvo escolha por sessão de aba. Web Locks serializa renovações e BroadcastChannel propaga saídas. O limite é do cliente. Tokens de acesso permanecem em memória. O JSON e a réplica não incluem a sessão.

O Chrome gerencia o Drive nativo. Na PWA, o serviço no mesmo pod troca códigos Google de drive.appdata e guarda a renovação em cookie HttpOnly cifrado por até 30 dias após confirmação. Uma identificação aleatória associa o cookie ao perfil local. A identidade do Drive é conferida antes de sincronizar. Os dados da estante seguem diretamente ao Drive.

## Alternativas e consequências

Manter apenas memória perde a sessão ao recarregar. Centralizar as estantes no servidor ampliaria o acesso a dados. O serviço precisa proteger o Secret e processa credenciais do Drive. Acesso ao perfil local ou scripts comprometidos podem usar sessões ativas. Revogação, limpeza de dados ou troca de chave podem exigir nova entrada. Sem configuração do serviço, a PWA oferece acesso temporário.
