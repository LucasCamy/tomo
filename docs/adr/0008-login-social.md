# ADR-0008 · Login Google do piloto

## Contexto

O participante pode usar a estante local e exportar JSON sem conta. Autorizar o Drive não concede identidade social. A instalação antiga e o pacote com ID fixo precisam continuar funcionando sem troca de ID.

## Decisão

O dashboard oferece uma aba Social separada. A PWA abre uma janela e só aceita a resposta dessa janela na mesma origem. A extensão usa chrome.identity.launchWebAuthFlow e confere o retorno chromiumapp.org do próprio ID. Cada entrada usa um verificador aleatório PKCE S256. O Nginx fixa o provedor, as três opções de retorno, a troca de código e a saída local. A API de dados e as rotas administrativas permanecem internas.

O Supabase usa um cliente Web específico do projeto Tomo, com retorno em /auth/v1/callback. A migração 002 exige um convite por resumo do e-mail no cadastro. Para criar uma sessão, exige convite ativo e identidade Google com e-mail confirmado. Cria o participante na mesma transação. A lista de convites fica fora do esquema da API.

O painel guarda apenas o token de acesso social e o e-mail em memória por até uma hora. Descarta tokens do provedor e de renovação. O painel não importa módulos de sincronização nem lê links. O worker da PWA não guarda respostas de autenticação. Sair solicita revogação da sessão local e limpa o estado mesmo offline. Um JWT emitido pode continuar válido até expirar.

## Alternativas

Reaproveitar o token do Drive vincularia permissões independentes. Guardar uma sessão renovável no disco permitiria login persistente, mas amplia o impacto do acesso local às credenciais. O piloto usa sessões curtas.

## Consequências

Recarregar ou fechar a aba exige nova entrada. A remoção de um convite impede novas sessões. Para desligar um participante, encerrar também as sessões no servidor e revisar a exclusão dos dados e das cópias. O piloto não expõe publicação, perfis públicos ou lista de usuários. Ver o [guia operacional](../../k8s/social/README.md).
