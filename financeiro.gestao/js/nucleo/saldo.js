// Saldo, valores comprometidos e saldo disponível.
//
//  Saldo do mês   = receitas recebidas no mês − despesas do mês
//  Saldo atual    = saldo inicial + receitas recebidas até hoje − despesas até hoje (todos os meses)
//  Reservado      = soma do valor guardado nas metas (o dinheiro continua no saldo, mas não é livre)
//  Comprometido   = o que ainda falta gastar do orçamento do mês atual + despesas já lançadas com data futura
//  Disponível     = saldo atual − reservado − comprometido
//                   (quanto ainda dá para gastar sem ultrapassar o planejamento; pode ser negativo, e o app mostra)
//
// Receitas "previstas" ainda não entraram: aparecem como "a receber", nunca no saldo.
import { somar } from "./dinheiro.js";

/** Totais de um período (os registros já devem ser só os do período). */
export function totaisPeriodo({ receitas = [], despesas = [] }) {
  const receitasRecebidas = somar(receitas.filter((r) => r.tipo === "recebida").map((r) => r.valor));
  const receitasPrevistas = somar(receitas.filter((r) => r.tipo === "prevista").map((r) => r.valor));
  const totalDespesas = somar(despesas.map((d) => d.valor));
  return { receitasRecebidas, receitasPrevistas, despesas: totalDespesas, saldo: receitasRecebidas - totalDespesas };
}

/**
 * Posição financeira de hoje.
 * @param {object} p
 * @param {Array} p.receitas  TODAS as receitas (qualquer data)
 * @param {Array} p.despesas  TODAS as despesas (qualquer data)
 * @param {number} p.saldoInicial  centavos (pode ser negativo)
 * @param {string} p.hoje  "AAAA-MM-DD"
 * @param {number} p.reservado  soma do valor atual das metas
 * @param {number} p.restanteOrcamento  o que falta gastar do orçamento do mês atual (resumoOrcamento().totais.restante)
 */
export function posicaoAtual({ receitas = [], despesas = [], saldoInicial = 0, hoje, reservado = 0, restanteOrcamento = 0 }) {
  if (typeof hoje !== "string") throw new TypeError("posicaoAtual: informe hoje (AAAA-MM-DD)");
  const recebido = somar(receitas.filter((r) => r.tipo === "recebida" && r.data <= hoje).map((r) => r.valor));
  const gasto = somar(despesas.filter((d) => d.data <= hoje).map((d) => d.valor));
  const despesasAgendadas = somar(despesas.filter((d) => d.data > hoje).map((d) => d.valor));
  const saldoAtual = somar([saldoInicial, recebido, -gasto]);
  const comprometido = somar([restanteOrcamento, despesasAgendadas]);
  return { saldoAtual, recebido, gasto, reservado, restanteOrcamento, despesasAgendadas, comprometido, disponivel: somar([saldoAtual, -reservado, -comprometido]) };
}
