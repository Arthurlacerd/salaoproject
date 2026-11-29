// Saldo do mês, saldo atual, reservado, comprometido e disponível.
import { test } from "node:test";
import assert from "node:assert/strict";
import { totaisPeriodo, posicaoAtual } from "../../js/nucleo/saldo.js";
import { paraCentavos as R } from "../../js/nucleo/dinheiro.js";

test("prompt: receita R$ 2.000 e despesa R$ 300 => saldo R$ 1.700", () => {
  const receitas = [{ valor: R("2.000"), tipo: "recebida", data: "2026-11-05" }];
  const despesas = [{ valor: R("300"), data: "2026-11-10" }];
  assert.equal(totaisPeriodo({ receitas, despesas }).saldo, R("1.700"));
  assert.equal(posicaoAtual({ receitas, despesas, hoje: "2026-11-29" }).saldoAtual, R("1.700"));
});

test("saldo com centavos é exato (R$ 0,10 + R$ 0,20 − R$ 0,30 = 0)", () => {
  const receitas = [{ valor: R("0,10"), tipo: "recebida" }, { valor: R("0,20"), tipo: "recebida" }];
  assert.equal(totaisPeriodo({ receitas, despesas: [{ valor: R("0,30") }] }).saldo, 0);
  const muitas = Array.from({ length: 1000 }, () => ({ valor: R("0,01"), tipo: "recebida" }));
  assert.equal(totaisPeriodo({ receitas: muitas, despesas: [] }).receitasRecebidas, R("10"));
});

test("receita prevista não entra no saldo (aparece como a receber)", () => {
  const receitas = [{ valor: R("2.000"), tipo: "recebida", data: "2026-11-05" }, { valor: R("500"), tipo: "prevista", data: "2026-11-20" }];
  const t = totaisPeriodo({ receitas, despesas: [] });
  assert.equal(t.receitasRecebidas, R("2.000")); assert.equal(t.receitasPrevistas, R("500")); assert.equal(t.saldo, R("2.000"));
  assert.equal(posicaoAtual({ receitas, despesas: [], hoje: "2026-11-29" }).saldoAtual, R("2.000"));
});

test("saldo atual: soma todos os meses até hoje e parte do saldo inicial (que pode ser negativo)", () => {
  const receitas = [{ valor: R("2.000"), tipo: "recebida", data: "2026-10-05" }, { valor: R("2.000"), tipo: "recebida", data: "2026-11-05" }];
  const despesas = [{ valor: R("1.500"), data: "2026-10-20" }, { valor: R("300"), data: "2026-11-10" }];
  assert.equal(posicaoAtual({ receitas, despesas, hoje: "2026-11-29" }).saldoAtual, R("2.200"));
  assert.equal(posicaoAtual({ receitas, despesas, hoje: "2026-11-29", saldoInicial: R("1.000") }).saldoAtual, R("3.200"));
  assert.equal(posicaoAtual({ receitas, despesas, hoje: "2026-11-29", saldoInicial: -R("2.500") }).saldoAtual, -R("300"));
});

test("disponível: saldo atual − reservado − comprometido (orçamento restante + despesas agendadas)", () => {
  // Receita 2.000; orçamento do mês 1.740 sem nada gasto: disponível = 260
  const receitas = [{ valor: R("2.000"), tipo: "recebida", data: "2026-11-05" }];
  let p = posicaoAtual({ receitas, despesas: [], hoje: "2026-11-10", restanteOrcamento: R("1.740") });
  assert.equal(p.saldoAtual, R("2.000")); assert.equal(p.disponivel, R("260"));
  // Gasta R$ 300 em Gasolina (limite 290): o restante do orçamento cai 290 e o excesso de 10 reduz o disponível para 250
  p = posicaoAtual({ receitas, despesas: [{ valor: R("300"), data: "2026-11-10" }], hoje: "2026-11-10", restanteOrcamento: R("1.450") });
  assert.equal(p.saldoAtual, R("1.700")); assert.equal(p.disponivel, R("250"));
  // Guardar R$ 300 numa meta não muda o saldo, mas tira do disponível
  p = posicaoAtual({ receitas, despesas: [{ valor: R("300"), data: "2026-11-10" }], hoje: "2026-11-10", restanteOrcamento: R("1.450"), reservado: R("300") });
  assert.equal(p.saldoAtual, R("1.700")); assert.equal(p.disponivel, -R("50"), "o app mostra o valor negativo, não esconde");
});

test("despesa lançada com data futura não sai do saldo atual, mas fica comprometida", () => {
  const receitas = [{ valor: R("2.000"), tipo: "recebida", data: "2026-11-05" }];
  const despesas = [{ valor: R("600"), data: "2026-11-20" }]; // conta do dia 20 lançada no dia 10
  const p = posicaoAtual({ receitas, despesas, hoje: "2026-11-10", restanteOrcamento: 0 });
  assert.equal(p.saldoAtual, R("2.000")); assert.equal(p.despesasAgendadas, R("600")); assert.equal(p.disponivel, R("1.400"));
});
