// 11.5.1 em Chromium: configurações tratadas como dado NÃO confiável.
// F1 — um .salaobackup com HTML/JavaScript nas configurações é processado, mas o valor é recusado e nada executa.
// F2 — configuração inválida (no backup ou direto no banco) não derruba login, shell, Configurações nem a navegação.
// Só marcadores controlados de teste (nenhum payload destrutivo).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, semear, limpar } from "./_ambiente.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador, timeout: 180000 }, fn);

const M = (n) => `document.documentElement.dataset.xss='${n}'`;
const MALICIOSAS = { // valor de cada configuração no backup adulterado
  cor_principal: `#a85e70"><img src=x onerror="${M("cor")}">`, cor_fundo: `red;}</style><img src=x onerror="${M("fundo")}">`,
  tema: `escuro"><img src=x onerror="${M("tema")}">`, agenda_inicio: `08:00"><img src=x onerror="${M("ini")}">`,
  agenda_fim: "javascript:" + M("fim"), bloqueio_minutos: `30"><svg onload="${M("bloq")}">`, backup_automatico: "<script>" + M("bkp") + "</script>",
  nome_sistema: "<img src=x onerror=top.xss=1>", // 27 caracteres: nome VÁLIDO (texto) — precisa aparecer escapado em todo lugar
};
const TELAS = ["hoje", "agenda", "clientes", "config", "dados", "diagnostico", "manutencao", "sobre"];

async function aparelho(largura = 1280) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage(), erros = [];
  page.on("pageerror", (e) => erros.push(e.message));
  await abrir(page, srv.url); await configurarAdmin(page); await semear(page);
  return { ctx, page, erros };
}
/** Backup real deste aparelho, sem usuários, com as configurações trocadas e checksum refeito (passa na validação estrutural). */
const backupAdulterado = (page, trocas, comUsuarios = false) => page.evaluate(async ([trocas, comUsuarios]) => {
  const B = await import("./js/data/backup.js"), F = await import("./js/data/formatos_backup.js");
  const doc = JSON.parse(await B.exportarTexto()); if (!comUsuarios) delete doc.tabelas.usuarios;
  doc.tabelas.configuracoes_sistema = doc.tabelas.configuracoes_sistema.filter((c) => !(c.chave in trocas)).concat(Object.entries(trocas).map(([chave, valor]) => ({ chave, valor })));
  doc.sha256 = await F.sha256(F.canonico(doc.tabelas)); return JSON.stringify(doc);
}, [trocas, comUsuarios]);
const semExecucao = async (page, onde) => {
  assert.equal(await page.evaluate(() => document.documentElement.dataset.xss || window.xss || null), null, `${onde}: executou código`);
  assert.equal(await page.$$eval('img[src="x"], svg[onload]', (l) => l.length), 0, `${onde}: elemento injetado`);
};
async function percorrer(page, erros) {
  for (const r of TELAS) {
    await page.evaluate((h) => { location.hash = h; }, "#/" + r);
    await page.waitForFunction((h) => location.hash === h && document.querySelector("#vista > *:not(.skeleton)"), "#/" + r, { timeout: 30000 }); await page.waitForTimeout(150);
    await semExecucao(page, r); assert.ok(await page.$("#vista h1"), `${r}: tela desenhada`);
  }
  assert.deepEqual(erros, [], "nenhum erro de página");
}

T("F1: backup com HTML/JavaScript nas configurações — processado, valores recusados com aviso, nada executa, app segue normal", async () => {
  const { ctx, page, erros } = await aparelho();
  const antes = await page.evaluate(async () => (await import("./js/data/database.js")).config());
  const txt = await backupAdulterado(page, MALICIOSAS);
  // pela TELA: a prévia avisa quais configurações serão ignoradas (só os nomes, nunca os valores)
  await page.goto(srv.url + "#/dados"); await page.waitForSelector("#arq");
  await page.setInputFiles("#arq", { name: "adulterado.salaobackup", mimeType: "application/octet-stream", buffer: Buffer.from(txt) });
  await page.click("#analisar"); await page.waitForSelector('[data-restauracao="previa"]');
  const previa = await page.textContent('[data-restauracao="previa"]');
  assert.match(previa, /Configurações com valor inválido serão ignoradas/);
  for (const k of ["agenda_fim", "agenda_inicio", "backup_automatico", "bloqueio_minutos", "cor_fundo", "cor_principal", "tema"]) assert.ok(previa.includes(k), `prévia cita ${k}`);
  assert.ok(!previa.includes("onerror") && !previa.includes("javascript:"), "a prévia não mostra os valores");
  await semExecucao(page, "prévia");
  await page.fill('#f-imp input[name="c"]', "SUBSTITUIR");
  await Promise.all([page.waitForEvent("load", { timeout: 30000 }), page.click('#f-imp button[type="submit"]')]);
  await page.waitForSelector("#vista", { timeout: 30000 }); // backup sem usuários: a sessão do aparelho continua (como antes)
  const depois = await page.evaluate(async () => ({ c: (await import("./js/data/database.js")).config ? await (await import("./js/data/database.js")).config() : null,
    gravadas: Object.fromEntries((await (await import("./js/data/database.js")).ler("config")).map((l) => [l.chave, l.valor])) }));
  for (const k of ["cor_principal", "cor_fundo", "tema", "agenda_inicio", "agenda_fim", "bloqueio_minutos", "backup_automatico"]) {
    assert.equal(depois.c[k], antes[k], `${k}: ficou o valor seguro do aparelho`); assert.ok(!String(depois.gravadas[k] ?? "").includes("<"), `${k}: o valor do backup não foi gravado`);
  }
  assert.equal(depois.c.nome_sistema, MALICIOSAS.nome_sistema, "nome com sinais é texto válido: restaurado, e precisa aparecer escapado");
  assert.equal(await page.title(), MALICIOSAS.nome_sistema); assert.ok((await page.textContent(".footer")).includes(MALICIOSAS.nome_sistema), "nome mostrado como texto");
  await percorrer(page, erros);
  await ctx.close();
});

T("F2: backup (com usuários) com nome do salão vazio → restauração → login → shell → Configurações → navegação, sem quebrar", async () => {
  const { ctx, page, erros } = await aparelho();
  const txt = await backupAdulterado(page, { nome_sistema: "", cor_principal: "#123456" }, true);
  const r = await page.evaluate(async (txt) => { const R = await import("./js/data/restauracao.js"), V = await import("./js/data/validacao_backup.js");
    const rel = await V.analisarTexto(txt); if (!rel.ok) return { ok: false, erros: rel.erros };
    const out = await R.restaurar(rel, { prova: { usuario: "admin", senha: "senha-de-teste-123" } }); return { ok: true, avisos: rel.avisos, sub: out.usuariosSubstituidos }; }, txt);
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.sub, true, "sessão encerrada pela restauração com usuários"); assert.ok(r.avisos.some((a) => /ignoradas.*nome_sistema/.test(a)), "aviso cita nome_sistema");
  await page.reload(); await page.waitForSelector('form#f input[name="senha"]', { timeout: 30000 }); // login
  await page.fill('input[name="usuario"]', "admin"); await page.fill('input[name="senha"]', "senha-de-teste-123"); await page.click('form#f button[type="submit"]'); await page.waitForSelector("#vista");
  assert.equal(await page.evaluate(async () => (await import("./js/data/database.js")).config().then((c) => [c.nome_sistema, c.cor_principal])).then((x) => x.join("|")), "Salão Teste|#123456", "nome vazio ignorado; cor válida restaurada");
  await percorrer(page, erros);
  await ctx.close();
});

T("F2: valores corrompidos direto no banco (vazio, null, número, objeto, lista, JSON quebrado) — app funciona, Diagnóstico avisa, salvar corrige", async () => {
  const { ctx, page, erros } = await aparelho();
  for (const [nome, valor] of [["vazio", ""], ["null", null], ["número", 42], ["objeto", { a: 1 }], ["lista", ["x"]]]) {
    await page.evaluate(async (v) => { const D = await import("./js/data/database.js");
      await D.transacao(["config"], "readwrite", async (t) => { await t.config.salvar({ chave: "nome_sistema", valor: v }); await t.config.salvar({ chave: "cor_principal", valor: "javascript:x" });
        await t.config.salvar({ chave: "tema", valor: 7 }); await t.config.salvar({ chave: "agenda_inicio", valor: "99:99" }); await t.config.salvar({ chave: "bloqueio_minutos", valor: "9999" });
        await t.config.salvar({ chave: "historico_versoes", valor: "{quebrado" }); }); }, valor);
    await page.reload(); await page.waitForSelector("#vista", { timeout: 30000 });
    assert.equal(await page.title(), "Salão.gestão", `${nome}: título com o nome padrão`);
    assert.equal(await page.textContent(".brand-name"), "Salão.gestão"); assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()), "#a85e70");
  }
  await percorrer(page, erros);
  await page.evaluate(() => { location.hash = "#/diagnostico"; }); await page.waitForSelector("#vista h1"); await page.waitForFunction(() => /configurações com valor inválido/.test(document.querySelector("#vista").textContent), null, { timeout: 30000 });
  const diag = await page.textContent("#vista"); for (const k of ["agenda_inicio", "bloqueio_minutos", "cor_principal", "nome_sistema", "tema"]) assert.ok(diag.includes(k), `Diagnóstico cita ${k}`);
  // historico_versoes quebrado: lido como ausente e reescrito válido pelo próprio app na abertura (registrarVersaoInstalada)
  // Configurações abre com os padrões e salvar grava valores válidos
  await page.evaluate(() => { location.hash = "#/config"; }); await page.waitForSelector("#f-cfg");
  assert.equal(await page.inputValue('#f-cfg [name="nome_sistema"]'), "Salão.gestão"); assert.equal(await page.inputValue('#f-cfg [name="cor_principal"]'), "#a85e70");
  await page.fill('#f-cfg [name="nome_sistema"]', "Studio Recuperado");
  await Promise.all([page.waitForEvent("load", { timeout: 30000 }), page.click('#f-cfg button[type="submit"]')]); await page.waitForSelector("#vista");
  const c = await page.evaluate(async () => (await import("./js/data/database.js")).configVerificada());
  assert.equal(c.config.nome_sistema, "Studio Recuperado"); assert.deepEqual(c.invalidas, [], "tudo válido de novo");
  await ctx.close();
});

T("gravação validada na camada de dados (não só na tela): chave desconhecida ou valor perigoso → nada gravado", async () => {
  const { ctx, page } = await aparelho();
  const r = await page.evaluate(async () => { const D = await import("./js/data/database.js"), out = {};
    for (const [k, v] of [["cor_principal", '#000"><img src=x>'], ["nome_sistema", "   "], ["tema", "roxo"], ["inventada", "x"], ["bloqueio_minutos", "-1"]]) {
      try { await D.definirConfig(k, v); out[k] = "gravou"; } catch (e) { out[k] = e.message; } }
    out.gravado = (await D.ler("config")).filter((l) => ["inventada"].includes(l.chave) || String(l.valor).includes("<") || l.valor === "roxo" || l.valor === "   ").length;
    await D.definirConfig("cor_principal", "#112233"); out.valida = (await D.config()).cor_principal; return out; });
  for (const k of ["cor_principal", "nome_sistema", "tema", "inventada", "bloqueio_minutos"]) assert.match(r[k], /nada foi salvo/, k);
  assert.equal(r.gravado, 0); assert.equal(r.valida, "#112233");
  await ctx.close();
});

T("primeiro acesso com nome do salão só de espaços: não grava nome vazio, app abre com o nome padrão", async () => {
  const ctx = await nav.newContext(), page = await ctx.newPage(), erros = []; page.on("pageerror", (e) => erros.push(e.message));
  await abrir(page, srv.url); await configurarAdmin(page, { salao: "    " });
  assert.equal(await page.evaluate(async () => (await (await import("./js/data/database.js")).ler("config")).some((l) => l.chave === "nome_sistema")), false);
  assert.equal(await page.title(), "Salão.gestão"); assert.deepEqual(erros, []);
  await ctx.close();
});

T("2ª rodada: configuração inválida gravada direto no banco NÃO sai em backup manual, exportação, cópia (snapshot) nem backup automático; válidas e desconhecidas saem; checksum confere", async () => {
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage(), baixados = [];
  await abrir(page, srv.url); await configurarAdmin(page); await semear(page);
  page.on("download", async (d) => { const p = await d.path(); if (p) baixados.push(readFileSync(p, "utf8")); });
  const r = await page.evaluate(async (MAL) => {
    const D = await import("./js/data/database.js"), B = await import("./js/data/backup.js"), F = await import("./js/data/formatos_backup.js");
    await D.definirConfig("tema", "escuro"); await D.definirConfig("cor_fundo", "#eeeeee"); // válidas (precisam continuar no backup)
    await D.transacao(["config"], "readwrite", async (t) => { await t.config.salvar({ chave: "cor_principal", valor: MAL }); await t.config.salvar({ chave: "nome_sistema", valor: "" });
      await t.config.salvar({ chave: "agenda_inicio", valor: "99:99" }); await t.config.salvar({ chave: "chave_futura", valor: "preservada" }); });
    await D.definirConfig("backup_automatico", "1");
    const confere = async (texto) => { const doc = JSON.parse(texto), cfg = Object.fromEntries(doc.tabelas.configuracoes_sistema.map((c) => [c.chave, c.valor]));
      return { cfg, sha: (await F.sha256(F.canonico(doc.tabelas))) === doc.sha256, valido: (await B.validar(texto)).ok, cont: doc.contagens.configuracoes_sistema === doc.tabelas.configuracoes_sistema.length }; };
    const exportacao = await confere(await B.exportarTexto());
    const copia = await B.snapshot("manual"); const snapshot = await confere(await B.snapshotTexto(copia.id));
    // backup automático do dia (apaga a marca do dia para forçar)
    for (const b of await D.ler("backups")) if (b.motivo === "automatico") await D.transacao(["backups"], "readwrite", (t) => t.backups.apagar(b.id));
    const auto = await B.backupAutomatico(); const automatico = auto ? await confere(await B.snapshotTexto(auto.id)) : null;
    await B.baixar(); return { exportacao, snapshot, automatico };
  }, MALICIOSAS.cor_principal);
  await page.waitForTimeout(800); const manual = baixados.length ? JSON.parse(baixados[0]) : null;
  for (const [onde, x] of Object.entries(r)) {
    assert.ok(x, `${onde}: gerado`); assert.equal(x.sha, true, `${onde}: checksum`); assert.equal(x.valido, true, `${onde}: valida`); assert.equal(x.cont, true, `${onde}: contagem`);
    for (const k of ["cor_principal", "nome_sistema", "agenda_inicio"]) assert.equal(k in x.cfg, false, `${onde}: ${k} inválida não exportada`);
    assert.equal(x.cfg.tema, "escuro", `${onde}: válida exportada`); assert.equal(x.cfg.cor_fundo, "#eeeeee"); assert.equal(x.cfg.chave_futura, "preservada", `${onde}: desconhecida preservada`);
  }
  assert.ok(manual, "backup manual baixado"); assert.ok(!JSON.stringify(manual).includes("onerror"), "backup manual sem o valor malicioso"); assert.equal(manual.tabelas.configuracoes_sistema.find((c) => c.chave === "tema")?.valor, "escuro");
  await ctx.close();
});

T("backup não exporta mais a configuração técnica ultima_verificacao_atualizacao; as do salão continuam", async () => {
  const { ctx, page } = await aparelho();
  const chaves = await page.evaluate(async () => { const D = await import("./js/data/database.js"), B = await import("./js/data/backup.js");
    await D.definirConfig("ultima_verificacao_atualizacao", "2026-11-30 10:00:00"); await D.definirConfig("tema", "escuro");
    return JSON.parse(await B.exportarTexto()).tabelas.configuracoes_sistema.map((c) => c.chave); });
  assert.ok(!chaves.includes("ultima_verificacao_atualizacao")); assert.ok(chaves.includes("tema") && chaves.includes("nome_sistema"));
  await ctx.close();
});

for (const largura of [390, 768, 1280]) {
  T(`Configurações em ${largura}px: nome, cor e tema válidos continuam aplicados; formulário salva; sem rolagem lateral`, async () => {
    const { ctx, page, erros } = await aparelho(largura);
    await page.evaluate(() => { location.hash = "#/config"; }); await page.waitForSelector("#f-cfg");
    await page.fill('#f-cfg [name="nome_sistema"]', "Studio Largura"); await page.evaluate(() => { const i = document.querySelector('#f-cfg [name="cor_principal"]'); i.value = "#336699"; });
    await page.check('#f-cfg input[name="tema"][value="escuro"]');
    await Promise.all([page.waitForEvent("load", { timeout: 30000 }), page.click('#f-cfg button[type="submit"]')]); await page.waitForSelector("#vista");
    assert.equal(await page.title(), "Studio Largura");
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()), "#336699");
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "dark");
    await page.evaluate(() => { location.hash = "#/config"; }); await page.waitForSelector("#f-cfg");
    assert.equal(await page.inputValue('#f-cfg [name="nome_sistema"]'), "Studio Largura");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "sem rolagem lateral");
    assert.deepEqual(erros, []);
    await ctx.close();
  });
}
