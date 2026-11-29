// Convivência com o Salão.gestão na MESMA origem (GitHub Pages: /salaoproject/ e /salaoproject/financeiro.gestao/),
// usando os arquivos REAIS do Salão da raiz deste repositório.
//
// O service worker do Salão (escopo /salaoproject/) responde qualquer navegação desconhecida com o index.html dele.
// Num aparelho que já tem o Salão, a primeira abertura do FINANCEIRO cai nesse index.html. O FINANCEIRO precisa:
// abrir mesmo assim, registrar o próprio service worker, recarregar UMA vez e, dali em diante, abrir normalmente
// (inclusive offline) — sem tocar em nada do Salão (caches, banco) e sem quebrá-lo.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import * as A from "./_ambiente.js";

const pular = A.semNavegador || (!A.salaoDisponivel && "Salão.gestão não está na raiz deste repositório (pasta extraída para um repositório próprio)");
const T = (nome, fn) => test(nome, { skip: pular }, fn);
let dApp, dApp2, dSalao, srv, nav, ctx, page;
before(async () => { if (pular) return; dApp = A.copiaDoApp(); dSalao = A.copiaDoSalao(); srv = await A.servidor({ app: dApp, salao: dSalao }); nav = await A.navegador(); });
after(async () => { if (pular) return; await nav.close(); await srv.fechar(); A.limpar(dApp, dApp2, dSalao); });

const controlador = (p) => p.evaluate(() => navigator.serviceWorker.controller && new URL(navigator.serviceWorker.controller.scriptURL).pathname);
const esperarSalao = (p) => p.waitForFunction(() => navigator.serviceWorker.controller && new URL(navigator.serviceWorker.controller.scriptURL).pathname === "/salaoproject/sw.js" && document.querySelector("form#f, #vista"), null, { timeout: 30000 });

T("Salão já instalado: a primeira abertura do FINANCEIRO cai no shell do Salão e se corrige sozinha (uma recarga)", async () => {
  ctx = await nav.newContext({ viewport: { width: 390, height: 844 } }); page = await ctx.newPage();
  await page.goto(srv.urlSalao);
  await esperarSalao(page);
  const navegacoes = [];
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) navegacoes.push(f.url()); });
  await page.goto(srv.url);
  await page.waitForFunction(() => document.querySelector('meta[name="aplicativo"][content="financeiro.gestao"]') && document.documentElement.dataset.pronto === "1" && navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL.endsWith("/financeiro.gestao/sw.js"), null, { timeout: 45000 });
  await A.esperarTela(page, "inicio");
  assert.ok(await page.evaluate(() => sessionStorage.getItem("financeiro_recarga_shell")), "passou pela autocorreção (shell alheio → recarga)");
  assert.equal(navegacoes.length, 2, `uma única recarga: ${navegacoes.join(" | ")}`);
  assert.equal(await page.title(), "FINANCEIRO.GESTÃO");
  assert.equal(await controlador(page), "/salaoproject/financeiro.gestao/sw.js");
});

T("cada app com o seu banco e os seus caches: nada do Salão foi apagado ou alterado", async () => {
  const cs = await A.caches(page);
  for (const c of ["financeiro-gestao-v" + A.VERSAO, "salao-meta"]) assert.ok(cs.includes(c), `falta ${c}: ${cs}`);
  assert.ok(cs.some((c) => c.startsWith("salao-static-v")), `cache do Salão preservado: ${cs}`);
  const dbs = await A.bancos(page);
  assert.ok(dbs.includes("financeiro_gestao@1") && dbs.includes("salao_gestao@1"), String(dbs));
  await page.evaluate(async () => { const D = await import("./js/data/despesas.js"), C = await import("./js/data/categorias.js"), N = await import("./js/nucleo/datas.js"); await D.criar({ descricao: "Teste convivência", valor: 1000, categoriaId: (await C.listar()).find((c) => c.nome === "Lazer").id, data: N.hojeISO(), tipo: "variavel", recorrente: false, observacao: "" }); });
});

T("o Salão continua abrindo normalmente (online e offline) e o FINANCEIRO também abre offline", async () => {
  await page.goto(srv.urlSalao);
  await esperarSalao(page);
  assert.equal(await controlador(page), "/salaoproject/sw.js");
  await ctx.setOffline(true);
  try {
    await page.reload(); await esperarSalao(page);
    await page.goto(srv.url); await A.esperarTela(page, "inicio");
    assert.equal(await page.title(), "FINANCEIRO.GESTÃO");
    const n = await page.evaluate(async () => (await (await import("./js/data/despesas.js")).listarTodos()).length);
    assert.equal(n, 1, "dados do FINANCEIRO intactos");
  } finally { await ctx.setOffline(false); }
});

T("atualizar o FINANCEIRO (1.0.0 → 1.0.1) não apaga nem troca nada do Salão", async () => {
  const antes = (await A.caches(page)).filter((c) => c.startsWith("salao"));
  dApp2 = A.novaVersao(A.copiaDoApp(), "1.0.1", "Teste de convivência");
  srv.publicar(dApp2);
  await page.evaluate(async () => (await import("./js/data/atualizacao.js")).verificarAtualizacao());
  await page.waitForSelector('#faixa-atualizacao [data-acao="atualizar-app"]', { timeout: 30000 });
  await Promise.all([page.waitForEvent("load", { timeout: 30000 }), page.click('#faixa-atualizacao [data-acao="atualizar-app"]')]);
  await page.waitForFunction(() => globalThis.FINANCEIRO_VERSAO && globalThis.FINANCEIRO_VERSAO.versao === "1.0.1" && document.documentElement.dataset.pronto === "1", null, { timeout: 30000 });
  assert.deepEqual((await A.caches(page)).filter((c) => c.startsWith("salao")), antes);
  await page.goto(srv.urlSalao); await esperarSalao(page);
  await ctx.close();
});

T("FINANCEIRO primeiro, depois o Salão: os dois funcionam, cada um no seu escopo", async () => {
  ctx = await nav.newContext(); page = await ctx.newPage();
  srv.publicar(dApp);
  await A.abrirApp(page, srv.url);
  await page.goto(srv.urlSalao); await esperarSalao(page);
  await page.goto(srv.url); await A.esperarTela(page, "inicio");
  assert.equal(await controlador(page), "/salaoproject/financeiro.gestao/sw.js");
  assert.equal(await page.evaluate(() => sessionStorage.getItem("financeiro_recarga_shell")), null, "sem precisar de autocorreção");
  await ctx.close();
});
