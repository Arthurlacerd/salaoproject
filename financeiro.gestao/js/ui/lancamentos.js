// Telas e formulários de lançamentos (receitas e despesas compartilham a lista e o formulário).
// Despesa: prévia do impacto no orçamento enquanto digita; aviso de DESPESA NÃO PLANEJADA antes de gravar (com
// "Registrar mesmo assim" — nunca impede); depois de gravar, o resultado (dentro / próximo do limite / ULTRAPASSADO).
import { h, limpar } from "./dom.js";
import { icone } from "./icones.js";
import {
  cabecalho, cartao, seletorMes, valor, moeda, moedaSinal, selo, botao, vazio, toast, modal, modalFormulario, confirmar, campo,
  entradaTexto, entradaValor, entradaData, areaTexto, seletor, caixa, segmentado, lerValor, lerTexto, lerMarcado, lerOpcao,
  iconeCategoria, nomeCategoria, par, formatarPercentual,
} from "./componentes.js";
import * as Cat from "../data/categorias.js";
import * as Rec from "../data/receitas.js";
import * as Desp from "../data/despesas.js";
import { retrato, doMes } from "../data/consultas.js";
import { intervaloMes, rotuloMes, mesmoMes, dataValida, partes } from "../nucleo/datas.js";
import { resumoOrcamento, NIVEIS } from "../nucleo/orcamento.js";
import { totaisPeriodo } from "../nucleo/saldo.js";
import { somar } from "../nucleo/dinheiro.js";
import { TIPOS_RECEITA, TIPOS_DESPESA, ErroValidacao } from "../nucleo/validacao.js";

const DIAS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
function diaLongo(data) { const { ano, mes, dia } = partes(data); return `${DIAS[new Date(ano, mes - 1, dia).getDay()]}, ${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}`; }

export const CONFIG = {
  receita: { titulo: "Receitas", singular: "receita", repo: Rec, tipos: TIPOS_RECEITA, tipoPadrao: "recebida", rotuloTipo: "Situação", nova: "Nova receita", acao: "nova-receita", exemplo: "Ex.: Salário de novembro" },
  despesa: { titulo: "Despesas", singular: "despesa", repo: Desp, tipos: TIPOS_DESPESA, tipoPadrao: "variavel", rotuloTipo: "Tipo", nova: "Nova despesa", acao: "nova-despesa", exemplo: "Ex.: Posto de gasolina" },
};

/** Data sugerida para um lançamento novo: hoje, se o mês em foco é o atual; senão, o 1º dia do mês em foco. */
function dataSugerida(ctx) { return mesmoMes(ctx.mes, ctx.mesAtual) ? ctx.hoje : intervaloMes(ctx.mes, ctx.cfg.diaInicioMes).inicio; }

function lerEntrada(form) {
  const v = lerValor(form, "valor");
  if (!lerTexto(form, "descricao").trim()) throw new ErroValidacao("Informe a descrição.");
  if (!Number.isSafeInteger(v) || v <= 0) throw new ErroValidacao("Informe um valor maior que zero, por exemplo 300 ou 1.234,56.");
  const data = lerTexto(form, "data");
  if (!dataValida(data)) throw new ErroValidacao("Informe uma data válida.");
  const categoriaId = Number(lerOpcao(form, "categoriaId"));
  if (!categoriaId) throw new ErroValidacao("Escolha a categoria.");
  return { descricao: lerTexto(form, "descricao"), valor: v, data, categoriaId, tipo: lerOpcao(form, "tipo"), recorrente: lerMarcado(form, "recorrente"), observacao: lerTexto(form, "observacao") };
}

// ---------- prévia e resultado do orçamento (despesas) ----------
function desenharPrevia(alvo, imp, cat) {
  limpar(alvo);
  if (!imp) { alvo.hidden = true; return; }
  alvo.hidden = false;
  const periodo = rotuloMes(imp.mes);
  if (imp.limite == null) {
    alvo.dataset.nivel = "nao_planejado";
    alvo.append(selo("nao_planejado", "Despesa não planejada"), h("p", null, `${cat.icone} ${cat.nome} não tem orçamento em ${periodo}. Você pode registrar mesmo assim.`));
    return;
  }
  const d = imp.depois;
  alvo.dataset.nivel = d.nivel;
  alvo.append(
    h("div", { class: "previa-topo" }, selo(d.nivel), h("span", { class: "texto-suave" }, `${cat.icone} ${cat.nome} · ${periodo}`)),
    h("div", { class: "previa-numeros" },
      par("Orçamento", moeda(imp.limite)), par("Já gasto", moeda(imp.gastoAnterior)), par("Com esta despesa", h("strong", null, moeda(d.gasto))),
      d.situacao === "excedido" ? par("Excedente", h("strong", { class: "valor-negativo" }, moedaSinal(d.excedente))) : par("Disponível depois", moeda(d.disponivel))));
}

async function avisoNaoPlanejada(imp, cat) {
  return (await modal({
    titulo: "⚠️ DESPESA NÃO PLANEJADA", tom: "atencao", classe: "modal-nao-planejada",
    conteudo: [h("p", { class: "destaque" }, "Esta categoria não possui limite definido para este período."), h("p", { class: "texto-suave" }, `${cat.icone} ${cat.nome} · ${rotuloMes(imp.mes)}`), h("p", { class: "texto-suave" }, "A despesa será registrada normalmente e aparecerá como “sem orçamento”.")],
    acoes: [{ rotulo: "Voltar", valor: false, estilo: "secundario", acao: "voltar" }, { rotulo: "Registrar mesmo assim", valor: true, acao: "registrar-mesmo-assim", autofoco: true }],
  })) === true;
}

async function mostrarResultado(r, ctx) {
  const d = r.impacto.depois, cat = r.categoria;
  if (d.situacao === "excedido") {
    const ir = await modal({
      titulo: "🔴 Orçamento ultrapassado", tom: "perigo", classe: "modal-resultado",
      conteudo: [
        h("dl", { class: "resultado-orcamento", dataset: { resultado: "excedido" } },
          h("div", null, h("dt", null, "Orçamento:"), h("dd", { dataset: { campo: "limite" } }, moeda(d.limite))),
          h("div", null, h("dt", null, "Gasto:"), h("dd", { dataset: { campo: "gasto" } }, moeda(d.gasto))),
          h("div", { class: "resultado-excedente" }, h("dt", null, "Excedente:"), h("dd", { dataset: { campo: "excedente" } }, moeda(d.excedente)))),
        h("p", { class: "resultado-status" }, "STATUS: 🔴 ORÇAMENTO ULTRAPASSADO"),
        h("p", { class: "texto-suave" }, `A despesa foi registrada normalmente em ${cat.icone} ${cat.nome} (${rotuloMes(r.impacto.mes)}). O orçamento não foi alterado.`)],
      acoes: [{ rotulo: "Ver orçamento", valor: "orcamento", estilo: "secundario", acao: "ver-orcamento" }, { rotulo: "Entendi", valor: true, acao: "ok", autofoco: true }],
    });
    if (ir === "orcamento") ctx.navegar("#/orcamento");
  } else if (d.situacao === "nao_planejado") toast(`Despesa registrada em ${cat.nome} (sem orçamento neste mês).`, "aviso");
  else if (d.nivel === "atencao") toast(`Despesa registrada. 🟡 ${cat.nome}: ${formatarPercentual(d.percentualUso)} do orçamento — ${moeda(d.disponivel)} disponíveis.`, "aviso");
  else toast(`Despesa registrada. 🟢 ${cat.nome}: ${moeda(d.disponivel)} disponíveis.`, "sucesso");
}

/** Abre o formulário (novo ou edição). Resolve quando o usuário salva, exclui ou cancela. */
export async function abrirFormulario(natureza, ctx, registro = null) {
  const C = CONFIG[natureza];
  const cats = (await Cat.listar({ tipo: natureza })).filter((c) => c.ativo || (registro && c.id === registro.categoriaId));
  if (!cats.length) { toast(`Crie uma categoria de ${natureza} em Configurações › Categorias.`, "aviso"); return null; }
  const porId = new Map(cats.map((c) => [c.id, c]));
  const previa = natureza === "despesa" ? h("div", { class: "previa-orcamento", "aria-live": "polite", hidden: true, dataset: { previa: "" } }) : null;
  const campos = [
    campo({ rotulo: "Descrição", controle: entradaTexto({ nome: "descricao", valor: registro ? registro.descricao : "", max: 80, obrigatorio: true, placeholder: C.exemplo }) }),
    h("div", { class: "campos-linha" },
      campo({ rotulo: "Valor", controle: entradaValor({ nome: "valor", valor: registro ? registro.valor : null }) }),
      campo({ rotulo: "Data", controle: entradaData({ nome: "data", valor: registro ? registro.data : dataSugerida(ctx) }) })),
    campo({ rotulo: "Categoria", controle: seletor({ nome: "categoriaId", obrigatorio: true, vazioRotulo: "Escolha a categoria…", valor: registro ? registro.categoriaId : "", opcoes: cats.map((c) => ({ valor: c.id, rotulo: `${c.icone} ${c.nome}${c.ativo ? "" : " (desativada)"}` })) }) }),
    segmentado({ nome: "tipo", rotulo: C.rotuloTipo, valor: registro ? registro.tipo : C.tipoPadrao, opcoes: Object.entries(C.tipos).map(([valor, rotulo]) => ({ valor, rotulo })) }),
    caixa({ nome: "recorrente", rotulo: "Recorrente (acontece todo mês)", marcado: registro ? registro.recorrente : false }),
    campo({ rotulo: "Observação (opcional)", controle: areaTexto({ nome: "observacao", valor: registro ? registro.observacao : "" }) }),
    previa,
  ];
  let ultimaPrevia = 0;
  const atualizarPrevia = async (form) => {
    if (!previa) return;
    const eu = ++ultimaPrevia;
    const v = lerValor(form, "valor"), data = lerTexto(form, "data"), cat = porId.get(Number(lerOpcao(form, "categoriaId")));
    if (!cat || !dataValida(data)) return desenharPrevia(previa, null);
    try {
      const imp = await Desp.impactoNoOrcamento({ categoriaId: cat.id, data, valor: Number.isSafeInteger(v) && v > 0 ? v : 0, ignorarId: registro ? registro.id : null, percentualAlerta: ctx.cfg.percentualAlerta });
      if (eu === ultimaPrevia) desenharPrevia(previa, imp, cat);
    } catch (_) { desenharPrevia(previa, null); }
  };
  const extras = registro ? [{
    rotulo: "Excluir", estilo: "perigo-fantasma", icone: "lixeira", acao: "excluir",
    aoClicar: async () => {
      const ok = await confirmar({ titulo: `Excluir ${C.singular}?`, mensagem: `“${registro.descricao}” (${moeda(registro.valor)}) será excluída. A exclusão fica registrada no histórico.`, ok: "Excluir", perigo: true });
      if (!ok) return undefined;
      await C.repo.remover(registro.id);
      return { excluido: true };
    },
  }] : [];
  if (registro && natureza === "receita" && registro.tipo === "prevista") extras.push({ rotulo: "Marcar como recebida", estilo: "secundario", icone: "check", acao: "marcar-recebida", aoClicar: async () => { await Rec.marcarRecebida(registro.id); return { recebida: true }; } });

  const r = await modalFormulario({
    titulo: registro ? `Editar ${C.singular}` : C.nova, nome: natureza, campos, extras, rotuloOk: registro ? "Salvar alterações" : "Registrar",
    aoMontar: (form) => {
      if (!previa) return;
      let t = null;
      form.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => atualizarPrevia(form), 180); });
      form.addEventListener("change", () => atualizarPrevia(form));
      atualizarPrevia(form);
    },
    aoEnviar: async (form) => {
      const entrada = lerEntrada(form);
      const cat = porId.get(entrada.categoriaId);
      if (natureza === "receita") {
        if (registro) await Rec.atualizar(registro.id, entrada); else await Rec.criar(entrada);
        return { salvo: true };
      }
      const imp = await Desp.impactoNoOrcamento({ categoriaId: entrada.categoriaId, data: entrada.data, valor: entrada.valor, ignorarId: registro ? registro.id : null, percentualAlerta: ctx.cfg.percentualAlerta });
      const mudouPeriodo = !registro || registro.categoriaId !== entrada.categoriaId || registro.data !== entrada.data;
      if (imp.limite == null && mudouPeriodo && !(await avisoNaoPlanejada(imp, cat))) return undefined; // volta ao formulário
      if (registro) await Desp.atualizar(registro.id, entrada); else await Desp.criar(entrada);
      return { salvo: true, impacto: imp, categoria: cat };
    },
  });
  if (!r) return null;
  if (r.excluido) toast(`${C.titulo.slice(0, -1)} excluída.`, "sucesso");
  else if (r.recebida) toast("Receita marcada como recebida.", "sucesso");
  else if (natureza === "receita") toast(registro ? "Receita atualizada." : "Receita registrada.", "sucesso");
  else await mostrarResultado(r, ctx);
  return r;
}

// ---------- tela de lista ----------
export async function renderLista(natureza, ctx) {
  const C = CONFIG[natureza];
  const r = await retrato();
  const m = doMes(r, ctx.mes, ctx.cfg.diaInicioMes);
  const cats = new Map(r.categorias.map((c) => [c.id, c]));
  const itens = (natureza === "receita" ? m.receitas : m.despesas).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id));
  const niveis = natureza === "despesa" ? new Map(resumoOrcamento({ categorias: r.categorias.filter((c) => c.tipo === "despesa"), orcamentos: m.orcamentos, despesas: m.despesas, percentualAlerta: ctx.cfg.percentualAlerta }).linhas.map((l) => [l.categoriaId, l.nivel])) : null;
  const filtro = Number(ctx.params.get("categoria")) || 0;
  const visiveis = filtro ? itens.filter((x) => x.categoriaId === filtro) : itens;
  const abrir = async (reg) => { const res = await abrirFormulario(natureza, ctx, reg); if (res) ctx.recarregar(); };

  const t = totaisPeriodo(m);
  const resumo = natureza === "receita"
    ? cartao({ classe: "cartao-resumo" }, h("div", { class: "numeros" },
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Recebido no mês"), valor(t.receitasRecebidas, { classe: "numero-valor", tom: "positivo" })),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "A receber (previstas)"), valor(t.receitasPrevistas, { classe: "numero-valor" })),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Lançamentos"), h("span", { class: "numero-valor" }, String(itens.length)))))
    : cartao({ classe: "cartao-resumo" }, h("div", { class: "numeros" },
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Total do mês"), valor(t.despesas, { classe: "numero-valor" })),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Fora do orçamento"), valor(somar(itens.filter((x) => niveis.get(x.categoriaId) === "nao_planejado").map((x) => x.valor)), { classe: "numero-valor" })),
      h("div", { class: "numero" }, h("span", { class: "numero-rotulo" }, "Lançamentos"), h("span", { class: "numero-valor" }, String(itens.length)))));

  const usadas = [...new Set(itens.map((x) => x.categoriaId))].map((id) => cats.get(id)).filter(Boolean);
  const filtroEl = usadas.length > 1 ? h("label", { class: "filtro-categoria" }, h("span", { class: "sr-only" }, "Filtrar por categoria"),
    seletor({ nome: "filtro", valor: filtro || "", opcoes: [{ valor: "", rotulo: "Todas as categorias" }, ...usadas.map((c) => ({ valor: c.id, rotulo: `${c.icone} ${c.nome}` }))] })) : null;
  if (filtroEl) filtroEl.querySelector("select").addEventListener("change", (e) => ctx.navegar(`#/${ctx.caminho}?${new URLSearchParams({ ...Object.fromEntries(ctx.params), categoria: e.target.value }).toString()}`));

  const grupos = new Map();
  for (const x of visiveis) { if (!grupos.has(x.data)) grupos.set(x.data, []); grupos.get(x.data).push(x); }
  const lista = visiveis.length
    ? [...grupos].map(([data, xs]) => h("section", { class: "grupo-dia" },
      h("h3", { class: "grupo-dia-titulo" }, h("span", null, diaLongo(data)), h("span", { class: "grupo-dia-total" }, moeda(somar(xs.map((x) => x.valor))))),
      h("ul", { class: "lista" }, xs.map((x) => {
        const c = cats.get(x.categoriaId), nivel = niveis ? niveis.get(x.categoriaId) : null;
        const extras = [natureza === "receita" ? C.tipos[x.tipo] : C.tipos[x.tipo], x.recorrente ? "Recorrente" : null].filter(Boolean).join(" · ");
        return h("li", null, h("button", { type: "button", class: "item-lancamento", dataset: { id: x.id, acao: "editar-lancamento", tipo: x.tipo }, onClick: () => abrir(x) },
          iconeCategoria(c),
          h("span", { class: "item-textos" }, h("strong", { class: "item-descricao" }, x.descricao),
            h("small", null, nivel ? h("span", { class: ["ponto", "ponto-" + nivel], title: NIVEIS[nivel].rotulo, "aria-label": NIVEIS[nivel].rotulo }) : null, `${nomeCategoria(c)} · ${extras}`)),
          h("span", { class: ["item-valor", natureza === "receita" ? (x.tipo === "prevista" ? "valor-previsto" : "valor-positivo") : "valor-saida"] }, (natureza === "receita" ? "+" : "−") + moeda(x.valor))));
      }))))
    : [vazio({ icone: natureza === "receita" ? "receitas" : "despesas", titulo: filtro ? "Nenhum lançamento nesta categoria" : `Nenhuma ${C.singular} em ${rotuloMes(ctx.mes)}`, texto: natureza === "receita" ? "Registre salário, renda extra, freelance ou transferências recebidas." : "Registre o que você gastou para comparar com o orçamento.", acao: botao({ rotulo: C.nova, icone: "mais", acao: C.acao, aoClicar: () => abrir(null) }) })];

  return h("div", { class: "tela tela-" + C.titulo.toLowerCase() },
    cabecalho({ titulo: C.titulo, acoes: [botao({ rotulo: C.nova, icone: "mais", acao: C.acao, aoClicar: () => abrir(null) })] }),
    seletorMes({ mes: ctx.mes, mesAtual: ctx.mesAtual, diaInicio: ctx.cfg.diaInicioMes, aoMudar: ctx.irParaMes }),
    resumo,
    filtroEl,
    h("div", { class: "lancamentos" }, lista));
}
