// 11.9.0 — Configurações 2.0: controles, persistência, tema/cores e gravação atômica.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, semear, limpar } from "./_ambiente.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador, timeout: 180000 }, fn);

async function aparelho() {
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage(), erros = [];
  page.on("pageerror", (e) => erros.push(e.message));
  await abrir(page, srv.url); await configurarAdmin(page); await semear(page);
  await page.goto(srv.url + "#/config"); await page.waitForSelector("#f-cfg");
  return { ctx, page, erros };
}

T("Configurações 2.0 exibe e salva personalização, expediente, segurança e backups", async () => {
  const { ctx, page, erros } = await aparelho();
  try {
    for (const nome of ["nome_sistema", "cor_principal", "cor_fundo", "tema", "agenda_inicio", "agenda_fim", "bloqueio_minutos", "backup_automatico", "backup_antes_atualizar"]) {
      assert.equal(await page.locator(`[name="${nome}"]`).count(), 1, `controle ${nome}`);
    }
    await page.fill('[name="nome_sistema"]', "Studio Config 2");
    await page.fill('[name="cor_principal"]', "#123456");
    await page.fill('[name="cor_fundo"]', "#fff0f0");
    await page.selectOption('[name="tema"]', "escuro");
    await page.fill('[name="agenda_inicio"]', "09:00");
    await page.fill('[name="agenda_fim"]', "18:00");
    await page.fill('[name="bloqueio_minutos"]', "45");
    await page.uncheck('[name="backup_automatico"]');
    await page.uncheck('[name="backup_antes_atualizar"]');
    await page.click('#f-cfg button[type="submit"]');
    await page.waitForFunction(() => document.title === "Studio Config 2", null, { timeout: 30000 });
    await page.waitForSelector("#f-cfg");
    const r = await page.evaluate(async () => {
      const D = await import("./js/data/database.js");
      return { cfg: await D.config(), auditoria: (await D.ler("auditoria")).filter((x) => x.resumo === "Configurações alteradas").length,
        bg: document.documentElement.style.getPropertyValue("--bg"), accent: document.documentElement.style.getPropertyValue("--accent"),
        tema: document.documentElement.getAttribute("data-theme") };
    });
    assert.deepEqual(Object.fromEntries(["nome_sistema","cor_principal","cor_fundo","tema","agenda_inicio","agenda_fim","bloqueio_minutos","backup_automatico","backup_antes_atualizar"].map((k) => [k, r.cfg[k]])), {
      nome_sistema: "Studio Config 2", cor_principal: "#123456", cor_fundo: "#fff0f0", tema: "escuro",
      agenda_inicio: "09:00", agenda_fim: "18:00", bloqueio_minutos: "45", backup_automatico: "0", backup_antes_atualizar: "0"
    });
    assert.equal(r.bg, "#fff0f0"); assert.equal(r.accent, "#123456"); assert.equal(r.tema, "dark");
    assert.ok(r.auditoria >= 1, "a alteração foi auditada");
    assert.deepEqual(erros, []);
  } finally { await ctx.close(); }
});

T("definirConfiguracoes valida o lote antes de gravar e registra config + auditoria juntos", async () => {
  const { ctx, page } = await aparelho();
  try {
    const r = await page.evaluate(async () => {
      const D = await import("./js/data/database.js"), antes = await D.config(), audAntes = (await D.ler("auditoria")).filter((x) => x.resumo === "Configurações alteradas").length;
      let erro = "";
      try {
        await D.definirConfiguracoes({ nome_sistema: "Não pode gravar parcial", cor_principal: "#123456", tema: "escuro", agenda_inicio: "08:00", agenda_fim: "18:00", bloqueio_minutos: "30", backup_automatico: "0", backup_antes_atualizar: "2" });
      } catch (e) { erro = e.message; }
      const depois = await D.config(), audDepois = (await D.ler("auditoria")).filter((x) => x.resumo === "Configurações alteradas").length;
      return { antes, depois, audAntes, audDepois, erro };
    });
    assert.match(r.erro, /inválido/i);
    assert.deepEqual(r.depois, r.antes, "falha na validação não grava nenhuma chave");
    assert.equal(r.audDepois, r.audAntes, "falha não gera auditoria parcial");

    const ok = await page.evaluate(async () => {
      const D = await import("./js/data/database.js"), antes = (await D.ler("auditoria")).filter((x) => x.resumo === "Configurações alteradas").length;
      const salvas = await D.definirConfiguracoes({ nome_sistema: "Atomic Studio", cor_principal: "#654321" });
      const depois = (await D.ler("auditoria")).filter((x) => x.resumo === "Configurações alteradas").length;
      return { salvas, depois, antes, cfg: await D.config() };
    });
    assert.deepEqual(ok.salvas, ["nome_sistema","cor_principal"]);
    assert.equal(ok.depois, ok.antes + 1, "uma auditoria para o lote inteiro");
    assert.equal(ok.cfg.nome_sistema, "Atomic Studio"); assert.equal(ok.cfg.cor_principal, "#654321");

    const cruzado = await page.evaluate(async () => {
      const D = await import("./js/data/database.js");
      await D.definirConfiguracoes({ agenda_inicio: "20:00", agenda_fim: "22:00" });
      await D.definirConfiguracoes({ agenda_inicio: "21:00" }); // edição parcial usa o fim atual (22:00), não o padrão (19:00)
      const valido = await D.config();
      const audAntes = (await D.ler("auditoria")).filter((x) => x.resumo === "Configurações alteradas").length;
      let erro = "";
      try { await D.definirConfiguracoes({ agenda_inicio: "23:00" }); } catch (e) { erro = e.message; }
      return { valido, depois: await D.config(), audAntes, audDepois: (await D.ler("auditoria")).filter((x) => x.resumo === "Configurações alteradas").length, erro };
    });
    assert.equal(cruzado.valido.agenda_inicio, "21:00");
    assert.match(cruzado.erro, /fim do expediente/i);
    assert.deepEqual(cruzado.depois, cruzado.valido, "início incompatível com o fim já salvo não é gravado");
    assert.equal(cruzado.audDepois, cruzado.audAntes, "expediente incoerente não gera auditoria");
  } finally { await ctx.close(); }
});

T("backup pré-atualização desativado exige confirmação antes de pular a cópia", async () => {
  const { ctx, page } = await aparelho();
  try {
    const r = await page.evaluate(async () => {
      const D = await import("./js/data/database.js"), M = await import("./js/data/manutencao.js");
      await D.definirConfig("backup_antes_atualizar", "0");
      let bloqueio = "";
      try { await M.aplicarAtualizacao(() => {}); } catch (e) { bloqueio = e.message; }
      const original = navigator.serviceWorker.getRegistration;
      let pedido = null, resultado = null;
      Object.defineProperty(navigator.serviceWorker, "getRegistration", { configurable: true, value: async () => ({ waiting: { postMessage: (m) => { pedido = m; } } }) });
      try { resultado = await M.aplicarAtualizacao(() => {}, { confirmarSemBackup: true }); }
      finally {
        Object.defineProperty(navigator.serviceWorker, "getRegistration", { configurable: true, value: original });
        await D.definirConfig("backup_antes_atualizar", "1");
      }
      return { bloqueio, ignorado: resultado?.ignorado, pedido };
    });
    assert.match(r.bloqueio, /confirmação explícita/i);
    assert.equal(r.ignorado, true);
    assert.equal(r.pedido, "pular-espera");
  } finally { await ctx.close(); }
});
