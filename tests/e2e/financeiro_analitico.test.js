import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, semear, limpar } from "./_ambiente.js";

let dir, srv, nav, page, ids;
before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  page = await nav.newPage({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  await abrir(page, srv.url); await configurarAdmin(page); ids = await semear(page);
  await page.evaluate(async (id) => {
    const Ag = await import("./js/data/agenda.js"), Fin = await import("./js/data/financeiro.js");
    await Ag.mudarStatus(id, "Confirmado");
    await Ag.mudarStatus(id, "Em atendimento");
    await Ag.mudarStatus(id, "Realizado");
    await Fin.registrarPagamento(id, "estorno", 1000, "Pix", "2026-11-22");
    await Fin.registrarPagamento(id, "recebimento", 3000, "Dinheiro", "2026-11-23");
  }, ids.aid);
});
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const abrirFinanceiro = async (query = "") => {
  await page.goto(srv.url + "#/sobre"); await page.waitForSelector("#vista > *:not(.skeleton)");
  await page.goto(srv.url + "#/financeiro" + query); await page.waitForSelector(".finance-kpis");
};

test("painel mostra os indicadores com valores de recebimentos, estornos, despesas e ticket corretos", { skip: semNavegador }, async () => {
  await abrirFinanceiro("?p=personalizado&de=2026-11-01&ate=2026-11-30&g=dia");
  const texto = (await page.textContent("#vista")).replace(/\s+/g, " ");
  assert.match(texto, /Recebimentos brutos/);
  assert.match(texto, /Estornos/);
  assert.match(texto, /Recebido líquido/);
  assert.match(texto, /Despesas registradas/);
  assert.match(texto, /Resultado do período/);
  assert.match(texto, /Ticket médio realizado/);
  assert.match(texto, /R\$ 80,00/);
  assert.match(texto, /R\$ 10,00/);
  assert.match(texto, /R\$ 70,00/);
  assert.match(texto, /R\$ 43,21/);
  assert.match(texto, /R\$ 26,79/);
  assert.match(texto, /R\$ 123,45/);
});
test("gráficos renderizam SVGs e expõem evolução, comparação, categorias, formas e frequência", { skip: semNavegador }, async () => {
  await abrirFinanceiro("?p=personalizado&de=2026-11-01&ate=2026-11-30&g=dia");
  await page.waitForFunction(() => document.querySelectorAll(".chart svg").length >= 5);
  const titulos = await page.$$eval(".chart-card h2", (l) => l.map((x) => x.textContent));
  for (const titulo of ["Recebido líquido × despesas × resultado", "Evolução dos recebimentos brutos", "Recebimentos por forma de pagamento", "Despesas por categoria", "Frequência de atendimentos por dia da semana"]) assert.ok(titulos.includes(titulo), titulo);
});
test("comparativo não mostra percentual quando a base anterior e o período atual são zero", { skip: semNavegador }, async () => {
  await abrirFinanceiro("?p=personalizado&de=2026-10-01&ate=2026-10-07&g=dia");
  // .finance-kpis também existe na tela de novembro do teste anterior: espera o período pedido estar desenhado
  await page.waitForFunction(() => document.querySelector(".page-heading")?.textContent.includes("01/10/2026 a 07/10/2026"));
  const atuais = (await page.locator(".finance-compare strong").allTextContents()).map((t) => t.replace(/\s+/g, " ").trim());
  assert.deepEqual(atuais, ["R$ 0,00", "R$ 0,00", "R$ 0,00"], "período atual zerado nos três cards");
  const comparacoes = await page.locator(".finance-compare small").allTextContents();
  assert.equal(comparacoes.length, 3);
  assert.ok(comparacoes.every((texto) => texto.replace(/\s+/g, " ").startsWith("Anterior: R$ 0,00")), comparacoes.join(" | "));
  assert.ok(comparacoes.every((texto) => texto.includes("sem base anterior")), comparacoes.join(" | "));
  assert.ok(comparacoes.every((texto) => !texto.includes("%")), comparacoes.join(" | "));
});
test("filtros de agrupamento, período anual e intervalo personalizado preservam a tela", { skip: semNavegador }, async () => {
  await abrirFinanceiro("?p=ano&g=mes");
  assert.match(await page.locator(".finance-group a.active").getAttribute("href"), /g=mes/);
  await abrirFinanceiro("?p=personalizado&de=2026-11-01&ate=2026-11-30&g=semana");
  assert.match(await page.locator(".finance-group a.active").getAttribute("href"), /g=semana/);
  await page.fill("#finance-de", "2026-11-18");
  await page.fill("#finance-ate", "2026-11-24");
  await page.click("#f-periodo [type=submit]");
  await page.waitForFunction(() => location.hash.includes("de=2026-11-18") && location.hash.includes("ate=2026-11-24"));
  assert.match(page.url(), /p=personalizado/);
});
