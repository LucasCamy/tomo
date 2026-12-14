# 0019 Registro pessoal de progresso

## Contexto
O estado atual do cartão não permite reconstruir o calendário de leitura. Usuários existentes precisam manter a biblioteca local e o JSON.

## Decisão
Adicionar campos opcionais ao cartão existente. Salvar até dez tags, uma avaliação inteira de um a cinco e os últimos cem registros datados de progresso não vazio. Manter alterações do cartão em uma transação. Mostrar as datas no fuso local. Aberturas de links e atualizações sem mudança de progresso não geram eventos. O histórico acompanha o cartão no JSON e na réplica privada. Apenas os campos sociais já permitidos entram na prévia de publicação.

## Alternativas e consequências
Uma tabela independente exigiria outro ciclo de sincronização e remoção. O limite por cartão contém o crescimento do arquivo. Clientes antigos podem rejeitar réplicas com os campos novos. Atualizar todos os dispositivos antes de sincronizar. Ao conciliar cartões de conteúdo idêntico, unir os históricos. Edições concorrentes incompatíveis continuam gerando cópias de conflito.
