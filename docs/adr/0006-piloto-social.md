# ADR-0006 · Piloto social privado

## Contexto

A ADR-0005 trata da sincronização privada. Um convite não deve expor uma réplica, os identificadores locais, as notas nem as credenciais do Drive. A primeira entrega deve funcionar sem servidor e permitir validar a seleção antes de enviar qualquer dado.

## Decisão

A prévia é uma cópia em memória. Somente nome da coleção, título e endereço HTTP ou HTTPS entram no texto. O usuário escolhe os cartões e pode editar a cópia. Descartar parâmetros e fragmentos reduz exposição, mas pode quebrar links e não protege segredos no caminho. A prévia permite conferir o resultado antes de copiar.

No protótipo SQL, o administrador habilita participantes. Cada dono pode criar uma coleção para um único leitor, com até 50 pares de título e endereço em JSONB validado. O banco atribui o ID da cópia e obtém o dono da sessão. A segurança por linha permite leitura ao dono e ao leitor, com edição e exclusão pelo dono. Revogar significa excluir a cópia. A remoção de um participante também elimina as cópias relacionadas. Nenhuma função do navegador se conecta a esse banco nesta etapa.

## Alternativas

Permissões por item e múltiplos leitores exigiriam tabelas de concessões e regras de acesso adicionais. Compartilhar o backup inteiro revelaria campos privados. Uma URL pública permitiria acesso fora do grupo convidado.

## Consequências

Os testes usam PGlite e uma simulação de auth.uid() sem dados reais. Na etapa inicial, o modelo era local. A [ADR-0007](0007-supabase-privado.md) registra a implantação posterior. Antes de habilitar convites, preparar Auth e PostgREST separados do Drive, validar a sessão no servidor, definir retenção e backups, revisar a política de privacidade e repetir os testes pela API. Uma cópia manual de texto não tem controle de acesso nem revogação. Amizades, bloqueios, múltiplos leitores e comentários exigem nova revisão.
