// 11.5 (B2) em Chromium: cadastro rápido de cliente + agendamento numa transação só. Se o agendamento falhar por
// qualquer motivo (conflito, telefone duplicado, data fora da faixa, erro de gravação), não sobra cliente órfã.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, semear, limpar, DADOS } from "./_ambiente.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);

async function preparar() {
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage();
  await abrir(page, srv.url); await configurarAdmin(page); const ids = await semear(page); // atendimento em 2026-11-20 10:00
  return { ctx, page, ids };
}
const contagens = (page) => page.evaluate(async () => { const D = await import("./js/data/database.js"), o = {};
  for (const s of ["clientes", "atendimentos", "pagamentos", "auditoria"]) o[s] = await D.contar(s); return o; });
const clientesCom = (page, nome) => page.evaluate(async (n) => (await (await import("./js/data/database.js")).ler("clientes")).filter((c) => c.nome === n).length, nome);
async function preencher(page, { nome, tel, data = "2026-11-20", hora = "14:00", recebido = null }) {
  await page.evaluate(() => { location.hash = "#/atendimento/novo"; }); await page.waitForSelector("#f-at #toggle-nova");
  await page.click("#toggle-nova"); await page.fill("#f-at [name=novo_nome]", nome); await page.fill("#f-at [name=novo_tel]", tel);
  await page.fill("#data", data); await page.fill("#inicio", hora); await page.fill("#servico", "Corte"); await page.fill("#valor", "80,00"); await page.selectOption("#forma", "Pix");
  if (recebido) { await page.selectOption("#stpg", "Parcial"); await page.fill("#valor-rec", recebido); }
}
const novaPorApi = (page, d, nova) => page.evaluate(async ([d, nova]) => { const Ag = await import("./js/data/agenda.js");
  try { return { id: await Ag.salvar({ data: "2026-11-20", horario_agendado: "15:00", servico: "Corte", valor_centavos: 8000, forma_pagamento: Ag.FORMAS[0], ...d }, d.rec || 0, { novaCliente: nova }) }; } catch (e) { return { erro: e.message }; } }, [d, nova]);

T("B2: cliente nova + agendamento + recebido inicial: tudo gravado junto, com auditoria", async () => {
  const { ctx, page } = await preparar(), antes = await contagens(page);
  await preencher(page, { nome: "Cliente Nova Ok", tel: "(11) 91234-0001", recebido: "20,00" }); await page.click("#f-at button[type=submit]");
  await page.waitForFunction(() => location.hash.startsWith("#/agenda"), null, { timeout: 10000 });
  const depois = await contagens(page);
  assert.deepEqual([depois.clientes - antes.clientes, depois.atendimentos - antes.atendimentos, depois.pagamentos - antes.pagamentos], [1, 1, 1]);
  const r = await page.evaluate(async () => { const D = await import("./js/data/database.js"), c = (await D.ler("clientes")).find((x) => x.nome === "Cliente Nova Ok"), a = (await D.ler("atendimentos")).find((x) => x.cliente_id === c.id), au = (await D.ler("auditoria")).map((x) => x.resumo);
    return { aCli: a.cliente_id === c.id, rec: a.valor_recebido_centavos, audCli: au.some((x) => x === "Cliente cadastrada: Cliente Nova Ok"), audAg: au.some((x) => /^Agendamento criado: Corte em 2026-11-20 às 14:00/.test(x)) }; });
  assert.deepEqual(r, { aCli: true, rec: 2000, audCli: true, audAg: true });
  await ctx.close();
});

T("B2: conflito de horário pela tela — nenhuma cliente órfã, nenhum agendamento, a tela continua com o texto", async () => {
  const { ctx, page } = await preparar(), antes = await contagens(page);
  await preencher(page, { nome: "Cliente Conflito", tel: "(11) 91234-0002", hora: "10:00" }); await page.click("#f-at button[type=submit]");
  await page.waitForSelector("#alertas .alert.erro"); assert.match(await page.textContent("#alertas .alert.erro"), /Conflito de horário/);
  assert.deepEqual(await contagens(page), antes, "nada gravado (nem auditoria)"); assert.equal(await clientesCom(page, "Cliente Conflito"), 0);
  assert.equal(await page.inputValue("#f-at [name=novo_nome]"), "Cliente Conflito");
  // corrigido o horário, grava uma cliente só (a tentativa anterior não deixou nada)
  await page.fill("#inicio", "16:00"); await page.click("#f-at button[type=submit]"); await page.waitForFunction(() => location.hash.startsWith("#/agenda"), null, { timeout: 10000 });
  assert.equal(await clientesCom(page, "Cliente Conflito"), 1);
  await ctx.close();
});

T("B2: telefone já cadastrado — mesma regra de sempre (recusa), nada gravado", async () => {
  const { ctx, page } = await preparar(), antes = await contagens(page);
  await preencher(page, { nome: "Cliente Telefone Repetido", tel: DADOS.telefone }); await page.click("#f-at button[type=submit]");
  await page.waitForSelector("#alertas .alert.erro"); assert.match(await page.textContent("#alertas .alert.erro"), /Já existe uma cliente com este telefone/);
  assert.deepEqual(await contagens(page), antes);
  await ctx.close();
});

T("B2: data fora da faixa e dados da cliente inválidos — recusado antes de gravar qualquer coisa", async () => {
  const { ctx, page } = await preparar(), antes = await contagens(page);
  const r1 = await novaPorApi(page, { data: "1990-01-01" }, { nome: "Cliente Data Ruim", telefone: "(11) 91234-0003" });
  assert.ok(r1.erro, "recusado"); assert.equal(await clientesCom(page, "Cliente Data Ruim"), 0);
  const r2 = await novaPorApi(page, {}, { nome: "X", telefone: "1" }); assert.ok(r2.erro, "cliente inválida recusada");
  const r3 = await novaPorApi(page, { id: 1 }, { nome: "Cliente Em Edição", telefone: "(11) 91234-0009" }); assert.match(r3.erro, /só vale para um novo agendamento/);
  assert.deepEqual(await contagens(page), antes);
  await ctx.close();
});

T("B2: falha forçada ao gravar o atendimento ou o recebido — a cliente não fica gravada; sem a falha, grava uma só", async () => {
  const { ctx, page } = await preparar(), antes = await contagens(page);
  for (const store of ["atendimentos", "pagamentos"]) {
    await page.evaluate((s) => { const orig = IDBObjectStore.prototype.add; window.__addOriginal = orig;
      IDBObjectStore.prototype.add = function (...a) { if (this.name === s) throw new DOMException("falha forçada no teste", "UnknownError"); return orig.apply(this, a); }; }, store);
    const r = await novaPorApi(page, { rec: 1000 }, { nome: "Cliente Falha Forçada", telefone: "(11) 91234-0004" });
    await page.evaluate(() => { IDBObjectStore.prototype.add = window.__addOriginal; });
    assert.match(r.erro || "", /falha forçada/, `${store}: a falha chegou a quem chamou`);
    assert.deepEqual(await contagens(page), antes, `${store}: nada gravado (cliente, atendimento, pagamento, auditoria)`);
  }
  const ok = await novaPorApi(page, { rec: 1000 }, { nome: "Cliente Falha Forçada", telefone: "(11) 91234-0004" });
  assert.ok(ok.id, "sem a falha, grava"); assert.equal(await clientesCom(page, "Cliente Falha Forçada"), 1);
  await ctx.close();
});

T("B2: cliente já cadastrada continua como antes (sem cadastro rápido)", async () => {
  const { ctx, page, ids } = await preparar(), antes = await contagens(page);
  const r = await novaPorApi(page, { cliente_id: ids.cid, horario_agendado: "17:00" }, null);
  assert.ok(r.id); const d = await contagens(page); assert.equal(d.clientes, antes.clientes); assert.equal(d.atendimentos, antes.atendimentos + 1);
  const semCliente = await novaPorApi(page, { horario_agendado: "18:00" }, null); assert.match(semCliente.erro, /Selecione uma cliente/);
  await ctx.close();
});
