# Salão.gestão 11.18.0 — CMD-003: corrigir a data de um recebimento

## Diagnóstico

Um atendimento de outubro teve o Pix registrado com a data do dia. Nenhum caminho existente corrigia isso sem perder histórico:

- `Fin.corrigirDataLancamento` (11.4) só aceita lançamentos com data **inválida**. Isso é de propósito e está coberto por `tests/e2e/integridade.test.js`, que continua valendo.
- Lançamentos financeiros não têm edição; a cliente e o atendimento não podem ser excluídos (histórico financeiro).

Os relatórios (`Fin.resumo` e `Fin.analise`) leem a data de cada lançamento. Corrigir só a data do recebimento basta para o valor passar a ser contado no dia certo: a situação e o recebido do atendimento não dependem da data.

## Solução

### Camada de dados

`js/data/financeiro.js`: nova função `corrigirDataRecebimento(id, nova, { dataLida, motivo })`.

- **Permissão:** só o administrador (`dados.gerir` + perfil `admin`), a mesma regra da correção de 11.4.
- **Validação da nova data:**
  - data real na faixa de operação (`validarData`);
  - não pode ser depois de hoje;
  - diferente da data gravada.
- **Motivo obrigatório:** de 5 a 200 caracteres.
- **Lançamentos aceitos:**
  - recebimentos com data válida, inclusive parciais, um de cada vez;
  - **estornos são recusados** nesta versão (escopo inicial);
  - lançamento com data inválida é recusado e encaminhado para a revisão de registros inválidos.
- **Coerência com estornos:** a nova data não pode deixar um estorno do mesmo atendimento antes do dinheiro que ele devolve (saldo acumulado em ordem de data nunca negativo).
- **Concorrência:** `dataLida` é **obrigatória** e é a data que a tela mostrou; sem ela (ausente, vazia ou inválida) a chamada é recusada antes de abrir a transação. Se ela mudou em outra aba, o erro é `CONFLITO_EDICAO` e nada é gravado. Lançamento inexistente também resulta em conflito (excluído).
- **Atomicidade:** uma transação `pagamentos` + `auditoria`.
  - Grava `{ ...lançamento, data: nova }`: valor, tipo, forma, observação, atendimento e `criado_em` iguais.
  - Atendimento e cliente não são lidos para escrita.
- **Auditoria:** `acao: "correcao"`, `entidade: "pagamento"`, `campo: "data"`, valor anterior e novo, e um resumo com valor, forma, atendimento e motivo.

### Tela

Detalhe do atendimento, `js/ui/views.js`:

- Para o administrador, cada recebimento com data válida ganha o botão **Corrigir data**.
- O fluxo usa os diálogos do DS11, nesta ordem:
  1. data correta, com limite máximo de hoje;
  2. motivo;
  3. confirmação mostrando a data anterior e a nova.
- O histórico do atendimento passa a mostrar também as auditorias dos lançamentos dele.
- Estornos e perfis sem permissão não veem o botão.

Sem mudança de banco (1), de schema (2), de backup, de permissões ou de stores.

## Testes

Novo arquivo `tests/e2e/correcao_recebimento.test.js` (Chromium, 9 testes):

1. Correção válida: só a data muda; atendimentos, clientes e outros lançamentos idênticos; auditoria +1 com data anterior, nova e motivo.
2. Indicadores: o recebimento sai de dezembro e entra em outubro em `resumo` (total, por dia, por forma) e na série mensal de `analise`; o a receber não muda.
3. Recusas sem gravar nada: data impossível, fora da faixa, futura, igual, motivo curto, lançamento inexistente, conflito de outra aba.
4. Recepção e funcionário não podem corrigir; a recepção não vê o botão.
5. Parcial: corrige uma de duas parcelas; o recebido e a situação Parcial não mudam.
6. Estornos: estorno recusado; o recebimento não pode ir para depois do estorno; antes dele pode.
7. Falha transacional forçada na auditoria: a data do lançamento não muda; sem a falha, grava.
8. Tela: fluxo completo; cancelar no meio não grava; o histórico mostra a correção; nenhum erro de JavaScript.
9. Regressão: `corrigirDataLancamento` continua recusando data válida.

## Riscos e limitações

- **Estornos** não podem ser corrigidos (decisão de escopo). Se for preciso, a mesma função pode ser estendida com a regra de saldo já implementada.
- **Relatórios e cópias:** a correção muda relatórios de períodos já consultados ou exportados. Cópias de segurança anteriores guardam a data antiga, e restaurá-las desfaz a correção (como qualquer alteração).
- **Autenticação:** o administrador é identificado pela sessão local (proteção contra uso casual, como o resto do app).

## Arquivos

- `js/data/financeiro.js`
- `js/ui/views.js`
- `tests/e2e/correcao_recebimento.test.js` (novo)
- `js/versao.js`, `package.json`, `README.md`, `docs/CHANGELOG_11_18_0.md`
