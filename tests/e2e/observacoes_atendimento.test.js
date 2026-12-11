// 11.6.0 em Chromium — observações registradas DEPOIS de concluir o atendimento.
// Formulários de agendamento sem Observações (e sem apagar as antigas); Concluir → Realizado gravado → modal; salvar
// grava só "observacoes" do mesmo atendimento, com auditoria e versão conferida; cancelar/Escape/fechar não grava nem
// desfaz a conclusão; permissões, sessão, conflito e falhas sem gravação parcial.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, entrar, semear, limpar } from "./_ambiente.js";
import { clicarNoMenu } from "./_cartoes.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador, timeout: 180000 }, fn);
const TEXTO = "Produto X utilizado.\nProcedimento realizado conforme planejado.";

async function aparelho() {
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage(), erros = [];
  page.on("pageerror", (e) => erros.push(e.message));
  await abrir(page, srv.url); await configurarAdmin(page); const ids = await semear(page);
  return { ctx, page, erros, ids };
}
/** Atendimento novo (horário livre), levado até a situação pedida; "antigas" = observações gravadas como uma versão anterior faria. */
const criar = (page, { hora, situacao = "Em atendimento", antigas = null }) => page.evaluate(async ({ hora, situacao, antigas }) => {
  const Ag = await import("./js/data/agenda.js"), D = await import("./js/data/database.js"), cid = (await D.ler("clientes"))[0].id;
  const id = await Ag.salvar({ cliente_id: cid, data: "2026-11-21", horario_agendado: hora, servico: "Corte", valor_centavos: 8000, forma_pagamento: Ag.FORMAS[0] });
  for (const s of ["Confirmado", "Em atendimento", "Realizado"]) { if (Ag.STATUS.indexOf(s) > Ag.STATUS.indexOf(situacao)) break; await Ag.mudarStatus(id, s); }
  if (antigas !== null) await D.transacao(["atendimentos"], "readwrite", async (t) => { const a = await t.atendimentos.get(id); a.observacoes = antigas; await t.atendimentos.salvar(a); });
  return id;
}, { hora, situacao, antigas });
const reg = (page, id) => page.evaluate(async (id) => (await import("./js/data/database.js")).obter("atendimentos", id), id);
const audObs = (page, id) => page.evaluate(async (id) => (await (await import("./js/data/database.js")).ler("auditoria")).filter((a) => a.entidade === "atendimento" && a.entidade_id === id && a.campo === "observacoes")
  .map((a) => ({ acao: a.acao, anterior: a.valor_anterior, novo: a.valor_novo, usuario: a.usuario, quando: !!a.quando })), id);
async function detalhe(page, id) { await page.evaluate((h) => { location.hash = h; }, `#/atendimento/${id}`); await page.waitForSelector(`#vista [data-status^="${id}:"], #vista h1`); await page.waitForTimeout(150); }
const COMPARACAO = '.modal:has(h2:text-is("Observações alteradas em outra aba"))';
const textosComparacao = (page) => page.$$eval(`${COMPARACAO} textarea[readonly]`, (l) => l.map((t) => t.value));
const modalObs = (page) => page.waitForSelector('.modal:has(h2:text-is("Observações do atendimento")) #md-campo', { timeout: 10000 });
async function semModalObs(page, ms = 700) { await page.waitForTimeout(ms); assert.equal(await page.$('.modal:has(h2:text-is("Observações do atendimento"))'), null, "o modal de observações não deveria abrir"); }

T("formulários de novo agendamento, edição e remarcação não têm Observações; editar/remarcar preserva a observação antiga", async () => {
  const { ctx, page, ids, erros } = await aparelho();
  for (const rota of ["#/atendimento/novo", `#/atendimento/novo?cliente=${ids.cid}`, `#/atendimento/${ids.aid}/editar`]) {
    await page.evaluate((h) => { location.hash = h; }, rota); await page.waitForSelector("#f-at");
    assert.equal(await page.$$eval('#f-at [name="observacoes"], #f-at textarea', (l) => l.length), 0, `${rota}: sem campo de observações`);
    assert.doesNotMatch(await page.textContent("#f-at"), /Observações/, `${rota}: sem o rótulo`);
  }
  const id = await criar(page, { hora: "14:00", situacao: "Confirmado", antigas: "Observação antiga — não pode sumir" });
  // remarcar pela tela: data, horário e serviço
  await page.evaluate((h) => { location.hash = h; }, `#/atendimento/${id}/editar`); await page.waitForSelector("#f-at");
  await page.fill("#data", "2026-11-22"); await page.fill("#inicio", "15:30"); await page.fill("#servico", "Escova remarcada");
  await page.click("#f-at button[type=submit]"); await page.waitForFunction((i) => location.hash === `#/atendimento/${i}`, id);
  let a = await reg(page, id);
  assert.deepEqual([a.data, a.horario_agendado, a.servico, a.observacoes], ["2026-11-22", "15:30", "Escova remarcada", "Observação antiga — não pode sumir"]);
  assert.ok((await page.textContent("#vista")).includes("Observação antiga — não pode sumir"), "continua na tela do atendimento");
  // editar só um campo, e uma chamada direta com observações no objeto: o agendamento não grava observações
  await page.evaluate(async (id) => { const Ag = await import("./js/data/agenda.js"), x = await Ag.obter(id); await Ag.salvar({ ...x, valor_centavos: 9000, observacoes: "" }); }, id);
  a = await reg(page, id); assert.equal(a.valor_centavos, 9000); assert.equal(a.observacoes, "Observação antiga — não pode sumir");
  // novo agendamento começa com observações vazias
  const novo = await criar(page, { hora: "17:00", situacao: "Agendado" }); assert.equal((await reg(page, novo)).observacoes, "");
  assert.deepEqual(erros, []);
  await ctx.close();
});

T("Concluir → Realizado gravado → modal → salvar grava só as observações do mesmo atendimento, com uma auditoria; tela mostra o texto", async () => {
  const { ctx, page, erros } = await aparelho();
  const id = await criar(page, { hora: "14:00" }), antes = await reg(page, id);
  await detalhe(page, id); await page.click(`[data-status="${id}:Realizado"]`);
  const campo = await modalObs(page);
  const concluido = await reg(page, id); assert.equal(concluido.status_atendimento, "Realizado", "o modal só abriu depois da conclusão gravada");
  assert.equal(await campo.evaluate((e) => [e.tagName, e.getAttribute("maxlength")].join()), "TEXTAREA,2000");
  assert.equal(await page.textContent(".modal [data-ok]"), "Salvar observações");
  await campo.fill(TEXTO); await page.click(".modal [data-ok]");
  await page.waitForFunction((t) => document.querySelector("#vista")?.textContent.includes(t.split("\n")[0]), TEXTO);
  const depois = await reg(page, id);
  assert.equal(depois.observacoes, TEXTO, "texto exato no mesmo atendimento");
  const { observacoes: _o1, ...restoDepois } = depois, { observacoes: _o2, ...restoConcluido } = concluido;
  assert.deepEqual(restoDepois, restoConcluido, "salvar observações não mexe em nenhum outro campo (nem atualizado_em)");
  for (const k of ["cliente_id", "data", "horario_agendado", "servico", "valor_centavos", "forma_pagamento"]) assert.deepEqual(depois[k], antes[k], `campo ${k} igual ao de antes da conclusão`);
  assert.deepEqual(await audObs(page, id), [{ acao: "edicao", anterior: "", novo: TEXTO, usuario: "Admin Teste", quando: true }], "exatamente uma auditoria");
  await page.evaluate(() => { location.hash = "#/agenda"; }); await page.waitForSelector("#vista h1"); await detalhe(page, id);
  assert.ok((await page.textContent("#vista")).includes("Procedimento realizado conforme planejado."), "detalhes mostram o texto depois de sair e voltar");
  assert.deepEqual(erros, []);
  await ctx.close();
});

T("cancelar, Escape e clicar fora: atendimento continua Realizado e a observação anterior fica intacta (sem auditoria)", async () => {
  const { ctx, page } = await aparelho();
  for (const [hora, fechar] of [["13:00", "cancelar"], ["14:00", "escape"], ["15:00", "fora"]]) {
    const id = await criar(page, { hora, antigas: "Anterior " + hora });
    await detalhe(page, id); await page.click(`[data-status="${id}:Realizado"]`); const campo = await modalObs(page);
    assert.equal(await campo.inputValue(), "Anterior " + hora, "o modal começa com o texto já gravado");
    await campo.fill("NÃO deve ser gravado");
    if (fechar === "cancelar") await page.click(".modal [data-no]"); else if (fechar === "escape") await page.keyboard.press("Escape"); else await page.mouse.click(5, 5);
    await page.waitForFunction(() => !document.querySelector(".modal"));
    const a = await reg(page, id);
    assert.equal(a.status_atendimento, "Realizado", `${fechar}: conclusão mantida`); assert.equal(a.observacoes, "Anterior " + hora, `${fechar}: nada gravado`);
    assert.deepEqual(await audObs(page, id), [], `${fechar}: sem auditoria de observações`);
  }
  await ctx.close();
});

T("texto vazio salvo de propósito, texto idêntico sem auditoria, HTML/JavaScript tratados como texto", async () => {
  const { ctx, page, erros } = await aparelho();
  // vazio de propósito
  let id = await criar(page, { hora: "13:00", antigas: "Apagar de propósito" });
  await detalhe(page, id); await page.click(`[data-status="${id}:Realizado"]`); let campo = await modalObs(page);
  await campo.fill(""); await page.click(".modal [data-ok]"); await page.waitForFunction(() => !document.querySelector(".modal"));
  await page.waitForTimeout(300); assert.equal((await reg(page, id)).observacoes, "");
  assert.deepEqual(await audObs(page, id), [{ acao: "edicao", anterior: "Apagar de propósito", novo: "", usuario: "Admin Teste", quando: true }]);
  // idêntico
  id = await criar(page, { hora: "14:00", antigas: "Igual" });
  await detalhe(page, id); await page.click(`[data-status="${id}:Realizado"]`); campo = await modalObs(page);
  await page.click(".modal [data-ok]"); await page.waitForFunction(() => !document.querySelector(".modal")); await page.waitForTimeout(300);
  assert.equal((await reg(page, id)).observacoes, "Igual"); assert.deepEqual(await audObs(page, id), [], "sem auditoria desnecessária");
  // HTML/JavaScript: gravado como texto, nada executa (no modal que já começa com ele, e na tela)
  const mal = `<img src=x onerror="document.documentElement.dataset.xss='obs'"><script>document.documentElement.dataset.xss='s'</script>`;
  id = await criar(page, { hora: "15:00", antigas: mal });
  await detalhe(page, id); await page.click(`[data-status="${id}:Realizado"]`); campo = await modalObs(page);
  assert.equal(await campo.inputValue(), mal, "modal mostra o texto cru, sem interpretar");
  await campo.fill(mal + " e mais"); await page.click(".modal [data-ok]"); await page.waitForFunction(() => !document.querySelector(".modal"));
  await page.waitForFunction(() => document.querySelector("#vista")?.textContent.includes("e mais"));
  assert.equal(await page.evaluate(() => document.documentElement.dataset.xss || null), null, "nada executou");
  assert.equal(await page.$$eval('#vista img[src="x"]', (l) => l.length), 0);
  assert.equal((await reg(page, id)).observacoes, mal + " e mais");
  assert.deepEqual(erros, []);
  await ctx.close();
});

T("limite de 2000 caracteres: o campo limita a digitação e a camada de dados recusa mais que isso sem gravar", async () => {
  const { ctx, page } = await aparelho();
  const id = await criar(page, { hora: "14:00" });
  await detalhe(page, id); await page.click(`[data-status="${id}:Realizado"]`); const campo = await modalObs(page);
  await campo.fill("a".repeat(1995)); await campo.press("End"); await page.keyboard.type("bcdefghij");
  assert.equal((await campo.inputValue()).length, 2000, "a digitação para em 2000");
  await page.click(".modal [data-ok]"); await page.waitForFunction(() => !document.querySelector(".modal")); await page.waitForTimeout(300);
  assert.equal((await reg(page, id)).observacoes.length, 2000);
  const r = await page.evaluate(async (id) => { const Ag = await import("./js/data/agenda.js"), C = await import("./js/data/concorrencia.js"), D = await import("./js/data/database.js"), a = await D.obter("atendimentos", id);
    try { await Ag.registrarObservacoes(id, "z".repeat(2001), { versaoLida: C.versaoDoRegistro("atendimentos", a) }); return "gravou"; } catch (e) { return e.message; } }, id);
  assert.match(r, /até 2000 caracteres/); assert.equal((await reg(page, id)).observacoes, "a".repeat(1995) + "bcdef");
  await ctx.close();
});

T("falha ao concluir: modal não abre; outras situações (Confirmar, Iniciar, Falta, Cancelar) não abrem o modal", async () => {
  const { ctx, page } = await aparelho();
  // falha forçada ao gravar o atendimento na conclusão
  const id = await criar(page, { hora: "13:00" });
  await detalhe(page, id);
  await page.evaluate(() => { const orig = IDBObjectStore.prototype.put; window.__put = orig; IDBObjectStore.prototype.put = function (...a) { if (this.name === "atendimentos") throw new DOMException("falha forçada", "UnknownError"); return orig.apply(this, a); }; });
  await page.click(`[data-status="${id}:Realizado"]`); await page.waitForSelector("#alertas .alert.erro");
  await page.evaluate(() => { IDBObjectStore.prototype.put = window.__put; });
  await semModalObs(page); assert.equal((await reg(page, id)).status_atendimento, "Em atendimento", "nada gravado");
  // Confirmar e Iniciar
  const outro = await criar(page, { hora: "14:00", situacao: "Agendado" });
  // 11.12.0 (B8, H3): Confirmar, Falta e Cancelar ficam no "Mais ações" do cartão. Estes atendimentos são de 2026-11-21
  // (data passada): são pendências, a ação à vista é «Foi realizado» e Iniciar também fica no "Mais ações". Como Iniciar
  // existe antes e depois de confirmar, a tela redesenhada é reconhecida pelo sumiço de Confirmar.
  await detalhe(page, outro); await clicarNoMenu(page, `[data-status="${outro}:Confirmado"]`); await page.waitForFunction((i) => !document.querySelector(`[data-status="${i}:Confirmado"]`), outro); await semModalObs(page);
  await clicarNoMenu(page, `[data-status="${outro}:Em atendimento"]`); await page.waitForFunction((i) => !document.querySelector(`[data-status="${i}:Em atendimento"]`), outro); await semModalObs(page);
  // Falta e Cancelar (este com a confirmação que já existia)
  const f = await criar(page, { hora: "15:00", situacao: "Agendado" }), c = await criar(page, { hora: "16:00", situacao: "Agendado" });
  await detalhe(page, f); await clicarNoMenu(page, `[data-status="${f}:Falta"]`); await page.waitForFunction((i) => !document.querySelector(`[data-status="${i}:Falta"]`), f); await semModalObs(page);
  await detalhe(page, c); await clicarNoMenu(page, `[data-status="${c}:Cancelado"]`); await page.waitForSelector(".modal [data-ok]"); await page.click(".modal [data-ok]");
  await page.waitForFunction((i) => !document.querySelector(`[data-status="${i}:Cancelado"]`), c); await semModalObs(page);
  assert.deepEqual([(await reg(page, outro)).status_atendimento, (await reg(page, f)).status_atendimento, (await reg(page, c)).status_atendimento], ["Em atendimento", "Falta", "Cancelado"]);
  await ctx.close();
});

T("permissões e sessão: funcionário (agenda.andamento) conclui e registra; sem permissão não grava; sessão encerrada no meio não grava", async () => {
  const { ctx, page } = await aparelho();
  await page.evaluate(async () => (await import("./js/data/usuarios.js")).criar({ nome: "Func Teste", usuario: "func", perfil: "funcionario", senha: "senha-func-123" }));
  const id1 = await criar(page, { hora: "13:00" }), id2 = await criar(page, { hora: "14:00" });
  const B = await ctx.newPage(); await abrir(B, srv.url); await B.waitForSelector('form#f input[name="senha"]');
  await B.fill('input[name="usuario"]', "func"); await B.fill('input[name="senha"]', "senha-func-123"); await B.click('form#f button[type="submit"]'); await B.waitForSelector("#vista");
  // funcionário conclui e registra pela tela
  await detalhe(B, id1); await B.click(`[data-status="${id1}:Realizado"]`); let campo = await modalObs(B);
  await campo.fill("Registrado pelo funcionário"); await B.click(".modal [data-ok]"); await B.waitForFunction(() => !document.querySelector(".modal")); await B.waitForTimeout(300);
  assert.equal((await reg(page, id1)).observacoes, "Registrado pelo funcionário"); assert.equal((await audObs(page, id1))[0].usuario, "Func Teste");
  // sem permissão (sem sessão): a camada de dados recusa
  const semPerm = await page.evaluate(async (id) => { const D = await import("./js/data/database.js"), Ag = await import("./js/data/agenda.js"), C = await import("./js/data/concorrencia.js"), a = await D.obter("atendimentos", id), antes = D.sessao.usuario;
    D.sessao.usuario = null; try { await Ag.registrarObservacoes(id, "sem permissão", { versaoLida: C.versaoDoRegistro("atendimentos", a) }); return "gravou"; } catch (e) { return e.message; } finally { D.sessao.usuario = antes; } }, id1);
  assert.match(semPerm, /permissão/); assert.equal((await reg(page, id1)).observacoes, "Registrado pelo funcionário");
  // sessão encerrada entre a conclusão e o salvamento: nada gravado, volta ao login
  await detalhe(B, id2); await B.click(`[data-status="${id2}:Realizado"]`); campo = await modalObs(B); await campo.fill("Depois de desativado");
  const fid = await page.evaluate(async () => (await (await import("./js/data/usuarios.js")).listar()).find((u) => u.usuario === "func").id);
  await page.evaluate(async (fid) => (await import("./js/data/usuarios.js")).alternar(fid), fid);
  await B.click(".modal [data-ok]"); await B.waitForSelector('form#f input[name="senha"]', { timeout: 30000 });
  assert.equal((await reg(page, id2)).observacoes, ""); assert.deepEqual(await audObs(page, id2), []);
  await ctx.close();
});

T("inexistente, situação diferente de Realizado, versão desatualizada (conflito pela tela) e falha forçada: nada gravado nem auditado", async () => {
  const { ctx, page } = await aparelho();
  const r = await page.evaluate(async () => { const Ag = await import("./js/data/agenda.js"), D = await import("./js/data/database.js"), C = await import("./js/data/concorrencia.js"), cid = (await D.ler("clientes"))[0].id;
    const tenta = async (id, v) => { try { await Ag.registrarObservacoes(id, "x", { versaoLida: v }); return "gravou"; } catch (e) { return e.codigo || e.message; } };
    const id = await Ag.salvar({ cliente_id: cid, data: "2026-11-21", horario_agendado: "09:00", servico: "Corte", valor_centavos: 5000, forma_pagamento: Ag.FORMAS[0] });
    await Ag.mudarStatus(id, "Confirmado"); const conf = await D.obter("atendimentos", id);
    return { inexistente: await tenta(999999, "v"), naoRealizado: await tenta(id, C.versaoDoRegistro("atendimentos", conf)), obs: (await D.obter("atendimentos", id)).observacoes }; });
  assert.equal(r.inexistente, "Atendimento não encontrado."); assert.match(r.naoRealizado, /só podem ser registradas em atendimento realizado/); assert.equal(r.obs, "");
  // conflito pela tela: outra aba altera o atendimento com o modal aberto
  const id = await criar(page, { hora: "14:00", antigas: "Antes do conflito" });
  const B = await ctx.newPage(); await abrir(B, srv.url); await entrar(B);
  await detalhe(page, id); await page.click(`[data-status="${id}:Realizado"]`); const campo = await modalObs(page); await campo.fill("Da aba atrasada");
  await B.evaluate(async (id) => { const Ag = await import("./js/data/agenda.js"), a = await Ag.obter(id); await Ag.salvar({ ...a, servico: "Alterado na outra aba" }); }, id);
  await page.click(".modal [data-ok]");
  // 2ª rodada: o conflito abre a comparação (rascunho preservado) em vez de fechar com um aviso
  await page.waitForSelector(COMPARACAO, { timeout: 10000 });
  assert.match(await page.textContent(COMPARACAO), /alterado em outra aba\. Nada foi salvo\./);
  await page.click(`${COMPARACAO} [data-no]`); assert.equal(await (await modalObs(page)).inputValue(), "Da aba atrasada", "voltou ao editor com o rascunho");
  await page.click(".modal [data-no]"); await page.waitForFunction(() => !document.querySelector(".modal"));
  let a = await reg(page, id); assert.deepEqual([a.observacoes, a.servico, a.status_atendimento], ["Antes do conflito", "Alterado na outra aba", "Realizado"], "nada sobrescrito");
  assert.deepEqual(await audObs(page, id), []);
  // falha forçada na auditoria: a transação é desfeita inteira (observações não mudam)
  const f = await page.evaluate(async (id) => { const Ag = await import("./js/data/agenda.js"), D = await import("./js/data/database.js"), C = await import("./js/data/concorrencia.js"), x = await D.obter("atendimentos", id);
    const orig = IDBObjectStore.prototype.add; IDBObjectStore.prototype.add = function (...a) { if (this.name === "auditoria") throw new DOMException("falha forçada", "UnknownError"); return orig.apply(this, a); };
    try { await Ag.registrarObservacoes(id, "Nunca gravado", { versaoLida: C.versaoDoRegistro("atendimentos", x) }); return "gravou"; } catch (e) { return e.message; } finally { IDBObjectStore.prototype.add = orig; } }, id);
  assert.match(f, /falha forçada/); a = await reg(page, id); assert.equal(a.observacoes, "Antes do conflito"); assert.deepEqual(await audObs(page, id), []);
  await ctx.close();
});

T("os outros modais continuam iguais: campo de uma linha (Enter confirma, Escape devolve null) e confirmação; no texto multilinha, Enter quebra linha", async () => {
  const { ctx, page } = await aparelho();
  const um = page.evaluate(async () => (await import("./js/ui/util.js")).pedir("Teste", { tipo: "text", valor: "abc" }));
  await page.waitForSelector(".modal input#md-campo"); await page.keyboard.press("End"); await page.keyboard.type("d"); await page.keyboard.press("Enter"); assert.equal(await um, "abcd");
  const esc = page.evaluate(async () => (await import("./js/ui/util.js")).pedir("Teste", { tipo: "password" }));
  await page.waitForSelector(".modal input#md-campo[type=password]"); await page.keyboard.press("Escape"); assert.equal(await esc, null);
  const conf = page.evaluate(async () => (await import("./js/ui/util.js")).confirmar("Confirmar algo?"));
  await page.waitForSelector(".modal [data-ok]"); await page.click(".modal [data-ok]"); assert.equal(await conf, true);
  const multi = page.evaluate(async () => (await import("./js/ui/util.js")).pedir("Multi", { tipo: "textarea", maxlength: 50 }));
  await page.waitForSelector(".modal textarea#md-campo"); await page.keyboard.type("linha 1"); await page.keyboard.press("Enter"); await page.keyboard.type("linha 2");
  assert.ok(await page.$(".modal"), "Enter não fechou"); await page.keyboard.press("Tab"); assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-no")), true, "Tab segue para os botões");
  await page.click(".modal [data-ok]"); assert.equal(await multi, "linha 1\nlinha 2");
  await ctx.close();
});

// ---------- 11.6.0 (2ª rodada): editar depois da conclusão; conflito sem perder o rascunho ----------
const acaoObs = (page) => page.$eval("#vista [data-obs]", (b) => b.textContent).catch(() => null);

T("tela do atendimento: Registrar/Editar observações só em Realizado; abre preenchido, grava no mesmo atendimento, mostra na hora, sem mudar a situação; auditoria correta; idêntico sem auditoria", async () => {
  const { ctx, page, erros } = await aparelho();
  const sem = await criar(page, { hora: "13:00", situacao: "Realizado" }), com = await criar(page, { hora: "14:00", situacao: "Realizado", antigas: "Texto existente" }), emAndamento = await criar(page, { hora: "15:00" });
  await detalhe(page, sem); assert.equal(await acaoObs(page), "Registrar observações");
  await detalhe(page, emAndamento); assert.equal(await acaoObs(page), null, "não realizado: sem a ação");
  await detalhe(page, com); assert.equal(await acaoObs(page), "Editar observações");
  const antes = await reg(page, com);
  await page.click("#vista [data-obs]"); const campo = await modalObs(page);
  assert.equal(await campo.inputValue(), "Texto existente", "abre com o conteúdo atual");
  await campo.fill("Texto existente\nComplemento posterior"); await page.click(".modal [data-ok]");
  await page.waitForFunction(() => document.querySelector("#vista")?.textContent.includes("Complemento posterior"), null, { timeout: 10000 });
  const depois = await reg(page, com), { observacoes: o1, ...r1 } = depois, { observacoes: o2, ...r2 } = antes;
  assert.equal(o1, "Texto existente\nComplemento posterior"); assert.deepEqual(r1, r2, "nenhum outro campo mudou (situação continua Realizado, atualizado_em igual)");
  assert.deepEqual(await audObs(page, com), [{ acao: "edicao", anterior: "Texto existente", novo: "Texto existente\nComplemento posterior", usuario: "Admin Teste", quando: true }]);
  // idêntico: abre e salva sem mudar → sem auditoria nova
  await page.click("#vista [data-obs]"); await modalObs(page); await page.click(".modal [data-ok]"); await page.waitForFunction(() => !document.querySelector(".modal")); await page.waitForTimeout(400);
  assert.equal((await audObs(page, com)).length, 1, "texto idêntico não gera auditoria");
  // registrar pela primeira vez (sem observações)
  await detalhe(page, sem); await page.click("#vista [data-obs]"); const c2 = await modalObs(page); assert.equal(await c2.inputValue(), "");
  await c2.fill("Primeiro registro"); await page.click(".modal [data-ok]"); await page.waitForFunction(() => document.querySelector("#vista [data-obs]")?.textContent === "Editar observações", null, { timeout: 10000 });
  assert.equal((await reg(page, sem)).observacoes, "Primeiro registro"); assert.equal((await reg(page, sem)).status_atendimento, "Realizado");
  // cancelar pela tela também não grava
  await page.click("#vista [data-obs]"); await (await modalObs(page)).fill("não gravar"); await page.keyboard.press("Escape"); await page.waitForFunction(() => !document.querySelector(".modal"));
  assert.equal((await reg(page, sem)).observacoes, "Primeiro registro");
  assert.deepEqual(erros, []);
  await ctx.close();
});

T("permissões da ação: funcionário (agenda.andamento) vê e grava; perfil sem permissão não vê a ação nem grava direto", async () => {
  const { ctx, page } = await aparelho();
  const id = await criar(page, { hora: "13:00", situacao: "Realizado", antigas: "Original" });
  await page.evaluate(async () => { const U = await import("./js/data/usuarios.js"), D = await import("./js/data/database.js");
    await U.criar({ nome: "Func Teste", usuario: "func", perfil: "funcionario", senha: "senha-func-123" });
    const h = await U.hashSenha("senha-visit-123"); // perfil que não existe em permissoes.js: nenhuma permissão
    await D.transacao(["usuarios"], "readwrite", (t) => t.usuarios.adicionar({ usuario: "visit", nome: "Sem Permissão", perfil: "visitante", senha_hash: h, ativo: 1, criado_em: "x" })); });
  const logar = async (usuario, senha) => { const P = await ctx.newPage(); await abrir(P, srv.url); await P.waitForSelector('form#f input[name="senha"]');
    await P.fill('input[name="usuario"]', usuario); await P.fill('input[name="senha"]', senha); await P.click('form#f button[type="submit"]'); await P.waitForSelector("#vista"); return P; };
  const F = await logar("func", "senha-func-123");
  await detalhe(F, id); assert.equal(await acaoObs(F), "Editar observações");
  await F.click("#vista [data-obs]"); await (await modalObs(F)).fill("Pelo funcionário"); await F.click(".modal [data-ok]");
  await F.waitForFunction(() => document.querySelector("#vista")?.textContent.includes("Pelo funcionário"), null, { timeout: 10000 });
  assert.equal((await audObs(page, id)).pop().usuario, "Func Teste");
  const X = await logar("visit", "senha-visit-123");
  await X.evaluate((h) => { location.hash = h; }, `#/atendimento/${id}`); await X.waitForTimeout(800);
  assert.equal(await X.$("#vista [data-obs]"), null, "sem permissão: a tela do atendimento nem abre (e não há ação)");
  const r = await X.evaluate(async (id) => { const Ag = await import("./js/data/agenda.js"), D = await import("./js/data/database.js"), C = await import("./js/data/concorrencia.js"), a = await D.obter("atendimentos", id);
    try { await Ag.registrarObservacoes(id, "invasão", { versaoLida: C.versaoDoRegistro("atendimentos", a) }); return "gravou"; } catch (e) { return e.message; } }, id);
  assert.match(r, /permissão/); assert.equal((await reg(page, id)).observacoes, "Pelo funcionário");
  await ctx.close();
});

T("conflito real: rascunho longo preservado, comparação com o salvo, voltar ao editor, 2º conflito detectado, substituição só com confirmação explícita e com a versão mais recente", async () => {
  const { ctx, page, erros } = await aparelho();
  const id = await criar(page, { hora: "13:00", situacao: "Realizado", antigas: "Original" });
  const B = await ctx.newPage(); await abrir(B, srv.url); await entrar(B);
  const outraAba = (fn, arg) => B.evaluate(fn, arg);
  const rascunho = "Rascunho longo — " + "detalhe do procedimento. ".repeat(60).trim();
  await detalhe(page, id); await page.click("#vista [data-obs]"); await (await modalObs(page)).fill(rascunho);
  // a outra aba grava observações (pela operação oficial)
  await outraAba(async (id) => { const Ag = await import("./js/data/agenda.js"), C = await import("./js/data/concorrencia.js"), D = await import("./js/data/database.js"), a = await D.obter("atendimentos", id);
    await Ag.registrarObservacoes(id, "Salvo pela outra aba", { versaoLida: C.versaoDoRegistro("atendimentos", a) }); }, id);
  await page.click(".modal [data-ok]");
  await page.waitForSelector(COMPARACAO, { timeout: 10000 });
  assert.match(await page.textContent(COMPARACAO), /alterado em outra aba\. Nada foi salvo\./, "aviso de conflito");
  assert.deepEqual(await textosComparacao(page), ["Salvo pela outra aba", rascunho], "mostra o salvo agora e o rascunho");
  assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-no")), true, "foco começa em Voltar ao editor (Enter não substitui)");
  assert.equal((await reg(page, id)).observacoes, "Salvo pela outra aba", "o salvo pela outra aba continua intacto");
  // voltar ao editor: rascunho preservado
  await page.click(`${COMPARACAO} [data-no]`); const campo = await modalObs(page);
  assert.equal(await campo.inputValue(), rascunho, "rascunho de volta no editor"); assert.match(await page.textContent(".modal"), /Seu texto foi preservado/);
  // salvar de novo sem confirmar: a comparação aparece de novo (nada gravado por cima)
  await page.click(".modal [data-ok]"); await page.waitForSelector(COMPARACAO); assert.equal((await reg(page, id)).observacoes, "Salvo pela outra aba");
  // antes de confirmar, a outra aba muda OUTRO campo: a substituição pedida esbarra num 2º conflito
  await outraAba(async (id) => { const Ag = await import("./js/data/agenda.js"), a = await Ag.obter(id); await Ag.salvar({ ...a, servico: "Serviço da outra aba" }); }, id);
  await page.click(`${COMPARACAO} [data-ok]`); // confirma substituir com a versão mostrada — que já mudou
  await page.waitForSelector(COMPARACAO, { timeout: 10000 }); // o clique fecha a comparação anterior; esta é a do 2º conflito
  assert.equal(await page.$$eval(".modal", (l) => l.length), 1); assert.match(await page.textContent(COMPARACAO), /Nada foi salvo/, "2º conflito detectado: comparação de novo");
  let a = await reg(page, id); assert.deepEqual([a.observacoes, a.servico], ["Salvo pela outra aba", "Serviço da outra aba"], "nada gravado no 2º conflito");
  // agora sem mudanças no meio: confirmação explícita grava o rascunho com a versão mais recente
  await page.click(`${COMPARACAO} [data-ok]`); await page.waitForFunction(() => !document.querySelector(".modal"), null, { timeout: 10000 });
  await page.waitForFunction((t) => document.querySelector("#vista")?.textContent.includes(t.slice(0, 40)), rascunho, { timeout: 10000 });
  a = await reg(page, id);
  assert.equal(a.observacoes, rascunho, "rascunho gravado depois da confirmação"); assert.equal(a.servico, "Serviço da outra aba", "o outro campo alterado pela outra aba não foi sobrescrito"); assert.equal(a.status_atendimento, "Realizado");
  const aud = await audObs(page, id);
  assert.deepEqual(aud.map((x) => [x.anterior, x.novo]), [["Original", "Salvo pela outra aba"], ["Salvo pela outra aba", rascunho]], "a substituição partiu do valor mais recente");
  assert.deepEqual(erros, []);
  await ctx.close();
});

T("conflito: desistir (Escape na comparação e Cancelar no editor) não grava nada; atendimento que deixou de estar realizado mostra o texto para cópia", async () => {
  const { ctx, page } = await aparelho();
  const id = await criar(page, { hora: "13:00", situacao: "Realizado", antigas: "Original" });
  const B = await ctx.newPage(); await abrir(B, srv.url); await entrar(B);
  await detalhe(page, id); await page.click("#vista [data-obs]"); await (await modalObs(page)).fill("Vou desistir");
  await B.evaluate(async (id) => { const Ag = await import("./js/data/agenda.js"), a = await Ag.obter(id); await Ag.salvar({ ...a, valor_centavos: 9900 }); }, id);
  await page.click(".modal [data-ok]"); await page.waitForSelector(COMPARACAO);
  await page.keyboard.press("Escape"); const campo = await modalObs(page); assert.equal(await campo.inputValue(), "Vou desistir", "Escape na comparação volta ao editor, sem gravar");
  await page.click(".modal [data-no]"); await page.waitForFunction(() => !document.querySelector(".modal"));
  let a = await reg(page, id); assert.deepEqual([a.observacoes, a.valor_centavos], ["Original", 9900]); assert.deepEqual(await audObs(page, id), [], "nenhuma gravação nem auditoria de observações");
  // a outra aba tira o atendimento de Realizado: salvar é recusado e o texto aparece para cópia (não se perde)
  await detalhe(page, id); await page.click("#vista [data-obs]"); await (await modalObs(page)).fill("Texto que não pode sumir");
  await B.evaluate(async (id) => (await import("./js/data/agenda.js")).mudarStatus(id, "Cancelado"), id);
  await page.click(".modal [data-ok]");
  await page.waitForSelector('.modal:has(h2:text-is("Observações não salvas")) textarea[readonly]', { timeout: 10000 });
  assert.equal(await page.$eval('.modal:has(h2:text-is("Observações não salvas")) textarea[readonly]', (t) => t.value), "Texto que não pode sumir");
  assert.equal(await page.$('.modal:has(h2:text-is("Observações não salvas")) [data-no]'), null, "só o botão Fechar");
  await page.click(".modal [data-ok]"); await page.waitForFunction(() => !document.querySelector(".modal"));
  a = await reg(page, id); assert.deepEqual([a.observacoes, a.status_atendimento], ["Original", "Cancelado"]);
  await ctx.close();
});
