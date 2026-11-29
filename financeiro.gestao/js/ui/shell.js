// Moldura do aplicativo: marca, navegação principal (barra lateral no PC, barra inferior no celular), faixa de
// atualização, indicador offline e área de avisos. Toda a interface é montada aqui por JavaScript — o app não
// depende da marcação do index.html (veja app.js › shell de outro aplicativo).
import { h, s, $, limpar } from "./dom.js";
import { icone } from "./icones.js";
import { toast, mensagemDeErro } from "./componentes.js";
import * as Atu from "../data/atualizacao.js";

export const NAVEGACAO = [
  { rota: "inicio", rotulo: "Início", curto: "Início", icone: "inicio" },
  { rota: "receitas", rotulo: "Receitas", curto: "Receitas", icone: "receitas" },
  { rota: "despesas", rotulo: "Despesas", curto: "Despesas", icone: "despesas" },
  { rota: "orcamento", rotulo: "Orçamento", curto: "Orçamento", icone: "orcamento" },
  { rota: "metas", rotulo: "Metas", curto: "Metas", icone: "metas" },
  { rota: "relatorios", rotulo: "Relatórios", curto: "Relatórios", icone: "relatorios" },
  { rota: "configuracoes", rotulo: "Configurações", curto: "Ajustes", icone: "configuracoes" },
];

export function simbolo(tamanho = 28) {
  return s("svg", { viewBox: "0 0 32 32", width: tamanho, height: tamanho, "aria-hidden": "true", class: "marca-svg" },
    s("rect", { width: 32, height: 32, rx: 9, class: "marca-fundo" }),
    s("rect", { x: 7.5, y: 17, width: 4, height: 7.5, rx: 1.4, class: "marca-barra marca-barra-1" }),
    s("rect", { x: 14, y: 12.5, width: 4, height: 12, rx: 1.4, class: "marca-barra marca-barra-2" }),
    s("rect", { x: 20.5, y: 8, width: 4, height: 16.5, rx: 1.4, class: "marca-barra" }));
}
const marca = () => h("a", { href: "#/inicio", class: "marca", "aria-label": "FINANCEIRO.GESTÃO — início" }, simbolo(), h("span", { class: "marca-nome" }, "FINANCEIRO", h("span", { class: "marca-sufixo" }, ".GESTÃO")));

/** Monta (ou remonta) a moldura e devolve o elemento onde as telas são desenhadas. */
export function montarShell() {
  let raiz = document.getElementById("app");
  if (!raiz) { raiz = h("div", { id: "app" }); document.body.prepend(raiz); }
  limpar(raiz);
  raiz.className = "app";
  raiz.removeAttribute("aria-busy");
  const nav = h("nav", { class: "navegacao", "aria-label": "Navegação principal" },
    h("div", { class: "navegacao-marca" }, marca()),
    h("ul", { class: "navegacao-lista" }, NAVEGACAO.map((item) => h("li", null,
      h("a", { href: "#/" + item.rota, class: "nav-item", dataset: { rota: item.rota } },
        icone(item.icone, { tamanho: 22 }),
        h("span", { class: "nav-rotulo nav-rotulo-longo" }, item.rotulo),
        h("span", { class: "nav-rotulo nav-rotulo-curto" }, item.curto))))),
    h("p", { class: "navegacao-rodape" }, "Dados somente neste dispositivo"));
  const topo = h("header", { class: "topo" }, marca(),
    h("span", { class: "chip-offline", id: "chip-offline", hidden: navigator.onLine, title: "Sem internet: o app e os seus dados continuam funcionando" }, icone("semRede", { tamanho: 16 }), "Offline"));
  const faixa = h("div", { class: "faixa-atualizacao", id: "faixa-atualizacao", hidden: true, role: "status" });
  const conteudo = h("main", { id: "conteudo", class: "conteudo", tabindex: "-1" });
  raiz.append(nav, h("div", { class: "area" }, topo, faixa, conteudo));
  if (!document.getElementById("avisos")) document.body.append(h("div", { id: "avisos", class: "avisos", "aria-live": "polite" }));
  addEventListener("online", atualizarRede);
  addEventListener("offline", atualizarRede);
  Atu.aoMudar(desenharFaixa);
  desenharFaixa(Atu.situacaoAtualizacao());
  return conteudo;
}

function atualizarRede() { const c = $("#chip-offline"); if (c) c.hidden = navigator.onLine; }

export function marcarAtivo(rota) {
  const base = rota === "historico" ? "relatorios" : rota.split("/")[0]; // o Histórico é aberto a partir de Relatórios
  for (const a of document.querySelectorAll(".nav-item")) {
    if (a.dataset.rota === base) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
}

function desenharFaixa(estado) {
  const f = $("#faixa-atualizacao");
  if (!f) return;
  if (!estado.aguardando) { f.hidden = true; limpar(f); return; }
  limpar(f);
  const rotulo = h("span", null, "Atualizar agora");
  const bt = h("button", { type: "button", class: "botao botao-primario botao-pequeno", dataset: { acao: "atualizar-app" } }, rotulo);
  bt.addEventListener("click", async () => {
    bt.disabled = true;
    try {
      await Atu.aplicarAtualizacao((etapa) => { rotulo.textContent = { copia: "Guardando cópia dos dados…", ativando: "Atualizando…", recarregando: "Recarregando…" }[etapa] || "Atualizando…"; });
    } catch (e) {
      toast(`Atualização cancelada: ${mensagemDeErro(e)} Seus dados e a versão atual continuam intactos.`, "erro");
      bt.disabled = false; rotulo.textContent = "Atualizar agora";
    }
  });
  f.append(icone("atualizar", { tamanho: 18 }), h("span", { class: "faixa-texto" }, `Nova versão ${estado.versaoAguardando || ""} disponível. Uma cópia de segurança dos dados é feita antes de atualizar.`), bt);
  f.hidden = false;
}

/** Tela de mensagem (erros de inicialização), sem navegação. */
export function telaMensagem({ titulo, texto, detalhe = null, acoes = [] }) {
  let raiz = document.getElementById("app");
  if (!raiz) { raiz = h("div", { id: "app" }); document.body.prepend(raiz); }
  limpar(raiz);
  raiz.className = "app app-mensagem";
  raiz.append(h("main", { class: "mensagem-cartao", role: "alert" }, h("div", { class: "mensagem-marca" }, simbolo(40)), h("h1", null, titulo), h("p", null, texto), detalhe ? h("p", { class: "texto-suave" }, detalhe) : null, acoes.length ? h("div", { class: "mensagem-acoes" }, acoes) : null));
}
