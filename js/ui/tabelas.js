// Salão.gestão 11.11.0 (B7/R1) — indicação de conteúdo além da borda nas tabelas com rolagem horizontal (.table-wrap).
// Marca o contêiner com data-mais-esquerda / data-mais-direita SÓ quando há conteúdo escondido naquela direção; o CSS
// (css/ds11.css, seção 21) desenha uma sombra discreta na borda correspondente. Enquanto houver rolagem, o contêiner
// entra na ordem de tabulação, como região nomeada (as setas do teclado rolam a tabela); sem rolagem, nada muda.
// Não lê nem grava dados: só observa o tamanho e a rolagem dos contêineres desenhados pelas telas.
const ROTULO = "Tabela com rolagem horizontal";

export function atualizarRolagem(w) {
  if (!w || !w.isConnected) return;
  const max = w.scrollWidth - w.clientWidth, x = Math.abs(w.scrollLeft), rola = max > 1;
  w.toggleAttribute("data-mais-esquerda", rola && x > 1);
  w.toggleAttribute("data-mais-direita", rola && x < max - 1);
  if (rola && !w.hasAttribute("tabindex")) { w.tabIndex = 0; w.setAttribute("role", "region"); w.setAttribute("aria-label", ROTULO); w.setAttribute("data-rolagem-foco", ""); }
  else if (!rola && w.hasAttribute("data-rolagem-foco")) for (const a of ["tabindex", "role", "aria-label", "data-rolagem-foco"]) w.removeAttribute(a);
}

const ro = typeof ResizeObserver === "function" ? new ResizeObserver((es) => es.forEach((e) => atualizarRolagem(e.target.closest(".table-wrap")))) : null;
/** Observa (de novo) todos os contêineres de tabela presentes: o tamanho do contêiner muda com a janela e o menu; o da
 *  tabela, com o conteúdo e as fontes. Chamado a cada troca de conteúdo que acrescente ou retire uma tabela. */
export function observarTabelas() {
  if (ro) ro.disconnect();
  for (const w of document.querySelectorAll(".table-wrap")) { if (ro) { ro.observe(w); if (w.firstElementChild) ro.observe(w.firstElementChild); } atualizarRolagem(w); }
}
const temTabela = (nos) => [...nos].some((n) => n.nodeType === 1 && (n.matches(".table-wrap") || n.querySelector(".table-wrap")));
if (typeof document !== "undefined") {
  document.addEventListener("scroll", (e) => { if (e.target instanceof Element && e.target.matches(".table-wrap")) atualizarRolagem(e.target); }, { capture: true, passive: true });
  addEventListener("resize", () => document.querySelectorAll(".table-wrap").forEach(atualizarRolagem), { passive: true });
  // Foco pelo teclado dentro de uma tabela com rolagem: o Chromium não rola quando o link/botão está só PARCIALMENTE à
  // vista (ex.: "Editar" cortado 4 px na borda, ou o nome da cliente quase todo escondido depois de rolar até "Agendar").
  // Rola só na horizontal, o bastante para o item focado ficar inteiro e fora da sombra da borda.
  document.addEventListener("focusin", (e) => {
    const w = e.target instanceof Element && e.target !== e.target.closest(".table-wrap") ? e.target.closest(".table-wrap[data-rolagem-foco]") : null;
    if (!w) return;
    const r = e.target.getBoundingClientRect(), c = w.getBoundingClientRect(), esq = c.left + w.clientLeft, dir = esq + w.clientWidth, folga = 24;
    if (r.left < esq) w.scrollLeft -= esq - r.left + folga;
    else if (r.right > dir) w.scrollLeft += r.right - dir + folga;
  });
  new MutationObserver((rs) => { if (rs.some((r) => temTabela(r.addedNodes) || temTabela(r.removedNodes))) observarTabelas(); })
    .observe(document.documentElement, { childList: true, subtree: true });
}
