// Metas (progresso, quanto guardar por mês) e fechamento mensal (exemplo do prompt, seção 13).
import { test } from "node:test";
import assert from "node:assert/strict";
import { progressoMeta, saldoDasMovimentacoes } from "../../js/nucleo/metas.js";
import { fechamentoMensal } from "../../js/nucleo/fechamento.js";
import { paraCentavos as R } from "../../js/nucleo/dinheiro.js";

test("prompt: reserva de emergência — objetivo R$ 6.000, atual R$ 1.800 => 30%, faltam R$ 4.200", () => {
  const p = progressoMeta({ valorObjetivo: R("6.000"), valorAtual: R("1.800"), hoje: "2026-11-29" });
  assert.equal(p.percentual, 30); assert.equal(p.restante, R("4.200")); assert.equal(p.atingida, false);
  assert.equal(p.porMes, null, "sem prazo não há valor mensal");
});

test("quanto guardar por mês para atingir a meta no prazo (arredondado para cima)", () => {
  const p = progressoMeta({ valorObjetivo: R("6.000"), valorAtual: R("1.800"), dataObjetivo: "2027-05-31", hoje: "2026-11-29" });
  assert.equal(p.meses, 6); assert.equal(p.porMes, R("700"));
  const q = progressoMeta({ valorObjetivo: R("1.000"), valorAtual: 0, dataObjetivo: "2027-02-28", hoje: "2026-11-29" });
  assert.equal(q.meses, 3); assert.equal(q.porMes, 33334, "R$ 333,34 x 3 cobre os R$ 1.000");
  const mesmoMes = progressoMeta({ valorObjetivo: R("500"), valorAtual: R("100"), dataObjetivo: "2026-11-30", hoje: "2026-11-29" });
  assert.equal(mesmoMes.meses, 1); assert.equal(mesmoMes.porMes, R("400"));
});

test("meta atingida, prazo vencido e valores inválidos", () => {
  const a = progressoMeta({ valorObjetivo: R("800"), valorAtual: R("900"), dataObjetivo: "2027-01-01", hoje: "2026-11-29" });
  assert.equal(a.atingida, true); assert.equal(a.restante, 0); assert.equal(a.porMes, 0); assert.equal(a.percentual, 112.5);
  const v = progressoMeta({ valorObjetivo: R("800"), valorAtual: R("100"), dataObjetivo: "2026-10-01", hoje: "2026-11-29" });
  assert.equal(v.prazoVencido, true); assert.equal(v.porMes, null);
  assert.throws(() => progressoMeta({ valorObjetivo: 0, valorAtual: 0, hoje: "2026-11-29" }), /valorObjetivo/);
  assert.throws(() => progressoMeta({ valorObjetivo: 100, valorAtual: -1, hoje: "2026-11-29" }), /valorAtual/);
});

test("valor da meta = guardado − retirado", () => {
  assert.equal(saldoDasMovimentacoes([{ tipo: "aporte", valor: R("1.500") }, { tipo: "aporte", valor: R("300") }, { tipo: "retirada", valor: R("200") }]), R("1.600"));
});

test("prompt: fechamento de NOVEMBRO/2026 — receitas 2.000, despesas 1.540, saldo 460; Gasolina +10, Lazer +30, Alimentação −150", () => {
  const categorias = [{ id: 1, nome: "Gasolina" }, { id: 2, nome: "Alimentação" }, { id: 3, nome: "Lazer" }, { id: 4, nome: "Contas" }, { id: 5, nome: "Farmácia" }];
  const orcamentos = [{ categoriaId: 1, limite: R("290") }, { categoriaId: 2, limite: R("400") }, { categoriaId: 3, limite: R("150") }, { categoriaId: 4, limite: R("600") }];
  const despesas = [
    { categoriaId: 1, valor: R("150") }, { categoriaId: 1, valor: R("150") }, // Gasolina 300 (duas despesas)
    { categoriaId: 2, valor: R("250") }, { categoriaId: 3, valor: R("180") }, { categoriaId: 4, valor: R("600") },
    { categoriaId: 5, valor: R("210") }, // sem orçamento
  ];
  const receitas = [{ tipo: "recebida", valor: R("2.000") }, { tipo: "prevista", valor: R("150") }];
  const f = fechamentoMensal({ receitas, despesas, orcamentos, categorias });
  assert.equal(f.receitaTotal, R("2.000")); assert.equal(f.receitaPrevista, R("150"));
  assert.equal(f.despesaTotal, R("1.540")); assert.equal(f.saldo, R("460"));
  assert.equal(f.totalPlanejado, R("1.440")); assert.equal(f.totalExcedido, R("40")); assert.equal(f.totalEconomizado, R("150")); assert.equal(f.foraDoOrcamento, R("210"));
  assert.deepEqual(f.acima.map((x) => [x.categoria.nome, x.valor]), [["Lazer", R("30")], ["Gasolina", R("10")]]);
  assert.deepEqual(f.dentro.map((x) => [x.categoria.nome, x.valor]), [["Alimentação", R("150")], ["Contas", 0]]);
  assert.deepEqual(f.semPlanejamento.map((x) => [x.categoria.nome, x.valor]), [["Farmácia", R("210")]]);
});

test("troca de mês: as mesmas despesas avaliadas em meses diferentes não se misturam", () => {
  const categorias = [{ id: 1, nome: "Gasolina" }];
  const out = { despesas: [{ categoriaId: 1, valor: R("280") }], orcamentos: [{ categoriaId: 1, limite: R("290") }] };
  const nov = { despesas: [{ categoriaId: 1, valor: R("300") }], orcamentos: [{ categoriaId: 1, limite: R("290") }] };
  assert.equal(fechamentoMensal({ ...out, categorias }).acima.length, 0);
  assert.equal(fechamentoMensal({ ...nov, categorias }).acima[0].valor, R("10"));
});
