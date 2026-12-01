import { test } from "node:test";
import assert from "node:assert/strict";
import { agruparFinanceiro, intervaloAnterior } from "../../js/data/financeiro_analise.js";

const de = "2026-11-02", ate = "2026-11-08";
const atendimentos = [
  { id: 1, data: "2026-11-02", status_atendimento: "Realizado", valor_centavos: 10000, valor_recebido_centavos: 5000, status_pagamento: "Parcial" },
  { id: 2, data: "2026-11-03", status_atendimento: "Realizado", valor_centavos: 20000, valor_recebido_centavos: 10000, status_pagamento: "Parcial" },
  { id: 3, data: "2026-11-04", status_atendimento: "Cancelado", valor_centavos: 50000, valor_recebido_centavos: 0, status_pagamento: "Cancelado" },
  { id: 4, data: "2026-11-05", status_atendimento: "Falta", valor_centavos: 7000, valor_recebido_centavos: 0, status_pagamento: "Pendente" },
  { id: 5, data: "2026-11-08", status_atendimento: "Realizado", valor_centavos: 15000, valor_recebido_centavos: 0, status_pagamento: "Pendente" },
  { id: 6, data: "2026-12-01", status_atendimento: "Realizado", valor_centavos: 9000, valor_recebido_centavos: 0, status_pagamento: "Pendente" }
];
const pagamentos = [
  { id: 1, data: "2026-11-02", tipo: "recebimento", valor_centavos: 8000, forma_pagamento: "Pix" },
  { id: 2, data: "2026-11-03", tipo: "recebimento", valor_centavos: 10000, forma_pagamento: "Dinheiro" },
  { id: 3, data: "2026-11-03", tipo: "estorno", valor_centavos: 2000, forma_pagamento: "Pix" },
  { id: 4, data: "2026-11-10", tipo: "recebimento", valor_centavos: 5000, forma_pagamento: "Crédito" },
  { id: 5, data: "data inválida", tipo: "recebimento", valor_centavos: 9000, forma_pagamento: "Pix" }
];
const despesas = [
  { id: 1, data: "2026-11-03", categoria: "Aluguel", valor_centavos: 3000 },
  { id: 2, data: "2026-11-08", categoria: "Manutenção", valor_centavos: 1500 },
  { id: 3, data: "2026-11-01", categoria: "Marketing", valor_centavos: 8000 }
];

test("totaliza recebimentos brutos, estornos, líquido, despesas e resultado sem misturar datas", () => {
  const r = agruparFinanceiro({ de, ate, atendimentos, pagamentos, despesas });
  assert.equal(r.recebidoBruto, 18000);
  assert.equal(r.estornos, 2000);
  assert.equal(r.recebidoLiquido, 16000);
  assert.equal(r.despesas, 4500);
  assert.equal(r.resultado, 11500);
  assert.equal(r.pagamentos.length, 3);
});
test("ticket médio considera somente atendimentos realizados na data do serviço", () => {
  const r = agruparFinanceiro({ de, ate, atendimentos, pagamentos, despesas });
  assert.equal(r.atendimentos, 5);
  assert.equal(r.realizados, 3);
  assert.equal(r.cancelados, 1);
  assert.equal(r.faltas, 1);
  assert.equal(r.ticketMedio, 15000);
});
test("pendências são globais e não se confundem com o período filtrado", () => {
  const r = agruparFinanceiro({ de, ate, atendimentos, pagamentos, despesas });
  assert.equal(r.pendentes, 4);
  assert.equal(r.aReceber, 39000);
});
test("distribuição por forma exclui estornos e lançamentos fora do período", () => {
  const r = agruparFinanceiro({ de, ate, atendimentos, pagamentos, despesas });
  assert.deepEqual(r.porForma, [{ label: "Dinheiro", valor: 10000 }, { label: "Pix", valor: 8000 }]);
});
test("despesas por categoria são ordenadas pelo valor", () => {
  const r = agruparFinanceiro({ de, ate, atendimentos, pagamentos, despesas });
  assert.deepEqual(r.porCategoria, [{ label: "Aluguel", valor: 3000 }, { label: "Manutenção", valor: 1500 }]);
});
test("frequência semanal usa a data do atendimento e fixa a ordem de segunda a domingo", () => {
  const r = agruparFinanceiro({ de, ate, atendimentos, pagamentos, despesas });
  assert.deepEqual(r.frequenciaSemana, [
    { dia: "Segunda", atendimentos: 1 }, { dia: "Terça", atendimentos: 1 }, { dia: "Quarta", atendimentos: 0 },
    { dia: "Quinta", atendimentos: 0 }, { dia: "Sexta", atendimentos: 0 }, { dia: "Sábado", atendimentos: 0 },
    { dia: "Domingo", atendimentos: 1 }
  ]);
});
test("agrupamento diário mantém dias sem movimento com zero", () => {
  const r = agruparFinanceiro({ de, ate, agrupamento: "dia", atendimentos: [], pagamentos: [], despesas: [] });
  assert.equal(r.serie.length, 7);
  assert.deepEqual(r.serie.map((x) => x.recebidoLiquido), [0, 0, 0, 0, 0, 0, 0]);
});
test("agrupamento semanal começa na segunda e recorta a primeira/última semana ao período", () => {
  const r = agruparFinanceiro({ de: "2026-11-01", ate: "2026-11-10", agrupamento: "semana" });
  assert.deepEqual(r.serie.map((x) => [x.inicio, x.fim]), [
    ["2026-11-01", "2026-11-01"], ["2026-11-02", "2026-11-08"], ["2026-11-09", "2026-11-10"]
  ]);
});
test("agrupamento mensal cruza anos e mantém rótulos estáveis", () => {
  const r = agruparFinanceiro({ de: "2026-12-20", ate: "2027-02-03", agrupamento: "mes" });
  assert.deepEqual(r.serie.map((x) => [x.inicio, x.fim, x.label]), [
    ["2026-12-20", "2026-12-31", "12/2026"], ["2027-01-01", "2027-01-31", "01/2027"], ["2027-02-01", "2027-02-03", "02/2027"]
  ]);
});
test("intervalo anterior tem a mesma duração e termina no dia anterior", () => {
  assert.deepEqual(intervaloAnterior("2026-11-02", "2026-11-08"), { de: "2026-10-26", ate: "2026-11-01" });
  assert.deepEqual(intervaloAnterior("2026-03-01", "2026-03-31"), { de: "2026-01-29", ate: "2026-02-28" });
});
test("datas, ordem de período e agrupamento inválidos são recusados", () => {
  assert.throws(() => agruparFinanceiro({ de: "2026-02-30", ate: "2026-03-01" }), /período válido/);
  assert.throws(() => agruparFinanceiro({ de: "2026-03-02", ate: "2026-03-01" }), /período válido/);
  assert.throws(() => agruparFinanceiro({ de, ate, agrupamento: "ano" }), /Agrupamento financeiro inválido/);
  assert.throws(() => intervaloAnterior("2026-02-30", "2026-03-01"), /período válido/);
});
test("entradas originais não são modificadas", () => {
  const antes = JSON.stringify({ atendimentos, pagamentos, despesas });
  agruparFinanceiro({ de, ate, atendimentos, pagamentos, despesas, agrupamento: "semana" });
  assert.equal(JSON.stringify({ atendimentos, pagamentos, despesas }), antes);
});
