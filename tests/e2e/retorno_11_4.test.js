// 11.5 — retorno curto em Chromium: 11.4.0 publicada (c7d1a9b, código real do git) → atualização para a versão em teste
// pela tela → uso com os caminhos novos (cadastro rápido na mesma transação, edição com versão, CSV conferido) →
// retorno para a 11.4.0 pela tela. A 11.4.0 lê tudo: banco, backup e cópia local gravados pela versão em teste.
import { test } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, versaoGit, refExiste, servidor, navegador, abrir, configurarAdmin, semear, limpar, estadoDados, VERSAO } from "./_ambiente.js";

const REF = process.env.SALAO_REF_11_4_0 || "c7d1a9b80cc677a21e3ca6eb3ab0b8ec5a6552bb";
test(`11.4.0 → ${VERSAO} → retorno para 11.4.0: dados, backup e cópia legíveis na 11.4.0`, { skip: semNavegador || (!refExiste(REF) && "referência 11.4.0 ausente neste clone"), timeout: 600000 }, async () => {
  const dAnt = versaoGit(REF), dAtual = versaoAtual(), srv = await servidor(dAnt), nav = await navegador();
  try {
    const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage(), erros = []; page.on("pageerror", (e) => erros.push(e.message));
    await abrir(page, srv.url); await configurarAdmin(page); const ids = await semear(page);
    assert.equal(await page.evaluate(() => globalThis.SALAO_VERSAO.versao), "11.4.0");
    // ---- atualização pela tela ----
    srv.publicar(dAtual);
    assert.equal(await page.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); await reg.update(); const w = reg.installing || reg.waiting; if (!w) return "nada";
      return new Promise((ok) => { const f = () => (w.state === "redundant" || w.state === "installed") && ok(w.state); w.addEventListener("statechange", f); f(); }); }), "installed");
    await page.waitForSelector("#update-banner:not([hidden]) #botao-atualizar", { timeout: 10000 });
    await Promise.all([page.waitForEvent("framenavigated", { timeout: 60000 }), page.click("#botao-atualizar")]);
    await page.waitForFunction((v) => globalThis.SALAO_VERSAO?.versao === v, VERSAO, { timeout: 30000 }); await page.waitForSelector("#vista");
    // ---- na versão em teste: gravações pelos caminhos novos ----
    const atual = await page.evaluate(async (ids) => {
      const Ag = await import("./js/data/agenda.js"), Cli = await import("./js/data/clientes.js"), C = await import("./js/data/concorrencia.js"), B = await import("./js/data/backup.js");
      const aid = await Ag.salvar({ data: "2026-11-21", horario_agendado: "09:00", servico: "Escova", valor_centavos: 6000, forma_pagamento: Ag.FORMAS[0] }, 1000, { novaCliente: { nome: "Cliente Rápida 11.5", telefone: "(11) 97777-5151" } });
      const c = await Cli.detalhe(ids.cid); await Cli.salvar({ ...c, observacoes: "editada na 11.5" }, { versaoLida: C.versaoDoRegistro("clientes", c) });
      const imp = await B.importarClientes([{ linha: 2, nome: "Importada 11.5", telefone: "(11) 97777-5252", data_nascimento: null, observacoes: "" }]);
      const v = await B.criarValidado(), copia = await B.snapshot("automatico");
      return { aid, imp: imp.importadas, consistente: v.consistente, texto: await B.exportarTexto(), copia: copia.id };
    }, ids);
    assert.equal(atual.consistente, true); assert.equal(atual.imp, 1);
    const e1 = await estadoDados(page);
    // ---- retorno para a 11.4.0 pela tela ----
    await page.goto(srv.url + "#/manutencao"); await page.waitForSelector('[data-voltar="11.4.0"]'); await page.click('[data-voltar="11.4.0"]');
    await Promise.all([page.waitForEvent("framenavigated", { timeout: 60000 }), page.click(".modal [data-ok]")]);
    await page.waitForFunction(() => globalThis.SALAO_VERSAO?.versao === "11.4.0", null, { timeout: 30000 }); await page.waitForSelector("#vista");
    const e2 = await estadoDados(page); assert.equal(e2.versao, "11.4.0");
    for (const k of ["clientes", "atendimentos", "pagamentos", "despesas", "usuarios", "servicos", "cliente", "atendimento", "schema", "migracoes"]) assert.deepEqual(e2[k], e1[k], `preservado no retorno: ${k}`);
    const r = await page.evaluate(async ({ ids, aid, texto, copia }) => {
      const D = await import("./js/data/database.js"), B = await import("./js/data/backup.js"), Ag = await import("./js/data/agenda.js"), Cli = await import("./js/data/clientes.js");
      const at = await Ag.obter(aid), c = await Cli.detalhe(ids.cid);
      return { at: [at.cliente_nome, at.valor_recebido_centavos], obs: c.observacoes, importada: (await D.ler("clientes")).some((x) => x.nome === "Importada 11.5"),
        consistente: (await B.criarValidado()).consistente, backupDaAtual: (await B.validar(texto)).ok, copiaDaAtual: (await B.validar(await B.snapshotTexto(copia))).ok,
        editaNa114: await Cli.salvar({ ...c, observacoes: "editada de volta na 11.4" }).then(() => true, (e) => e.message) };
    }, { ids, aid: atual.aid, texto: atual.texto, copia: atual.copia });
    assert.deepEqual(r.at, ["Cliente Rápida 11.5", 1000], "agendamento com cliente nova (mesma transação) legível na 11.4.0");
    assert.equal(r.obs, "editada na 11.5"); assert.equal(r.importada, true);
    assert.equal(r.consistente, true); assert.equal(r.backupDaAtual, true, `a 11.4.0 aceita o backup gerado pela ${VERSAO}`); assert.equal(r.copiaDaAtual, true, `a 11.4.0 aceita a cópia local gravada pela ${VERSAO}`);
    assert.equal(r.editaNa114, true, "a 11.4.0 continua gravando normalmente (nenhum campo novo foi criado)");
    for (const rota of ["hoje", "agenda", "clientes", "financeiro", `atendimento/${atual.aid}`, "dados"]) { await page.goto(srv.url + "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton)"); }
    assert.deepEqual(erros, [], "nenhum erro de página na 11.4.0");
    await ctx.close();
  } finally { await nav.close(); await srv.fechar(); limpar(dAnt, dAtual); }
});
