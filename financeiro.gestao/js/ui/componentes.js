// Componentes da interface (montados com DOM seguro): valores, selos de situação, barras, campos, modais, avisos.
import { h, limpar } from "./dom.js";
import { icone } from "./icones.js";
import { formatar, formatarComSinal, paraTexto, paraCentavos, formatarPercentual } from "../nucleo/dinheiro.js";
import { NIVEIS } from "../nucleo/orcamento.js";
import { rotuloMes, somarMeses, mesmoMes, intervaloMes, diaMesBR, chaveMes, ANO_MIN, ANO_MAX } from "../nucleo/datas.js";

// ---------- dinheiro ----------
let moedaAtual = "BRL";
export const definirMoeda = (m) => { moedaAtual = m; };
export const moeda = (c) => formatar(c, moedaAtual);
export const moedaSinal = (c) => formatarComSinal(c, moedaAtual);
/** <span class="valor"> com números tabulares; `tom` = "positivo" | "negativo" | automático pelo sinal. */
export function valor(c, { sinal = false, tom = null, classe = "", campo = null } = {}) {
  const t = c === 0 ? "" : tom || (sinal ? (c > 0 ? "positivo" : c < 0 ? "negativo" : "") : ""); // zero é neutro
  return h("span", { class: ["valor", t && "valor-" + t, classe], dataset: { campo } }, sinal ? moedaSinal(c) : moeda(c));
}
export { formatarPercentual };

// ---------- situação do orçamento ----------
export function selo(nivel, textoOpcional = null) {
  const n = NIVEIS[nivel] || NIVEIS.nao_planejado;
  return h("span", { class: ["selo", "selo-" + nivel], dataset: { nivel } }, h("span", { class: "selo-ponto", "aria-hidden": "true" }), textoOpcional || n.rotulo);
}
/** Barra de progresso; acima de 100% fica cheia e marcada como excedida. */
export function barra({ percentual = 0, nivel = "dentro", rotulo = "" }) {
  const p = percentual == null ? 100 : Math.max(0, Math.min(100, percentual));
  const fill = h("div", { class: "barra-preenchimento" });
  fill.style.setProperty("width", p + "%");
  return h("div", { class: ["barra", "barra-" + nivel], role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(p), "aria-label": rotulo || "Progresso" }, fill);
}
/** Frase curta da situação de uma categoria: "R$ 150,00 disponíveis", "+R$ 10,00 acima do limite"… */
export function fraseSituacao(a) {
  if (a.situacao === "nao_planejado") return `Sem orçamento · ${moeda(a.gasto)} gastos`;
  if (a.situacao === "excedido") return `${moedaSinal(a.excedente)} acima do limite`;
  return a.disponivel === 0 ? `Limite atingido · ${moeda(0)} disponíveis` : `${moeda(a.disponivel)} disponíveis`;
}

// ---------- estrutura ----------
export function cabecalho({ titulo, subtitulo = null, acoes = [] }) {
  return h("header", { class: "tela-cabecalho" },
    h("div", { class: "tela-titulos" }, h("h1", null, titulo), subtitulo ? h("p", { class: "tela-subtitulo" }, subtitulo) : null),
    acoes.length ? h("div", { class: "tela-acoes" }, acoes) : null);
}
export function cartao({ titulo = null, subtitulo = null, acao = null, classe = "", rotulo = null } = {}, ...conteudo) {
  return h("section", { class: ["cartao", classe], "aria-label": rotulo || (typeof titulo === "string" ? titulo : null) },
    titulo || acao ? h("div", { class: "cartao-cabecalho" }, h("div", null, titulo ? h("h2", { class: "cartao-titulo" }, titulo) : null, subtitulo ? h("p", { class: "cartao-subtitulo" }, subtitulo) : null), acao) : null,
    conteudo);
}
export function botao({ rotulo, estilo = "primario", icone: ic = null, aoClicar = null, acao = null, tipo = "button", pequeno = false, desabilitado = false, titulo = null, classe = "" }) {
  return h("button", { type: tipo, class: ["botao", "botao-" + estilo, pequeno && "botao-pequeno", classe], dataset: { acao }, onClick: aoClicar, disabled: desabilitado, title: titulo },
    ic ? icone(ic, { tamanho: pequeno ? 16 : 18 }) : null, rotulo ? h("span", null, rotulo) : null);
}
export function link({ rotulo, href, estilo = "secundario", icone: ic = null, acao = null, pequeno = false }) {
  return h("a", { href, class: ["botao", "botao-" + estilo, pequeno && "botao-pequeno"], dataset: { acao } }, ic ? icone(ic, { tamanho: pequeno ? 16 : 18 }) : null, h("span", null, rotulo));
}
export function vazio({ icone: ic = "info", titulo, texto = "", acao = null }) {
  return h("div", { class: "vazio" }, h("div", { class: "vazio-icone" }, icone(ic, { tamanho: 26 })), h("h3", null, titulo), texto ? h("p", null, texto) : null, acao);
}
export function aviso({ tipo = "info", titulo = null, texto = null, acoes = null, icone: ic = null }) {
  return h("div", { class: ["aviso", "aviso-" + tipo], role: tipo === "erro" ? "alert" : "status" },
    icone(ic || (tipo === "erro" || tipo === "atencao" ? "alerta" : "info"), { tamanho: 20, classe: "aviso-icone" }),
    h("div", { class: "aviso-texto" }, titulo ? h("strong", null, titulo) : null, texto ? h("p", null, texto) : null),
    acoes ? h("div", { class: "aviso-acoes" }, acoes) : null);
}
/** Linha "rótulo .... valor" */
export const par = (rotulo, conteudo, classe = "") => h("div", { class: ["par", classe] }, h("span", { class: "par-rotulo" }, rotulo), h("span", { class: "par-valor" }, conteudo));
export const carregando = () => h("div", { class: "carregando", role: "status", "aria-live": "polite" }, h("span", { class: "giro", "aria-hidden": "true" }), "Carregando…");

/** Ícone de categoria (emoji) num quadrado suave. */
export const iconeCategoria = (c) => h("span", { class: "categoria-icone", "aria-hidden": "true" }, (c && c.icone) || "🏷️");
export const nomeCategoria = (c) => (c ? c.nome : "Categoria removida");

// ---------- seletor de mês ----------
export function seletorMes({ mes, mesAtual, diaInicio, aoMudar }) {
  const ir = (n) => aoMudar(somarMeses(mes, n));
  const i = intervaloMes(mes, diaInicio);
  const anterior = somarMeses(mes, -1), proximo = somarMeses(mes, 1);
  return h("nav", { class: "seletor-mes", "aria-label": "Mês" },
    h("button", { type: "button", class: "seletor-mes-botao", "aria-label": "Mês anterior: " + rotuloMes(anterior), dataset: { acao: "mes-anterior" }, onClick: () => ir(-1), disabled: anterior.ano < ANO_MIN }, icone("esquerda")),
    h("div", { class: "seletor-mes-rotulo" }, h("strong", { dataset: { mes: chaveMes(mes) } }, rotuloMes(mes)), diaInicio !== 1 ? h("small", null, `${diaMesBR(i.inicio)} a ${diaMesBR(i.fim)}`) : null),
    h("button", { type: "button", class: "seletor-mes-botao", "aria-label": "Próximo mês: " + rotuloMes(proximo), dataset: { acao: "mes-proximo" }, onClick: () => ir(1), disabled: proximo.ano > ANO_MAX }, icone("direita")),
    mesmoMes(mes, mesAtual) ? null : h("button", { type: "button", class: "botao botao-fantasma botao-pequeno seletor-mes-hoje", dataset: { acao: "mes-atual" }, onClick: () => aoMudar(mesAtual) }, "Mês atual"));
}

// ---------- campos de formulário ----------
let seq = 0;
const novoId = (p) => `${p}-${++seq}`;
export function campo({ rotulo, controle, ajuda = null, classe = "" }) {
  const id = controle.id || (controle.id = novoId("c"));
  const ajudaEl = ajuda ? h("small", { class: "campo-ajuda", id: id + "-ajuda" }, ajuda) : null;
  if (ajudaEl) controle.setAttribute("aria-describedby", ajudaEl.id);
  return h("div", { class: ["campo", classe] }, h("label", { for: id }, rotulo), controle, ajudaEl);
}
export const entradaTexto = ({ nome, valor = "", max = 80, obrigatorio = false, placeholder = "", autocomplete = "off" }) =>
  h("input", { type: "text", name: nome, value: valor, maxlength: max, required: obrigatorio, placeholder, autocomplete, spellcheck: "true" });
/** Valor em reais: texto com teclado numérico. O texto é convertido em centavos por paraCentavos (sem float). */
export const entradaValor = ({ nome, valor = null, obrigatorio = true, placeholder = "0,00" }) =>
  h("input", { type: "text", name: nome, value: valor == null ? "" : paraTexto(valor), inputmode: "decimal", autocomplete: "off", required: obrigatorio, placeholder, maxlength: 18, class: "entrada-valor", dataset: { tipo: "valor" } });
export const entradaData = ({ nome, valor = "", obrigatorio = true, min = `${ANO_MIN}-01-01`, max = `${ANO_MAX}-12-31` }) =>
  h("input", { type: "date", name: nome, value: valor, required: obrigatorio, min, max });
export const areaTexto = ({ nome, valor = "", max = 500, linhas = 2, placeholder = "" }) => h("textarea", { name: nome, maxlength: max, rows: linhas, placeholder, value: valor });
export function seletor({ nome, opcoes, valor = "", obrigatorio = false, vazioRotulo = null }) {
  return h("select", { name: nome, required: obrigatorio, value: valor },
    vazioRotulo ? h("option", { value: "" }, vazioRotulo) : null,
    opcoes.map((o) => (o.grupo ? h("optgroup", { label: o.grupo }, o.opcoes.map((x) => h("option", { value: x.valor, disabled: x.desabilitado }, x.rotulo))) : h("option", { value: o.valor, disabled: o.desabilitado }, o.rotulo))));
}
export function caixa({ nome, rotulo, marcado = false }) {
  return h("label", { class: "caixa" }, h("input", { type: "checkbox", name: nome, checked: marcado }), h("span", null, rotulo));
}
/** Grupo de opções exclusivas com aparência de botões segmentados (radio por baixo: acessível pelo teclado). */
export function segmentado({ nome, opcoes, valor, rotulo }) {
  return h("fieldset", { class: "segmentado" }, h("legend", null, rotulo),
    h("div", { class: "segmentado-opcoes" }, opcoes.map((o) => h("label", { class: "segmentado-opcao" }, h("input", { type: "radio", name: nome, value: o.valor, checked: o.valor === valor }), h("span", null, o.rotulo)))));
}
/** Lê o valor monetário de um campo; devolve NaN se inválido. */
export const lerValor = (form, nome) => paraCentavos(form.elements[nome].value);
export const lerTexto = (form, nome) => (form.elements[nome] ? form.elements[nome].value : "");
export const lerMarcado = (form, nome) => !!(form.elements[nome] && form.elements[nome].checked);
export const lerOpcao = (form, nome) => { const el = form.elements[nome]; return el ? el.value : ""; };

// ---------- avisos rápidos (toast) ----------
export function toast(mensagem, tipo = "sucesso", { duracao = 4500 } = {}) {
  let area = document.getElementById("avisos");
  if (!area) { area = h("div", { id: "avisos", class: "avisos", "aria-live": "polite" }); document.body.append(area); }
  const el = h("div", { class: ["toast", "toast-" + tipo], role: tipo === "erro" ? "alert" : "status" }, h("span", null, mensagem),
    h("button", { type: "button", class: "toast-fechar", "aria-label": "Fechar aviso", onClick: () => el.remove() }, icone("fechar", { tamanho: 16 })));
  area.append(el);
  if (tipo !== "erro") setTimeout(() => el.remove(), duracao);
  return el;
}

// ---------- modais (<dialog>: foco preso, Esc fecha) ----------
/**
 * Abre um modal e resolve com o valor do botão escolhido (ou null ao cancelar/fechar).
 * acoes: [{ rotulo, valor, estilo, acao, autofoco }]
 */
export function modal({ titulo, conteudo = [], acoes = [{ rotulo: "OK", valor: true }], classe = "", tom = null, icone: ic = null }) {
  return new Promise((resolver) => {
    const tituloId = novoId("modal-titulo");
    let resultado = null;
    const dlg = h("dialog", { class: ["modal", classe, tom && "modal-" + tom], "aria-labelledby": tituloId },
      h("div", { class: "modal-cabecalho" },
        ic ? h("span", { class: "modal-icone" }, icone(ic, { tamanho: 22 })) : null,
        h("h2", { id: tituloId }, titulo),
        h("button", { type: "button", class: "modal-fechar", "aria-label": "Fechar", onClick: () => dlg.close() }, icone("fechar"))),
      h("div", { class: "modal-corpo" }, conteudo),
      acoes.length ? h("div", { class: "modal-acoes" }, acoes.map((a) => h("button", { type: "button", class: ["botao", "botao-" + (a.estilo || "primario")], dataset: { acao: a.acao }, autofocus: a.autofoco, onClick: () => { resultado = a.valor; dlg.close(); } }, a.rotulo))) : null);
    dlg.addEventListener("close", () => { dlg.remove(); resolver(resultado); });
    document.body.append(dlg);
    dlg.showModal();
  });
}
export function confirmar({ titulo = "Confirmar", mensagem, ok = "Confirmar", cancelar = "Cancelar", perigo = false, icone: ic = null }) {
  return modal({ titulo, tom: perigo ? "perigo" : null, icone: ic || (perigo ? "alerta" : null), conteudo: typeof mensagem === "string" ? h("p", null, mensagem) : mensagem,
    acoes: [{ rotulo: cancelar, valor: false, estilo: "secundario", acao: "cancelar" }, { rotulo: ok, valor: true, estilo: perigo ? "perigo" : "primario", acao: "confirmar", autofoco: true }] }).then((v) => v === true);
}

/**
 * Modal com formulário. `aoEnviar(form)` grava e devolve o resultado (o modal fecha e resolve com ele). Se lançar
 * erro, a mensagem aparece dentro do modal e nada é fechado. `extras`: botões à esquerda (ex.: Excluir).
 */
export function modalFormulario({ titulo, nome, campos, rotuloOk = "Salvar", aoEnviar, extras = [], aoMontar = null, classe = "" }) {
  return new Promise((resolver) => {
    const tituloId = novoId("modal-titulo");
    let resultado = null, enviando = false;
    const erro = h("div", { class: "modal-erro", role: "alert", hidden: true });
    const ok = h("button", { type: "submit", class: "botao botao-primario", dataset: { acao: "salvar" } }, rotuloOk);
    const form = h("form", { class: "formulario", name: nome, novalidate: true }, erro, campos,
      h("div", { class: "modal-acoes" },
        extras.length ? h("div", { class: "modal-acoes-extras" }, extras.map((x) => h("button", { type: "button", class: ["botao", "botao-" + (x.estilo || "fantasma")], dataset: { acao: x.acao }, onClick: async () => {
          try { const r = await x.aoClicar(form); if (r !== undefined) { resultado = r; dlg.close(); } } catch (e) { mostrarErro(e); }
        } }, x.icone ? icone(x.icone, { tamanho: 18 }) : null, h("span", null, x.rotulo)))) : null,
        h("button", { type: "button", class: "botao botao-secundario", dataset: { acao: "cancelar" }, onClick: () => dlg.close() }, "Cancelar"), ok));
    const mostrarErro = (e) => { erro.hidden = false; erro.textContent = (e && e.message) || String(e); erro.scrollIntoView({ block: "nearest" }); };
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (enviando) return;
      enviando = true; ok.disabled = true; erro.hidden = true;
      try { const r = await aoEnviar(form); if (r !== undefined) { resultado = r; dlg.close(); } } catch (err) { mostrarErro(err); } finally { enviando = false; ok.disabled = false; }
    });
    const dlg = h("dialog", { class: ["modal", "modal-formulario", classe], "aria-labelledby": tituloId },
      h("div", { class: "modal-cabecalho" }, h("h2", { id: tituloId }, titulo), h("button", { type: "button", class: "modal-fechar", "aria-label": "Fechar", onClick: () => dlg.close() }, icone("fechar"))),
      h("div", { class: "modal-corpo" }, form));
    dlg.addEventListener("close", () => { dlg.remove(); resolver(resultado); });
    document.body.append(dlg);
    dlg.showModal();
    if (aoMontar) aoMontar(form, dlg);
    const primeiro = form.querySelector("input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, textarea");
    if (primeiro) primeiro.focus();
  });
}

/** Erro amigável (mensagens técnicas do navegador viram texto compreensível). */
export function mensagemDeErro(e) {
  const m = (e && e.message) || String(e);
  if (e && e.name === "QuotaExceededError") return "Sem espaço de armazenamento no aparelho. Exporte um backup e libere espaço.";
  if (e && e.name === "ConstraintError") return "Já existe um registro igual (por exemplo, um orçamento para essa categoria neste mês).";
  return m;
}
export { limpar };
