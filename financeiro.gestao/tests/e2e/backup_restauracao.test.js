// Backup e restauração num Chromium real: recusa (inválido, adulterado, versão mais nova) sem tocar nos dados,
// restauração pela tela com "baixar antes", cópia de segurança, desfazer, atomicidade (falha no meio = nada muda),
// ids preservados e numeração que continua depois.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import * as A from "./_ambiente.js";

const T = (nome, fn) => test(nome, { skip: A.semNavegador }, fn);
let dir, srv, nav, ctx, page, pasta, textoOutro;
const sp = (s) => s.replace(/[  ]/g, " ").replace(/\s+/g, " ").trim();
before(async () => {
  if (A.semNavegador) return;
  dir = A.copiaDoApp(); srv = await A.servidor({ app: dir }); nav = await A.navegador(); pasta = mkdtempSync(path.join(tmpdir(), "financeiro-arquivos-"));
  const c = await nav.newContext(), p = await c.newPage(); // "outro aparelho": dados de demonstração
  await A.abrirApp(p, srv.url); await A.semearDemo(p);
  textoOutro = await p.evaluate(async () => (await (await import("./js/data/backup.js")).gerarBackup()).texto);
  await c.close();
});
after(async () => { if (A.semNavegador) return; await nav.close(); await srv.fechar(); A.limpar(dir, pasta); });
beforeEach(async () => {
  if (A.semNavegador) return;
  if (ctx) await ctx.close();
  ctx = await nav.newContext({ acceptDownloads: true }); page = await ctx.newPage();
  await A.abrirApp(page, srv.url);
  await page.evaluate(async () => { // dados "atuais" deste aparelho
    const D = await import("./js/data/despesas.js"), C = await import("./js/data/categorias.js"), N = await import("./js/nucleo/datas.js");
    const id = (await C.listar()).find((c) => c.nome === "Mercado").id;
    await D.criar({ descricao: "Compra atual", valor: 12345, categoriaId: id, data: N.hojeISO(), tipo: "variavel", recorrente: false, observacao: "" });
  });
});
/** Todos os dados exportáveis, sem o histórico (que ganha linhas a cada operação). */
const dadosSemHistorico = (p = page) => p.evaluate(async () => { const b = (await (await import("./js/data/backup.js")).gerarBackup()).backup; delete b.dados.historico; return JSON.stringify(b.dados); });
const arquivo = (nome, conteudo) => { const f = path.join(pasta, nome); writeFileSync(f, conteudo); return f; };
async function escolher(f) {
  await A.irPara(page, "#/configuracoes/backup", "configuracoes/backup");
  await page.setInputFiles("#arquivo-backup", f);
  await page.waitForSelector("[data-validacao]");
  return page.locator("[data-validacao]").getAttribute("data-validacao");
}

T("arquivo que não é JSON, JSON de outro app e arquivo vazio: recusados, nada muda", async () => {
  const antes = await A.impressao(page);
  for (const [nome, conteudo, msg] of [["lixo.financeirobackup", "isso não é um backup", "não é um JSON"], ["outro.json", '{"formato":"outro.app","dados":{}}', "não é um backup do FINANCEIRO.GESTÃO"], ["vazio.financeirobackup", "", "vazio"]]) {
    assert.equal(await escolher(arquivo(nome, conteudo)), "falhou", nome);
    assert.ok(sp(await A.textoDe(page, ".analise-backup")).includes(msg), nome);
    assert.equal(await page.locator('[data-acao="restaurar-arquivo"]').count(), 0, "sem botão de restaurar");
  }
  assert.deepEqual(await A.impressao(page), antes);
});

T("arquivo adulterado (R$ 1.500,00 trocado por R$ 15,00): checksum não confere, nada é restaurado", async () => {
  const antes = await A.impressao(page);
  assert.ok(textoOutro.includes('"valor": 150000'));
  assert.equal(await escolher(arquivo("adulterado.financeirobackup", textoOutro.replace('"valor": 150000', '"valor": 1500'))), "falhou");
  assert.ok(sp(await A.textoDe(page, ".analise-backup")).includes("checksum não confere"));
  assert.deepEqual(await A.impressao(page), antes);
});

T("backup de uma versão mais nova do aplicativo (schema 2) é recusado com orientação para atualizar", async () => {
  const obj = JSON.parse(textoOutro); obj.schema = 2;
  assert.equal(await escolher(arquivo("futuro.financeirobackup", JSON.stringify(obj))), "falhou");
  assert.ok(sp(await A.textoDe(page, ".analise-backup")).includes("versão mais nova do aplicativo"));
});

T("restauração válida pela tela: baixa os dados atuais antes, guarda cópia, registra no histórico; depois desfaz", async () => {
  const original = await dadosSemHistorico();
  assert.equal(await escolher(arquivo("demo.financeirobackup", textoOutro)), "ok");
  assert.match(sp(await A.textoDe(page, ".relatorio-backup")), /Backup válido.*receitas.*despesas.*metas/);
  await page.click('[data-acao="restaurar-arquivo"]');
  const m = page.locator(".modal-restaurar");
  assert.equal(await m.locator('input[name="baixar-antes"]').isChecked(), true, "baixar antes vem marcado");
  const g = await A.geracao(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), m.locator('[data-acao="continuar-restauracao"]').click()]);
  await A.esperarTela(page, "configuracoes/backup", g);
  const baixado = JSON.parse(readFileSync(await dl.path(), "utf8"));
  assert.ok(baixado.dados.despesas.some((d) => d.descricao === "Compra atual"), "o arquivo baixado antes tem os dados atuais");
  const demo = JSON.parse(textoOutro).dados; delete demo.historico;
  assert.equal(await dadosSemHistorico(), JSON.stringify(demo), "dados restaurados idênticos ao arquivo (ids inclusive)");
  const info = await page.evaluate(async () => ({ copias: (await (await import("./js/data/backup.js")).listarCopias()).map((c) => c.motivo), hist: (await (await import("./js/data/historico.js")).listar({ entidade: "backup" })).map((h) => h.acao) }));
  assert.deepEqual(info.copias, ["antes_restauracao"]);
  assert.ok(info.hist.includes("restaurar"));
  // a numeração continua depois dos ids restaurados
  const novoId = await page.evaluate(async () => { const D = await import("./js/data/despesas.js"), C = await import("./js/data/categorias.js"), N = await import("./js/nucleo/datas.js"); return D.criar({ descricao: "Depois", valor: 100, categoriaId: (await C.listar()).find((c) => c.nome === "Lazer").id, data: N.hojeISO(), tipo: "variavel", recorrente: false, observacao: "" }); });
  assert.ok(novoId > Math.max(...demo.despesas.map((d) => d.id)));
  await page.evaluate(async (id) => (await import("./js/data/despesas.js")).remover(id), novoId);
  // desfazer: volta ao estado anterior à restauração
  await A.irPara(page, "#/configuracoes/backup", "configuracoes/backup");
  await page.click('[data-acao="desfazer-restauracao"]');
  await page.locator('.modal-restaurar input[name="baixar-antes"]').uncheck();
  const g2 = await A.geracao(page);
  await page.click('.modal-restaurar [data-acao="continuar-restauracao"]');
  await A.esperarTela(page, "configuracoes/backup", g2);
  assert.equal(await dadosSemHistorico(), original, "desfazer devolveu exatamente os dados de antes");
});

T("atomicidade: uma falha no meio da gravação desfaz tudo — os dados continuam exatamente como estavam", async () => {
  const antes = await A.impressao(page);
  const r = await page.evaluate(async (texto) => {
    const B = await import("./js/data/backup.js");
    const original = IDBObjectStore.prototype.put; let n = 0;
    IDBObjectStore.prototype.put = function (...a) { if (this.name === "despesas" && ++n === 5) throw new DOMException("falha simulada de gravação", "UnknownError"); return original.apply(this, a); };
    try { await B.restaurar(texto); return "restaurou"; } catch (e) { return e.message; } finally { IDBObjectStore.prototype.put = original; }
  }, textoOutro);
  assert.match(r, /falha simulada/);
  const depois = await A.impressao(page);
  assert.deepEqual(depois, antes, "nenhum registro mudou (a transação inteira foi desfeita)");
  const copias = await page.evaluate(async () => (await (await import("./js/data/backup.js")).listarCopias()).map((c) => c.motivo));
  assert.deepEqual(copias, ["antes_restauracao"], "a cópia de segurança feita antes continua disponível");
});

T("restaurar a partir de uma cópia guardada no aparelho", async () => {
  const original = await dadosSemHistorico();
  await page.evaluate(async () => (await import("./js/data/backup.js")).criarCopia("manual"));
  await page.evaluate(async () => { const D = await import("./js/data/despesas.js"); for (const d of await D.listarTodos()) await D.remover(d.id); });
  assert.notEqual(await dadosSemHistorico(), original);
  await A.irPara(page, "#/configuracoes/backup", "configuracoes/backup");
  await page.click('.item-copia[data-motivo="manual"] [data-acao="restaurar-copia"]');
  await page.locator('.modal-restaurar input[name="baixar-antes"]').uncheck();
  const g = await A.geracao(page);
  await page.click('.modal-restaurar [data-acao="continuar-restauracao"]');
  await A.esperarTela(page, "configuracoes/backup", g);
  assert.equal(await dadosSemHistorico(), original);
});
