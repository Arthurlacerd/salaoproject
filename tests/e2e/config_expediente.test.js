// 11.5.1 (3ª rodada) em Chromium — regra cruzada do expediente (agenda_inicio < agenda_fim) na exportação e na
// restauração, sempre sobre o conjunto EFETIVO (padrões das ausentes; na mesclagem, as configurações do aparelho).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, semear, limpar } from "./_ambiente.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador, timeout: 240000 }, fn);

async function aparelho() {
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage(), erros = [];
  page.on("pageerror", (e) => erros.push(e.message));
  await abrir(page, srv.url); await configurarAdmin(page); await semear(page);
  return { ctx, page, erros };
}
/** grava direto na store (sem definirConfig), como uma versão antiga ou dado corrompido faria */
const gravarCru = (page, pares) => page.evaluate(async (pares) => { const D = await import("./js/data/database.js");
  await D.transacao(["config"], "readwrite", async (t) => { for (const [chave, valor] of pares) { if (valor === null) await t.config.apagar(chave); else await t.config.salvar({ chave, valor }); } }); }, pares);
const linhas = (page) => page.evaluate(async () => Object.fromEntries((await (await import("./js/data/database.js")).ler("config")).map((l) => [l.chave, l.valor])));
const efetivo = (page) => page.evaluate(async () => { const c = await (await import("./js/data/database.js")).config(); return [c.agenda_inicio, c.agenda_fim]; });
/** Backup real deste aparelho, sem usuários, com as configurações de expediente trocadas (null = ausente) e checksum refeito. */
const backupCom = (page, troca) => page.evaluate(async (troca) => {
  const B = await import("./js/data/backup.js"), F = await import("./js/data/formatos_backup.js"), doc = JSON.parse(await B.exportarTexto()); delete doc.tabelas.usuarios;
  doc.tabelas.configuracoes_sistema = doc.tabelas.configuracoes_sistema.filter((c) => !(c.chave in troca)).concat(Object.entries(troca).filter(([, v]) => v !== null).map(([chave, valor]) => ({ chave, valor })));
  doc.sha256 = await F.sha256(F.canonico(doc.tabelas)); return JSON.stringify(doc);
}, troca);
async function previaPelaTela(page, txt) {
  await page.goto(srv.url + "#/dados"); await page.waitForSelector("#arq");
  await page.setInputFiles("#arq", { name: "expediente.salaobackup", mimeType: "application/octet-stream", buffer: Buffer.from(txt) });
  await page.click("#analisar"); await page.waitForSelector('[data-restauracao="previa"]'); return page.textContent('[data-restauracao="previa"]');
}
async function confirmarPelaTela(page) {
  await page.fill('#f-imp input[name="c"]', "SUBSTITUIR");
  await Promise.all([page.waitForEvent("load", { timeout: 30000 }), page.click('#f-imp button[type="submit"]')]); await page.waitForSelector("#vista", { timeout: 30000 });
}

T("exportação: par incoerente gravado direto no banco não sai em backup manual, cópia nem backup automático; par válido sai; checksum confere", async () => {
  const { ctx, page } = await aparelho(), baixados = [];
  page.on("download", async (d) => { const p = await d.path(); if (p) baixados.push(readFileSync(p, "utf8")); });
  const gerar = () => page.evaluate(async () => {
    const D = await import("./js/data/database.js"), B = await import("./js/data/backup.js"), F = await import("./js/data/formatos_backup.js");
    const confere = async (texto) => { const doc = JSON.parse(texto); return { cfg: Object.fromEntries(doc.tabelas.configuracoes_sistema.map((c) => [c.chave, c.valor])),
      sha: (await F.sha256(F.canonico(doc.tabelas))) === doc.sha256, valido: (await B.validar(texto)).ok, cont: doc.contagens.configuracoes_sistema === doc.tabelas.configuracoes_sistema.length }; };
    for (const b of await D.ler("backups")) if (b.motivo === "automatico") await D.transacao(["backups"], "readwrite", (t) => t.backups.apagar(b.id));
    const copia = await B.snapshot("manual"), auto = await B.backupAutomatico(); await B.baixar();
    return { exportacao: await confere(await B.exportarTexto()), snapshot: await confere(await B.snapshotTexto(copia.id)), automatico: auto ? await confere(await B.snapshotTexto(auto.id)) : null };
  });
  const verificar = async (r, esperado, rotulo) => {
    await page.waitForTimeout(800); // o arquivo baixado chega pelo evento "download"
    const manual = JSON.parse(baixados.shift()), cfgManual = Object.fromEntries(manual.tabelas.configuracoes_sistema.map((c) => [c.chave, c.valor]));
    for (const [onde, x] of Object.entries({ ...r, manual: { cfg: cfgManual, sha: true, valido: true, cont: manual.contagens.configuracoes_sistema === manual.tabelas.configuracoes_sistema.length } })) {
      assert.ok(x, `${rotulo}/${onde}: gerado`); assert.equal(x.sha, true, `${rotulo}/${onde}: checksum`); assert.equal(x.valido, true, `${rotulo}/${onde}: estrutura`); assert.equal(x.cont, true, `${rotulo}/${onde}: contagem`);
      assert.deepEqual([x.cfg.agenda_inicio, x.cfg.agenda_fim], esperado, `${rotulo}/${onde}: expediente`);
      assert.equal(x.cfg.tema, "escuro", `${rotulo}/${onde}: válida presente`); assert.equal(x.cfg.chave_futura, "preservada", `${rotulo}/${onde}: desconhecida preservada`);
    }
  };
  await page.evaluate(async () => (await import("./js/data/database.js")).definirConfig("tema", "escuro"));
  await gravarCru(page, [["agenda_inicio", "20:00"], ["agenda_fim", "10:00"], ["chave_futura", "preservada"]]);
  await verificar(await gerar(), [undefined, undefined], "20:00–10:00");
  await gravarCru(page, [["agenda_inicio", "20:00"], ["agenda_fim", null]]); // fim ausente = 19:00
  await verificar(await gerar(), [undefined, undefined], "20:00–(19:00)");
  await gravarCru(page, [["agenda_inicio", "09:00"], ["agenda_fim", "18:00"]]);
  await verificar(await gerar(), ["09:00", "18:00"], "09:00–18:00");
  await ctx.close();
});

T("restauração A e D pela tela: par incoerente no backup é avisado e ignorado (fica o do aparelho); par válido é restaurado sem aviso", async () => {
  const { ctx, page, erros } = await aparelho();
  await page.evaluate(async () => { const D = await import("./js/data/database.js"); await D.definirConfig("agenda_inicio", "08:00"); await D.definirConfig("agenda_fim", "19:00"); });
  // A
  let previa = await previaPelaTela(page, await backupCom(page, { agenda_inicio: "20:00", agenda_fim: "10:00" }));
  assert.match(previa, /Configurações com valor inválido serão ignoradas[^.]*agenda_fim, agenda_inicio/);
  await confirmarPelaTela(page);
  let l = await linhas(page); assert.deepEqual([l.agenda_inicio, l.agenda_fim], ["08:00", "19:00"], "A: nada parcial; fica o par do aparelho");
  // D
  previa = await previaPelaTela(page, await backupCom(page, { agenda_inicio: "09:00", agenda_fim: "18:00" }));
  assert.doesNotMatch(previa, /agenda_inicio|agenda_fim/, "D: sem aviso");
  await confirmarPelaTela(page);
  l = await linhas(page); assert.deepEqual([l.agenda_inicio, l.agenda_fim], ["09:00", "18:00"], "D: restaurado"); assert.deepEqual(await efetivo(page), ["09:00", "18:00"]);
  assert.deepEqual(erros, []);
  await ctx.close();
});

T("restauração B e C pela tela: só início (20:00) ou só fim (07:00) conflita com o expediente do aparelho — prévia avisa e nada é gravado", async () => {
  const { ctx, page } = await aparelho();
  await page.evaluate(async () => { const D = await import("./js/data/database.js"); await D.definirConfig("agenda_inicio", "08:00"); await D.definirConfig("agenda_fim", "19:00"); });
  for (const [caso, troca, chave] of [["B", { agenda_inicio: "20:00", agenda_fim: null }, "agenda_inicio"], ["C", { agenda_inicio: null, agenda_fim: "07:00" }, "agenda_fim"]]) {
    const previa = await previaPelaTela(page, await backupCom(page, troca));
    assert.match(previa, new RegExp(`Horários de expediente do backup incompatíveis com os deste aparelho serão ignorados[^.]*${chave}`), `${caso}: prévia avisa`);
    assert.doesNotMatch(previa, /Configurações com valor inválido/, `${caso}: o arquivo em si é válido`);
    await confirmarPelaTela(page);
    const l = await linhas(page); assert.deepEqual([l.agenda_inicio, l.agenda_fim], ["08:00", "19:00"], `${caso}: mantém o par válido do aparelho`);
  }
  await ctx.close();
});

T("restauração F (concorrência): expediente muda entre a prévia e a confirmação — a transação decide com o estado atual", async () => {
  const { ctx, page } = await aparelho();
  await page.evaluate(async () => { const D = await import("./js/data/database.js"); await D.definirConfig("agenda_inicio", "08:00"); await D.definirConfig("agenda_fim", "19:00"); });
  const txt = await backupCom(page, { agenda_inicio: "18:00", agenda_fim: null });
  const r = await page.evaluate(async (txt) => {
    const V = await import("./js/data/validacao_backup.js"), R = await import("./js/data/restauracao.js"), D = await import("./js/data/database.js");
    const rel = await V.analisarTexto(txt), antes = await R.configuracoesIgnoradasPeloAparelho(rel.doc); // prévia: 18:00 < 19:00, sem conflito
    await D.definirConfig("agenda_fim", "17:00"); // outra aba muda o expediente antes da confirmação
    await R.restaurar(rel); return { antes, depois: Object.fromEntries((await D.ler("config")).map((l) => [l.chave, l.valor])) };
  }, txt);
  assert.deepEqual(r.antes, [], "na prévia não havia conflito");
  assert.deepEqual([r.depois.agenda_inicio, r.depois.agenda_fim], ["08:00", "17:00"], "18:00–17:00 seria incoerente: o início do backup foi ignorado na transação");
  await ctx.close();
});

T("substituição (desfazer): cópia antiga com só o início 20:00 — o resultado nunca fica com par incoerente (padrões)", async () => {
  const { ctx, page } = await aparelho();
  const r = await page.evaluate(async () => {
    const D = await import("./js/data/database.js"), B = await import("./js/data/backup.js"), R = await import("./js/data/restauracao.js"), V = await import("./js/data/validacao_backup.js"), F = await import("./js/data/formatos_backup.js");
    await D.definirConfig("agenda_inicio", "20:00"); await D.definirConfig("agenda_fim", "22:00"); // coerente neste aparelho
    const doc = JSON.parse(await B.exportarTexto()); delete doc.tabelas.usuarios; doc.sha256 = await F.sha256(F.canonico(doc.tabelas));
    await R.restaurar(await V.analisarTexto(JSON.stringify(doc))); // cria a cópia "pre_importacao" do estado anterior
    // a cópia vira uma cópia ANTIGA (de versão sem a regra): só com o início 20:00 (o fim cairia no padrão 19:00)
    const c = (await B.snapshots()).find((s) => s.motivo === "pre_importacao"), copia = JSON.parse(await B.snapshotTexto(c.id));
    copia.tabelas.configuracoes_sistema = copia.tabelas.configuracoes_sistema.filter((x) => x.chave !== "agenda_fim"); copia.sha256 = await F.sha256(F.canonico(copia.tabelas));
    await D.transacao(["backups"], "readwrite", async (t) => { const b = await t.backups.get(c.id); b.texto = JSON.stringify(copia); await t.backups.salvar(b); });
    await R.desfazerUltimaRestauracao();
    const l = Object.fromEntries((await D.ler("config")).map((x) => [x.chave, x.valor]));
    return { inicio: l.agenda_inicio ?? null, fim: l.agenda_fim ?? null, efetivo: await D.config().then((c) => [c.agenda_inicio, c.agenda_fim]) };
  });
  assert.deepEqual([r.inicio, r.fim], [null, null], "nenhum horário do par incoerente foi gravado");
  assert.deepEqual(r.efetivo, ["08:00", "19:00"], "resultado efetivo: padrões");
  await ctx.close();
});
