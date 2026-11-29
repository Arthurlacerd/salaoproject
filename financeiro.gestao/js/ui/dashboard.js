// Início (dashboard): posição de hoje (saldo atual → reservado → comprometido → disponível), resumo do mês,
// orçamento planejado × realizado e a situação de cada categoria. Poucos elementos, do mais importante para o resto.
import { h } from "./dom.js";
import { icone } from "./icones.js";
import { cabecalho, cartao, seletorMes, valor, moeda, moedaSinal, selo, barra, fraseSituacao, iconeCategoria, nomeCategoria, botao, link, vazio, aviso, formatarPercentual } from "./componentes.js";
import { painel } from "../data/consultas.js";
import { situacao as situacaoBackup } from "../data/backup.js";
import { rotuloMes, mesmoMes, nomeMes, dataBR } from "../nucleo/datas.js";
import { abrirFormulario } from "./lancamentos.js";

function lembreteBackup(sb, cfg) {
  if (!sb.temDados || !cfg.lembreteBackupDias) return null;
  if (sb.ultimoBackupEm && sb.dias <= cfg.lembreteBackupDias) return null;
  return aviso({ tipo: "atencao", titulo: sb.ultimoBackupEm ? `Seu último backup tem ${sb.dias} dias` : "Você ainda não exportou nenhum backup",
    texto: "Os dados ficam só neste aparelho. Guarde um arquivo de backup fora dele.", acoes: link({ rotulo: "Fazer backup", href: "#/configuracoes/backup", pequeno: true, estilo: "primario", acao: "ir-backup" }) });
}

function hero(pos, ctx) {
  const linha = (rotulo, c, campo, dica = null) => h("div", { class: "hero-linha" },
    h("dt", null, rotulo, dica ? h("small", null, dica) : null),
    h("dd", { dataset: { campo } }, c ? "−" + moeda(c) : moeda(0)));
  return h("section", { class: "hero", "aria-label": "Posição de hoje" },
    h("div", { class: "hero-topo" }, h("span", { class: "hero-rotulo" }, "Saldo atual"), h("span", { class: "hero-data" }, `hoje, ${dataBR(ctx.hoje).slice(0, 5)}`)),
    h("div", { class: ["hero-valor", pos.saldoAtual < 0 && "hero-valor-negativo"], dataset: { campo: "saldo-atual" } }, moeda(pos.saldoAtual)),
    h("dl", { class: "hero-detalhes" },
      linha("Reservado em metas", pos.reservado, "reservado"),
      linha(`A gastar no orçamento de ${nomeMes(ctx.mesAtual.mes)}`, pos.restanteOrcamento, "comprometido-orcamento"),
      pos.despesasAgendadas ? linha("Despesas agendadas", pos.despesasAgendadas, "agendadas", "lançadas com data futura") : null,
      h("div", { class: "hero-linha hero-disponivel" }, h("dt", null, "Disponível"), h("dd", { dataset: { campo: "disponivel" }, class: pos.disponivel < 0 ? "valor-negativo" : "" }, moeda(pos.disponivel)))),
    pos.disponivel < 0 ? h("p", { class: "hero-alerta", role: "status" }, icone("alerta", { tamanho: 16 }), `O planejamento e as reservas passam o saldo em ${moeda(-pos.disponivel)}.`) : null);
}

function resumoMes(p) {
  const t = p.totais;
  return cartao({ classe: "cartao-mes", rotulo: "Resumo do mês" }, h("div", { class: "numeros" },
    h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Receitas do mês"), valor(t.receitasRecebidas, { classe: "numero-valor", tom: "positivo", campo: "receitas-mes" }), t.receitasPrevistas ? h("small", { class: "numero-extra" }, `+ ${moeda(t.receitasPrevistas)} a receber`) : null),
    h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Despesas do mês"), valor(t.despesas, { classe: "numero-valor", campo: "despesas-mes" })),
    h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Saldo do mês"), h("span", { class: ["numero-valor", "valor", t.saldo < 0 ? "valor-negativo" : t.saldo > 0 ? "valor-positivo" : ""], dataset: { campo: "saldo-mes" } }, moeda(t.saldo)))));
}

function cartaoOrcamento(p, ctx) {
  const tt = p.resumo.totais;
  if (!tt.planejado) {
    return cartao({ titulo: "Orçamento do mês" }, vazio({ icone: "orcamento", titulo: `Nenhum orçamento em ${rotuloMes(p.mes)}`, texto: "Defina quanto pretende gastar em cada categoria para comparar planejado × realizado.", acao: link({ rotulo: "Definir orçamento", href: "#/orcamento", estilo: "primario", pequeno: true, acao: "definir-orcamento" }) }));
  }
  return cartao({ titulo: "Orçamento do mês", acao: link({ rotulo: "Ajustar", href: "#/orcamento", estilo: "fantasma", pequeno: true }) },
    h("div", { class: "numeros numeros-4", dataset: { bloco: "orcamento" } },
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Planejado"), h("span", { class: "numero-valor valor", dataset: { campo: "planejado" } }, moeda(tt.planejado))),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Realizado"), h("span", { class: "numero-valor valor", dataset: { campo: "realizado" } }, moeda(tt.realizado))),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Diferença"), h("span", { class: ["numero-valor", "valor", tt.diferenca < 0 ? "valor-negativo" : ""], dataset: { campo: "diferenca" } }, moedaSinal(tt.diferenca))),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Utilizado"), h("span", { class: "numero-valor", dataset: { campo: "utilizado" } }, formatarPercentual(tt.percentualUtilizado)))),
    barra({ percentual: tt.percentualUtilizado, nivel: tt.nivel, rotulo: "Orçamento utilizado" }),
    tt.foraDoOrcamento ? h("p", { class: "nota" }, `Inclui ${moeda(tt.foraDoOrcamento)} gastos em categorias sem orçamento.`) : null);
}

export function linhaCategoria(l) {
  const valores = l.planejado ? [h("strong", null, moeda(l.gasto)), h("span", { class: "texto-suave" }, " / " + moeda(l.limite))] : [h("strong", null, moeda(l.gasto))];
  return h("li", { class: "linha-categoria", dataset: { categoriaId: l.categoriaId, nivel: l.nivel } },
    iconeCategoria(l.categoria),
    h("div", { class: "linha-corpo" },
      h("div", { class: "linha-topo" }, h("span", { class: "linha-nome" }, nomeCategoria(l.categoria)), h("span", { class: "linha-valores" }, valores)),
      l.planejado ? barra({ percentual: l.percentualUso, nivel: l.nivel, rotulo: `${nomeCategoria(l.categoria)}: orçamento utilizado` }) : null,
      h("div", { class: "linha-rodape" }, selo(l.nivel), h("span", { class: ["linha-frase", l.situacao === "excedido" && "valor-negativo"], dataset: { campo: "frase" } }, fraseSituacao(l)))));
}

function cartaoCategorias(p) {
  if (!p.resumo.linhas.length) return null;
  return cartao({ titulo: "Categorias", subtitulo: "Planejado × realizado no mês" }, h("ul", { class: "lista-categorias" }, p.resumo.linhas.map(linhaCategoria)));
}

function cartaoMetas(p) {
  const ativas = p.metas.filter((m) => m.status === "ativa").slice(0, 3);
  if (!ativas.length) return null;
  return cartao({ titulo: "Metas", acao: link({ rotulo: "Ver todas", href: "#/metas", estilo: "fantasma", pequeno: true }) },
    h("ul", { class: "lista-metas-resumo" }, ativas.map((m) => h("li", null,
      h("div", { class: "linha-topo" }, h("span", { class: "linha-nome" }, m.nome), h("span", { class: "linha-valores" }, h("strong", null, moeda(m.valorAtual)), h("span", { class: "texto-suave" }, " / " + moeda(m.valorObjetivo)))),
      barra({ percentual: m.progresso.percentual, nivel: m.progresso.atingida ? "dentro" : "meta", rotulo: `Progresso da meta ${m.nome}` }),
      h("small", { class: "texto-suave" }, `${formatarPercentual(m.progresso.percentual)}${m.progresso.porMes ? ` · guardar ${moeda(m.progresso.porMes)}/mês` : ""}`)))));
}

export async function render(ctx) {
  const [p, sb] = await Promise.all([painel(ctx.mes, ctx.cfg, ctx.hoje), situacaoBackup()]);
  const nova = (natureza) => async () => { const r = await abrirFormulario(natureza, ctx, null); if (r) ctx.recarregar(); };
  const primeiroUso = !p.temLancamentos && !p.resumo.totais.planejado;
  return h("div", { class: "tela tela-inicio" },
    cabecalho({ titulo: "Início", subtitulo: mesmoMes(ctx.mes, ctx.mesAtual) ? "Visão geral do mês atual" : `Visão de ${rotuloMes(ctx.mes)}` }),
    seletorMes({ mes: ctx.mes, mesAtual: ctx.mesAtual, diaInicio: ctx.cfg.diaInicioMes, aoMudar: ctx.irParaMes }),
    lembreteBackup(sb, ctx.cfg),
    primeiroUso ? aviso({ tipo: "info", titulo: "Bem-vindo ao FINANCEIRO.GESTÃO", texto: "Comece registrando suas receitas do mês, depois defina o orçamento por categoria. Os dados ficam somente neste aparelho.", icone: "info" }) : null,
    hero(p.posicao, ctx),
    h("div", { class: "acoes-rapidas" },
      botao({ rotulo: "Despesa", icone: "mais", acao: "nova-despesa", aoClicar: nova("despesa"), classe: "botao-despesa" }),
      botao({ rotulo: "Receita", icone: "mais", acao: "nova-receita", estilo: "secundario", aoClicar: nova("receita") })),
    resumoMes(p),
    cartaoOrcamento(p, ctx),
    cartaoCategorias(p),
    cartaoMetas(p));
}
