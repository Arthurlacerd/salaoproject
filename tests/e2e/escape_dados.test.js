// 11.5 (A1) em Chromium: dados LEGADOS gravados direto no banco (como uma versão antiga ou o console poderiam deixar),
// com HTML em campos que antes eram confiados só à validação, não executam nada em nenhuma tela que os mostra.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, semear, limpar } from "./_ambiente.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);

T("A1: horário, situação, datas, perfil e ids vindos do banco não executam HTML em nenhuma tela", async () => {
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage(); await abrir(page, srv.url); await configurarAdmin(page); const ids = await semear(page);
  const R = await page.evaluate(async (ids) => {
    const D = await import("./js/data/database.js"), x = (m) => `<img src=x onerror="document.documentElement.dataset.xss='${m}'">`, hoje = D.hoje();
    return D.transacao(["clientes", "atendimentos", "pagamentos", "despesas", "usuarios"], "readwrite", async (t) => {
      const cli = await t.clientes.adicionar({ nome: "Legado Cliente", telefone: "(11) 95555-0909", data_nascimento: x("nasc"), criado_em: "x" });
      const a1 = await t.atendimentos.adicionar({ cliente_id: ids.cid, data: hoje, horario_agendado: x("hora"), duracao_min: 60, servico: "Corte", valor_centavos: 5000, valor_recebido_centavos: 0, forma_pagamento: "Pix", status_atendimento: x("status"), status_pagamento: x("stpg"), criado_em: "x" });
      const a2 = await t.atendimentos.adicionar({ cliente_id: cli, data: x("data"), horario_agendado: "10:00", duracao_min: 60, servico: "Escova", valor_centavos: 3000, valor_recebido_centavos: 0, forma_pagamento: "Pix", status_atendimento: "Realizado", status_pagamento: "Pendente", criado_em: "x" });
      await t.pagamentos.adicionar({ atendimento_id: a1, tipo: "recebimento", valor_centavos: 100, forma_pagamento: "Pix", data: x("pgdata"), observacao: "", criado_em: "x" });
      await t.pagamentos.adicionar({ atendimento_id: x("aid"), tipo: "recebimento", valor_centavos: 100, forma_pagamento: "Pix", data: "ontem", observacao: "", criado_em: "x" });
      await t.despesas.adicionar({ descricao: "Despesa legado", categoria: "Outras despesas", data: x("despdata"), valor_centavos: 990, forma_pagamento: "Pix", criado_em: "x" });
      await t.usuarios.adicionar({ usuario: "legado", nome: "Usuário Legado", perfil: x("perfil"), senha_hash: "x", ativo: 1, criado_em: "x" });
      return { cli, a1, a2 };
    });
  }, ids);
  const erros = []; page.on("pageerror", (e) => erros.push(e.message));
  const telas = ["hoje", "agenda", `atendimento/${R.a1}`, `atendimento/${R.a1}/editar`, `atendimento/${R.a2}`, `cliente/${R.cli}`, "clientes", "despesas", "usuarios", "financeiro?aba=pendencias", "integridade"], abertas = [];
  for (const r of telas) {
    await page.evaluate(() => { delete document.documentElement.dataset.xss; location.hash = "#/sobre"; }); await page.waitForFunction(() => location.hash === "#/sobre" && document.querySelector("#vista > *:not(.skeleton)"));
    await page.evaluate((h) => { location.hash = h; }, "#/" + r); await page.waitForFunction((h) => location.hash === h && document.querySelector("#vista > *:not(.skeleton)"), "#/" + r, { timeout: 30000 }); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.xss || null), null, `${r}: executou código`);
    assert.equal(await page.$$eval('#vista img[src="x"]', (l) => l.length), 0, `${r}: <img> injetado`);
    if (await page.$("#vista h1")) abertas.push(r);
  }
  assert.deepEqual(abertas, telas, "todas as telas foram desenhadas com os dados legados (o teste exercitou cada uma)");
  // o texto aparece escapado (visível como texto), não some
  await page.evaluate((h) => { location.hash = h; }, `#/atendimento/${R.a2}`); await page.waitForFunction(() => /onerror/.test(document.querySelector("#vista").textContent));
  await ctx.close();
});
