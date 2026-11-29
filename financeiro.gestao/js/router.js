// Roteador por hash (#/rota?parametros). Funciona offline e em qualquer pasta (GitHub Pages, servidor local).
// Os parâmetros da URL são lidos com regras estritas (ex.: mes=AAAA-MM): valor adulterado é ignorado.
import { h } from "./ui/dom.js";
import { aviso, carregando, mensagemDeErro, definirMoeda } from "./ui/componentes.js";
import { marcarAtivo } from "./ui/shell.js";
import { ler as lerConfig } from "./data/configuracoes.js";
import { lerChaveMes, chaveMes, mesFinanceiro, hojeISO } from "./nucleo/datas.js";

const rotas = new Map();
/** registrar("despesas", render) — render(ctx) devolve um Node (ou Promise<Node>). */
export function registrar(caminho, render) { rotas.set(caminho, render); }

let conteudo = null, geracao = 0, mesFoco = null;

export function lerHash() {
  const bruto = location.hash.replace(/^#\/?/, "");
  const [caminho, qs] = bruto.split("?");
  return { caminho: (caminho || "").replace(/\/+$/, "") || "inicio", params: new URLSearchParams(qs || "") };
}
export function montarHash(caminho, params = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") q.set(k, String(v));
  const qs = q.toString();
  return `#/${caminho}${qs ? "?" + qs : ""}`;
}

export async function rotear() {
  if (!conteudo) return;
  const eu = ++geracao;
  const { caminho, params } = lerHash();
  marcarAtivo(caminho);
  const render = rotas.get(caminho);
  conteudo.setAttribute("aria-busy", "true");
  if (!conteudo.firstChild) conteudo.append(carregando());
  let no;
  try {
    const cfg = await lerConfig();
    definirMoeda(cfg.moeda);
    const hoje = hojeISO();
    const mesAtual = mesFinanceiro(hoje, cfg.diaInicioMes);
    const mesUrl = lerChaveMes(params.get("mes"));
    if (mesUrl) mesFoco = mesUrl;
    const mes = mesUrl || mesFoco || mesAtual;
    const ctx = {
      caminho, params, cfg, hoje, mesAtual, mes,
      irParaMes: (m) => { mesFoco = m; navegar(montarHash(caminho, { ...Object.fromEntries(params), mes: chaveMes(m) })); },
      navegar,
      recarregar: () => rotear(),
    };
    no = render ? await render(ctx) : naoEncontrada();
  } catch (e) {
    console.error(e);
    no = h("div", { class: "tela" }, aviso({ tipo: "erro", titulo: "Não foi possível abrir esta tela", texto: mensagemDeErro(e) + " Seus dados não foram alterados." }));
  }
  if (eu !== geracao) return; // uma navegação mais nova começou: descarta este resultado
  conteudo.replaceChildren(no);
  conteudo.removeAttribute("aria-busy");
  conteudo.dataset.tela = caminho;
  conteudo.dataset.geracao = String(eu); // muda a cada desenho (os testes esperam por ele)
  if (!no.dataset.manterRolagem) window.scrollTo(0, 0);
  document.documentElement.dataset.pronto = "1";
  document.dispatchEvent(new CustomEvent("financeiro:tela", { detail: { caminho } }));
}

function naoEncontrada() {
  return h("div", { class: "tela" }, aviso({ tipo: "atencao", titulo: "Página não encontrada", texto: "O endereço não corresponde a nenhuma tela do aplicativo.", acoes: h("a", { href: "#/inicio", class: "botao botao-primario botao-pequeno" }, "Ir para o Início") }));
}

export function navegar(hash) {
  if (location.hash === hash) rotear(); else location.hash = hash;
}

export function iniciar(elementoConteudo) {
  conteudo = elementoConteudo;
  addEventListener("hashchange", rotear);
  return rotear();
}
