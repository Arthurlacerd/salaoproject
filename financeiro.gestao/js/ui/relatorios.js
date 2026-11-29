// Relatórios: fechamento mensal (planejado × realizado, excessos, economia, sem planejamento) e gráficos.
import { h } from "./dom.js";
import { cabecalho, cartao, seletorMes, moeda, moedaSinal, vazio, link, iconeCategoria, nomeCategoria } from "./componentes.js";
import { fechamento, serieMensal } from "../data/consultas.js";
import { colunasReceitasDespesas, linhaSaldo, barrasCategorias } from "./graficos.js";
import { rotuloMes } from "../nucleo/datas.js";

const listaCategorias = (titulo, itens, formato, classe, vazioTexto, campo) =>
  h("section", { class: ["fechamento-lista", classe], dataset: { lista: campo } }, h("h3", null, titulo),
    itens.length ? h("ul", null, itens.map((x) => h("li", null, iconeCategoria(x.categoria), h("span", { class: "fechamento-nome" }, nomeCategoria(x.categoria)), h("span", { class: ["fechamento-valor", x.valor === 0 && "neutro"] }, formato(x)))))
      : h("p", { class: "texto-suave" }, vazioTexto));

export async function render(ctx) {
  const [f, serie] = await Promise.all([fechamento(ctx.mes, ctx.cfg), serieMensal(ctx.mes, 6, ctx.cfg)]);
  const temDados = f.receitas.length || f.despesas.length || f.orcamentos.length;
  const porCategoria = new Map();
  for (const d of f.despesas) porCategoria.set(d.categoriaId, (porCategoria.get(d.categoriaId) || 0) + d.valor);
  const linhas = f.resumo.linhas;
  const itensCategoria = [...porCategoria].map(([id, valor]) => { const l = linhas.find((x) => x.categoriaId === id); const c = l && l.categoria; return { nome: nomeCategoria(c), icone: (c && c.icone) || "🏷️", valor }; });
  const numero = (rotulo, conteudo, campo, classe = "") => h("div", { class: ["numero", classe] }, h("span", { class: "numero-rotulo" }, rotulo), h("span", { class: "numero-valor valor", dataset: { campo } }, conteudo));

  return h("div", { class: "tela tela-relatorios" },
    cabecalho({ titulo: "Relatórios", subtitulo: "Fechamento mensal e evolução", acoes: [link({ rotulo: "Histórico", href: "#/historico", icone: "historico", acao: "ir-historico" })] }),
    seletorMes({ mes: ctx.mes, mesAtual: ctx.mesAtual, diaInicio: ctx.cfg.diaInicioMes, aoMudar: ctx.irParaMes }),
    temDados ? cartao({ titulo: `Fechamento · ${rotuloMes(ctx.mes).toUpperCase()}`, classe: "cartao-fechamento" },
      h("div", { class: "numeros numeros-3" },
        numero("Receitas", moeda(f.receitaTotal), "receitas"),
        numero("Despesas", moeda(f.despesaTotal), "despesas"),
        numero("Saldo", moeda(f.saldo), "saldo", f.saldo < 0 ? "numero-negativo" : "")),
      h("div", { class: "numeros numeros-3 numeros-secundarios" },
        numero("Total planejado", moeda(f.totalPlanejado), "planejado"),
        numero("Total excedido", moeda(f.totalExcedido), "excedido", f.totalExcedido ? "numero-negativo" : ""),
        numero("Total economizado", moeda(f.totalEconomizado), "economizado")),
      f.receitaPrevista ? h("p", { class: "nota" }, `Além disso, ${moeda(f.receitaPrevista)} em receitas previstas (ainda não recebidas).`) : null,
      h("div", { class: "fechamento-listas" },
        listaCategorias("Acima do orçamento", f.acima, (x) => moedaSinal(x.valor), "lista-acima", "Nenhuma categoria passou do limite. 🎉", "acima"),
        listaCategorias("Dentro do orçamento", f.dentro, (x) => (x.valor ? "−" + moeda(x.valor) : moeda(0)), "lista-dentro", "Nenhuma categoria planejada ficou dentro do limite.", "dentro"),
        listaCategorias("Sem planejamento", f.semPlanejamento, (x) => moeda(x.valor), "lista-sem", "Todo gasto do mês tinha orçamento.", "sem")),
      h("p", { class: "nota" }, "Acima: quanto passou do limite. Dentro: quanto sobrou do limite (economia). Sem planejamento: gastos em categorias sem orçamento no mês."))
      : cartao({}, vazio({ icone: "relatorios", titulo: `Nada registrado em ${rotuloMes(ctx.mes)}`, texto: "O fechamento aparece quando houver receitas, despesas ou orçamento no mês." })),
    cartao({ titulo: "Receitas × despesas", subtitulo: "Últimos 6 meses" }, colunasReceitasDespesas(serie)),
    cartao({ titulo: "Evolução do saldo", subtitulo: "Saldo acumulado no fim de cada mês (inclui o saldo inicial)" }, linhaSaldo(serie)),
    itensCategoria.length ? cartao({ titulo: "Despesas por categoria", subtitulo: rotuloMes(ctx.mes) }, barrasCategorias(itensCategoria)) : null);
}
