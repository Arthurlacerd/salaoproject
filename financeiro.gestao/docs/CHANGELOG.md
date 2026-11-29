# Histórico de versões — FINANCEIRO.GESTÃO

Versionamento semântico (MAJOR.MINOR.PATCH). A versão vive em `js/versao.js` (fonte única).

## 1.0.0 — 2026-11-29

Primeira versão (V1). Banco nativo v1 · schema v1 · formato de backup v1.

**Funcionalidades**

- Receitas (recebidas/previstas, recorrente), despesas (variável/fixa, recorrente), categorias com ícone
  (criar, renomear, desativar; excluir só sem uso) e 16 categorias iniciais.
- Orçamento mensal por categoria com planejado × realizado. Situação dentro 🟢, próximo do limite 🟡 (alerta
  configurável, padrão 80%), ultrapassado 🔴 com excedente, e sem orçamento ⚠️. Prévia do impacto enquanto a despesa é
  digitada. Aviso de **despesa não planejada** com "Registrar mesmo assim". Nenhum gasto é bloqueado.
- Cópia dos limites do mês anterior, que nunca sobrescreve limites já definidos.
- Início: saldo atual, reservado em metas, comprometido com o orçamento e **disponível**; resumo do mês; categorias.
- Metas e reservas: objetivo, valor guardado (por movimentações guardar/retirar), progresso, prazo e quanto guardar
  por mês.
- Relatórios: fechamento mensal (acima, dentro e sem planejamento), receitas × despesas em 6 meses, evolução do saldo
  e despesas por categoria, cada um com tabela equivalente.
- Histórico de lançamentos com filtros (período, tipo, categoria, valor, situação) e de alterações, com antes e depois.
- Backup `.financeirobackup` com checksum SHA-256 canônico, validação completa, restauração com confirmação, cópia de
  segurança automática e desfazer.
- Diagnóstico: banco, IndexedDB, integridade dos dados, service worker, cache, atualização, armazenamento e backup, com
  relatório sem dados pessoais.
- Configurações: moeda, início do mês financeiro, alerta, saldo inicial e lembrete de backup.
- PWA offline com cache por versão conferido por SHA-256 e atualização só a pedido, com cópia antes. Convive com o
  Salão.gestão na mesma origem.

**Decisões registradas**

- Valores em centavos inteiros; datas como texto `AAAA-MM-DD`; nenhum `innerHTML`; CSP estrita; sem dependências.
- `categoriaId` em vez de `categoria` nos registros: é o id da categoria, então renomear não altera lançamentos.
- "Saldo inicial" nas configurações, porque sem ele o "saldo atual" não bate com o banco de quem já tinha dinheiro antes
  do primeiro lançamento.
- Guardar numa meta não é despesa: o valor fica no saldo como "reservado".
