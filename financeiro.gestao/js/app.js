// Ponto de entrada (módulo). Sem imports estáticos de propósito: garante que js/versao.js (fonte única da versão)
// esteja carregado ANTES de qualquer outro módulo, inclusive quando esta página não é o nosso index.html
// (veja inicializacao.js › shell de outro aplicativo). Depois carrega a inicialização de verdade.
try {
  if (!globalThis.FINANCEIRO_VERSAO) await import("./versao.js");
  await import("./inicializacao.js");
} catch (e) {
  console.error(e);
  const p = document.createElement("p");
  p.className = "erro-carga";
  p.textContent = "Não foi possível carregar o FINANCEIRO.GESTÃO (" + ((e && e.message) || e) + "). Seus dados não foram alterados. Recarregue a página.";
  document.body.append(p);
}
