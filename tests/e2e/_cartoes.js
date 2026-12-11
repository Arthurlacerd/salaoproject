// 11.12.0 (B8, H3) — no cartão de atendimento só a ação principal da situação fica à vista (Iniciar, Concluir, Foi
// realizado ou Receber); as demais (Confirmar, Falta, Cancelar, Editar, Consultar…) ficam no grupo "Mais ações" do
// mesmo cartão, que abre com o botão [data-mais]. Os testes que usam uma dessas ações abrem o grupo como a pessoa faria,
// com um clique de verdade, depois de conferir que a ação está mesmo lá (e não sumiu nem foi parar fora do grupo).
import assert from "node:assert/strict";

/** Abre o "Mais ações" do cartão que contém a ação `seletor` (se ainda estiver fechado) e clica na ação. */
export async function clicarNoMenu(page, seletor) {
  const acao = page.locator(seletor).first();
  const grupo = await acao.evaluate((a) => a.closest(".appt-more")?.id || null);
  assert.ok(grupo, `${seletor}: a ação deveria estar no grupo "Mais ações" do cartão`);
  const botao = page.locator(`[data-mais][aria-controls="${grupo}"]`);
  if ((await botao.getAttribute("aria-expanded")) !== "true") await botao.click();
  assert.equal(await botao.getAttribute("aria-expanded"), "true", `${seletor}: o grupo "Mais ações" abriu`);
  await acao.click();
}
