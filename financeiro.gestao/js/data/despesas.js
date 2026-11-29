// Despesas. Cada despesa guarda `orcamentoRelacionado`: o id do orçamento da categoria no mês financeiro da despesa
// no momento em que ela foi registrada (ou null = despesa não planejada). É um registro histórico: criar ou mudar um
// orçamento depois NÃO reescreve despesas antigas. A situação atual (dentro/excedido) é sempre calculada na hora,
// comparando o limite vigente com o total gasto.
import { repositorio } from "./lancamentos.js";
import { transacao, faixa } from "./database.js";
import { mesFinanceiro, intervaloMes } from "../nucleo/datas.js";
import { impactoDespesa } from "../nucleo/orcamento.js";
import { somar } from "../nucleo/dinheiro.js";
import { CONFIG_PADRAO } from "./padroes.js";

async function diaInicioNa(t) {
  const c = await t.configuracoes.obter("diaInicioMes");
  return c ? c.valor : CONFIG_PADRAO.diaInicioMes;
}
async function orcamentoDe(t, { data, categoriaId }) {
  const mes = mesFinanceiro(data, await diaInicioNa(t));
  const o = await t.orcamentos.umPorIndice("mesCategoria", [mes.ano, mes.mes, categoriaId]);
  return { mes, orcamento: o || null };
}

const repo = repositorio({
  loja: "despesas",
  entidade: "despesa",
  rotulo: "Despesa",
  lojasExtras: ["orcamentos", "configuracoes"],
  async completar(t, r, anterior) {
    const mudouPeriodo = !anterior || anterior.data !== r.data || anterior.categoriaId !== r.categoriaId;
    if (!mudouPeriodo) { r.orcamentoRelacionado = anterior.orcamentoRelacionado ?? null; return; }
    if (!Number.isSafeInteger(r.categoriaId) || typeof r.data !== "string") { r.orcamentoRelacionado = null; return; }
    try { r.orcamentoRelacionado = (await orcamentoDe(t, r)).orcamento?.id ?? null; } catch (_) { r.orcamentoRelacionado = null; } // data inválida: a validação recusa em seguida
  },
});
export const { listarPeriodo, listarTodos, obter, criar, atualizar, remover } = repo;

/**
 * Impacto de uma despesa no orçamento da categoria (prévia no formulário e resultado depois de gravar).
 * @param {{categoriaId:number, data:string, valor:number, ignorarId?:number, percentualAlerta:number}} p
 * @returns {Promise<{mes, intervalo, limite:number|null, gastoAnterior:number, antes, depois, passouDoLimite}>}
 */
export async function impactoNoOrcamento({ categoriaId, data, valor, ignorarId = null, percentualAlerta }) {
  return transacao(["despesas", "orcamentos", "configuracoes"], "readonly", async (t) => {
    const dia = await diaInicioNa(t);
    const mes = mesFinanceiro(data, dia), intervalo = intervaloMes(mes, dia);
    const o = await t.orcamentos.umPorIndice("mesCategoria", [mes.ano, mes.mes, categoriaId]);
    const doPeriodo = await t.despesas.porIndice("data", faixa(intervalo.inicio, intervalo.fim));
    const gastoAnterior = somar(doPeriodo.filter((d) => d.categoriaId === categoriaId && d.id !== ignorarId).map((d) => d.valor));
    const limite = o ? o.limite : null;
    return { mes, intervalo, limite, gastoAnterior, ...impactoDespesa({ limite, gastoAnterior, valor, percentualAlerta }) };
  });
}
