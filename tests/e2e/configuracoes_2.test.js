// 11.10.0 — Configurações 3.0: layout responsivo, tema e controles visuais.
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
    for (const nome of ["nome_sistema", "cor_principal", "cor_fundo", "agenda_inicio", "agenda_fim", "bloqueio_minutos", "backup_automatico", "backup_antes_atualizar"]) {
      assert.equal(await page.locator(`[name="${nome}"]`).count(), 1, `controle ${nome}`);
    }
    assert.equal(await page.locator('[name="tema"]').count(), 2, "duas opções de tema acessíveis");
    await page.fill('[name="nome_sistema"]', "Studio Config 2");
    await page.fill('[name="cor_principal"]', "#123456");
    await page.fill('[name="cor_fundo"]', "#fff0f0");
    await page.check('[name="tema"][value="escuro"]');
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

// ---------- Manutenção → Verificar atualização → Atualizar agora (fluxo real da tela) ----------
// Sem atualização real: a versão publicada (fetch de js/versao.js?v=…) e o registro do service worker são substituídos por
// mocks controlados; o "pular-espera" vai para um worker falso. Tudo é restaurado no finally, inclusive em caso de falha.
async function instalarMocksAtualizacao(page) {
  await page.evaluate(() => {
    window.__mocksAtualizacao = { fetch: window.fetch, getRegistration: navigator.serviceWorker.getRegistration };
    window.__pedidosSW = []; window.__modalVisto = 0;
    window.fetch = (u, o) => String(u).includes("js/versao.js?v=")
      ? Promise.resolve(new Response('window.SALAO_VERSAO = {"versao":"99.0.0","data":"2026-12-01","banco":1,"schema":2,"alteracoes":["Versão de teste"]};'))
      : window.__mocksAtualizacao.fetch.call(window, u, o);
    Object.defineProperty(navigator.serviceWorker, "getRegistration", { configurable: true, value: async () => ({ waiting: { postMessage: (m) => window.__pedidosSW.push(m) } }) });
    new MutationObserver(() => { if (document.querySelector(".modal")) window.__modalVisto++; }).observe(document.body, { childList: true });
  });
}
async function restaurarMocksAtualizacao(page) {
  await page.evaluate(async () => {
    const m = window.__mocksAtualizacao;
    if (m) { window.fetch = m.fetch; Object.defineProperty(navigator.serviceWorker, "getRegistration", { configurable: true, value: m.getRegistration }); delete window.__mocksAtualizacao; }
    window.__atualizacaoPedida = false;
    const D = await import("./js/data/database.js"); await D.definirConfig("backup_antes_atualizar", "1");
  }).catch(() => {});
}
const copias = (page) => page.evaluate(async () => (await (await import("./js/data/backup.js")).snapshots()).map((s) => s.motivo));
async function abrirAtualizacao(page, backup) {
  await page.evaluate(async (v) => (await import("./js/data/database.js")).definirConfig("backup_antes_atualizar", v), backup);
  await instalarMocksAtualizacao(page);
  await page.goto(page.url().split("#")[0] + "#/manutencao"); await page.waitForSelector("#m-ver");
  await page.click("#m-ver"); await page.waitForSelector("#m-atualizar");
  return page.textContent("#m-aviso-backup");
}

T("Manutenção: com backup ativado, Atualizar agora cria e valida o backup sem confirmação adicional", async () => {
  const { ctx, page, erros } = await aparelho();
  try {
    const antes = await copias(page);
    assert.match(await abrirAtualizacao(page, "1"), /será criado e validado um backup/);
    await page.click("#m-atualizar"); await page.waitForSelector("#m-passos :text('Ativando')");
    const passos = await page.textContent("#m-passos");
    assert.match(passos, /Backup automático criado/); assert.match(passos, /Validado/); assert.match(passos, /Agora é seguro continuar/);
    assert.doesNotMatch(passos, /sem backup/i);
    assert.deepEqual(await page.evaluate(() => [window.__modalVisto, window.__pedidosSW]), [0, ["pular-espera"]], "nenhuma confirmação extra; a atualização foi pedida");
    const depois = await copias(page);
    assert.equal(depois.length, antes.length + 1); assert.ok(depois.includes("pre_atualizacao"), "cópia pré-atualização criada");
    assert.deepEqual(erros, []);
  } finally { await restaurarMocksAtualizacao(page); await ctx.close(); }
});

T("Manutenção: com backup desativado, cancelar a confirmação não inicia a atualização nem cria backup", async () => {
  const { ctx, page, erros } = await aparelho();
  try {
    const antes = await copias(page);
    const aviso = await abrirAtualizacao(page, "0");
    assert.match(aviso, /desativado/); assert.match(aviso, /nenhuma cópia automática será criada/); assert.doesNotMatch(aviso, /será criado e validado/);
    await page.click("#m-atualizar");
    const modal = await page.waitForSelector('.modal:has(h2:text-is("Atualizar sem backup"))');
    assert.match(await modal.textContent(), /Nenhuma cópia automática/);
    await page.click(".modal [data-no]"); await page.waitForSelector("#m-passos :text('Atualização não iniciada')");
    assert.deepEqual(await page.evaluate(() => [window.__pedidosSW, !!window.__atualizacaoPedida]), [[], false], "nada foi pedido ao service worker");
    assert.deepEqual(await copias(page), antes, "nenhum backup criado");
    assert.equal(await page.isEnabled("#m-atualizar"), true, "o botão volta a ficar disponível");
    assert.deepEqual(erros, []);
  } finally { await restaurarMocksAtualizacao(page); await ctx.close(); }
});

T("Manutenção: com backup desativado e confirmação, a atualização segue sem cópia (backup-pulado) e sem mensagens de backup validado", async () => {
  const { ctx, page, erros } = await aparelho();
  try {
    const antes = await copias(page);
    await abrirAtualizacao(page, "0");
    await page.click("#m-atualizar"); await page.waitForSelector('.modal:has(h2:text-is("Atualizar sem backup"))');
    await page.click(".modal [data-ok]"); await page.waitForSelector("#m-passos :text('Ativando')");
    const passos = await page.textContent("#m-passos");
    assert.match(passos, /Prosseguindo sem backup/); assert.match(passos, /nenhuma cópia automática foi criada/);
    assert.doesNotMatch(passos, /Backup automático criado|Validado|Agora é seguro continuar/);
    assert.equal(await page.$("#m-res .alert.erro"), null, "sem erro: a camada de dados recebeu confirmarSemBackup: true");
    assert.deepEqual(await page.evaluate(() => window.__pedidosSW), ["pular-espera"]);
    assert.deepEqual(await copias(page), antes, "nenhuma cópia automática");
    assert.deepEqual(erros, []);
  } finally { await restaurarMocksAtualizacao(page); await ctx.close(); }
});

T("proteções mantidas: sem confirmação a camada de dados recusa; o retorno de versão cria backup mesmo com a opção desativada", async () => {
  const { ctx, page } = await aparelho();
  try {
    const r = await page.evaluate(async () => {
      const D = await import("./js/data/database.js"), M = await import("./js/data/manutencao.js"), B = await import("./js/data/backup.js");
      const original = navigator.serviceWorker.getRegistration, cache = "salao-static-v11.8.0", fases = [], msgs = [];
      await D.definirConfig("backup_antes_atualizar", "0");
      try {
        let bloqueio = ""; try { await M.aplicarAtualizacao((f) => fases.push(f)); } catch (e) { bloqueio = e.message; }
        let bloqueioFalse = ""; try { await M.aplicarAtualizacao((f) => fases.push(f), { confirmarSemBackup: false }); } catch (e) { bloqueioFalse = e.message; }
        // retorno: versão guardada compatível (cache falso) e service worker falso que aceita fixar
        await (await caches.open(cache)).put("js/versao.js", new Response('window.SALAO_VERSAO = {"versao":"11.8.0","data":"2026-12-01","banco":1,"schema":2,"alteracoes":[]};'));
        Object.defineProperty(navigator.serviceWorker, "getRegistration", { configurable: true, value: async () => ({ active: { postMessage: (m, [porta]) => { msgs.push(m); porta.postMessage({ ok: true }); } } }) });
        const antes = (await B.snapshots()).length;
        const voltou = await M.voltarVersao("11.8.0");
        const depois = await B.snapshots();
        return { bloqueio, bloqueioFalse, fases, voltou, novas: depois.length - antes, motivo: depois[0]?.motivo, msgs: msgs.map((m) => m.tipo) };
      } finally {
        Object.defineProperty(navigator.serviceWorker, "getRegistration", { configurable: true, value: original });
        await caches.delete(cache); await D.definirConfig("backup_antes_atualizar", "1");
      }
    });
    assert.match(r.bloqueio, /confirmação explícita/i); assert.match(r.bloqueioFalse, /confirmação explícita/i);
    assert.deepEqual(r.fases, [], "recusada antes de qualquer etapa");
    assert.equal(r.voltou, true); assert.equal(r.novas, 1, "retorno cria backup obrigatório"); assert.equal(r.motivo, "pre_retorno_versao");
    assert.deepEqual(r.msgs, ["fixar-versao"]);
  } finally { await ctx.close(); }
});


T("Configurações 3.0: cartões, tema por seleção visual, cores compactas e sem sobreposição no celular", async () => {
  const { ctx, page, erros } = await aparelho();
  try {
    assert.equal(await page.locator("#f-cfg.settings-form").count(), 1);
    assert.equal(await page.locator(".settings-card[data-settings-section]").count(), 5, "quatro áreas funcionais e o cartão Sistema");
    assert.equal(await page.locator('[name="tema"]').count(), 2, "tema claro/escuro em controles de rádio acessíveis");
    assert.equal(await page.locator('select[name="tema"]').count(), 0, "o tema não usa mais o select bugado no Android");
    assert.equal(await page.locator("[data-color-value]").count(), 2, "HEX visível para as duas cores");
    const colorWidth = await page.locator('[name="cor_principal"]').evaluate((e) => Math.round(e.getBoundingClientRect().width));
    assert.ok(colorWidth <= 60, `seletor de cor compacto (largura: ${colorWidth}px)`);

    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const dimensoes = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        conteudo: document.documentElement.scrollWidth,
        fab: document.querySelector(".fab") ? getComputedStyle(document.querySelector(".fab")).display : "none",
        save: document.querySelector(".settings-save-button").getBoundingClientRect().toJSON()
      }));
      assert.ok(dimensoes.conteudo <= dimensoes.viewport + 1, `sem rolagem horizontal em ${width}px: ${JSON.stringify(dimensoes)}`);
      assert.equal(dimensoes.fab, "none", "o botão flutuante não cobre campos em Configurações");
      assert.ok(dimensoes.save.width > 0 && dimensoes.save.height > 0, "o botão salvar permanece visível");
    }

    const dark = await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme", "dark");
      const select = document.createElement("select"); select.innerHTML = "<option>Teste</option>"; document.body.append(select);
      const r = {
        text: getComputedStyle(document.documentElement).getPropertyValue("--color-text").trim(),
        surface: getComputedStyle(document.documentElement).getPropertyValue("--color-surface").trim(),
        repeat: getComputedStyle(select).backgroundRepeat,
        backgroundSize: getComputedStyle(select).backgroundSize
      };
      select.remove(); return r;
    });
    assert.match(dark.text, /^#f4edeb$/i);
    assert.match(dark.surface, /^#251f1e$/i);
    assert.equal(dark.repeat, "no-repeat", "a seta do select não pode se repetir no tema escuro");
    assert.equal(dark.backgroundSize, "16px 16px");
    assert.deepEqual(erros, []);
  } finally { await ctx.close(); }
});
