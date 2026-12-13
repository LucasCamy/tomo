# 0012. Cadastro social com Google verificado

## Contexto

A lista privada exigia uma intervenção por e-mail e também restringia pedidos de amizade e convites. A autorização do Drive e os dados locais precisam continuar independentes do cadastro.

## Decisão

A migração 006 substitui a lista de acesso da ADR 0008. O operador habilita novos cadastros explicitamente. A pausa impede novas contas e preserva o login de participantes existentes. Na criação de sessão e no acesso às operações sociais, o servidor exige identidade Google com e-mail verificado correspondente à conta confirmada. Suspender revoga as sessões e impede novas entradas. Os controles administrativos ficam fora da API. A aplicação continua limitando retornos OAuth à PWA e aos IDs registrados.

O banco limita cada conta a 200 amigos, 20 estantes de até 2 MiB e 50 leitores por publicação, incluindo convites pendentes. A contagem diária em UTC inclui 30 pedidos de amizade e 100 convites de leitura. O proxy limita tentativas de entrada. A exclusão pelo próprio titular exige sessão ativa e a confirmação EXCLUIR. A biblioteca local, o Drive e as cópias salvas por leitores ficam separados.

## Alternativas e consequências

Manter a lista manual impediria o cadastro livre. Abrir todos os provedores ou aceitar retornos OAuth arbitrários ampliaria os canais de entrada. A operação atual mantém apenas Google e permite pausar novas inscrições sem derrubar a comunidade. Contas distintas têm cotas independentes. Endereços compartilhados por proxies podem dividir o limite de entrada. Monitorar armazenamento, taxas de erro e denúncias. O procedimento de recuperação deve manter o cadastro pausado até revisar suspensões e exclusões posteriores ao backup.
