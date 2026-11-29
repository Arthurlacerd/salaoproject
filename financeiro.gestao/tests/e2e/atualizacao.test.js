// Atualização do código e migrações, num Chromium real:
//  * publicação inconsistente (um arquivo ainda da versão anterior, como uma CDN desatualizada) é recusada inteira;
//    a versão atual continua funcionando e o Diagnóstico mostra o motivo;
//  * a versão nova nunca assume sozinha (só com "Atualizar agora");
//  * migrações de ESTRUTURA e de DADOS (sintéticas, num banco de teste): cópia antes, dados preservados e transformados,
//    histórico registrado, e nenhuma volta para uma estrutura mais antiga (sem downgrade).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as A from "./_ambiente.js";

const T = (nome, fn) => test(nome, { skip: A.semNavegador }, fn);
let d1, d2, srv, nav, ctx, page;
before(async () => {
  if (A.semNavegador) return;
  d1 = A.copiaDoApp(); d2 = A.novaVersao(A.copiaDoApp(), "1.0.1", "Versão de teste");
  srv = await A.servidor({ app: d1 }); nav = await A.navegador(); ctx = await nav.newContext(); page = await ctx.newPage();
  await A.abrirApp(page, srv.url);
  await A.semearDemo(page);
});
after(async () => { if (A.semNavegador) return; await nav.close(); await srv.fechar(); A.limpar(d1, d2); });

const versaoNaPagina = () => page.evaluate(() => globalThis.FINANCEIRO_VERSAO.versao);
const verificar = () => page.evaluate(async () => { try { return await (await import("./js/data/atualizacao.js")).verificarAtualizacao(); } catch (e) { return { erro: e.message }; } });

T("publicação inconsistente (um arquivo da versão anterior) é recusada inteira; a versão atual segue funcionando", async () => {
  srv.publicar(d2);
  // a CDN ainda entrega um arquivo com conteúdo diferente do que o build da 1.0.1 registrou
  srv.sobrepor("js/ui/dashboard.js", Buffer.concat([readFileSync(path.join(d1, "js/ui/dashboard.js")), Buffer.from("\n// conteúdo de outra publicação\n")]));
  await verificar();
  const erro = await A.esperarAte(page, async () => { const r = await (await import("./js/data/atualizacao.js")).ultimoErroInstalacao(); return r && r.versao === "1.0.1" ? r : null; });
  assert.match(erro.erro, /dashboard\.js não confere com a versão 1\.0\.1/);
  assert.equal(await page.locator("#faixa-atualizacao").isVisible(), false, "nenhuma versão aguardando");
  const cs = await A.caches(page);
  assert.ok(!cs.includes("financeiro-gestao-v1.0.1"), `nada da versão recusada ficou gravado: ${cs}`);
  await page.reload(); await A.esperarTela(page, "inicio");
  assert.equal(await versaoNaPagina(), "1.0.0");
  await A.irPara(page, "#/configuracoes/diagnostico", "configuracoes/diagnostico");
  assert.equal(await page.locator('[data-diag="atualizacao"]').getAttribute("data-estado"), "aviso");
  assert.match(await A.textoDe(page, '[data-diag="atualizacao"]'), /tentativa de instalar a versão 1\.0\.1 falhou/);
});

T("corrigida a publicação, a versão nova instala e fica AGUARDANDO: recarregar não troca de versão sozinho", async () => {
  srv.sobrepor("js/ui/dashboard.js", null);
  await verificar();
  await page.waitForSelector('#faixa-atualizacao [data-acao="atualizar-app"]', { timeout: 30000 });
  for (let i = 0; i < 2; i++) {
    await page.reload(); await A.esperarTela(page, "configuracoes/diagnostico");
    assert.equal(await versaoNaPagina(), "1.0.0", "continua na versão em uso até o usuário pedir");
    await page.waitForSelector('#faixa-atualizacao [data-acao="atualizar-app"]', { timeout: 30000 });
  }
  const antes = await A.impressao(page);
  await Promise.all([page.waitForEvent("load", { timeout: 30000 }), page.click('#faixa-atualizacao [data-acao="atualizar-app"]')]);
  await page.waitForFunction(() => globalThis.FINANCEIRO_VERSAO && globalThis.FINANCEIRO_VERSAO.versao === "1.0.1" && document.documentElement.dataset.pronto === "1", null, { timeout: 30000 });
  assert.deepEqual(await A.impressao(page), antes);
  const versoes = await page.evaluate(async () => (await (await import("./js/data/configuracoes.js")).lerInterna("versoesUsadas")).map((v) => v.versao));
  assert.deepEqual(versoes, ["1.0.0", "1.0.1"]);
});

T("remover versões antigas é manual e só remove caches deste app (mantém a atual e a anterior)", async () => {
  await page.evaluate(async () => { const c = await caches.open("financeiro-gestao-v0.9.0"); await c.put("x", new Response("antiga")); const s = await caches.open("salao-static-v11.4.0"); await s.put("x", new Response("outro app")); });
  const removidas = await page.evaluate(async () => (await import("./js/data/atualizacao.js")).removerVersoesAntigas());
  assert.deepEqual(removidas, ["0.9.0"]);
  const cs = await A.caches(page);
  assert.ok(cs.includes("financeiro-gestao-v1.0.1") && cs.includes("financeiro-gestao-v1.0.0") && cs.includes("salao-static-v11.4.0"), String(cs));
});

T("migração de estrutura + migração de dados (sintéticas): cópia antes, dados preservados e transformados, sem downgrade", async () => {
  const r = await page.evaluate(async () => {
    const Db = await import("./js/data/database.js"), M = await import("./js/data/migracoes.js");
    const nome = "financeiro_teste_migracao";
    let db = await Db.abrirBanco(nome, M.MIGRACOES);
    await Db.executarMigracoesEm(db, M.MIGRACOES);
    const agora = new Date().toISOString();
    const cat = (await Db.transacaoEm(db, ["categorias"], "readonly", (t) => t.categorias.todos())).find((c) => c.nome === "Lazer");
    await Db.transacaoEm(db, ["despesas"], "readwrite", (t) => t.despesas.adicionar({ descricao: "Cinema", valor: 4200, categoriaId: cat.id, data: "2026-11-10", tipo: "variavel", recorrente: false, observacao: "", orcamentoRelacionado: null, criadoEm: agora, atualizadoEm: agora }));
    db.close();
    const lista = [...M.MIGRACOES,
      { versao: 2, descricao: "teste: índice novo", estrutura(_db, tx) { tx.objectStore("despesas").createIndex("valor", "valor"); }, backup: (d) => d },
      { versao: 3, descricao: "teste: preencher observação", async dados(t) { for (const d of await t.despesas.todos()) await t.despesas.salvar({ ...d, observacao: d.observacao || "migrado" }); return "observações preenchidas"; }, backup: (d) => d }];
    db = await Db.abrirBanco(nome, lista);
    const feitas = await Db.executarMigracoesEm(db, lista);
    const out = await Db.transacaoEm(db, ["despesas", "copias", "historico", "configuracoes"], "readonly", async (t) => ({
      versaoNativa: db.version, indices: [...db.transaction("despesas").objectStore("despesas").indexNames],
      despesas: (await t.despesas.todos()).map((d) => [d.descricao, d.valor, d.observacao]),
      copias: (await t.copias.todos()).map((c) => [c.motivo, JSON.parse(c.conteudo).dados.despesas.length]),
      migracoes: (await t.historico.todos()).filter((h) => h.acao === "migrar").map((h) => h.resumo.slice(0, 12)),
      schema: (await t.configuracoes.obter("schemaVersao")).valor,
    }));
    db.close();
    let downgrade = null;
    try { (await Db.abrirBanco(nome, M.MIGRACOES)).close(); } catch (e) { downgrade = e.codigo; }
    await new Promise((ok) => { const r = indexedDB.deleteDatabase(nome); r.onsuccess = r.onerror = r.onblocked = ok; }); // limpeza do banco DE TESTE
    return { ...out, feitas, downgrade };
  });
  assert.equal(r.versaoNativa, 2);
  assert.ok(r.indices.includes("valor"), "índice criado pela migração de estrutura");
  assert.deepEqual(r.despesas, [["Cinema", 4200, "migrado"]], "dado preservado (valor intacto) e transformado pela migração de dados");
  assert.deepEqual(r.copias, [["antes_migracao", 1], ["antes_migracao", 1]], "cópia antes da estrutura e antes dos dados, com a despesa dentro");
  assert.deepEqual(r.feitas, [2, 3]);
  assert.deepEqual(r.migracoes, ["Migração 1: ", "Migração 2: ", "Migração 3: "]);
  assert.equal(r.schema, 3);
  assert.equal(r.downgrade, "VERSAO_BANCO", "uma versão antiga do app não abre (nem altera) um banco mais novo");
});
