// Critérios de aceitação da V1 (seção 32 do pedido), pela INTERFACE, num Chromium real:
//  1 abrir · 2 criar categoria · 3 receita · 4 despesa · 5 orçamento · 6 saldo · 7 orçamento utilizado · 8 excesso
//  9 meta · 10 histórico · 11 fechar e reabrir · 12 offline · 13 exportar backup · 14 importar backup
//  15 atualizar o código sem perder dados.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "./_ambiente.js";
import { validarTextoBackup, canonico } from "../../js/nucleo/backup_formato.js";
import { MIGRACOES } from "../../js/data/migracoes.js";
import { createHash } from "node:crypto";

const T = (nome, fn) => test(nome, { skip: A.semNavegador }, fn);
let dirApp, dirV2, srv, perfil, ctx, page, arquivoBackup, backupExportado, impressaoAntes;
const sp = (s) => s.replace(/[  ]/g, " ").replace(/\s+/g, " ").trim();

before(async () => {
  if (A.semNavegador) return;
  dirApp = A.copiaDoApp();
  srv = await A.servidor({ app: dirApp });
  perfil = A.pastaPerfil();
  ctx = await A.navegadorPersistente(perfil, { acceptDownloads: true });
  page = ctx.pages()[0] || (await ctx.newPage());
});
after(async () => {
  if (A.semNavegador) return;
  await ctx.close().catch(() => {});
  await srv.fechar();
  A.limpar(dirApp, dirV2, perfil);
});

async function preencher(form, campos) {
  for (const [nome, valor] of Object.entries(campos)) {
    const el = form.locator(`[name="${nome}"]`).first();
    const tag = await el.evaluate((e) => e.tagName + ":" + (e.type || ""));
    if (tag.startsWith("SELECT")) await el.selectOption(String(valor));
    else if (tag.endsWith(":radio")) await form.locator(`[name="${nome}"][value="${valor}"]`).check({ force: true });
    else if (tag.endsWith(":checkbox")) { if (valor) await el.check(); else await el.uncheck(); }
    else await el.fill(String(valor));
  }
}
const idCategoria = (nome) => page.evaluate(async (n) => (await (await import("./js/data/categorias.js")).listar()).find((c) => c.nome === n).id, nome);

T("1. abre o aplicativo (service worker deste app controla a página)", async () => {
  await A.abrirApp(page, srv.url);
  assert.equal(await page.title(), "FINANCEIRO.GESTÃO");
  assert.ok(await page.locator(".hero").isVisible());
  assert.deepEqual(await A.bancos(page), ["financeiro_gestao@1"]);
});

T("2. cria uma categoria pela tela", async () => {
  await A.irPara(page, "#/configuracoes/categorias", "configuracoes/categorias");
  await page.click('[data-acao="nova-categoria"]');
  const f = page.locator('form[name="categoria"]');
  await preencher(f, { nome: "Farmácia", icone: "💊" });
  const g = await A.geracao(page);
  await f.locator('[data-acao="salvar"]').click();
  await A.esperarTela(page, "configuracoes/categorias", g);
  assert.ok((await A.textoDe(page, "#conteudo")).includes("Farmácia"));
});

T("3. registra uma receita de R$ 2.000,00", async () => {
  await A.irPara(page, "#/receitas", "receitas");
  await page.click('.tela-cabecalho [data-acao="nova-receita"]');
  const f = page.locator('form[name="receita"]');
  await preencher(f, { descricao: "Salário", valor: "2.000,00", categoriaId: await idCategoria("Salário"), tipo: "recebida" });
  const g = await A.geracao(page);
  await f.locator('[data-acao="salvar"]').click();
  await A.esperarTela(page, "receitas", g);
  assert.match(sp(await A.textoDe(page, ".lancamentos")), /Salário.*\+R\$ 2\.000,00/);
});

T("5. define o orçamento de Gasolina: R$ 290,00", async () => {
  await A.irPara(page, "#/orcamento", "orcamento");
  const id = await idCategoria("Gasolina");
  await page.click(`.linha-orcamento[data-categoria-id="${id}"]`);
  const f = page.locator('form[name="orcamento"]');
  await preencher(f, { limite: "290" });
  const g = await A.geracao(page);
  await f.locator('[data-acao="salvar"]').click();
  await A.esperarTela(page, "orcamento", g);
  assert.match(sp(await A.textoDe(page, `.linha-orcamento[data-categoria-id="${id}"]`)), /Gasolina.*R\$ 0,00 \/ R\$ 290,00/);
});

T("4 e 8. registra uma despesa de R$ 300,00 e o app identifica o excesso automaticamente (sem bloquear)", async () => {
  await A.irPara(page, "#/despesas", "despesas");
  await page.click('.tela-cabecalho [data-acao="nova-despesa"]');
  const f = page.locator('form[name="despesa"]');
  await preencher(f, { descricao: "Posto", valor: "300,00", categoriaId: await idCategoria("Gasolina") });
  await page.waitForSelector('[data-previa][data-nivel="excedido"]'); // a prévia já avisa antes de gravar
  assert.match(sp(await A.textoDe(page, "[data-previa]")), /Excedente\s*\+R\$ 10,00/);
  await f.locator('[data-acao="salvar"]').click();
  const r = page.locator('dl[data-resultado="excedido"]');
  await r.waitFor();
  assert.equal(sp(await r.locator('[data-campo="limite"]').textContent()), "R$ 290,00");
  assert.equal(sp(await r.locator('[data-campo="gasto"]').textContent()), "R$ 300,00");
  assert.equal(sp(await r.locator('[data-campo="excedente"]').textContent()), "R$ 10,00");
  assert.ok((await A.textoDe(page, ".modal-resultado")).includes("STATUS: 🔴 ORÇAMENTO ULTRAPASSADO"));
  const g = await A.geracao(page);
  await page.click('.modal-resultado [data-acao="ok"]');
  await A.esperarTela(page, "despesas", g);
  const banco = await page.evaluate(async () => ({ despesas: (await (await import("./js/data/despesas.js")).listarTodos()).map((d) => d.valor), limites: (await (await import("./js/data/orcamentos.js")).listarTodos()).map((o) => o.limite) }));
  assert.deepEqual(banco, { despesas: [30000], limites: [29000] }, "despesa gravada como informada; orçamento NÃO foi alterado");
});

T("6 e 7. Início mostra saldo (R$ 1.700,00) e orçamento utilizado (103,4%) com a categoria ultrapassada", async () => {
  await A.irPara(page, "#/inicio", "inicio");
  const v = async (campo) => sp(await A.textoDe(page, `[data-campo="${campo}"]`));
  assert.equal(await v("saldo-atual"), "R$ 1.700,00");
  assert.equal(await v("receitas-mes"), "R$ 2.000,00");
  assert.equal(await v("despesas-mes"), "R$ 300,00");
  assert.equal(await v("saldo-mes"), "R$ 1.700,00");
  assert.equal(await v("planejado"), "R$ 290,00");
  assert.equal(await v("realizado"), "R$ 300,00");
  assert.equal(await v("diferenca"), "−R$ 10,00");
  assert.equal(await v("utilizado"), "103,4%");
  assert.equal(await v("disponivel"), "R$ 1.700,00"); // nada reservado, orçamento todo gasto
  const linha = page.locator('.linha-categoria[data-nivel="excedido"]');
  assert.match(sp(await linha.textContent()), /Gasolina.*R\$ 300,00 \/ R\$ 290,00.*Orçamento ultrapassado.*\+R\$ 10,00 acima do limite/);
});

T("9. cria uma meta (objetivo R$ 6.000, guardado R$ 1.800 → 30%, faltam R$ 4.200)", async () => {
  await A.irPara(page, "#/metas", "metas");
  await page.click('.tela-cabecalho [data-acao="nova-meta"]');
  const f = page.locator('form[name="meta"]');
  await preencher(f, { nome: "Reserva de emergência", categoria: "reserva", valorObjetivo: "6.000", valorInicial: "1.800" });
  const g = await A.geracao(page);
  await f.locator('[data-acao="salvar"]').click();
  await A.esperarTela(page, "metas", g);
  const m = page.locator(".meta").first();
  assert.equal(sp(await m.locator('[data-campo="valor-atual"]').textContent()), "R$ 1.800,00");
  assert.equal(sp(await m.locator('[data-campo="percentual"]').textContent()), "30%");
  assert.equal(sp(await m.locator('[data-campo="restante"]').textContent()), "R$ 4.200,00");
  await A.irPara(page, "#/inicio", "inicio");
  assert.equal(sp(await A.textoDe(page, '[data-campo="reservado"]')), "−R$ 1.800,00", "reservado separado do saldo livre");
  assert.equal(sp(await A.textoDe(page, '[data-campo="saldo-atual"]')), "R$ 1.700,00", "guardar numa meta não é despesa");
  assert.equal(sp(await A.textoDe(page, '[data-campo="disponivel"]')), "-R$ 100,00", "disponível = 1.700 − 1.800 − 0 (o app mostra o negativo)");
});

T("10. consulta o histórico: lançamentos e alterações", async () => {
  await A.irPara(page, "#/historico", "historico");
  const lanc = sp(await A.textoDe(page, ".lista-historico"));
  assert.ok(lanc.includes("Salário") && lanc.includes("Posto"), lanc);
  await A.irPara(page, "#/historico?aba=alteracoes", "historico");
  const alt = sp(await A.textoDe(page, ".lista-alteracoes"));
  for (const t of ["Categoria criada: Farmácia", "Receita criada: Salário", "Orçamento de Gasolina", "Despesa criada: Posto", "Meta criada: Reserva de emergência", "Migração 1"]) assert.ok(alt.includes(t), `histórico sem "${t}"`);
  impressaoAntes = await A.impressao(page);
});

T("11. fecha e reabre o navegador sem perder os dados", async () => {
  await ctx.close();
  ctx = await A.navegadorPersistente(perfil, { acceptDownloads: true });
  page = ctx.pages()[0] || (await ctx.newPage());
  await A.abrirApp(page, srv.url);
  assert.equal(sp(await A.textoDe(page, '[data-campo="saldo-atual"]')), "R$ 1.700,00");
  assert.deepEqual(await A.impressao(page), impressaoAntes);
});

T("12. funciona offline: abre, navega e grava sem internet", async () => {
  await ctx.setOffline(true);
  try {
    await page.reload();
    await A.esperarTela(page, "inicio");
    for (const [h, t] of [["#/despesas", "despesas"], ["#/orcamento", "orcamento"], ["#/metas", "metas"], ["#/relatorios", "relatorios"], ["#/configuracoes/diagnostico", "configuracoes/diagnostico"]]) await A.irPara(page, h, t);
    assert.ok(await page.locator("#chip-offline").isVisible(), "indicador offline visível (no celular)");
    await page.evaluate(async () => { const D = await import("./js/data/despesas.js"), C = await import("./js/data/categorias.js"), N = await import("./js/nucleo/datas.js"); await D.criar({ descricao: "Café offline", valor: 750, categoriaId: (await C.listar()).find((c) => c.nome === "Alimentação").id, data: N.hojeISO(), tipo: "variavel", recorrente: false, observacao: "" }); });
    assert.equal(await page.evaluate(async () => (await (await import("./js/data/despesas.js")).listarTodos()).length), 2);
  } finally { await ctx.setOffline(false); }
  await page.evaluate(async () => { const D = await import("./js/data/despesas.js"); const x = (await D.listarTodos()).find((d) => d.descricao === "Café offline"); await D.remover(x.id); });
});

T("13. exporta o backup (.financeirobackup) com checksum que confere", async () => {
  await A.irPara(page, "#/configuracoes/backup", "configuracoes/backup");
  const g = await A.geracao(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-acao="exportar-backup"]')]);
  assert.match(dl.suggestedFilename(), /^financeiro-gestao-backup-\d{4}-\d{2}-\d{2}-\d{4}\.financeirobackup$/);
  arquivoBackup = await dl.path();
  const texto = readFileSync(arquivoBackup, "utf8");
  const obj = (backupExportado = JSON.parse(texto));
  assert.equal(obj.formato, "financeiro.gestao/backup"); assert.equal(obj.versaoApp, A.VERSAO); assert.equal(obj.schema, 1); assert.equal(obj.unidadeValores, "centavos");
  assert.equal(createHash("sha256").update(canonico(obj.dados)).digest("hex"), obj.integridade.checksum, "checksum recalculado no Node confere");
  const v = await validarTextoBackup(texto, { schemaAtual: 1, migracoes: MIGRACOES });
  assert.equal(v.ok, true, v.erros.join(" | "));
  assert.equal(obj.dados.despesas[0].valor, 30000);
  assert.ok(!texto.includes("schemaVersao") && !texto.includes("historicoMigracoes"), "chaves internas do aparelho não vão no backup");
  await A.esperarTela(page, "configuracoes/backup", g);
  assert.ok((await A.textoDe(page, "#conteudo")).includes("Último backup exportado"));
});

T("14. importa o backup num aparelho novo (perfil vazio) pela tela, com a confirmação exigida", async () => {
  const outro = await (await A.navegador()).newContext({ acceptDownloads: true });
  const p2 = await outro.newPage();
  try {
    await A.abrirApp(p2, srv.url);
    await A.irPara(p2, "#/configuracoes/backup", "configuracoes/backup");
    await p2.setInputFiles("#arquivo-backup", arquivoBackup);
    await p2.waitForSelector('[data-validacao="ok"]');
    await p2.click('[data-acao="restaurar-arquivo"]');
    const m = p2.locator(".modal-restaurar");
    await m.waitFor();
    const txt = sp(await m.textContent());
    assert.ok(txt.includes("A restauração substituirá os dados atuais.") && txt.includes("Criar backup dos dados atuais antes de continuar?"), txt);
    assert.ok(await m.locator('[data-acao="cancelar"]').isVisible() && await m.locator('[data-acao="continuar-restauracao"]').isVisible());
    await m.locator('input[name="baixar-antes"]').uncheck(); // aparelho novo: nada a guardar além da cópia interna
    const g = await A.geracao(p2);
    await m.locator('[data-acao="continuar-restauracao"]').click();
    await A.esperarTela(p2, "configuracoes/backup", g);
    const imp = await A.impressao(p2);
    // o histórico ganha a linha da restauração; todo o resto é idêntico ao arquivo
    assert.deepEqual({ ...imp.contagem, historico: imp.contagem.historico - 1 }, backupExportado.contagem);
    const dados = await p2.evaluate(async () => { const C = await import("./js/data/consultas.js"); const r = await C.retrato(); return { rec: r.receitas.map((x) => [x.descricao, x.valor]), des: r.despesas.map((x) => [x.descricao, x.valor]), metas: r.metas.map((x) => [x.nome, x.valorAtual]) }; });
    assert.deepEqual(dados, { rec: [["Salário", 200000]], des: [["Posto", 30000]], metas: [["Reserva de emergência", 180000]] });
    const copias = await p2.evaluate(async () => (await (await import("./js/data/backup.js")).listarCopias()).map((c) => c.motivo));
    assert.deepEqual(copias, ["antes_restauracao"], "os dados anteriores foram guardados antes de restaurar");
  } finally { await outro.browser().close(); }
});

T("15. atualiza o código (1.0.0 → 1.0.1) sem perder dados, com cópia antes e sem apagar a versão anterior", async () => {
  impressaoAntes = await A.impressao(page); // retrato dos dados logo antes de publicar a versão nova
  dirV2 = A.novaVersao(A.copiaDoApp(), "1.0.1", "Versão de teste da atualização");
  srv.publicar(dirV2);
  await page.goto(srv.url + "#/inicio");
  await A.esperarTela(page, "inicio");
  await page.evaluate(async () => (await import("./js/data/atualizacao.js")).verificarAtualizacao());
  const bt = page.locator('#faixa-atualizacao [data-acao="atualizar-app"]');
  await bt.waitFor({ timeout: 30000 });
  assert.match(sp(await A.textoDe(page, "#faixa-atualizacao")), /Nova versão 1\.0\.1 disponível/);
  assert.equal(await page.evaluate(() => globalThis.FINANCEIRO_VERSAO.versao), "1.0.0", "nunca atualiza sozinho");
  await Promise.all([page.waitForEvent("load", { timeout: 30000 }), bt.click()]);
  await page.waitForFunction(() => globalThis.FINANCEIRO_VERSAO && globalThis.FINANCEIRO_VERSAO.versao === "1.0.1" && document.documentElement.dataset.pronto === "1", null, { timeout: 30000 });
  await A.esperarTela(page, "inicio");
  assert.deepEqual(await A.impressao(page), impressaoAntes, "todos os dados preservados");
  const copias = await page.evaluate(async () => (await (await import("./js/data/backup.js")).listarCopias()).map((c) => [c.motivo, c.versaoApp]));
  assert.deepEqual(copias, [["antes_atualizacao", "1.0.0"]]);
  const cs = await A.caches(page);
  assert.ok(cs.includes("financeiro-gestao-v1.0.0") && cs.includes("financeiro-gestao-v1.0.1"), `versão anterior mantida: ${cs}`);
  assert.equal(sp(await A.textoDe(page, '[data-campo="saldo-atual"]')), "R$ 1.700,00");
});
