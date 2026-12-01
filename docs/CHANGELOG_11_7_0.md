# Salão.gestão 11.7.0 — Financeiro analítico

**Tipo:** MINOR (melhoria funcional compatível).  
**Base:** 11.6.0. **Banco:** IndexedDB `salao_gestao`, versão nativa **1**, schema **2** — sem migration, sem store nova.  
**Formato `.salaobackup`:** v1, sem mudança.  
**Service worker e manifest:** sem mudança de comportamento; build atualiza lista de cache e hashes.

## Objetivo

Transformar a tela Financeiro em um painel de análise gerencial, reaproveitando os registros existentes de atendimentos, pagamentos/estornos e despesas. Nenhum lançamento é criado, alterado ou reclassificado pela análise.

## Indicadores

- **Recebimentos brutos:** soma dos lançamentos do tipo recebimento no período, pela data do lançamento.
- **Estornos:** soma separada dos lançamentos do tipo estorno no período, também pela data do lançamento.
- **Recebido líquido:** recebimentos brutos menos estornos.
- **Despesas registradas:** despesas pela data registrada e dentro do período.
- **Resultado do período:** recebido líquido menos despesas registradas. É uma visão gerencial de caixa, não lucro contábil nem DRE.
- **A receber:** saldo em aberto de todos os atendimentos pendentes/parciais, independentemente do período escolhido (o cartão deixa isso explícito).
- **Ticket médio realizado:** média do valor dos atendimentos com situação Realizado, usando a data do atendimento e não a data do pagamento.
- **Cancelamentos e faltas:** contagens pela data do atendimento.

## Gráficos

1. **Recebido líquido × despesas × resultado:** colunas agrupadas por intervalo, com eixo que aceita resultado negativo.
2. **Evolução dos recebimentos brutos:** linha por dia, semana ou mês.
3. **Recebimentos por forma de pagamento:** rosca, considerando entradas brutas; estornos permanecem identificados separadamente.
4. **Despesas por categoria:** barras horizontais, ordenadas por valor.
5. **Frequência de atendimentos por dia da semana:** colunas, considerando apenas atendimentos Realizados e a data do serviço.

Dias/intervalos sem movimento são mantidos com zero nas séries, para não distorcer a leitura temporal. A semana começa na segunda-feira; primeira e última semanas são recortadas ao período selecionado.

## Filtros e comparativos

- Hoje, últimos 7 dias, últimos 30 dias, mês atual, mês anterior, ano atual e ano anterior.
- Intervalo personalizado com datas inicial/final validadas.
- Agrupamento diário, semanal ou mensal.
- Comparação com o intervalo imediatamente anterior, com a mesma quantidade de dias. Percentual não é exibido quando a base anterior é zero ou negativa; a diferença absoluta continua visível.

## Implementação e integridade

- Nova agregação pura em `js/data/financeiro_analise.js`, testável sem abrir o IndexedDB.
- `Fin.analise()` lê atendimentos, pagamentos e despesas uma vez; quando solicitado, calcula o período anterior a partir da mesma leitura.
- Nova visualização de colunas agrupadas em `js/charts.js`; gráficos existentes permanecem compatíveis.
- Tela Financeiro mantém as abas Recebimentos e Pendências.
- Valores permanecem em centavos durante os cálculos.
- Nenhuma alteração em migrations, `database.js`, `backup.js`, esquema do backup, permissões ou lançamentos existentes.
- Resultado é rotulado como visão gerencial de caixa para não ser confundido com lucro contábil.

## Testes

- `tests/unit/financeiro_analise.test.js`: totais, estornos, categorias, formas, ticket, frequência, zero-fill, semanas parciais, meses que cruzam o ano, intervalo anterior, datas inválidas e ausência de mutação.
- `tests/e2e/financeiro_analitico.test.js`: valores exibidos na tela, cinco SVGs, comparação, filtros anual/personalizado e agrupamentos.

