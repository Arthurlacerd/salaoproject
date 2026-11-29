// Segurança na tela (textos maliciosos e endereços adulterados nunca executam código) e Diagnóstico honesto
// (itens reais, falha de integridade detectada, relatório sem dados pessoais).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import * as A from "./_ambiente.js";

const T = (nome, fn) => test(nome, { skip: A.semNavegador }, fn);
let dir, srv, nav, ctx, page;
const XSS = [`<img src=x onerror="window.__xss=1">`, `"><script>window.__xss=2</script>`, `javascript:window.__xss=3`, `<svg onload="window.__xss=4">`];
before(async () => { if (A.semNavegador) return; dir = A.copiaDoApp(); srv = await A.servidor({ app: dir }); nav = await A.navegador(); ctx = await nav.newContext(); page = await ctx.newPage(); await A.abrirApp(page, srv.url); });
after(async () => { if (A.semNavegador) return; await nav.close(); await srv.fechar(); A.limpar(dir); });

T("textos maliciosos em descrição, categoria, meta e observação aparecem como texto e não executam nada", async () => {
  await page.evaluate(async (XSS) => {
    const C = await import("./js/data/categorias.js"), D = await import("./js/data/despesas.js"), M = await import("./js/data/metas.js"), N = await import("./js/nucleo/datas.js");
    const cat = await C.criar({ nome: XSS[0].slice(0, 40), tipo: "despesa", icone: "<b>" });
    for (const x of XSS) await D.criar({ descricao: x.slice(0, 80), valor: 1000, categoriaId: cat, data: N.hojeISO(), tipo: "variavel", recorrente: false, observacao: x });
    await M.criar({ nome: XSS[1].slice(0, 60), valorObjetivo: 1000, valorInicial: 0, dataInicio: N.hojeISO(), dataObjetivo: null, categoria: "outro", observacao: XSS[3] });
  }, XSS);
  for (const [h, t] of [["#/inicio", "inicio"], ["#/despesas", "despesas"], ["#/metas", "metas"], ["#/relatorios", "relatorios"], ["#/historico", "historico"], ["#/historico?aba=alteracoes", "historico"], ["#/configuracoes/categorias", "configuracoes/categorias"]]) await A.irPara(page, h, t);
  await A.irPara(page, "#/despesas", "despesas");
  await page.click(".item-lancamento"); // abre a edição (campos preenchidos com o texto malicioso)
  await page.waitForSelector('form[name="despesa"]');
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__xss), undefined, "nenhum código executado");
  assert.equal(await page.evaluate(() => document.querySelectorAll("#conteudo img, #conteudo script, dialog script, dialog img").length), 0, "nenhum elemento injetado");
  const texto = await A.textoDe(page, "#conteudo");
  assert.ok(texto.includes("<img src=x onerror="), "o texto aparece literalmente");
});

T("endereços com parâmetros adulterados usam o valor padrão e não executam nada", async () => {
  const ruins = ["#/inicio?mes=<img src=x onerror=window.__xss=9>", "#/despesas?mes=2026-13&categoria=1%20OR%201=1", "#/historico?de=2026-02-31&ate=<script>&tipo=x&situacao=<b>&vmin=-5", "#/orcamento?mes=99999-01", "#/configuracoes/categorias?tipo=<svg/onload=window.__xss=8>", "#/nao-existe?x=<img src=x onerror=window.__xss=7>"];
  for (const h of ruins) {
    await page.evaluate((x) => { location.hash = x; }, h);
    await page.waitForFunction(() => !document.getElementById("conteudo").hasAttribute("aria-busy"), null, { timeout: 10000 });
    await page.waitForTimeout(100);
  }
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  await A.irPara(page, "#/inicio?mes=2026-13", "inicio");
  const mesAtual = await page.evaluate(async () => { const N = await import("./js/nucleo/datas.js"); return N.rotuloMes(N.mesFinanceiro(N.hojeISO(), 1)); });
  assert.equal(await A.textoDe(page, ".seletor-mes-rotulo strong"), mesAtual, "mês inválido na URL → mês atual");
});

T("CSP ativa: um script embutido injetado na página é bloqueado pelo navegador", async () => {
  const bloqueado = await page.evaluate(() => new Promise((ok) => {
    document.addEventListener("securitypolicyviolation", (e) => ok(e.violatedDirective), { once: true });
    const s = document.createElement("script"); s.textContent = "window.__xss = 'csp'"; document.body.append(s);
    setTimeout(() => ok(null), 1500);
  }));
  assert.match(String(bloqueado), /script-src/);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
});

T("Diagnóstico: todos os itens, estados reais, nenhum dado pessoal no relatório", async () => {
  await A.semearDemo(page);
  await A.irPara(page, "#/configuracoes/diagnostico", "configuracoes/diagnostico");
  const itens = Object.fromEntries(await page.$$eval("[data-diag]", (els) => els.map((e) => [e.dataset.diag, e.dataset.estado])));
  for (const id of ["versao", "contexto", "indexeddb", "banco", "integridade", "sw", "cache", "atualizacao", "armazenamento", "backup"]) assert.ok(id in itens, `falta o item ${id}`);
  for (const id of ["versao", "contexto", "indexeddb", "banco", "integridade", "sw", "cache", "atualizacao"]) assert.equal(itens[id], "ok", `${id}: ${itens[id]}`);
  assert.equal(itens.backup, "aviso", "nenhum backup exportado ainda: é um aviso, não um OK");
  const rel = await page.evaluate(async () => { const D = await import("./js/data/diagnostico.js"); return D.relatorio(await D.executar()); });
  for (const proibido of ["Supermercado", "Aluguel", "Posto", "Salário", "Reserva de emergência", "1.500,00", "150000", "<img"]) assert.ok(!rel.includes(proibido), `relatório contém "${proibido}"`);
  assert.ok(rel.includes(`FINANCEIRO.GESTÃO ${A.VERSAO}`) && rel.includes("[OK] Cache offline") && rel.includes("[OK] Integridade dos dados"));
  A.gravarSaida("relatorio-diagnostico.txt", rel);
});

T("Diagnóstico detecta registro inválido gravado por fora do app (não mostra falso OK)", async () => {
  await page.evaluate(async () => {
    const Db = await import("./js/data/database.js");
    await Db.transacao(["despesas"], "readwrite", async (t) => { const d = (await t.despesas.todos())[0]; await t.despesas.salvar({ ...d, valor: 10.5 }); });
  });
  await A.irPara(page, "#/configuracoes/diagnostico", "configuracoes/diagnostico");
  assert.equal(await page.locator('[data-diag="integridade"]').getAttribute("data-estado"), "erro");
  assert.match(await A.textoDe(page, '[data-diag="integridade"]'), /valor: valor inválido/);
  const b = await page.evaluate(async () => (await (await import("./js/data/backup.js")).analisarTexto((await (await import("./js/data/backup.js")).gerarBackup()).texto)).ok);
  assert.equal(b, false, "um backup com o registro inválido não passaria na validação de restauração");
});
