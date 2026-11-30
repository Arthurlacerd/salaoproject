// 11.5 (D1) em Chromium: as contagens do diagnóstico (Dados e Diagnóstico) usam count() nas 7 tabelas, sem getAll()
// só para contar. Oráculo: os números são idênticos ao tamanho da leitura completa. A lista de cópias continua igual.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, semear, limpar } from "./_ambiente.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);
const TABELAS = ["clientes", "servicos", "atendimentos", "pagamentos", "despesas", "auditoria", "usuarios"];

T("D1: contagens idênticas ao oráculo (leitura completa) e nenhuma das 7 tabelas lida com getAll() pelo diagnóstico", async () => {
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage();
  await abrir(page, srv.url); await configurarAdmin(page); await semear(page);
  await page.evaluate(async () => { const Cli = await import("./js/data/clientes.js"), B = await import("./js/data/backup.js");
    for (let i = 0; i < 25; i++) await Cli.salvar({ nome: `Cliente Contagem ${i}`, telefone: `(11) 9${String(10000000 + i)}` });
    await B.snapshot("automatico"); });
  const r = await page.evaluate(async (TAB) => {
    const D = await import("./js/data/database.js"), B = await import("./js/data/backup.js"), oraculo = {};
    for (const t of TAB) oraculo[t] = (await D.ler(t)).length;
    const lidas = [], getAll = IDBObjectStore.prototype.getAll, contadas = [], count = IDBObjectStore.prototype.count;
    IDBObjectStore.prototype.getAll = function (...a) { lidas.push(this.name); return getAll.apply(this, a); };
    IDBObjectStore.prototype.count = function (...a) { contadas.push(this.name); return count.apply(this, a); };
    try { const d = await B.diagnostico(); return { oraculo, cont: d.cont, lidas, contadas, copias: d.snapshots.length, copiasOraculo: (await B.snapshots()).length }; }
    finally { IDBObjectStore.prototype.getAll = getAll; IDBObjectStore.prototype.count = count; }
  }, TABELAS);
  assert.deepEqual(r.cont, r.oraculo, "contagens idênticas à leitura completa");
  assert.equal(r.oraculo.clientes, 26);
  assert.deepEqual(r.lidas.filter((t) => TABELAS.includes(t)), [], "nenhuma das 7 tabelas lida inteira pelo diagnóstico");
  assert.deepEqual([...new Set(r.contadas)].sort(), [...TABELAS].sort(), "as 7 tabelas contadas com count()");
  assert.equal(r.copias, r.copiasOraculo, "lista de cópias preservada"); assert.ok(r.copias >= 1);
  // as telas mostram os mesmos números
  await page.evaluate(() => { location.hash = "#/dados"; }); await page.waitForSelector("#analisar");
  assert.ok((await page.textContent("#vista")).includes("26"), "Dados mostra a contagem de clientes");
  await ctx.close();
});
