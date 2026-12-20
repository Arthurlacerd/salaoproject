// 11.18.0 (CMD-003) em Chromium: o administrador corrige a DATA de um recebimento válido gravado com a data errada
// (Pix de um atendimento de outubro registrado com a data do dia). Só a data muda: valor, tipo, forma, observação,
// atendimento e cliente ficam iguais; a auditoria guarda data anterior, data nova e motivo; os relatórios passam a contar
// o recebimento no dia certo. Estornos não são corrigidos; recebimentos parciais sim, um por vez; falha = nada gravado.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, semear, limpar } from "./_ambiente.js";

const HOJE = "2026-12-20", AGORA = HOJE + "T15:00:00-03:00";
let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador, timeout: 120000 }, fn);

/** Aparelho novo: admin, semeadura padrão e o caso do incidente — atendimento de outubro com o Pix gravado com a data de hoje. */
async function aparelho() {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage();
  const erros = []; page.on("pageerror", (e) => erros.push(e.message));
  await page.clock.setFixedTime(new Date(AGORA)); await abrir(page, srv.url); await configurarAdmin(page); const ids = await semear(page);
  Object.assign(ids, await page.evaluate(async (hoje) => {
    const Ag = await import("./js/data/agenda.js"), Fin = await import("./js/data/financeiro.js"), D = await import("./js/data/database.js"), cid = (await D.ler("clientes"))[0].id;
    const out = await Ag.salvar({ cliente_id: cid, data: "2026-10-15", horario_agendado: "09:00", servico: "Mechas", valor_centavos: 12000, forma_pagamento: "Pix" });
    await Fin.registrarPagamento(out, "recebimento", 12000, "Pix", hoje, "Pix da cliente");
    const pgOut = (await Fin.pagamentosDe(out))[0].id;
    // parcial: 200,00 com dois recebimentos (50 + 70)
    const par = await Ag.salvar({ cliente_id: cid, data: "2026-10-20", horario_agendado: "11:00", servico: "Coloração", valor_centavos: 20000, forma_pagamento: "Pix" });
    await Fin.registrarPagamento(par, "recebimento", 5000, "Pix", "2026-10-20"); await Fin.registrarPagamento(par, "recebimento", 7000, "Dinheiro", hoje);
    // estorno: recebe 100 em 10/10, devolve 30 em 12/10
    const est = await Ag.salvar({ cliente_id: cid, data: "2026-10-10", horario_agendado: "14:00", servico: "Escova", valor_centavos: 10000, forma_pagamento: "Pix" });
    await Fin.registrarPagamento(est, "recebimento", 10000, "Pix", "2026-10-10"); await Fin.registrarPagamento(est, "estorno", 3000, "Pix", "2026-10-12");
    const [pgEstRec, pgEst] = (await Fin.pagamentosDe(est)).map((p) => p.id);
    return { out, pgOut, par, est, pgEstRec, pgEst, cid };
  }, HOJE));
  return { ctx, page, ids, erros };
}
const foto = (page, ids) => page.evaluate(async (ids) => { const D = await import("./js/data/database.js"), o = {};
  for (const s of ["clientes", "atendimentos", "pagamentos", "auditoria"]) o[s] = await D.contar(s);
  o.pagamentos_reg = await D.ler("pagamentos"); o.atendimentos_reg = await D.ler("atendimentos"); o.clientes_reg = await D.ler("clientes"); return o; }, ids);
const corrigir = (page, id, nova, o = {}) => page.evaluate(async ([id, nova, o]) => { try { await (await import("./js/data/financeiro.js")).corrigirDataRecebimento(id, nova, o); return "ok"; } catch (e) { return e.message; } }, [id, nova, o]);

T("correção de data válida: só a data muda; atendimento, cliente e demais lançamentos idênticos; auditoria com data anterior, nova e motivo", async () => {
  const { ctx, page, ids, erros } = await aparelho(), antes = await foto(page, ids);
  assert.equal(await corrigir(page, ids.pgOut, "2026-10-15", { dataLida: HOJE, motivo: "Pix recebido no dia do atendimento" }), "ok");
  const depois = await foto(page, ids);
  const pa = antes.pagamentos_reg.find((p) => p.id === ids.pgOut), pd = depois.pagamentos_reg.find((p) => p.id === ids.pgOut);
  assert.equal(pa.data, HOJE); assert.deepEqual(pd, { ...pa, data: "2026-10-15" }, "valor, tipo, forma, observação, atendimento e criado_em preservados");
  assert.deepEqual(depois.pagamentos_reg.filter((p) => p.id !== ids.pgOut), antes.pagamentos_reg.filter((p) => p.id !== ids.pgOut), "outros lançamentos intactos");
  assert.deepEqual(depois.atendimentos_reg, antes.atendimentos_reg, "nenhum atendimento alterado"); assert.deepEqual(depois.clientes_reg, antes.clientes_reg, "nenhuma cliente alterada");
  assert.deepEqual([depois.clientes, depois.atendimentos, depois.pagamentos, depois.auditoria], [antes.clientes, antes.atendimentos, antes.pagamentos, antes.auditoria + 1]);
  const au = await page.evaluate(async () => (await (await import("./js/data/database.js")).ler("auditoria")).pop());
  assert.deepEqual([au.acao, au.entidade, au.entidade_id, au.campo, au.valor_anterior, au.valor_novo], ["correcao", "pagamento", ids.pgOut, "data", HOJE, "2026-10-15"]);
  assert.ok(au.usuario && au.usuario !== "sistema", "usuário identificado");
  assert.match(au.resumo, /Data do recebimento de 120\.00 \(Pix, atendimento \d+\) corrigida pelo administrador: 2026-12-20 → 2026-10-15\. Motivo: Pix recebido no dia do atendimento/);
  assert.deepEqual(erros, []); await ctx.close();
});

T("indicadores financeiros recalculados: o recebimento sai de dezembro e entra em outubro (resumo e análise)", async () => {
  const { ctx, page, ids } = await aparelho();
  const ind = () => page.evaluate(async () => { const Fin = await import("./js/data/financeiro.js");
    const dez = await Fin.resumo("2026-12-01", "2026-12-31"), out = await Fin.resumo("2026-10-01", "2026-10-31"), an = await Fin.analise("2026-10-01", "2026-12-31", "mes");
    return { dez: dez.recebido, out: out.recebido, dia15: out.porDia["2026-10-15"] || 0, dia20dez: dez.porDia["2026-12-20"] || 0, pixOut: out.porForma.Pix || 0, aReceber: dez.aReceber + out.aReceber, serie: Object.fromEntries(an.serie.map((b) => [b.inicio.slice(0, 7), b.recebidoLiquido])) }; });
  const a = await ind(); assert.equal(await corrigir(page, ids.pgOut, "2026-10-15", { dataLida: HOJE, motivo: "Data do Pix corrigida" }), "ok"); const d = await ind();
  assert.equal(d.dez, a.dez - 12000); assert.equal(d.out, a.out + 12000); assert.equal(d.dia15, a.dia15 + 12000); assert.equal(d.dia20dez, a.dia20dez - 12000); assert.equal(d.pixOut, a.pixOut + 12000);
  assert.equal(d.serie["2026-10"], a.serie["2026-10"] + 12000, "análise mensal: outubro"); assert.equal(d.serie["2026-12"], a.serie["2026-12"] - 12000, "análise mensal: dezembro");
  assert.equal(d.aReceber, a.aReceber, "a receber não muda: o valor recebido do atendimento é o mesmo");
  await ctx.close();
});

T("dataLida é obrigatória: ausente, vazia ou inválida é recusada e nada é gravado; desatualizada gera conflito", async () => {
  const { ctx, page, ids } = await aparelho(), antes = await foto(page, ids), motivo = "Motivo de teste";
  assert.match(await corrigir(page, ids.pgOut, "2026-10-15", { motivo }), /dataLida/, "sem dataLida");
  assert.match(await corrigir(page, ids.pgOut, "2026-10-15", { dataLida: null, motivo }), /dataLida/, "null");
  assert.match(await corrigir(page, ids.pgOut, "2026-10-15", { dataLida: "", motivo }), /dataLida/, "vazia");
  assert.match(await corrigir(page, ids.pgOut, "2026-10-15", { dataLida: "2026-02-30", motivo }), /dataLida/, "inválida");
  assert.match(await corrigir(page, ids.pgOut, "2026-10-15", { dataLida: 20261220, motivo }), /dataLida/, "não é texto");
  assert.match(await corrigir(page, ids.pgOut, "2026-10-15", { dataLida: "2026-12-19", motivo }), /alterado em outra aba/, "desatualizada");
  assert.deepEqual(await foto(page, ids), antes, "nada gravado (nem auditoria)");
  assert.equal(await corrigir(page, ids.pgOut, "2026-10-15", { dataLida: HOJE, motivo }), "ok", "com a referência correta funciona");
  await ctx.close();
});

T("rejeições: data inválida, fora da faixa, futura, igual, sem motivo, lançamento inexistente e conflito — nada gravado", async () => {
  const { ctx, page, ids } = await aparelho(), antes = await foto(page, ids), m = { dataLida: HOJE, motivo: "Motivo de teste" };
  assert.match(await corrigir(page, ids.pgOut, "2026-02-30", m), /válida/);
  assert.match(await corrigir(page, ids.pgOut, "1999-01-01", m), /entre 01\/01\/2000/);
  assert.match(await corrigir(page, ids.pgOut, "2026-12-21", m), /não pode ser depois de hoje/);
  assert.match(await corrigir(page, ids.pgOut, HOJE, m), /igual à data gravada/);
  assert.match(await corrigir(page, ids.pgOut, "2026-10-15", { dataLida: HOJE, motivo: " ab " }), /motivo/);
  assert.match(await corrigir(page, 999999, "2026-10-15", m), /excluído em outra aba/);
  assert.match(await corrigir(page, ids.pgOut, "2026-10-15", { dataLida: "2026-12-19", motivo: "Motivo de teste" }), /alterado em outra aba/);
  const depois = await foto(page, ids); assert.deepEqual(depois, antes); await ctx.close();
});

T("usuário sem permissão: recepção e funcionário não corrigem; o botão não aparece para eles", async () => {
  const { ctx, page, ids } = await aparelho(), antes = await foto(page, ids);
  const r = await page.evaluate(async ([id]) => { const U = await import("./js/data/usuarios.js"), Fin = await import("./js/data/financeiro.js"), out = {};
    await U.criar({ nome: "Recep Teste", usuario: "recep", perfil: "recepcao", senha: "senha-recep-123" }); await U.criar({ nome: "Func Teste", usuario: "func", perfil: "funcionario", senha: "senha-func-123" });
    for (const [u, s] of [["recep", "senha-recep-123"], ["func", "senha-func-123"]]) { U.sair(); await U.entrar(u, s);
      try { await Fin.corrigirDataRecebimento(id, "2026-10-15", { motivo: "Tentativa sem permissão" }); out[u] = "aceito"; } catch (e) { out[u] = e.message; } }
    return out; }, [ids.pgOut]);
  assert.match(r.recep, /permissão/); assert.match(r.func, /permissão/);
  await page.evaluate((id) => { location.hash = `#/atendimento/${id}`; }, ids.out); await page.waitForSelector("#vista dl.facts");
  assert.equal(await page.$$eval("[data-corrigir-pg]", (l) => l.length), 0, "recepção não vê o botão");
  const depois = await foto(page, ids); assert.deepEqual(depois.pagamentos_reg, antes.pagamentos_reg); await ctx.close();
});

T("pagamento parcial: corrige um dos recebimentos; o outro, o recebido e a situação Parcial não mudam", async () => {
  const { ctx, page, ids } = await aparelho(), antes = await foto(page, ids);
  const segundo = antes.pagamentos_reg.filter((p) => p.atendimento_id === ids.par).find((p) => p.data === HOJE);
  assert.equal(await corrigir(page, segundo.id, "2026-10-21", { dataLida: HOJE, motivo: "Segunda parcela paga em outubro" }), "ok");
  const depois = await foto(page, ids), ps = depois.pagamentos_reg.filter((p) => p.atendimento_id === ids.par);
  assert.deepEqual(ps.map((p) => [p.valor_centavos, p.forma_pagamento, p.data]), [[5000, "Pix", "2026-10-20"], [7000, "Dinheiro", "2026-10-21"]]);
  const a = depois.atendimentos_reg.find((x) => x.id === ids.par); assert.deepEqual([a.valor_recebido_centavos, a.status_pagamento], [12000, "Parcial"]);
  await ctx.close();
});

T("estornos: o estorno não é corrigido; o recebimento não pode ir para depois do estorno que o devolve; antes dele pode", async () => {
  const { ctx, page, ids } = await aparelho(), antes = await foto(page, ids), m = { dataLida: "2026-10-12", motivo: "Tentativa no estorno" };
  assert.match(await corrigir(page, ids.pgEst, "2026-10-11", m), /Estornos continuam sem correção/);
  assert.match(await corrigir(page, ids.pgEstRec, "2026-10-13", { dataLida: "2026-10-10", motivo: "Mover para depois do estorno" }), /estorno deste atendimento ficaria antes/);
  assert.deepEqual(await foto(page, ids), antes, "nada gravado nas recusas");
  assert.equal(await corrigir(page, ids.pgEstRec, "2026-10-09", { dataLida: "2026-10-10", motivo: "Recebido um dia antes" }), "ok");
  const a = (await foto(page, ids)).atendimentos_reg.find((x) => x.id === ids.est), a0 = antes.atendimentos_reg.find((x) => x.id === ids.est);
  assert.deepEqual(a, a0, "recebido, situação e atendimento intactos"); await ctx.close();
});

T("falha transacional: se a auditoria não grava, a data do lançamento não muda; sem a falha, grava", async () => {
  const { ctx, page, ids } = await aparelho(), antes = await foto(page, ids);
  const r = await page.evaluate(async (id) => { const orig = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...a) { if (this.name === "auditoria") throw new DOMException("falha forçada no teste", "UnknownError"); return orig.apply(this, a); };
    try { await (await import("./js/data/financeiro.js")).corrigirDataRecebimento(id, "2026-10-15", { dataLida: "2026-12-20", motivo: "Teste de falha" }); return "aceito"; } catch (e) { return e.message; } finally { IDBObjectStore.prototype.add = orig; } }, ids.pgOut);
  assert.match(r, /falha forçada/); assert.deepEqual(await foto(page, ids), antes, "lançamento e auditoria como antes");
  assert.equal(await corrigir(page, ids.pgOut, "2026-10-15", { dataLida: HOJE, motivo: "Depois da falha" }), "ok"); await ctx.close();
});

T("tela (admin): Corrigir data no atendimento → data, motivo e confirmação; a lista e o histórico mostram a correção; estorno sem botão", async () => {
  const { ctx, page, ids, erros } = await aparelho();
  await page.evaluate((id) => { location.hash = `#/atendimento/${id}`; }, ids.out); await page.waitForSelector("#vista dl.facts");
  assert.equal(await page.$$eval("[data-corrigir-pg]", (l) => l.length), 1);
  await page.click("[data-corrigir-pg]"); await page.waitForSelector('.modal:has(h2:text-is("Corrigir data do recebimento")) #md-campo');
  assert.match(await page.$eval(".modal", (e) => e.innerText), /Recebimento de R\$\s?120,00 \(Pix\) registrado com a data 20\/12\/2026/);
  assert.equal(await page.$eval("#md-campo", (e) => e.max), HOJE, "não aceita data futura");
  await page.fill("#md-campo", "2026-10-15"); await page.click(".modal [data-ok]");
  await page.waitForSelector('.modal:has(h2:text-is("Motivo da correção")) textarea#md-campo'); await page.fill("#md-campo", "Pix recebido no dia do atendimento"); await page.click(".modal [data-ok]");
  await page.waitForSelector('.modal:has(h2:text-is("Confirmar correção"))'); assert.match(await page.$eval(".modal", (e) => e.innerText), /de 20\/12\/2026 para 15\/10\/2026/);
  await page.click(".modal [data-ok]"); await page.waitForFunction(() => !document.querySelector(".modal") && /Data do recebimento corrigida/.test(document.getElementById("alertas").innerText));
  await page.waitForSelector("#vista dl.facts"); const txt = await page.$eval("#vista", (e) => e.innerText);
  assert.match(txt, /15\/10\/2026/); assert.match(txt, /corrigida pelo administrador: 2026-12-20 → 2026-10-15/, "histórico do atendimento mostra a correção");
  const p = await page.evaluate(async (id) => (await (await import("./js/data/database.js")).obter("pagamentos", id)), ids.pgOut); assert.deepEqual([p.data, p.valor_centavos, p.forma_pagamento, p.tipo], ["2026-10-15", 12000, "Pix", "recebimento"]);
  // cancelar no meio não grava
  await page.click("[data-corrigir-pg]"); await page.waitForSelector(".modal #md-campo"); await page.fill("#md-campo", "2026-10-14"); await page.click(".modal [data-no]");
  await page.waitForFunction(() => !document.querySelector(".modal")); assert.equal((await page.evaluate(async (id) => (await (await import("./js/data/database.js")).obter("pagamentos", id)), ids.pgOut)).data, "2026-10-15");
  // atendimento com estorno: botão só no recebimento
  await page.evaluate(() => { location.hash = "#/neutra-cmd003"; }); await page.waitForSelector("#vista .empty-state");
  await page.evaluate((id) => { location.hash = `#/atendimento/${id}`; }, ids.est); await page.waitForFunction(() => document.querySelectorAll("#vista .mini-list li").length === 2);
  assert.equal(await page.$$eval("[data-corrigir-pg]", (l) => l.length), 1); assert.equal(await page.$eval("[data-corrigir-pg]", (b) => b.closest("li").innerText.startsWith("Recebimento")), true);
  assert.deepEqual(erros, []); await ctx.close();
});

T("regressão: a correção de datas inválidas (11.4) continua recusando lançamento com data válida", async () => {
  const { ctx, page, ids } = await aparelho();
  const r = await page.evaluate(async (id) => { try { await (await import("./js/data/financeiro.js")).corrigirDataLancamento(id, "2026-10-15"); return "aceito"; } catch (e) { return e.message; } }, ids.pgOut);
  assert.match(r, /já tem uma data válida/); await ctx.close();
});
