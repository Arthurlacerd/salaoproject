// Fluxos do dia a dia pela tela: guardar/retirar numa meta, receita prevista → recebida, filtros do histórico e
// troca de moeda (só o símbolo muda; os valores não são convertidos).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import * as A from "./_ambiente.js";

const T = (nome, fn) => test(nome, { skip: A.semNavegador }, fn);
let dir, srv, nav, page;
const erros = [];
const sp = (s) => s.replace(/[  ]/g, " ").replace(/\s+/g, " ").trim();
before(async () => {
  if (A.semNavegador) return;
  dir = A.copiaDoApp(); srv = await A.servidor({ app: dir }); nav = await A.navegador();
  page = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  page.on("pageerror", (e) => erros.push(e.message));
  await A.abrirApp(page, srv.url); await A.semearDemo(page);
});
after(async () => { if (A.semNavegador) return; await nav.close(); await srv.fechar(); A.limpar(dir); });

T("meta: guardar R$ 200 (1.800 → 2.000), retirar além do guardado é recusado, movimentações listadas", async () => {
  await A.irPara(page, "#/metas", "metas");
  const g = await A.geracao(page);
  await page.locator(".meta").first().locator('[data-acao="guardar"]').click();
  await page.locator('form[name="movimento"] [name="valor"]').fill("200");
  await page.locator('form[name="movimento"] [data-acao="salvar"]').click();
  await A.esperarTela(page, "metas", g);
  assert.equal(sp(await page.locator(".meta").first().locator('[data-campo="valor-atual"]').textContent()), "R$ 2.000,00");
  await page.locator(".meta").first().locator('[data-acao="retirar"]').click();
  await page.locator('form[name="movimento"] [name="valor"]').fill("5.000");
  await page.locator('form[name="movimento"] [data-acao="salvar"]').click();
  await page.waitForSelector(".modal-erro:not([hidden])");
  assert.match(sp(await page.textContent(".modal-erro")), /Não é possível retirar mais do que está guardado/);
  await page.keyboard.press("Escape");
  await page.locator(".meta").first().locator('[data-acao="movimentacoes"]').click();
  await page.waitForSelector("dialog.modal .lista-compacta");
  assert.equal(await page.locator("dialog.modal .item-simples").count(), 2);
  await page.keyboard.press("Escape");
  const consistente = await page.evaluate(async () => { const M = await import("./js/data/metas.js"); const m = (await M.listar())[0]; const mv = await M.movimentos(m.id); return m.valorAtual === mv.reduce((s, x) => s + (x.tipo === "aporte" ? x.valor : -x.valor), 0); });
  assert.ok(consistente, "valor atual = soma das movimentações");
});

T("receita prevista → 'Marcar como recebida' entra no saldo", async () => {
  await A.irPara(page, "#/inicio", "inicio");
  const antes = sp(await A.textoDe(page, '[data-campo="saldo-atual"]'));
  await A.irPara(page, "#/receitas", "receitas");
  const g = await A.geracao(page);
  await page.locator('.item-lancamento[data-tipo="prevista"]').first().click();
  await page.locator('[data-acao="marcar-recebida"]').click();
  await A.esperarTela(page, "receitas", g);
  assert.equal(await page.locator('.item-lancamento[data-tipo="prevista"]').count(), 0);
  await A.irPara(page, "#/inicio", "inicio");
  assert.notEqual(sp(await A.textoDe(page, '[data-campo="saldo-atual"]')), antes);
});

T("histórico: filtro 'só despesas' + categoria mostra só os lançamentos certos", async () => {
  await A.irPara(page, "#/historico", "historico");
  const g = await A.geracao(page);
  await page.selectOption('form[name="filtros"] [name="tipo"]', "despesas");
  const gas = await page.evaluate(async () => (await (await import("./js/data/categorias.js")).listar()).find((c) => c.nome === "Gasolina").id);
  await page.selectOption('form[name="filtros"] [name="categoria"]', String(gas));
  await page.click('form[name="filtros"] [data-acao="filtrar"]');
  await A.esperarTela(page, "historico", g);
  const itens = await page.$$eval(".item-historico", (els) => els.map((e) => e.dataset.natureza + ":" + e.textContent));
  assert.ok(itens.length >= 1 && itens.every((t) => t.startsWith("despesa:") && t.includes("Gasolina")), itens.join(" | "));
});

T("moeda USD: só o símbolo muda (valores não são convertidos) e a mudança vai para o histórico", async () => {
  await A.irPara(page, "#/inicio", "inicio");
  const brl = sp(await A.textoDe(page, '[data-campo="saldo-atual"]'));
  await A.irPara(page, "#/configuracoes", "configuracoes");
  const g = await A.geracao(page);
  await page.selectOption('form[name="preferencias"] [name="moeda"]', "USD");
  await page.click('[data-acao="salvar-preferencias"]');
  await A.esperarTela(page, "configuracoes", g);
  await A.irPara(page, "#/inicio", "inicio");
  const usd = sp(await A.textoDe(page, '[data-campo="saldo-atual"]'));
  assert.equal(usd.replace(/^US\$ /, ""), brl.replace(/^R\$ /, ""), `${brl} → ${usd}`);
  const h = await page.evaluate(async () => (await (await import("./js/data/historico.js")).listar({ entidade: "configuracao" })).map((x) => [x.antes.valor, x.depois.valor]));
  assert.deepEqual(h, [["BRL", "USD"]]);
  assert.deepEqual(erros, [], "nenhum erro de página nos fluxos");
});
