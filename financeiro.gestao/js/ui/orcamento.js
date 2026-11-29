// Orçamento do mês: limite por categoria de despesa, planejado × realizado, cópia do mês anterior.
// Alterar o orçamento de um mês que já passou pede confirmação e fica no histórico (valor anterior e novo).
import { h } from "./dom.js";
import { cabecalho, cartao, seletorMes, moeda, moedaSinal, selo, barra, fraseSituacao, iconeCategoria, botao, vazio, aviso, toast, modalFormulario, confirmar, campo, entradaValor, areaTexto, lerValor, lerTexto, formatarPercentual, link } from "./componentes.js";
import { retrato, doMes } from "../data/consultas.js";
import * as Orc from "../data/orcamentos.js";
import { resumoOrcamento, avaliarCategoria } from "../nucleo/orcamento.js";
import { totaisPeriodo } from "../nucleo/saldo.js";
import { rotuloMes, somarMeses, diferencaMeses } from "../nucleo/datas.js";
import { percentual } from "../nucleo/dinheiro.js";
import { ErroValidacao } from "../nucleo/validacao.js";

async function editarLimite(ctx, cat, orcamento, gasto) {
  const passado = diferencaMeses(ctx.mes, ctx.mesAtual) < 0;
  const r = await modalFormulario({
    titulo: `${cat.icone} ${cat.nome} · ${rotuloMes(ctx.mes)}`, nome: "orcamento",
    campos: [
      campo({ rotulo: "Limite para o mês", controle: entradaValor({ nome: "limite", valor: orcamento ? orcamento.limite : null }), ajuda: `Gasto até agora neste mês: ${moeda(gasto)}. Use 0 para "não pretendo gastar nesta categoria".` }),
      campo({ rotulo: "Observação (opcional)", controle: areaTexto({ nome: "observacao", valor: orcamento ? orcamento.observacao : "" }) }),
      passado ? aviso({ tipo: "atencao", texto: `${rotuloMes(ctx.mes)} já terminou. A alteração fica registrada no histórico, com o valor anterior e o novo.` }) : null,
    ],
    rotuloOk: orcamento ? "Salvar limite" : "Definir limite",
    extras: orcamento ? [{ rotulo: "Remover orçamento", estilo: "perigo-fantasma", icone: "lixeira", acao: "remover-orcamento", aoClicar: async () => {
      if (!(await confirmar({ titulo: "Remover o orçamento?", mensagem: `${cat.nome} ficará sem orçamento em ${rotuloMes(ctx.mes)}. As despesas não mudam.`, ok: "Remover", perigo: true }))) return undefined;
      await Orc.remover(orcamento.id);
      return { removido: true };
    } }] : [],
    aoEnviar: async (form) => {
      const limite = lerValor(form, "limite");
      if (!Number.isSafeInteger(limite) || limite < 0) throw new ErroValidacao("Informe um limite válido, por exemplo 290 ou 1.234,56.");
      if (passado && !(await confirmar({ titulo: "Alterar um mês passado?", mensagem: `O orçamento de ${cat.nome} em ${rotuloMes(ctx.mes)} vai de ${orcamento ? moeda(orcamento.limite) : "sem orçamento"} para ${moeda(limite)}. A alteração fica no histórico.`, ok: "Alterar" }))) return undefined;
      await Orc.definir({ ano: ctx.mes.ano, mes: ctx.mes.mes, categoriaId: cat.id, limite, observacao: lerTexto(form, "observacao") });
      return { salvo: true, avaliacao: avaliarCategoria({ limite, gasto, percentualAlerta: ctx.cfg.percentualAlerta }) };
    },
  });
  if (!r) return false;
  if (r.removido) toast(`Orçamento de ${cat.nome} removido.`, "sucesso");
  else toast(`Limite de ${cat.nome} salvo: ${moeda(r.avaliacao.limite)} (${r.avaliacao.situacao === "excedido" ? "já ultrapassado em " + moeda(r.avaliacao.excedente) : moeda(r.avaliacao.disponivel) + " disponíveis"}).`, r.avaliacao.situacao === "excedido" ? "aviso" : "sucesso");
  return true;
}

export async function render(ctx) {
  const r = await retrato();
  const m = doMes(r, ctx.mes, ctx.cfg.diaInicioMes);
  const catsDespesa = r.categorias.filter((c) => c.tipo === "despesa");
  const resumo = resumoOrcamento({ categorias: catsDespesa, orcamentos: m.orcamentos, despesas: m.despesas, percentualAlerta: ctx.cfg.percentualAlerta });
  const t = totaisPeriodo(m), tt = resumo.totais;
  const porCat = new Map(resumo.linhas.map((l) => [l.categoriaId, l]));
  const orcPorCat = new Map(m.orcamentos.map((o) => [o.categoriaId, o]));
  const anterior = somarMeses(ctx.mes, -1);
  const doAnterior = r.orcamentos.filter((o) => o.ano === anterior.ano && o.mes === anterior.mes);
  const faltamCopiar = doAnterior.filter((o) => !orcPorCat.has(o.categoriaId)).length;
  // categorias mostradas: ativas + desativadas que tenham orçamento ou gasto neste mês
  const mostradas = catsDespesa.filter((c) => c.ativo || porCat.has(c.id)).sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"));
  const editar = async (c) => { const l = porCat.get(c.id); if (await editarLimite(ctx, c, orcPorCat.get(c.id) || null, l ? l.gasto : 0)) ctx.recarregar(); };
  const copiar = async () => {
    const n = await Orc.copiarMes(anterior, ctx.mes);
    toast(n ? `${n} limite(s) copiado(s) de ${rotuloMes(anterior)}.` : "Nada a copiar: os limites já existem neste mês.", n ? "sucesso" : "info");
    ctx.recarregar();
  };

  const resumoCartao = tt.planejado || tt.realizado ? cartao({ titulo: "Planejado × realizado", subtitulo: rotuloMes(ctx.mes), classe: "cartao-orcamento-resumo" },
    h("div", { class: "numeros numeros-4", dataset: { bloco: "orcamento" } },
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Planejado"), h("span", { class: "numero-valor valor", dataset: { campo: "planejado" } }, moeda(tt.planejado))),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Realizado"), h("span", { class: "numero-valor valor", dataset: { campo: "realizado" } }, moeda(tt.realizado))),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Diferença"), h("span", { class: ["numero-valor", "valor", tt.diferenca < 0 && "valor-negativo"], dataset: { campo: "diferenca" } }, moedaSinal(tt.diferenca))),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Utilizado"), h("span", { class: "numero-valor", dataset: { campo: "utilizado" } }, formatarPercentual(tt.percentualUtilizado)))),
    tt.planejado ? barra({ percentual: tt.percentualUtilizado, nivel: tt.nivel, rotulo: "Orçamento utilizado" }) : null,
    h("ul", { class: "notas" },
      tt.excedido ? h("li", { class: "valor-negativo" }, `${tt.categoriasExcedidas} categoria(s) acima do limite, somando ${moeda(tt.excedido)} de excesso.`) : null,
      tt.foraDoOrcamento ? h("li", null, `${moeda(tt.foraDoOrcamento)} gastos em categorias sem orçamento.`) : null,
      t.receitasRecebidas ? h("li", null, `O planejado equivale a ${formatarPercentual(percentual(tt.planejado, t.receitasRecebidas))} das receitas recebidas no mês (${moeda(t.receitasRecebidas)}).`) : null,
      t.receitasRecebidas && tt.planejado > t.receitasRecebidas ? h("li", { class: "valor-negativo" }, `O orçamento planejado é maior que as receitas recebidas em ${moeda(tt.planejado - t.receitasRecebidas)}.`) : null)) : null;

  const lista = mostradas.length ? h("ul", { class: "lista-orcamento" }, mostradas.map((c) => {
    const l = porCat.get(c.id), o = orcPorCat.get(c.id);
    return h("li", null, h("button", { type: "button", class: ["linha-orcamento", !o && "sem-limite"], dataset: { categoriaId: c.id, nivel: l ? l.nivel : "vazio", acao: "editar-limite" }, onClick: () => editar(c) },
      iconeCategoria(c),
      h("span", { class: "linha-corpo" },
        h("span", { class: "linha-topo" }, h("span", { class: "linha-nome" }, c.nome, c.ativo ? null : h("small", { class: "texto-suave" }, " (desativada)")),
          h("span", { class: "linha-valores" }, o ? [h("strong", null, moeda(l ? l.gasto : 0)), h("span", { class: "texto-suave" }, " / " + moeda(o.limite))] : l ? h("strong", null, moeda(l.gasto)) : h("span", { class: "texto-suave" }, "Definir limite"))),
        o ? barra({ percentual: l ? l.percentualUso : 0, nivel: l ? l.nivel : "dentro", rotulo: `${c.nome}: orçamento utilizado` }) : null,
        l || o ? h("span", { class: "linha-rodape" }, selo(l ? l.nivel : "dentro"), h("span", { class: "linha-frase" }, l ? fraseSituacao(l) : `${moeda(o.limite)} disponíveis`)) : null)));
  })) : vazio({ icone: "categorias", titulo: "Nenhuma categoria de despesa", texto: "Crie categorias em Configurações › Categorias.", acao: link({ rotulo: "Categorias", href: "#/configuracoes/categorias", estilo: "primario", pequeno: true }) });

  return h("div", { class: "tela tela-orcamento" },
    cabecalho({ titulo: "Orçamento", subtitulo: "Quanto você planeja gastar em cada categoria", acoes: faltamCopiar ? [botao({ rotulo: `Copiar de ${rotuloMes(anterior)}`, icone: "copiar", estilo: "secundario", acao: "copiar-mes-anterior", aoClicar: copiar })] : [] }),
    seletorMes({ mes: ctx.mes, mesAtual: ctx.mesAtual, diaInicio: ctx.cfg.diaInicioMes, aoMudar: ctx.irParaMes }),
    resumoCartao,
    !tt.planejado && !tt.realizado ? aviso({ tipo: "info", titulo: `Nenhum orçamento em ${rotuloMes(ctx.mes)}`, texto: "Toque numa categoria para definir o limite do mês. O app compara o planejado com o que você gastar — sem bloquear nada." }) : null,
    cartao({ titulo: "Limites por categoria", subtitulo: "Toque numa categoria para definir ou alterar o limite" }, lista));
}
