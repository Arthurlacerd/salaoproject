// Metas financeiras e reservas.
//
// Uma meta é também uma RESERVA: o "valor atual" é o dinheiro separado para ela. Guardar dinheiro numa meta não é
// despesa — o valor continua no saldo, mas passa a aparecer como "reservado" em vez de livre.
// O valor atual só muda por movimentações registradas (guardar / retirar), nunca por edição direta.
import { percentual, dividirParaCima } from "./dinheiro.js";
import { partes } from "./datas.js";

export const CATEGORIAS_META = [
  { id: "reserva", nome: "Reserva de emergência", icone: "🛟" },
  { id: "viagem", nome: "Viagem", icone: "✈️" },
  { id: "compra", nome: "Compra", icone: "🛍️" },
  { id: "investimento", nome: "Investimento", icone: "📈" },
  { id: "educacao", nome: "Educação", icone: "🎓" },
  { id: "outro", nome: "Outro objetivo", icone: "🎯" },
];
export const STATUS_META = { ativa: "Ativa", concluida: "Concluída", cancelada: "Cancelada" };
export const TIPOS_MOVIMENTO = { aporte: "Guardar", retirada: "Retirar" };
export const categoriaMeta = (id) => CATEGORIAS_META.find((c) => c.id === id) || CATEGORIAS_META[CATEGORIAS_META.length - 1];

/**
 * Progresso de uma meta.
 * meses = diferença de meses do calendário entre hoje e a data objetivo (mínimo 1 enquanto o prazo não passou).
 * porMes = quanto guardar por mês para chegar ao objetivo no prazo (arredondado para cima, em centavos).
 */
export function progressoMeta({ valorObjetivo, valorAtual, dataObjetivo = null, hoje }) {
  if (!Number.isSafeInteger(valorObjetivo) || valorObjetivo <= 0) throw new TypeError("valorObjetivo inválido");
  if (!Number.isSafeInteger(valorAtual) || valorAtual < 0) throw new TypeError("valorAtual inválido");
  const restante = Math.max(valorObjetivo - valorAtual, 0);
  const atingida = valorAtual >= valorObjetivo;
  const r = { valorObjetivo, valorAtual, restante, percentual: percentual(valorAtual, valorObjetivo), atingida, meses: null, porMes: null, prazoVencido: false };
  if (dataObjetivo) {
    if (dataObjetivo < hoje) {
      r.meses = 0;
      r.prazoVencido = !atingida;
    } else {
      const h = partes(hoje), o = partes(dataObjetivo);
      r.meses = Math.max((o.ano * 12 + o.mes) - (h.ano * 12 + h.mes), 1);
      r.porMes = atingida ? 0 : dividirParaCima(restante, r.meses);
    }
  }
  return r;
}

/** Valor atual de uma meta a partir das movimentações (aportes − retiradas). */
export function saldoDasMovimentacoes(movimentos) {
  let s = 0;
  for (const m of movimentos) s += m.tipo === "aporte" ? m.valor : -m.valor;
  return s;
}
