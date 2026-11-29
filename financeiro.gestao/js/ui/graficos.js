// Gráficos simples, montados com DOM (sem bibliotecas e sem HTML em texto).
//
// Regras seguidas: marcas finas (colunas ≤ 24px, canto de 4px só na ponta do dado, base reta), 2px de espaço entre
// colunas vizinhas, grade e eixos em linha fina e discreta, um único eixo Y, legenda quando há 2 séries, rótulos
// seletivos, dica (tooltip) no passar do mouse E no foco do teclado, e uma TABELA equivalente em cada gráfico
// (o valor nunca depende só da dica ou da cor). Cores: série 1 = azul, série 2 = laranja (paleta validada para
// daltonismo nos dois temas; o laranja no tema claro fica abaixo de 3:1, por isso a tabela é obrigatória).
import { h, s } from "./dom.js";
import { moeda } from "./componentes.js";
import { NOMES_MESES, rotuloMes } from "../nucleo/datas.js";

const curto = (mes) => NOMES_MESES[mes - 1].slice(0, 3);
let fmtCompacto = null;
function compacto(c) {
  if (!fmtCompacto) {
    try { fmtCompacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }); } catch (_) { fmtCompacto = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }); }
  }
  return fmtCompacto.format(c / 100); // só exibição do eixo
}
/** Passo "redondo" (1, 2, 2,5, 5 × 10^k) para ~4 divisões. */
function passoRedondo(bruto) {
  if (bruto <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(bruto)), n = bruto / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
/** Marcas do eixo Y cobrindo [min, max] (sempre inclui o zero). Valores em centavos. */
export function marcasEixo(min, max, divisoes = 4) {
  const lo = Math.min(0, min), hi = Math.max(0, max);
  if (lo === hi) return { ticks: [0, 10000], lo: 0, hi: 10000 }; // sem dados: escala de R$ 0 a R$ 100
  const passo = passoRedondo((hi - lo) / divisoes);
  const ini = Math.floor(lo / passo) * passo, fim = Math.ceil(hi / passo) * passo;
  const ticks = [];
  for (let v = ini; v <= fim + passo / 2; v += passo) ticks.push(Math.round(v));
  return { ticks, lo: ini, hi: fim };
}
const pct = (v, lo, hi) => ((v - lo) / (hi - lo)) * 100;
const altura = (el, p) => { el.style.setProperty("height", Math.max(0, p) + "%"); return el; };
const posicao = (el, prop, p) => { el.style.setProperty(prop, p + "%"); return el; };

function tabela(legenda, colunas, linhas) {
  return h("details", { class: "grafico-tabela" }, h("summary", null, "Ver tabela"),
    h("table", null, h("caption", { class: "sr-only" }, legenda),
      h("thead", null, h("tr", null, colunas.map((c, i) => h("th", { scope: "col", class: i ? "num" : null }, c)))),
      h("tbody", null, linhas.map((l) => h("tr", null, l.map((c, i) => (i ? h("td", { class: "num" }, c) : h("th", { scope: "row" }, c))))))));
}
function grade(ticks, lo, hi) {
  return h("div", { class: "grafico-grade", "aria-hidden": "true" }, ticks.map((t) =>
    posicao(h("div", { class: ["grafico-linha-grade", t === 0 && "grafico-linha-zero"] }, h("span", { class: "grafico-tick" }, compacto(t))), "bottom", pct(t, lo, hi))));
}
const dicaLinha = (classe, valorTexto, rotulo) => h("div", { class: "dica-linha" }, h("span", { class: ["dica-chave", classe] }), h("strong", null, valorTexto), h("span", null, rotulo));

/** Receitas × despesas por mês (colunas agrupadas). serie: [{mes, receitas, despesas, saldo}] */
export function colunasReceitasDespesas(serie) {
  const max = Math.max(0, ...serie.flatMap((x) => [x.receitas, x.despesas]));
  const { ticks, lo, hi } = marcasEixo(0, max);
  const ultimo = serie.length - 1;
  return h("figure", { class: "grafico grafico-colunas" },
    h("div", { class: "grafico-legenda" },
      h("span", { class: "legenda-item" }, h("span", { class: "legenda-chave serie-1" }), "Receitas recebidas"),
      h("span", { class: "legenda-item" }, h("span", { class: "legenda-chave serie-2" }), "Despesas")),
    h("div", { class: "grafico-plot" }, grade(ticks, lo, hi),
      h("div", { class: "colunas", role: "list" }, serie.map((x, i) => h("div", { class: ["colunas-grupo", i === ultimo && "atual"], role: "listitem", tabindex: "0", "aria-label": `${rotuloMes(x.mes)}: receitas ${moeda(x.receitas)}, despesas ${moeda(x.despesas)}, saldo ${moeda(x.saldo)}` },
        h("div", { class: "colunas-barras", "aria-hidden": "true" }, altura(h("span", { class: "coluna serie-1" }), pct(x.receitas, lo, hi)), altura(h("span", { class: "coluna serie-2" }), pct(x.despesas, lo, hi))),
        h("div", { class: "dica", "aria-hidden": "true" }, h("div", { class: "dica-titulo" }, rotuloMes(x.mes)),
          dicaLinha("serie-1", moeda(x.receitas), "receitas"), dicaLinha("serie-2", moeda(x.despesas), "despesas"),
          h("div", { class: "dica-linha dica-total" }, h("strong", null, moeda(x.saldo)), h("span", null, "saldo do mês"))))))),
    h("div", { class: "grafico-eixo-x", "aria-hidden": "true" }, serie.map((x, i) => h("span", { class: i === ultimo ? "atual" : null }, curto(x.mes.mes)))),
    tabela("Receitas e despesas por mês", ["Mês", "Receitas", "Despesas", "Saldo"], serie.map((x) => [rotuloMes(x.mes), moeda(x.receitas), moeda(x.despesas), moeda(x.saldo)])));
}

/** Evolução do saldo acumulado (linha). Um único eixo; zero marcado se a série cruza o zero. */
export function linhaSaldo(serie) {
  const vals = serie.map((x) => x.saldoAcumulado);
  const { ticks, lo, hi } = marcasEixo(Math.min(...vals), Math.max(...vals));
  const n = serie.length, X = (i) => (n === 1 ? 50 : (i / (n - 1)) * 100), Y = (v) => 100 - pct(v, lo, hi);
  const pontos = serie.map((x, i) => `${X(i).toFixed(2)},${Y(x.saldoAcumulado).toFixed(2)}`);
  const base = Y(Math.max(lo, Math.min(0, hi)));
  const svg = s("svg", { class: "linha-svg", viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true", focusable: "false" },
    s("path", { class: "linha-area", d: `M${pontos[0]} L${pontos.join(" L")} L${X(n - 1).toFixed(2)},${base.toFixed(2)} L${X(0).toFixed(2)},${base.toFixed(2)} Z` }),
    s("path", { class: "linha-traco", d: `M${pontos.join(" L")}`, "vector-effect": "non-scaling-stroke" }));
  const ult = serie[n - 1];
  const fim = posicao(posicao(h("span", { class: "linha-ponto", "aria-hidden": "true" }), "left", X(n - 1)), "top", Y(ult.saldoAcumulado));
  const rotuloFim = posicao(posicao(h("span", { class: "linha-rotulo-fim", "aria-hidden": "true" }, moeda(ult.saldoAcumulado)), "right", 0), "top", Y(ult.saldoAcumulado));
  const alvos = h("div", { class: "linha-alvos", role: "list" }, serie.map((x, i) => {
    const alvo = h("div", { class: "linha-alvo", role: "listitem", tabindex: "0", "aria-label": `${rotuloMes(x.mes)}: saldo acumulado ${moeda(x.saldoAcumulado)}` },
      h("span", { class: "linha-mira", "aria-hidden": "true" }),
      posicao(h("span", { class: "linha-ponto linha-ponto-mira", "aria-hidden": "true" }), "top", Y(x.saldoAcumulado)),
      h("div", { class: ["dica", i > n / 2 && "dica-esquerda"], "aria-hidden": "true" }, h("div", { class: "dica-titulo" }, rotuloMes(x.mes)),
        dicaLinha("serie-1 dica-chave-linha", moeda(x.saldoAcumulado), "saldo acumulado"), h("div", { class: "dica-linha dica-total" }, h("span", null, `no mês: ${moeda(x.saldo)}`))));
    // área de toque de cada mês: centrada no ponto, mas a primeira e a última ficam DENTRO do gráfico (sem rolagem lateral)
    const meio = n === 1 ? 50 : 50 / (n - 1);
    const esq = n === 1 || i === 0 ? 0 : i === n - 1 ? 100 - meio : X(i) - meio;
    const larg = n === 1 ? 100 : i === 0 || i === n - 1 ? meio : 2 * meio;
    posicao(alvo, "left", esq); alvo.style.setProperty("width", larg + "%");
    return alvo;
  }));
  return h("figure", { class: "grafico grafico-linha" },
    h("div", { class: "grafico-plot" }, grade(ticks, lo, hi), h("div", { class: "linha-area-plot" }, svg, fim, rotuloFim, alvos)),
    h("div", { class: "grafico-eixo-x grafico-eixo-x-linha", "aria-hidden": "true" }, serie.map((x, i) => h("span", { class: i === n - 1 ? "atual" : null }, curto(x.mes.mes)))),
    tabela("Saldo acumulado ao fim de cada mês", ["Mês", "Saldo do mês", "Saldo acumulado"], serie.map((x) => [rotuloMes(x.mes), moeda(x.saldo), moeda(x.saldoAcumulado)])));
}

/** Despesas por categoria (barras horizontais, uma cor, da maior para a menor; o resto vira "Outras"). */
export function barrasCategorias(itens, { maximo = 7 } = {}) {
  const ordenados = [...itens].filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor);
  const principais = ordenados.slice(0, maximo), resto = ordenados.slice(maximo);
  if (resto.length) principais.push({ nome: `Outras (${resto.length})`, icone: "…", valor: resto.reduce((t, x) => t + x.valor, 0) });
  const max = Math.max(1, ...principais.map((x) => x.valor)), total = ordenados.reduce((t, x) => t + x.valor, 0);
  return h("figure", { class: "grafico grafico-barras" },
    h("ul", { class: "barras-lista" }, principais.map((x) => h("li", { class: "barras-item" },
      h("span", { class: "barras-nome" }, h("span", { "aria-hidden": "true" }, x.icone + " "), x.nome),
      h("span", { class: "barras-trilho", "aria-hidden": "true" }, (() => { const b = h("span", { class: "barras-barra serie-1" }); b.style.setProperty("width", Math.max(1.5, (x.valor / max) * 100) + "%"); return b; })()),
      h("span", { class: "barras-valor" }, moeda(x.valor), h("small", null, ` · ${Math.round((x.valor / total) * 100)}%`))))));
}
