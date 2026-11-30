// 11.5.1 (2ª rodada) em Chromium — retorno seguro: a 11.5.0 (código real do git) lê as configurações sem validar. Ela só
// pode voltar a ser ativada com as configurações normalizadas de forma durável (valor anterior guardado na auditoria);
// o service worker recusa fixá-la por qualquer outro caminho e não serve um pino dela sem essa conferência.
import { test } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, versaoGit, refExiste, servidor, navegador, abrir, configurarAdmin, semear, limpar, VERSAO } from "./_ambiente.js";

const REF = process.env.SALAO_REF_11_5_0 || "50390d137146658858353b6d0a282241e246455d";
const pular = semNavegador || (!refExiste(REF) && "referência 11.5.0 ausente neste clone");
const T = (nome, fn) => test(nome, { skip: pular, timeout: 300000 }, fn);
const MAL = `#a85e70"><img src=x onerror="document.documentElement.dataset.xss='retorno'">`;

/** 11.5.0 instalada e usada; atualizada para a versão em teste PELA TELA (a 11.5.0 fica guardada para o retorno). */
async function instalar() {
  const dAnt = versaoGit(REF), dAtual = versaoAtual(), srv = await servidor(dAnt), nav = await navegador();
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage(), erros = []; page.on("pageerror", (e) => erros.push(e.message));
  await abrir(page, srv.url); await configurarAdmin(page); const ids = await semear(page);
  assert.equal(await page.evaluate(() => globalThis.SALAO_VERSAO.versao), "11.5.0");
  srv.publicar(dAtual);
  assert.equal(await page.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); await reg.update(); const w = reg.installing || reg.waiting; if (!w) return "nada";
    return new Promise((ok) => { const f = () => (w.state === "redundant" || w.state === "installed") && ok(w.state); w.addEventListener("statechange", f); f(); }); }), "installed");
  await page.waitForSelector("#update-banner:not([hidden]) #botao-atualizar", { timeout: 15000 });
  await Promise.all([page.waitForEvent("framenavigated", { timeout: 60000 }), page.click("#botao-atualizar")]);
  await page.waitForFunction((v) => globalThis.SALAO_VERSAO?.versao === v, VERSAO, { timeout: 30000 }); await page.waitForSelector("#vista");
  const fim = async () => { await nav.close(); await srv.fechar(); limpar(dAnt, dAtual); };
  return { srv, nav, ctx, page, erros, ids, fim };
}
const versao = (p) => p.evaluate(() => globalThis.SALAO_VERSAO.versao);
const gravar = (p, pares) => p.evaluate(async (pares) => { const D = await import("./js/data/database.js"); await D.transacao(["config"], "readwrite", async (t) => { for (const [chave, valor] of pares) await t.config.salvar({ chave, valor }); }); }, pares);
async function voltarPelaTela(page, srv, alvo) {
  await page.goto(srv.url + "#/manutencao"); await page.waitForSelector(`[data-voltar="${alvo}"]`); await page.click(`[data-voltar="${alvo}"]`);
  await page.waitForSelector(".modal [data-ok]"); const texto = await page.textContent(".modal");
  await Promise.all([page.waitForEvent("framenavigated", { timeout: 60000 }), page.click(".modal [data-ok]")]);
  await page.waitForFunction((v) => globalThis.SALAO_VERSAO?.versao === v, alvo, { timeout: 30000 }); await page.waitForSelector("#vista");
  return texto;
}
const semExecucao = async (page, onde) => {
  assert.equal(await page.evaluate(() => document.documentElement.dataset.xss || null), null, `${onde}: executou código`);
  assert.equal(await page.$$eval('img[src="x"]', (l) => l.length), 0, `${onde}: elemento injetado`);
};

T(`configuração inválida no banco → retorno ${VERSAO} → 11.5.0 pela tela: normalizada antes (auditoria guarda o valor), 11.5.0 abre sem executar nada; recuperação volta para a atual`, async () => {
  const x = await instalar(), { page, srv } = x;
  try {
    await gravar(page, [["cor_principal", MAL], ["nome_sistema", ""], ["agenda_inicio", "99:99"], ["tema", "escuro"]]);
    const modal = await voltarPelaTela(page, srv, "11.5.0");
    assert.match(modal, /configurações com valor inválido \(agenda_inicio, cor_principal, nome_sistema\) voltam ao valor padrão/, "o aviso explica a normalização antes de confirmar");
    assert.equal(await versao(page), "11.5.0", "a 11.5.0 foi ativada");
    const r = await page.evaluate(async () => { const D = await import("./js/data/database.js");
      return { cfg: Object.fromEntries((await D.ler("config")).map((l) => [l.chave, l.valor])), aud: (await D.ler("auditoria")).filter((a) => a.acao === "correcao" && a.entidade === "configuracao").map((a) => [a.campo, a.valor_anterior, a.valor_novo]) }; });
    assert.equal(r.cfg.cor_principal, "#a85e70"); assert.equal(r.cfg.nome_sistema, "Salão.gestão"); assert.equal(r.cfg.agenda_inicio, "08:00"); assert.equal(r.cfg.tema, "escuro", "válida intacta");
    assert.deepEqual(r.aud.sort(), [["agenda_inicio", "99:99", "08:00"], ["cor_principal", MAL, "#a85e70"], ["nome_sistema", "", "Salão.gestão"]], "nada some em silêncio: o valor anterior fica na auditoria");
    // a 11.5.0 (vulnerável a F1/F2) abre normalmente com as configurações normalizadas
    for (const rota of ["config", "hoje", "agenda", "auditoria", "manutencao"]) {
      await page.evaluate((h) => { location.hash = h; }, "#/" + rota); await page.waitForFunction((h) => location.hash === h && document.querySelector("#vista > *:not(.skeleton)"), "#/" + rota);
      await page.waitForTimeout(200); await semExecucao(page, `11.5.0 #/${rota}`);
    }
    assert.equal(await page.title(), "Salão.gestão");
    // recuperação pela versão atual: "Usar a mais recente" (código da 11.5.0) e ?recuperar=1
    await page.evaluate(async () => (await import("./js/data/manutencao.js")).usarMaisRecente()); await page.reload(); await page.waitForSelector("#vista");
    assert.equal(await versao(page), VERSAO, "Usar a mais recente volta para a versão atual");
    assert.deepEqual(x.erros, []);
  } finally { await x.fim(); }
});

T(`expediente incoerente (20:00–10:00, valores válidos isoladamente) no banco → retorno ${VERSAO} → 11.5.0 pela tela: normalizado antes, auditoria com os dois valores, tema preservado`, async () => {
  const x = await instalar(), { page, srv } = x;
  try {
    // direto na store, numa transação (sem definirConfig): como um dado incoerente já existente no banco
    await gravar(page, [["agenda_inicio", "20:00"], ["agenda_fim", "10:00"], ["tema", "escuro"]]);
    const modal = await voltarPelaTela(page, srv, "11.5.0");
    assert.match(modal, /configurações com valor inválido \(agenda_fim, agenda_inicio\) voltam ao valor padrão/, "a confirmação avisa as duas chaves do par");
    assert.equal(await versao(page), "11.5.0", "a 11.5.0 foi ativada");
    const r = await page.evaluate(async () => { const D = await import("./js/data/database.js");
      return { cfg: Object.fromEntries((await D.ler("config")).map((l) => [l.chave, l.valor])),
        aud: (await D.ler("auditoria")).filter((a) => a.acao === "correcao").map((a) => ({ entidade: a.entidade, campo: a.campo, anterior: a.valor_anterior, novo: a.valor_novo })) }; });
    assert.deepEqual([r.cfg.agenda_inicio, r.cfg.agenda_fim, r.cfg.tema], ["08:00", "19:00", "escuro"], "IndexedDB: par normalizado; configuração válida intacta");
    assert.deepEqual(r.aud.sort((a, b) => a.campo.localeCompare(b.campo)), [
      { entidade: "configuracao", campo: "agenda_fim", anterior: "10:00", novo: "19:00" },
      { entidade: "configuracao", campo: "agenda_inicio", anterior: "20:00", novo: "08:00" },
    ], "exatamente duas correções, com os valores originais preservados; nenhuma correção desnecessária");
    for (const rota of ["hoje", "agenda", "clientes", "config", "financeiro", "auditoria", "manutencao"]) {
      await page.evaluate((h) => { location.hash = h; }, "#/" + rota); await page.waitForFunction((h) => location.hash === h && document.querySelector("#vista > *:not(.skeleton)"), "#/" + rota, { timeout: 30000 });
      assert.ok(await page.waitForSelector("#vista h1", { timeout: 15000 }).catch(() => null), `11.5.0 #/${rota}: tela desenhada`);
    }
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "dark", "tema escuro continua aplicado na 11.5.0");
    assert.deepEqual(x.erros, [], "nenhum erro de JavaScript (atualização, retorno e 11.5.0)");
  } finally { await x.fim(); }
});

T("service worker: pedido para fixar a 11.5.0 sem a conferência das configurações é recusado; pino antigo sem a marca não é servido", async () => {
  const x = await instalar(), { page, ctx } = x;
  try {
    await gravar(page, [["cor_principal", MAL]]);
    const msg = (d) => page.evaluate((d) => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = (e) => ok(e.data); navigator.serviceWorker.controller.postMessage(d, [c.port2]); }), d);
    const r = await msg({ tipo: "fixar-versao", versao: "11.5.0" }); // como o código de uma versão antiga pediria
    assert.equal(r.ok, false); assert.match(r.motivo, /use Manutenção na versão atual/);
    await page.reload(); await page.waitForSelector("#vista"); assert.equal(await versao(page), VERSAO, "continua na versão atual");
    // pino "legado" (gravado sem a marca, como um service worker anterior faria) + service worker reiniciado: não é servido
    await page.evaluate(async () => { const m = await caches.open("salao-meta"); await m.put("fixada", new Response("11.5.0")); await m.delete("fixada-conferida"); });
    const cdp = await ctx.newCDPSession(page); await cdp.send("ServiceWorker.enable"); await cdp.send("ServiceWorker.stopAllWorkers");
    await page.reload(); await page.waitForSelector("#vista");
    assert.equal(await versao(page), VERSAO, "o pino sem conferência foi ignorado: a versão atual abre");
    assert.equal(await page.evaluate(async () => !!(await (await caches.open("salao-meta")).match("fixada"))), false, "e foi desafixado");
    await semExecucao(page, "versão atual");
    // ?recuperar=1 continua funcionando
    await page.goto(new URL("./?recuperar=1#/hoje", x.srv.url).href); await page.waitForSelector("#vista"); assert.equal(await versao(page), VERSAO);
  } finally { await x.fim(); }
});

T("retorno normal com configurações válidas: nenhuma correção, valores personalizados preservados, 11.5.0 em uso", async () => {
  const x = await instalar(), { page, srv } = x;
  try {
    await page.evaluate(async () => { const D = await import("./js/data/database.js"); await D.definirConfig("cor_principal", "#336699"); await D.definirConfig("nome_sistema", "Studio Válido"); });
    const modal = await voltarPelaTela(page, srv, "11.5.0");
    assert.doesNotMatch(modal, /valor inválido/, "sem aviso de normalização");
    assert.equal(await versao(page), "11.5.0");
    const r = await page.evaluate(async () => { const D = await import("./js/data/database.js");
      return { c: await D.config(), correcoes: (await D.ler("auditoria")).filter((a) => a.acao === "correcao").length }; });
    assert.equal(r.c.cor_principal, "#336699"); assert.equal(r.c.nome_sistema, "Studio Válido"); assert.equal(r.correcoes, 0);
    assert.equal(await page.title(), "Studio Válido"); assert.deepEqual(x.erros, []);
  } finally { await x.fim(); }
});
