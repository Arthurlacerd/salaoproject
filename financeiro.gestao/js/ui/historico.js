// Histórico: (1) lançamentos com filtros de período, tipo, categoria, valor e situação; (2) alterações (auditoria),
// com o antes e o depois de cada mudança. Os parâmetros da URL são validados (valor adulterado vira o padrão).
import { h } from "./dom.js";
import { cabecalho, cartao, moeda, selo, vazio, campo, entradaData, entradaValor, seletor, botao, iconeCategoria, nomeCategoria, par } from "./componentes.js";
import { buscarLancamentos } from "../data/consultas.js";
import * as Hist from "../data/historico.js";
import * as Cat from "../data/categorias.js";
import { intervaloMes, dataValida, dataBR, dataHoraBR } from "../nucleo/datas.js";
import { paraTexto, paraCentavos } from "../nucleo/dinheiro.js";
import { TIPOS_RECEITA, TIPOS_DESPESA } from "../nucleo/validacao.js";
import { NIVEIS } from "../nucleo/orcamento.js";

const SITUACOES = { recebida: "Receita recebida", prevista: "Receita prevista", dentro: "Despesa dentro do orçamento", atencao: "Despesa próxima do limite", excedido: "Despesa em categoria excedida", nao_planejado: "Despesa sem orçamento" };
const TIPOS = { todos: "Receitas e despesas", receitas: "Só receitas", despesas: "Só despesas" };
const centavosDaUrl = (v) => (/^\d{1,11}$/.test(v || "") ? Number(v) : null);

function filtrosDaUrl(ctx) {
  const p = ctx.params, i = intervaloMes(ctx.mes, ctx.cfg.diaInicioMes);
  let de = dataValida(p.get("de")) ? p.get("de") : i.inicio, ate = dataValida(p.get("ate")) ? p.get("ate") : i.fim;
  if (de > ate) [de, ate] = [ate, de];
  return {
    aba: p.get("aba") === "alteracoes" ? "alteracoes" : "lancamentos",
    de, ate,
    tipo: Object.hasOwn(TIPOS, p.get("tipo")) ? p.get("tipo") : "todos",
    categoriaId: /^[1-9]\d{0,9}$/.test(p.get("categoria") || "") ? Number(p.get("categoria")) : null,
    valorMin: centavosDaUrl(p.get("vmin")), valorMax: centavosDaUrl(p.get("vmax")),
    situacao: Object.hasOwn(SITUACOES, p.get("situacao")) ? p.get("situacao") : "",
    entidade: Object.hasOwn(Hist.ENTIDADES, p.get("entidade")) ? p.get("entidade") : "",
  };
}
function irCom(ctx, f) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ aba: f.aba, de: f.de, ate: f.ate, tipo: f.tipo !== "todos" ? f.tipo : "", categoria: f.categoriaId || "", vmin: f.valorMin ?? "", vmax: f.valorMax ?? "", situacao: f.situacao, entidade: f.entidade })) if (v !== "" && v != null) q.set(k, String(v));
  ctx.navegar("#/historico?" + q.toString());
}

async function abaLancamentos(ctx, f) {
  const cats = await Cat.listar();
  const r = await buscarLancamentos(f, ctx.cfg);
  const form = h("form", { class: "filtros", name: "filtros", novalidate: true },
    h("div", { class: "filtros-linha" },
      campo({ rotulo: "De", controle: entradaData({ nome: "de", valor: f.de }) }),
      campo({ rotulo: "Até", controle: entradaData({ nome: "ate", valor: f.ate }) }),
      campo({ rotulo: "Tipo", controle: seletor({ nome: "tipo", valor: f.tipo, opcoes: Object.entries(TIPOS).map(([valor, rotulo]) => ({ valor, rotulo })) }) }),
      campo({ rotulo: "Categoria", controle: seletor({ nome: "categoria", valor: f.categoriaId || "", opcoes: [{ valor: "", rotulo: "Todas" }, { grupo: "Despesas", opcoes: cats.filter((c) => c.tipo === "despesa").map((c) => ({ valor: c.id, rotulo: `${c.icone} ${c.nome}` })) }, { grupo: "Receitas", opcoes: cats.filter((c) => c.tipo === "receita").map((c) => ({ valor: c.id, rotulo: `${c.icone} ${c.nome}` })) }] }) }),
      campo({ rotulo: "Valor mínimo", controle: entradaValor({ nome: "vmin", valor: f.valorMin, obrigatorio: false, placeholder: "—" }) }),
      campo({ rotulo: "Valor máximo", controle: entradaValor({ nome: "vmax", valor: f.valorMax, obrigatorio: false, placeholder: "—" }) }),
      campo({ rotulo: "Situação", controle: seletor({ nome: "situacao", valor: f.situacao, opcoes: [{ valor: "", rotulo: "Todas" }, ...Object.entries(SITUACOES).map(([valor, rotulo]) => ({ valor, rotulo }))] }) })),
    h("div", { class: "filtros-acoes" }, botao({ rotulo: "Filtrar", tipo: "submit", acao: "filtrar", pequeno: true }), botao({ rotulo: "Limpar", estilo: "fantasma", pequeno: true, acao: "limpar-filtros", aoClicar: () => ctx.navegar("#/historico") })));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = (nome) => { const t = form.elements[nome].value.trim(); if (!t) return null; const c = paraCentavos(t); return Number.isSafeInteger(c) ? c : null; };
    irCom(ctx, { ...f, de: form.elements.de.value || f.de, ate: form.elements.ate.value || f.ate, tipo: form.elements.tipo.value, categoriaId: Number(form.elements.categoria.value) || null, valorMin: v("vmin"), valorMax: v("vmax"), situacao: form.elements.situacao.value });
  });
  const lista = r.itens.length ? h("ul", { class: "lista lista-historico" }, r.itens.map((x) => h("li", { class: "item-historico", dataset: { natureza: x.natureza, id: x.id } },
    iconeCategoria(x.categoria),
    h("span", { class: "item-textos" }, h("strong", null, x.descricao), h("small", null, `${dataBR(x.data)} · ${nomeCategoria(x.categoria)} · ${x.natureza === "receita" ? TIPOS_RECEITA[x.tipo] : TIPOS_DESPESA[x.tipo]}`)),
    h("span", { class: "item-direita" }, h("span", { class: ["item-valor", x.natureza === "receita" ? "valor-positivo" : "valor-saida"] }, (x.natureza === "receita" ? "+" : "−") + moeda(x.valor)),
      x.natureza === "despesa" ? selo(x.situacao, NIVEIS[x.situacao].rotulo) : h("small", { class: "texto-suave" }, TIPOS_RECEITA[x.tipo])))))
    : vazio({ icone: "historico", titulo: "Nenhum lançamento encontrado", texto: "Ajuste os filtros: período, tipo, categoria, valor ou situação." });
  return [cartao({ titulo: "Filtros", classe: "cartao-filtros" }, form),
    cartao({ titulo: `${r.itens.length} lançamento(s)`, subtitulo: `${dataBR(f.de)} a ${dataBR(f.ate)} · receitas recebidas ${moeda(r.totalReceitas)} · despesas ${moeda(r.totalDespesas)}` }, lista)];
}

const formatarCampo = (k, v) => {
  if (v == null) return "—";
  if (["valor", "limite", "valorObjetivo", "valorAtual", "saldoInicial"].includes(k) && Number.isSafeInteger(v)) return paraTexto(v);
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (typeof v === "object") return JSON.stringify(v).slice(0, 120);
  return String(v);
};

async function abaAlteracoes(ctx, f) {
  const itens = await Hist.listar({ entidade: f.entidade || null, de: f.de, ate: f.ate, limite: 400 });
  const form = h("form", { class: "filtros", name: "filtros-alteracoes", novalidate: true },
    h("div", { class: "filtros-linha" },
      campo({ rotulo: "De", controle: entradaData({ nome: "de", valor: f.de }) }),
      campo({ rotulo: "Até", controle: entradaData({ nome: "ate", valor: f.ate }) }),
      campo({ rotulo: "O quê", controle: seletor({ nome: "entidade", valor: f.entidade, opcoes: [{ valor: "", rotulo: "Tudo" }, ...Object.entries(Hist.ENTIDADES).map(([valor, rotulo]) => ({ valor, rotulo }))] }) })),
    h("div", { class: "filtros-acoes" }, botao({ rotulo: "Filtrar", tipo: "submit", acao: "filtrar", pequeno: true })));
  form.addEventListener("submit", (e) => { e.preventDefault(); irCom(ctx, { ...f, aba: "alteracoes", de: form.elements.de.value || f.de, ate: form.elements.ate.value || f.ate, entidade: form.elements.entidade.value }); });
  const lista = itens.length ? h("ul", { class: "lista lista-alteracoes" }, itens.map((x) => {
    const difs = Hist.diferencas(x.antes, x.depois);
    return h("li", { class: "item-alteracao", dataset: { entidade: x.entidade, acao: x.acao } },
      h("div", { class: "alteracao-topo" }, h("span", { class: ["etiqueta", "etiqueta-" + x.acao] }, Hist.ACOES[x.acao] || x.acao), h("span", { class: "texto-suave" }, `${Hist.ENTIDADES[x.entidade] || x.entidade} · ${dataHoraBR(x.quando)}`)),
      h("p", { class: "alteracao-resumo" }, x.resumo),
      difs.length ? h("details", { class: "alteracao-detalhes" }, h("summary", null, `${difs.length} campo(s) alterado(s)`),
        h("dl", null, difs.map((d) => par(d.campo, `${formatarCampo(d.campo, d.antes)} → ${formatarCampo(d.campo, d.depois)}`)))) : null);
  })) : vazio({ icone: "historico", titulo: "Nenhuma alteração no período" });
  return [cartao({ titulo: "Filtros", classe: "cartao-filtros" }, form), cartao({ titulo: `${itens.length} alteração(ões)`, subtitulo: "Toda gravação do aplicativo fica registrada aqui" }, lista)];
}

export async function render(ctx) {
  const f = filtrosDaUrl(ctx);
  const aba = (id, rotulo) => h("a", { href: `#/historico?aba=${id}&de=${f.de}&ate=${f.ate}`, class: ["aba", f.aba === id && "aba-ativa"], "aria-current": f.aba === id ? "page" : null, dataset: { aba: id } }, rotulo);
  const corpo = f.aba === "alteracoes" ? await abaAlteracoes(ctx, f) : await abaLancamentos(ctx, f);
  return h("div", { class: "tela tela-historico" },
    cabecalho({ titulo: "Histórico", subtitulo: "Lançamentos e alterações registradas" }),
    h("nav", { class: "abas", "aria-label": "Seções do histórico" }, aba("lancamentos", "Lançamentos"), aba("alteracoes", "Alterações")),
    corpo);
}
