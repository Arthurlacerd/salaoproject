// Orçamento: planejado × realizado. Os quatro cenários pedidos no prompt (seção 31) estão aqui com os mesmos números.
import { test } from "node:test";
import assert from "node:assert/strict";
import { avaliarCategoria, resumoOrcamento, impactoDespesa, nivelGeral } from "../../js/nucleo/orcamento.js";
import { paraCentavos } from "../../js/nucleo/dinheiro.js";

const R = (t) => paraCentavos(t); // R("290") = 29000 centavos

test("prompt: orçamento R$ 290, gasto R$ 300 => excedente R$ 10, status excedido", () => {
  const a = avaliarCategoria({ limite: R("290"), gasto: R("300") });
  assert.equal(a.excedente, R("10"));
  assert.equal(a.situacao, "excedido");
  assert.equal(a.nivel, "excedido");
  assert.equal(a.disponivel, 0);
  assert.equal(a.percentualUso, 103.4);
});

test("prompt: orçamento R$ 290, gasto R$ 250 => disponível R$ 40, status dentro (e alerta 🟡, pois 86% ≥ 80%)", () => {
  const a = avaliarCategoria({ limite: R("290"), gasto: R("250") });
  assert.equal(a.disponivel, R("40"));
  assert.equal(a.situacao, "dentro");
  assert.equal(a.excedente, 0);
  assert.equal(a.nivel, "atencao", "86,2% atinge o alerta padrão de 80%: continua dentro, com aviso de proximidade");
  assert.equal(avaliarCategoria({ limite: R("290"), gasto: R("250"), percentualAlerta: 90 }).nivel, "dentro");
});

test("prompt: orçamento R$ 290, gasto R$ 0 => disponível R$ 290, dentro", () => {
  const a = avaliarCategoria({ limite: R("290"), gasto: 0 });
  assert.equal(a.disponivel, R("290"));
  assert.equal(a.situacao, "dentro");
  assert.equal(a.nivel, "dentro");
  assert.equal(a.percentualUso, 0);
});

test("valores com centavos: R$ 289,99 / R$ 290,00 / R$ 290,01 contra limite de R$ 290,00", () => {
  const L = R("290,00");
  assert.deepEqual(pick(avaliarCategoria({ limite: L, gasto: R("289,99") })), { situacao: "dentro", disponivel: 1, excedente: 0 });
  assert.deepEqual(pick(avaliarCategoria({ limite: L, gasto: R("290,00") })), { situacao: "dentro", disponivel: 0, excedente: 0 });
  assert.deepEqual(pick(avaliarCategoria({ limite: L, gasto: R("290,01") })), { situacao: "excedido", disponivel: 0, excedente: 1 });
  assert.equal(avaliarCategoria({ limite: L, gasto: L }).nivel, "atencao", "no limite exato: dentro, mas no alerta");
});
const pick = (a) => ({ situacao: a.situacao, disponivel: a.disponivel, excedente: a.excedente });

test("limiar do alerta é configurável e comparado sem arredondamento", () => {
  const L = R("150");
  assert.equal(avaliarCategoria({ limite: L, gasto: R("119,99") }).nivel, "dentro"); // 79,99%
  assert.equal(avaliarCategoria({ limite: L, gasto: R("120") }).nivel, "atencao"); // 80% exatos (exemplo Lazer do prompt)
  assert.equal(avaliarCategoria({ limite: L, gasto: R("120"), percentualAlerta: 81 }).nivel, "dentro");
  assert.equal(avaliarCategoria({ limite: L, gasto: R("1"), percentualAlerta: 1 }).nivel, "dentro"); // 0,67%
  assert.equal(avaliarCategoria({ limite: L, gasto: R("1,50"), percentualAlerta: 1 }).nivel, "atencao"); // 1%
  assert.throws(() => avaliarCategoria({ limite: L, gasto: 0, percentualAlerta: 0 }), /alerta/);
  assert.throws(() => avaliarCategoria({ limite: L, gasto: 0, percentualAlerta: 101 }), /alerta/);
});

test("limite zero ('não planejei gastar') e categoria sem orçamento", () => {
  assert.equal(avaliarCategoria({ limite: 0, gasto: 0 }).nivel, "dentro");
  const z = avaliarCategoria({ limite: 0, gasto: R("5") });
  assert.equal(z.situacao, "excedido"); assert.equal(z.excedente, R("5")); assert.equal(z.percentualUso, null);
  const s = avaliarCategoria({ limite: null, gasto: R("50") });
  assert.equal(s.situacao, "nao_planejado"); assert.equal(s.planejado, false); assert.equal(s.disponivel, null);
});

test("valores inválidos nunca são avaliados", () => {
  assert.throws(() => avaliarCategoria({ limite: 290.5, gasto: 0 }), /Limite/);
  assert.throws(() => avaliarCategoria({ limite: -1, gasto: 0 }), /Limite/);
  assert.throws(() => avaliarCategoria({ limite: 100, gasto: -1 }), /Gasto/);
  assert.throws(() => avaliarCategoria({ limite: 100, gasto: 0.1 + 0.2 }), /Gasto/);
});

const CATS = [{ id: 1, nome: "Gasolina", icone: "⛽" }, { id: 2, nome: "Alimentação", icone: "🍔" }, { id: 3, nome: "Lazer", icone: "🎮" }, { id: 4, nome: "Farmácia", icone: "💊" }];

test("múltiplas despesas na mesma categoria somam no período", () => {
  const despesas = [{ categoriaId: 1, valor: R("100") }, { categoriaId: 1, valor: R("150,50") }, { categoriaId: 1, valor: R("49,50") }];
  const { linhas } = resumoOrcamento({ categorias: CATS, orcamentos: [{ categoriaId: 1, limite: R("290") }], despesas });
  assert.equal(linhas.length, 1);
  assert.equal(linhas[0].gasto, R("300"));
  assert.equal(linhas[0].excedente, R("10"));
  assert.equal(linhas[0].categoria.nome, "Gasolina");
});

test("resumo do mês: exemplo do dashboard do prompt (Gasolina, Alimentação, Lazer) + gasto fora do orçamento", () => {
  const orcamentos = [{ id: 10, categoriaId: 1, limite: R("290") }, { id: 11, categoriaId: 2, limite: R("400") }, { id: 12, categoriaId: 3, limite: R("150") }];
  const despesas = [{ categoriaId: 1, valor: R("300") }, { categoriaId: 2, valor: R("250") }, { categoriaId: 3, valor: R("120") }, { categoriaId: 4, valor: R("35,90") }];
  const { linhas, totais } = resumoOrcamento({ categorias: CATS, orcamentos, despesas });
  const por = Object.fromEntries(linhas.map((l) => [l.categoria.nome, l]));
  assert.equal(por.Gasolina.nivel, "excedido"); assert.equal(por.Gasolina.excedente, R("10"));
  assert.equal(por["Alimentação"].nivel, "dentro"); assert.equal(por["Alimentação"].disponivel, R("150"));
  assert.equal(por.Lazer.nivel, "atencao"); assert.equal(por.Lazer.disponivel, R("30"));
  assert.equal(por["Farmácia"].nivel, "nao_planejado"); assert.equal(por["Farmácia"].gasto, R("35,90"));
  assert.deepEqual(linhas.map((l) => l.nivel), ["excedido", "atencao", "dentro", "nao_planejado"], "ordem: mais urgente primeiro");
  assert.equal(por.Gasolina.orcamentoId, 10);
  assert.equal(totais.planejado, R("840"));
  assert.equal(totais.realizadoPlanejado, R("670"));
  assert.equal(totais.foraDoOrcamento, R("35,90"));
  assert.equal(totais.realizado, R("705,90"));
  assert.equal(totais.diferenca, R("134,10"));
  assert.equal(totais.excedido, R("10"));
  assert.equal(totais.restante, R("180")); // 0 + 150 + 30
  assert.equal(totais.percentualUtilizado, 84);
  assert.equal(totais.categoriasExcedidas, 1); assert.equal(totais.categoriasAtencao, 1); assert.equal(totais.categoriasSemOrcamento, 1);
  assert.equal(totais.nivel, "atencao");
});

test("orçamento sem despesas, mês vazio e limite duplicado", () => {
  const vazio = resumoOrcamento({ categorias: CATS, orcamentos: [], despesas: [] });
  assert.deepEqual(vazio.linhas, []); assert.equal(vazio.totais.planejado, 0); assert.equal(vazio.totais.percentualUtilizado, null);
  const so = resumoOrcamento({ categorias: CATS, orcamentos: [{ categoriaId: 2, limite: R("400") }], despesas: [] });
  assert.equal(so.linhas[0].disponivel, R("400")); assert.equal(so.totais.restante, R("400"));
  assert.throws(() => resumoOrcamento({ categorias: CATS, orcamentos: [{ categoriaId: 1, limite: 1 }, { categoriaId: 1, limite: 2 }], despesas: [] }), /Mais de um/);
  assert.equal(nivelGeral({ planejado: 0, realizado: 0 }), "dentro");
  assert.equal(nivelGeral({ planejado: 0, realizado: 10 }), "nao_planejado");
});

test("impacto de uma nova despesa: passa do limite com R$ 300 sobre R$ 290", () => {
  const i = impactoDespesa({ limite: R("290"), gastoAnterior: 0, valor: R("300") });
  assert.equal(i.antes.situacao, "dentro"); assert.equal(i.depois.situacao, "excedido"); assert.equal(i.depois.excedente, R("10")); assert.equal(i.passouDoLimite, true);
  const j = impactoDespesa({ limite: R("290"), gastoAnterior: R("295"), valor: R("5") });
  assert.equal(j.passouDoLimite, false, "já estava excedido"); assert.equal(j.depois.excedente, R("10"));
  const k = impactoDespesa({ limite: null, gastoAnterior: 0, valor: R("20") });
  assert.equal(k.depois.situacao, "nao_planejado");
});
