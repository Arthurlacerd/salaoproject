// Regras do orçamento: PLANEJADO × REALIZADO.
//
// O sistema não julga nem bloqueia gastos: ele compara o limite que o próprio usuário definiu com o que foi gasto e
// informa a situação. Nada aqui altera registros — são cálculos sobre os dados.
//
// Duas camadas de resultado por categoria:
//   situacao  "dentro" (gasto <= limite) | "excedido" (gasto > limite) | "nao_planejado" (sem limite no período)
//   nivel     o indicador visual: "dentro" 🟢 | "atencao" 🟡 | "excedido" 🔴 | "nao_planejado" ⚠️
// "atencao" é uma situação "dentro" que já atingiu o percentual de alerta (padrão 80%). Exemplo: limite R$ 290 e
// gasto R$ 250 => situação "dentro", R$ 40 disponíveis, nível "atencao" (86,2% do limite).
import { somar, percentual } from "./dinheiro.js";

export const PERCENTUAL_ALERTA_PADRAO = 80;
export const ehPercentualAlerta = (p) => Number.isInteger(p) && p >= 1 && p <= 100;

export const NIVEIS = {
  dentro: { emoji: "🟢", rotulo: "Dentro do orçamento", ordem: 2 },
  atencao: { emoji: "🟡", rotulo: "Próximo do limite", ordem: 1 },
  excedido: { emoji: "🔴", rotulo: "Orçamento ultrapassado", ordem: 0 },
  nao_planejado: { emoji: "⚠️", rotulo: "Sem orçamento", ordem: 3 },
};

/**
 * Avalia uma categoria no período.
 * @param {{limite: number|null, gasto: number, percentualAlerta?: number}} p  valores em centavos; limite null = sem orçamento
 */
export function avaliarCategoria({ limite = null, gasto = 0, percentualAlerta = PERCENTUAL_ALERTA_PADRAO }) {
  if (!Number.isSafeInteger(gasto) || gasto < 0) throw new TypeError(`Gasto inválido: ${String(gasto)}`);
  if (!ehPercentualAlerta(percentualAlerta)) throw new RangeError(`Percentual de alerta inválido: ${String(percentualAlerta)}`);
  if (limite == null) {
    return { planejado: false, limite: null, gasto, disponivel: null, excedente: null, percentualUso: null, situacao: "nao_planejado", nivel: "nao_planejado" };
  }
  if (!Number.isSafeInteger(limite) || limite < 0) throw new TypeError(`Limite inválido: ${String(limite)}`);
  const excedido = gasto > limite;
  const disponivel = excedido ? 0 : limite - gasto;
  const excedente = excedido ? gasto - limite : 0;
  // limite 0 = "planejei não gastar nada": qualquer gasto é excesso; percentual indefinido
  const percentualUso = limite > 0 ? percentual(gasto, limite) : gasto === 0 ? 0 : null;
  let nivel = "dentro";
  if (excedido) nivel = "excedido";
  else if (limite > 0 && gasto * 100 >= limite * percentualAlerta) nivel = "atencao"; // comparação inteira, sem arredondar
  return { planejado: true, limite, gasto, disponivel, excedente, percentualUso, situacao: excedido ? "excedido" : "dentro", nivel };
}

/** Nível do orçamento do mês inteiro (total planejado × total gasto, inclusive fora do orçamento). */
export function nivelGeral({ planejado, realizado, percentualAlerta = PERCENTUAL_ALERTA_PADRAO }) {
  if (!planejado) return realizado > 0 ? "nao_planejado" : "dentro";
  return avaliarCategoria({ limite: planejado, gasto: realizado, percentualAlerta }).nivel;
}

/**
 * Resumo do orçamento de um período.
 * @param {object} p
 * @param {Array<{id:number,nome:string,icone?:string}>} p.categorias  categorias de despesa (para nomes/ícones)
 * @param {Array<{categoriaId:number,limite:number}>} p.orcamentos      limites do período (no máximo 1 por categoria)
 * @param {Array<{categoriaId:number,valor:number}>} p.despesas          despesas do período
 * @returns {{linhas: Array, totais: object}}
 */
export function resumoOrcamento({ categorias = [], orcamentos = [], despesas = [], percentualAlerta = PERCENTUAL_ALERTA_PADRAO }) {
  const porId = new Map(categorias.map((c) => [c.id, c]));
  const gastos = new Map();
  for (const d of despesas) gastos.set(d.categoriaId, somar([gastos.get(d.categoriaId) || 0, d.valor]));
  const linhas = [];
  const comLimite = new Set();
  for (const o of orcamentos) {
    if (comLimite.has(o.categoriaId)) throw new Error(`Mais de um orçamento para a categoria ${o.categoriaId} no mesmo período`);
    comLimite.add(o.categoriaId);
    linhas.push({ categoriaId: o.categoriaId, categoria: porId.get(o.categoriaId) || null, orcamentoId: o.id ?? null, ...avaliarCategoria({ limite: o.limite, gasto: gastos.get(o.categoriaId) || 0, percentualAlerta }) });
  }
  for (const [categoriaId, gasto] of gastos) {
    if (!comLimite.has(categoriaId) && gasto > 0) linhas.push({ categoriaId, categoria: porId.get(categoriaId) || null, orcamentoId: null, ...avaliarCategoria({ limite: null, gasto, percentualAlerta }) });
  }
  linhas.sort((a, b) => NIVEIS[a.nivel].ordem - NIVEIS[b.nivel].ordem || (b.excedente || 0) - (a.excedente || 0) || nomeDe(a).localeCompare(nomeDe(b), "pt-BR"));

  const planejadas = linhas.filter((l) => l.planejado);
  const planejado = somar(planejadas.map((l) => l.limite));
  const realizadoPlanejado = somar(planejadas.map((l) => l.gasto));
  const foraDoOrcamento = somar(linhas.filter((l) => !l.planejado).map((l) => l.gasto));
  const realizado = realizadoPlanejado + foraDoOrcamento; // todo gasto real do período conta contra o planejamento
  const totais = {
    planejado,
    realizado,
    realizadoPlanejado,
    foraDoOrcamento,
    diferenca: planejado - realizado, // positivo = ainda cabe; negativo = passou do planejado
    percentualUtilizado: planejado > 0 ? percentual(realizado, planejado) : null,
    excedido: somar(planejadas.map((l) => l.excedente)), // soma dos excessos por categoria
    restante: somar(planejadas.map((l) => l.disponivel)), // o que ainda pode ser gasto nas categorias planejadas
    categoriasExcedidas: linhas.filter((l) => l.situacao === "excedido").length,
    categoriasAtencao: linhas.filter((l) => l.nivel === "atencao").length,
    categoriasSemOrcamento: linhas.filter((l) => !l.planejado).length,
    nivel: nivelGeral({ planejado, realizado, percentualAlerta }),
  };
  totais.economizado = totais.restante; // no fechamento, o que sobrou do limite é o "economizado"
  return { linhas, totais };
}

const nomeDe = (l) => (l.categoria && l.categoria.nome) || "";

/**
 * Prévia do impacto de uma despesa (antes ou depois de gravar): o gasto da categoria no período com a despesa incluída.
 * @param {{limite:number|null, gastoAnterior:number, valor:number, percentualAlerta?:number}} p
 */
export function impactoDespesa({ limite, gastoAnterior, valor, percentualAlerta = PERCENTUAL_ALERTA_PADRAO }) {
  const antes = avaliarCategoria({ limite, gasto: gastoAnterior, percentualAlerta });
  const depois = avaliarCategoria({ limite, gasto: somar([gastoAnterior, valor]), percentualAlerta });
  return { antes, depois, passouDoLimite: antes.situacao !== "excedido" && depois.situacao === "excedido" };
}
