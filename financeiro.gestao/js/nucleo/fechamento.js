// Fechamento mensal: o resumo de um mês já com o planejado × realizado por categoria.
import { totaisPeriodo } from "./saldo.js";
import { resumoOrcamento, PERCENTUAL_ALERTA_PADRAO } from "./orcamento.js";

/**
 * @param {object} p  registros JÁ filtrados para o mês (receitas, despesas, orcamentos) + categorias de despesa
 * @returns {{receitaTotal, receitaPrevista, despesaTotal, saldo, totalPlanejado, totalExcedido, totalEconomizado,
 *            foraDoOrcamento, acima: Array, dentro: Array, semPlanejamento: Array, resumo}}
 */
export function fechamentoMensal({ receitas = [], despesas = [], orcamentos = [], categorias = [], percentualAlerta = PERCENTUAL_ALERTA_PADRAO }) {
  const t = totaisPeriodo({ receitas, despesas });
  const resumo = resumoOrcamento({ categorias, orcamentos, despesas, percentualAlerta });
  const item = (l, valor) => ({ categoriaId: l.categoriaId, categoria: l.categoria, limite: l.limite, gasto: l.gasto, valor });
  return {
    receitaTotal: t.receitasRecebidas,
    receitaPrevista: t.receitasPrevistas,
    despesaTotal: t.despesas,
    saldo: t.saldo,
    totalPlanejado: resumo.totais.planejado,
    totalExcedido: resumo.totais.excedido,
    totalEconomizado: resumo.totais.economizado,
    foraDoOrcamento: resumo.totais.foraDoOrcamento,
    // valor = quanto passou do limite
    acima: resumo.linhas.filter((l) => l.situacao === "excedido").map((l) => item(l, l.excedente)),
    // valor = quanto sobrou do limite (economia); inclui quem gastou exatamente o limite (economia 0)
    dentro: resumo.linhas.filter((l) => l.situacao === "dentro").map((l) => item(l, l.disponivel)).sort((a, b) => b.valor - a.valor),
    // valor = quanto foi gasto sem orçamento
    semPlanejamento: resumo.linhas.filter((l) => l.situacao === "nao_planejado").map((l) => item(l, l.gasto)),
    resumo,
  };
}
