// Metas e reservas: objetivo, quanto já está guardado, quanto falta, prazo e quanto guardar por mês.
// Guardar dinheiro numa meta não é despesa: o valor continua no saldo, mas aparece como "reservado".
import { h } from "./dom.js";
import { icone } from "./icones.js";
import { cabecalho, cartao, moeda, barra, botao, vazio, toast, modal, modalFormulario, confirmar, campo, entradaTexto, entradaValor, entradaData, areaTexto, seletor, lerValor, lerTexto, lerOpcao, formatarPercentual, par } from "./componentes.js";
import * as Metas from "../data/metas.js";
import { progressoMeta, CATEGORIAS_META, STATUS_META, categoriaMeta } from "../nucleo/metas.js";
import { dataBR, dataValida } from "../nucleo/datas.js";
import { somar } from "../nucleo/dinheiro.js";
import { ErroValidacao } from "../nucleo/validacao.js";

async function formularioMeta(ctx, meta = null) {
  const campos = [
    campo({ rotulo: "Nome da meta", controle: entradaTexto({ nome: "nome", valor: meta ? meta.nome : "", max: 60, obrigatorio: true, placeholder: "Ex.: Reserva de emergência" }) }),
    campo({ rotulo: "Categoria", controle: seletor({ nome: "categoria", valor: meta ? meta.categoria : "reserva", opcoes: CATEGORIAS_META.map((c) => ({ valor: c.id, rotulo: `${c.icone} ${c.nome}` })) }) }),
    h("div", { class: "campos-linha" },
      campo({ rotulo: "Objetivo", controle: entradaValor({ nome: "valorObjetivo", valor: meta ? meta.valorObjetivo : null }) }),
      meta ? null : campo({ rotulo: "Já guardado", controle: entradaValor({ nome: "valorInicial", valor: 0, obrigatorio: false }), ajuda: "O que você já tem separado para ela" })),
    h("div", { class: "campos-linha" },
      campo({ rotulo: "Início", controle: entradaData({ nome: "dataInicio", valor: meta ? meta.dataInicio : ctx.hoje }) }),
      campo({ rotulo: "Prazo (opcional)", controle: entradaData({ nome: "dataObjetivo", valor: meta && meta.dataObjetivo ? meta.dataObjetivo : "", obrigatorio: false }), ajuda: "Com prazo, o app calcula quanto guardar por mês" })),
    campo({ rotulo: "Observação (opcional)", controle: areaTexto({ nome: "observacao", valor: meta ? meta.observacao : "" }) }),
  ];
  const extras = meta ? [
    { rotulo: "Excluir", estilo: "perigo-fantasma", icone: "lixeira", acao: "excluir-meta", aoClicar: async () => {
      const ok = await confirmar({ titulo: "Excluir a meta?", mensagem: `“${meta.nome}” e suas movimentações serão excluídas${meta.valorAtual ? `. O valor guardado (${moeda(meta.valorAtual)}) volta a contar como disponível` : ""}. Tudo fica registrado no histórico.`, ok: "Excluir", perigo: true });
      if (!ok) return undefined;
      await Metas.remover(meta.id);
      return { excluida: true };
    } },
    meta.status === "ativa"
      ? { rotulo: "Marcar como concluída", estilo: "secundario", icone: "check", acao: "concluir-meta", aoClicar: async () => { await Metas.alterarStatus(meta.id, "concluida"); return { status: "concluida" }; } }
      : { rotulo: "Reativar", estilo: "secundario", acao: "reativar-meta", aoClicar: async () => { await Metas.alterarStatus(meta.id, "ativa"); return { status: "ativa" }; } },
  ] : [];
  return modalFormulario({
    titulo: meta ? "Editar meta" : "Nova meta", nome: "meta", campos, extras, rotuloOk: meta ? "Salvar" : "Criar meta",
    aoEnviar: async (form) => {
      const valorObjetivo = lerValor(form, "valorObjetivo");
      if (!Number.isSafeInteger(valorObjetivo) || valorObjetivo <= 0) throw new ErroValidacao("Informe o objetivo (um valor maior que zero).");
      const dataObjetivo = lerTexto(form, "dataObjetivo") || null;
      if (dataObjetivo && !dataValida(dataObjetivo)) throw new ErroValidacao("Prazo inválido.");
      const entrada = { nome: lerTexto(form, "nome"), categoria: lerOpcao(form, "categoria"), valorObjetivo, dataInicio: lerTexto(form, "dataInicio"), dataObjetivo, observacao: lerTexto(form, "observacao") };
      if (!entrada.nome.trim()) throw new ErroValidacao("Dê um nome à meta.");
      if (meta) { await Metas.atualizar(meta.id, entrada); return { salvo: true }; }
      const textoInicial = lerTexto(form, "valorInicial").trim();
      const valorInicial = textoInicial ? lerValor(form, "valorInicial") : 0;
      if (!Number.isSafeInteger(valorInicial) || valorInicial < 0) throw new ErroValidacao("Valor já guardado inválido.");
      await Metas.criar({ ...entrada, valorInicial });
      return { criada: true };
    },
  });
}

async function formularioMovimento(ctx, meta, tipo) {
  const guardar = tipo === "aporte";
  return modalFormulario({
    titulo: `${guardar ? "Guardar em" : "Retirar de"} “${meta.nome}”`, nome: "movimento",
    campos: [
      h("p", { class: "texto-suave" }, `Guardado agora: ${moeda(meta.valorAtual)}. ${guardar ? "O valor continua no seu saldo, mas passa a contar como reservado." : "O valor volta a contar como disponível."}`),
      h("div", { class: "campos-linha" },
        campo({ rotulo: "Valor", controle: entradaValor({ nome: "valor" }) }),
        campo({ rotulo: "Data", controle: entradaData({ nome: "data", valor: ctx.hoje }) })),
      campo({ rotulo: "Observação (opcional)", controle: areaTexto({ nome: "observacao" }) }),
    ],
    rotuloOk: guardar ? "Guardar" : "Retirar",
    aoEnviar: async (form) => {
      const valor = lerValor(form, "valor");
      if (!Number.isSafeInteger(valor) || valor <= 0) throw new ErroValidacao("Informe um valor maior que zero.");
      await Metas.movimentar(meta.id, { tipo, valor, data: lerTexto(form, "data"), observacao: lerTexto(form, "observacao") });
      return { valor };
    },
  });
}

async function verMovimentos(meta) {
  const movs = await Metas.movimentos(meta.id);
  await modal({ titulo: `Movimentações · ${meta.nome}`, acoes: [{ rotulo: "Fechar", valor: true, estilo: "secundario" }],
    conteudo: movs.length ? h("ul", { class: "lista lista-compacta" }, movs.map((m) => h("li", { class: "item-simples" },
      h("span", null, h("strong", null, m.tipo === "aporte" ? "Guardado" : "Retirado"), h("small", { class: "texto-suave" }, ` · ${dataBR(m.data)}${m.observacao ? " · " + m.observacao : ""}`)),
      h("span", { class: m.tipo === "aporte" ? "valor valor-positivo" : "valor valor-negativo" }, (m.tipo === "aporte" ? "+" : "−") + moeda(m.valor))))) : h("p", null, "Nenhuma movimentação ainda.") });
}

function cartaoMeta(ctx, meta, recarregar) {
  const p = progressoMeta({ ...meta, hoje: ctx.hoje });
  const cat = categoriaMeta(meta.categoria);
  const prazo = meta.dataObjetivo ? (p.prazoVencido ? `prazo vencido em ${dataBR(meta.dataObjetivo)}` : `até ${dataBR(meta.dataObjetivo)} (${p.meses} ${p.meses === 1 ? "mês" : "meses"})`) : "sem prazo";
  const acao = (fn) => async () => { const r = await fn(); if (r) { toast("Meta atualizada.", "sucesso"); recarregar(); } };
  return h("article", { class: ["meta", "meta-" + meta.status, p.atingida && "meta-atingida"], dataset: { metaId: meta.id } },
    h("header", { class: "meta-cabecalho" }, h("span", { class: "categoria-icone", "aria-hidden": "true" }, cat.icone),
      h("div", { class: "meta-titulos" }, h("h3", null, meta.nome), meta.nome === cat.nome ? null : h("small", { class: "texto-suave" }, cat.nome)),
      h("span", { class: ["etiqueta", "etiqueta-" + meta.status] }, p.atingida && meta.status === "ativa" ? "Atingida 🎉" : STATUS_META[meta.status])),
    h("div", { class: "meta-valores" }, h("strong", { class: "valor", dataset: { campo: "valor-atual" } }, moeda(meta.valorAtual)), h("span", { class: "texto-suave" }, ` de ${moeda(meta.valorObjetivo)}`)),
    barra({ percentual: p.percentual, nivel: p.atingida ? "dentro" : "meta", rotulo: `Progresso da meta ${meta.nome}` }),
    h("dl", { class: "meta-detalhes" },
      par("Progresso", h("span", { dataset: { campo: "percentual" } }, formatarPercentual(p.percentual))),
      par("Falta", h("span", { dataset: { campo: "restante" } }, moeda(p.restante))),
      par("Prazo", prazo),
      p.porMes != null && !p.atingida ? par("Guardar por mês", h("strong", { dataset: { campo: "por-mes" } }, moeda(p.porMes))) : null),
    h("div", { class: "meta-acoes" },
      meta.status !== "cancelada" ? botao({ rotulo: "Guardar", icone: "mais", pequeno: true, acao: "guardar", aoClicar: acao(() => formularioMovimento(ctx, meta, "aporte")) }) : null,
      meta.valorAtual > 0 ? botao({ rotulo: "Retirar", estilo: "secundario", pequeno: true, acao: "retirar", aoClicar: acao(() => formularioMovimento(ctx, meta, "retirada")) }) : null,
      botao({ rotulo: "Movimentações", estilo: "fantasma", pequeno: true, icone: "historico", acao: "movimentacoes", aoClicar: () => verMovimentos(meta) }),
      botao({ rotulo: "Editar", estilo: "fantasma", pequeno: true, icone: "editar", acao: "editar-meta", aoClicar: acao(() => formularioMeta(ctx, meta)) })));
}

export async function render(ctx) {
  const metas = await Metas.listar();
  const recarregar = () => ctx.recarregar();
  const nova = async () => { if (await formularioMeta(ctx)) { toast("Meta criada.", "sucesso"); recarregar(); } };
  const reservado = somar(metas.map((m) => m.valorAtual));
  const ativas = metas.filter((m) => m.status === "ativa");
  const sugestao = somar(ativas.map((m) => progressoMeta({ ...m, hoje: ctx.hoje })).filter((p) => p.porMes).map((p) => p.porMes));
  return h("div", { class: "tela tela-metas" },
    cabecalho({ titulo: "Metas e reservas", subtitulo: "Dinheiro separado para objetivos", acoes: [botao({ rotulo: "Nova meta", icone: "mais", acao: "nova-meta", aoClicar: nova })] }),
    metas.length ? cartao({ classe: "cartao-resumo" }, h("div", { class: "numeros" },
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Total reservado"), h("span", { class: "numero-valor valor", dataset: { campo: "total-reservado" } }, moeda(reservado))),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Metas ativas"), h("span", { class: "numero-valor" }, String(ativas.length))),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Guardar por mês (prazos)"), h("span", { class: "numero-valor valor" }, moeda(sugestao)))),
      h("p", { class: "nota" }, icone("info", { tamanho: 16 }), " Guardar numa meta não é uma despesa: o valor continua no seu saldo e aparece em Início como “reservado”.")) : null,
    metas.length ? h("div", { class: "grade-metas" }, metas.map((m) => cartaoMeta(ctx, m, recarregar)))
      : vazio({ icone: "metas", titulo: "Nenhuma meta ainda", texto: "Crie metas como reserva de emergência, viagem ou uma compra. O app mostra o progresso e quanto guardar por mês para chegar lá.", acao: botao({ rotulo: "Criar a primeira meta", icone: "mais", acao: "nova-meta", aoClicar: nova }) }));
}
