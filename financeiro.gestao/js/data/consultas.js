// Consultas para as telas: lê os dados numa única transação de leitura e calcula com as regras puras do núcleo.
// Nada aqui grava: são visões calculadas na hora (mudar o orçamento ou o alerta muda a visão, nunca os registros).
import { transacao } from "./database.js";
import { intervaloMes, dentroDoIntervalo, mesFinanceiro, somarMeses, mesmoMes } from "../nucleo/datas.js";
import { resumoOrcamento } from "../nucleo/orcamento.js";
import { totaisPeriodo, posicaoAtual } from "../nucleo/saldo.js";
import { progressoMeta } from "../nucleo/metas.js";
import { fechamentoMensal } from "../nucleo/fechamento.js";
import { somar } from "../nucleo/dinheiro.js";

/** Retrato de leitura de tudo que as telas usam (categorias, lançamentos, orçamentos, metas). */
export async function retrato() {
  return transacao(["categorias", "receitas", "despesas", "orcamentos", "metas"], "readonly", async (t) => ({
    categorias: await t.categorias.todos(),
    receitas: await t.receitas.todos(),
    despesas: await t.despesas.todos(),
    orcamentos: await t.orcamentos.todos(),
    metas: await t.metas.todos(),
  }));
}

/** Recorte de um mês financeiro a partir de um retrato. */
export function doMes(r, mes, diaInicio) {
  const intervalo = intervaloMes(mes, diaInicio);
  return {
    mes,
    intervalo,
    receitas: r.receitas.filter((x) => dentroDoIntervalo(x.data, intervalo)),
    despesas: r.despesas.filter((x) => dentroDoIntervalo(x.data, intervalo)),
    orcamentos: r.orcamentos.filter((o) => o.ano === mes.ano && o.mes === mes.mes),
  };
}

const categoriasDeDespesa = (r) => r.categorias.filter((c) => c.tipo === "despesa");

/** Tudo que o painel (Início) mostra para o mês escolhido, mais a posição de hoje. */
export async function painel(mes, cfg, hoje) {
  const r = await retrato();
  const m = doMes(r, mes, cfg.diaInicioMes);
  const resumo = resumoOrcamento({ categorias: categoriasDeDespesa(r), orcamentos: m.orcamentos, despesas: m.despesas, percentualAlerta: cfg.percentualAlerta });
  const mesAtual = mesFinanceiro(hoje, cfg.diaInicioMes);
  // "Comprometido" usa SEMPRE o orçamento do mês atual (o que ainda vai ser gasto a partir de hoje)
  const resumoAtual = mesmoMes(mes, mesAtual) ? resumo : (() => {
    const a = doMes(r, mesAtual, cfg.diaInicioMes);
    return resumoOrcamento({ categorias: categoriasDeDespesa(r), orcamentos: a.orcamentos, despesas: a.despesas, percentualAlerta: cfg.percentualAlerta });
  })();
  const metasAtivas = r.metas.filter((x) => x.status !== "cancelada");
  const reservado = somar(r.metas.map((x) => x.valorAtual));
  const posicao = posicaoAtual({ receitas: r.receitas, despesas: r.despesas, saldoInicial: cfg.saldoInicial, hoje, reservado, restanteOrcamento: resumoAtual.totais.restante });
  return {
    ...m,
    mesAtual,
    totais: totaisPeriodo(m),
    resumo,
    posicao,
    metas: metasAtivas.map((x) => ({ ...x, progresso: progressoMeta({ ...x, hoje }) })),
    categorias: r.categorias,
    temLancamentos: r.receitas.length + r.despesas.length > 0,
  };
}

/** Fechamento mensal (Relatórios). */
export async function fechamento(mes, cfg) {
  const r = await retrato();
  const m = doMes(r, mes, cfg.diaInicioMes);
  return { ...m, ...fechamentoMensal({ ...m, categorias: categoriasDeDespesa(r), percentualAlerta: cfg.percentualAlerta }) };
}

/** Série dos últimos `n` meses até `ultimo` (gráfico receitas × despesas e evolução do saldo). */
export async function serieMensal(ultimo, n, cfg) {
  const r = await retrato();
  const meses = Array.from({ length: n }, (_, i) => somarMeses(ultimo, i - (n - 1)));
  let acumulado = cfg.saldoInicial;
  const primeiro = intervaloMes(meses[0], cfg.diaInicioMes).inicio;
  acumulado += totaisPeriodo({ receitas: r.receitas.filter((x) => x.data < primeiro), despesas: r.despesas.filter((x) => x.data < primeiro) }).saldo;
  return meses.map((mes) => {
    const t = totaisPeriodo(doMes(r, mes, cfg.diaInicioMes));
    acumulado += t.saldo;
    return { mes, receitas: t.receitasRecebidas, despesas: t.despesas, saldo: t.saldo, saldoAcumulado: acumulado };
  });
}

/**
 * Busca de lançamentos (Histórico) com filtros: período, tipo, categoria, faixa de valor e situação.
 * situacao: receitas "recebida" | "prevista"; despesas "dentro" | "atencao" | "excedido" | "nao_planejado"
 * (a situação da despesa é a da categoria no mês dela, calculada agora).
 */
export async function buscarLancamentos({ de, ate, tipo = "todos", categoriaId = null, valorMin = null, valorMax = null, situacao = "" }, cfg) {
  const r = await retrato();
  const cat = new Map(r.categorias.map((c) => [c.id, c]));
  const dentro = (x) => x.data >= de && x.data <= ate && (!categoriaId || x.categoriaId === categoriaId) && (valorMin == null || x.valor >= valorMin) && (valorMax == null || x.valor <= valorMax);
  let itens = [];
  if (tipo !== "despesas") itens.push(...r.receitas.filter(dentro).map((x) => ({ ...x, natureza: "receita", situacao: x.tipo })));
  if (tipo !== "receitas") {
    const cacheMes = new Map();
    const nivelDe = (d) => {
      const mes = mesFinanceiro(d.data, cfg.diaInicioMes), k = `${mes.ano}-${mes.mes}`;
      if (!cacheMes.has(k)) {
        const m = doMes(r, mes, cfg.diaInicioMes);
        cacheMes.set(k, new Map(resumoOrcamento({ categorias: categoriasDeDespesa(r), orcamentos: m.orcamentos, despesas: m.despesas, percentualAlerta: cfg.percentualAlerta }).linhas.map((l) => [l.categoriaId, l.nivel])));
      }
      return cacheMes.get(k).get(d.categoriaId) || "nao_planejado";
    };
    itens.push(...r.despesas.filter(dentro).map((x) => ({ ...x, natureza: "despesa", situacao: nivelDe(x) })));
  }
  if (situacao) itens = itens.filter((x) => x.situacao === situacao);
  itens.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.criadoEm.localeCompare(a.criadoEm)));
  const totalReceitas = somar(itens.filter((x) => x.natureza === "receita" && x.tipo === "recebida").map((x) => x.valor));
  const totalDespesas = somar(itens.filter((x) => x.natureza === "despesa").map((x) => x.valor));
  return { itens: itens.map((x) => ({ ...x, categoria: cat.get(x.categoriaId) || null })), totalReceitas, totalDespesas };
}
