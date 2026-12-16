// 11.17.0 — UX-16.1 (AG-04): integridade do preço ao trocar o serviço. Chromium, dia de tests/e2e/_dia_b8.js (relógio 10/12/2026 10:40).
// Catálogo do dia: Corte feminino R$ 220,00 · Escova modelada R$ 90,00 · Mechas com tratamento R$ 1.250,00 · Coloração completa R$ 320,00 (120 min).
//  P1 Preço herdado: serviço A e depois B → o valor acompanha o catálogo (também depois de um serviço fora do catálogo).
//  P2 Preço manual: alterado à mão e depois troca de serviço → valor preservado + aviso com o preço de tabela do novo serviço.
//  P3 Edição: o valor registrado (e o já recebido) nunca é trocado automaticamente — agendamento e encaixe.
//  P4 Pago: o recebido acompanha o valor (herdado ou digitado); Pago com recebido diferente do valor é recusado sem gravar nada.
//  P5 Parcial: recebido e saldo coerentes; Parcial com recebido ≥ valor (ex.: após o preço cair) é recusado sem gravar nada.
//  P6 Pendente: grava o preço certo (o do serviço final), sem pagamento.
//  P7 Persistência: valor gravado = valor exibido (formulário, ficha do atendimento e reabertura da edição).
//  P8 Regressão: o formulário de encaixe continua funcionando (preço herdado, manual, pagamentos e gravação).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, gravarSaida } from "./_ambiente.js";
import { semearDiaB8, AGORA_B8 } from "./_dia_b8.js";

let dir, srv, nav, ctx, page, ids; const erros = [], resultado = {};
const T = (nome, fn, extra = {}) => test(nome, { skip: semNavegador, timeout: 240000, ...extra }, fn);
const DIA = "2026-12-14"; // segunda-feira livre: nenhum conflito com o dia semeado

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); page.on("pageerror", (e) => erros.push(e.message));
  await page.clock.setFixedTime(new Date(AGORA_B8)); await abrir(page, srv.url); await configurarAdmin(page); ids = await semearDiaB8(page);
});
after(async () => { if (semNavegador) return; resultado.erros_js = erros; gravarSaida("ux16_1_preco_servico.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

/** Abre a rota com a tela anterior descartada (rota neutra no meio) e espera o seletor. */
async function ir(rota, sel) {
  await page.evaluate(() => { location.hash = "#/neutra-ux161"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate((r) => { location.hash = r; }, rota); await page.waitForSelector(sel, { timeout: 15000 });
  await page.evaluate(() => { const a = document.getElementById("alertas"); if (a) a.innerHTML = ""; });
}
const servico = async (nome) => { await page.fill("#servico", nome); await page.press("#servico", "Tab"); }; // Tab: confirma o campo (evento change), como na tela
const valor = () => page.inputValue("#valor");
const aviso = () => page.$eval("#aviso-preco", (e) => ({ visivel: !e.hidden && e.getBoundingClientRect().height > 0, texto: e.textContent, papel: e.getAttribute("role"), classe: e.className }));
const obter = (id) => page.evaluate(async (id) => { const a = await (await import("./js/data/agenda.js")).obter(id); return a && { valor: a.valor_centavos, recebido: a.valor_recebido_centavos, saldo: a.saldo, status: a.status_pagamento, servico: a.servico, duracao: a.duracao_min }; }, id);
const pagamentos = (id) => page.evaluate(async (id) => (await (await import("./js/data/database.js")).ler("pagamentos")).filter((p) => p.atendimento_id === id).map((p) => [p.tipo, p.valor_centavos]), id);
const contagens = () => page.evaluate(async () => { const D = await import("./js/data/database.js"), o = {}; for (const s of ["atendimentos", "pagamentos", "clientes"]) o[s] = await D.contar(s); return o; });
const erroNaTela = () => page.$$eval("#alertas .alert.erro", (l) => l.map((e) => e.textContent));
const centavos = (t) => page.evaluate(async (t) => (await import("./js/ui/util.js")).parseMoeda(t), t);

/** Novo agendamento pela tela até antes do serviço: cliente da semeadura, dia livre e horário. */
async function novoAgendamento(hora) {
  await ir("#/atendimento/novo", "#f-at #servico");
  const cli = await page.$eval('#cliente-existente option[value]:not([value=""])', (o) => o.value); await page.selectOption("#cliente-existente", cli);
  await page.fill("#data", DIA); await page.fill("#inicio", hora);
}
/** Salva o agendamento e devolve o id criado (pela agenda do dia, horário único). */
async function salvarNovo(hora) {
  await page.click('#f-at [type="submit"]'); await page.waitForFunction(() => location.hash.startsWith("#/agenda"), null, { timeout: 10000 });
  return page.evaluate(async ([d, h]) => (await (await import("./js/data/database.js")).ler("atendimentos")).find((a) => a.data === d && a.horario_agendado === h).id, [DIA, hora]);
}
/** Tenta salvar e espera a recusa: nada gravado, continua no formulário, mensagem de erro na tela. */
async function salvarRecusado() {
  const antes = await contagens(); await page.click('#f-at [type="submit"]');
  await page.waitForSelector("#alertas .alert.erro", { timeout: 10000 }); await page.waitForTimeout(300);
  const msg = await erroNaTela(); assert.deepEqual(await contagens(), antes, "nada gravado"); assert.ok(location_ehForm(await page.evaluate(() => location.hash)), "continua no formulário");
  await page.evaluate(() => { document.getElementById("alertas").innerHTML = ""; }); return msg.join(" ");
}
const location_ehForm = (h) => h === "#/atendimento/novo";

T("P1 preço herdado: serviço A → B → C atualiza o valor; serviço fora do catálogo mantém o valor com aviso; volta ao catálogo e atualiza", async () => {
  await novoAgendamento("09:00");
  await servico("Corte feminino"); assert.equal(await valor(), "220,00"); assert.equal((await aviso()).visivel, false);
  await servico("Escova modelada"); assert.equal(await valor(), "90,00", "A → B: preço herdado atualizado"); assert.equal((await aviso()).visivel, false, "sem aviso: nada foi preservado");
  await servico("mechas com tratamento"); assert.equal(await valor(), "1250,00", "nome sem diferenciar maiúsculas"); assert.equal(await page.inputValue("#duracao"), "60");
  await servico("Penteado de festa"); const av = await aviso();
  assert.equal(await valor(), "1250,00", "fora do catálogo: nada a herdar, valor não é apagado"); assert.ok(av.visivel, "aviso visível");
  assert.match(av.texto, /«Penteado de festa» não está no catálogo de serviços\. O valor R\$ 1\.250,00 veio do serviço escolhido antes: confira antes de salvar\./);
  await servico("Coloração completa"); assert.equal(await valor(), "320,00", "ainda herdado: acompanha o catálogo"); assert.equal(await page.inputValue("#duracao"), "120"); assert.equal((await aviso()).visivel, false);
  resultado.P1 = { final: await valor(), aviso: av };
});

T("P2 preço manual: alterado à mão e depois troca de serviço → valor preservado + aviso com o preço de tabela do novo serviço", async () => {
  await novoAgendamento("09:30");
  await servico("Corte feminino"); await page.fill("#valor", "250,00");
  await servico("Escova modelada"); let av = await aviso();
  assert.equal(await valor(), "250,00", "valor manual preservado"); assert.ok(av.visivel);
  assert.equal(av.texto, "Valor mantido: R$ 250,00 (alterado manualmente). Preço de tabela de «Escova modelada»: R$ 90,00.");
  assert.equal(av.papel, "status", "anunciado aos leitores de tela"); assert.match(av.classe, /\balert\b.*\baviso\b/, "componente DS11 de aviso");
  await servico("Mechas com tratamento"); av = await aviso(); assert.equal(await valor(), "250,00", "continua manual na troca seguinte"); assert.match(av.texto, /«Mechas com tratamento»: R\$ 1\.250,00\.$/);
  await page.fill("#valor", "260,00"); assert.equal((await aviso()).visivel, false, "ao digitar o valor, o aviso anterior sai");
  // Valor digitado ANTES de escolher o serviço também é manual
  await novoAgendamento("10:00"); await page.fill("#valor", "1.500"); await servico("Corte feminino");
  assert.equal(await valor(), "1.500"); assert.equal((await aviso()).texto, "Valor mantido: R$ 1.500,00 (alterado manualmente). Preço de tabela de «Corte feminino»: R$ 220,00.");
  // Manual igual ao preço de tabela do novo serviço: nada a avisar, e volta a acompanhar o catálogo
  await novoAgendamento("10:30"); await servico("Corte feminino"); await page.fill("#valor", "90"); await servico("Escova modelada");
  assert.equal(await valor(), "90"); assert.equal((await aviso()).visivel, false); await servico("Corte feminino"); assert.equal(await valor(), "220,00", "igual à tabela = herdado de novo");
  resultado.P2 = { aviso: av };
});

T("P3 edição: valor registrado e já recebido nunca são trocados automaticamente (agendamento e encaixe)", async () => {
  // Agendamento sem pagamento: Coloração completa R$ 320,00 → Corte feminino (tabela R$ 220,00)
  await ir(`#/atendimento/${ids.agendado}/editar`, "#f-at #servico");
  assert.equal(await valor(), "320,00"); await servico("Corte feminino"); let av = await aviso();
  assert.equal(await valor(), "320,00", "valor registrado preservado"); assert.ok(av.visivel);
  assert.equal(av.texto, "Valor registrado mantido: R$ 320,00. Preço de tabela de «Corte feminino»: R$ 220,00. Altere o valor se quiser cobrar o preço de tabela.");
  assert.equal(await page.inputValue("#duracao"), "60", "duração do catálogo continua sendo sugerida (comportamento anterior)");
  await page.click('#f-at [type="submit"]'); await page.waitForFunction((id) => location.hash === `#/atendimento/${id}`, ids.agendado, { timeout: 10000 });
  assert.deepEqual(await obter(ids.agendado), { valor: 32000, recebido: 0, saldo: 32000, status: "Pendente", servico: "Corte feminino", duracao: 60 });
  // Agendamento com recebido parcial (R$ 50,00 de R$ 220,00): troca para Escova (R$ 90,00) não mexe no valor nem no recebido
  const idp = await page.evaluate(async (d) => { const Ag = await import("./js/data/agenda.js"), D = await import("./js/data/database.js"), cid = (await D.ler("clientes"))[0].id;
    return Ag.salvar({ cliente_id: cid, data: d, horario_agendado: "16:00", duracao_min: 60, servico: "Corte feminino", valor_centavos: 22000, forma_pagamento: "Pix" }, 5000); }, DIA);
  const antesPg = await pagamentos(idp); assert.deepEqual(antesPg, [["recebimento", 5000]]);
  await ir(`#/atendimento/${idp}/editar`, "#f-at #servico"); await servico("Escova modelada");
  assert.equal(await valor(), "220,00"); assert.match((await aviso()).texto, /^Valor registrado mantido: R\$ 220,00\./);
  await page.click('#f-at [type="submit"]'); await page.waitForFunction((id) => location.hash === `#/atendimento/${id}`, idp, { timeout: 10000 });
  assert.deepEqual(await obter(idp), { valor: 22000, recebido: 5000, saldo: 17000, status: "Parcial", servico: "Escova modelada", duracao: 60 }, "recebido e saldo preservados");
  assert.deepEqual(await pagamentos(idp), antesPg, "nenhum pagamento criado ou alterado");
  // Encaixe (Escova modelada R$ 90,00) → Mechas com tratamento (R$ 1.250,00): valor preservado
  await ir(`#/atendimento/${ids.encaixe}/encaixe`, "#f-enc #servico"); await servico("Mechas com tratamento"); av = await aviso();
  assert.equal(await valor(), "90,00"); assert.match(av.texto, /^Valor registrado mantido: R\$ 90,00\. Preço de tabela de «Mechas com tratamento»: R\$ 1\.250,00\./);
  await page.click('#f-enc [type="submit"]'); await page.waitForFunction((id) => location.hash === `#/atendimento/${id}`, ids.encaixe, { timeout: 10000 });
  const e = await obter(ids.encaixe); assert.equal(e.valor, 9000); assert.equal(e.servico, "Mechas com tratamento");
  resultado.P3 = { agendado: await obter(ids.agendado), parcial: await obter(idp), encaixe: e };
});

T("P4 Pago: recebido acompanha o valor (herdado e digitado); Pago com recebido diferente do valor é recusado sem gravar", async () => {
  await novoAgendamento("11:00"); await servico("Corte feminino"); await page.selectOption("#forma", "Pix"); await page.selectOption("#stpg", "Pago");
  await page.waitForSelector("#campo-rec:not([hidden])"); assert.equal(await page.inputValue("#valor-rec"), "220,00");
  await servico("Escova modelada"); assert.equal(await valor(), "90,00"); assert.equal(await page.inputValue("#valor-rec"), "90,00", "herdado: recebido acompanha");
  await page.fill("#valor", "100,00"); assert.equal(await page.inputValue("#valor-rec"), "100,00", "digitado: recebido acompanha");
  await page.fill("#valor-rec", "50,00"); assert.match(await salvarRecusado(), /Situação Pago: o valor já recebido precisa ser igual ao valor do atendimento\./);
  await page.selectOption("#stpg", "Pago"); await page.dispatchEvent("#stpg", "change"); assert.equal(await page.inputValue("#valor-rec"), "100,00", "reescolher Pago ressincroniza");
  const exibido = await centavos(await valor()); const id = await salvarNovo("11:00");
  assert.deepEqual(await obter(id), { valor: exibido, recebido: exibido, saldo: 0, status: "Pago", servico: "Escova modelada", duracao: 60 });
  assert.deepEqual(await pagamentos(id), [["recebimento", 10000]]);
  resultado.P4 = await obter(id);
});

T("P5 Parcial: recebido e saldo coerentes; recebido ≥ valor (após o preço cair com a troca) é recusado sem gravar", async () => {
  await novoAgendamento("13:00"); await servico("Mechas com tratamento"); await page.selectOption("#forma", "Pix"); await page.selectOption("#stpg", "Parcial");
  await page.waitForSelector("#campo-rec:not([hidden])"); assert.equal(await page.inputValue("#valor-rec"), "", "Parcial não preenche o recebido"); await page.fill("#valor-rec", "500,00");
  await servico("Escova modelada"); assert.equal(await valor(), "90,00"); assert.equal(await page.inputValue("#valor-rec"), "500,00", "Parcial: recebido nunca é inventado nem ajustado");
  assert.match(await salvarRecusado(), /Situação Parcial: o valor já recebido precisa ser menor que o valor do atendimento\. Se recebeu tudo, escolha Pago\./);
  await page.fill("#valor-rec", "90,00"); assert.match(await salvarRecusado(), /Situação Parcial/, "recebido igual ao valor também não é Parcial");
  await page.fill("#valor-rec", "40,00"); const id = await salvarNovo("13:00");
  assert.deepEqual(await obter(id), { valor: 9000, recebido: 4000, saldo: 5000, status: "Parcial", servico: "Escova modelada", duracao: 60 });
  assert.deepEqual(await pagamentos(id), [["recebimento", 4000]]);
  await ir(`#/atendimento/${id}`, "#vista dl.facts"); const ficha = await page.$eval("#vista", (e) => e.innerText);
  assert.match(ficha, /R\$ 90,00/); assert.match(ficha, /R\$ 40,00/); assert.match(ficha, /R\$ 50,00/);
  resultado.P5 = await obter(id);
});

T("P6 Pendente: grava o preço do serviço final, sem pagamento", async () => {
  await novoAgendamento("14:00"); await servico("Corte feminino"); await servico("Mechas com tratamento"); await page.selectOption("#forma", "Pix");
  assert.equal(await page.inputValue("#stpg"), "Pendente"); assert.equal(await page.$eval("#campo-rec", (e) => e.hidden), true);
  const id = await salvarNovo("14:00");
  assert.deepEqual(await obter(id), { valor: 125000, recebido: 0, saldo: 125000, status: "Pendente", servico: "Mechas com tratamento", duracao: 60 });
  assert.deepEqual(await pagamentos(id), []);
  // "A combinar" continua forçando Pendente
  await novoAgendamento("14:30"); await servico("Escova modelada"); await page.selectOption("#forma", "A combinar");
  assert.equal(await page.inputValue("#stpg"), "Pendente"); assert.deepEqual(await page.$$eval("#stpg option:disabled", (l) => l.map((o) => o.value)), ["Pago", "Parcial"]);
  resultado.P6 = await obter(id);
});

T("P7 persistência: valor gravado = valor exibido (manual preservado), na ficha e ao reabrir a edição", async () => {
  await novoAgendamento("15:00"); await servico("Corte feminino"); await page.fill("#valor", "1.234,50"); await servico("Escova modelada"); await page.selectOption("#forma", "Dinheiro");
  const exibido = await valor(); assert.equal(exibido, "1.234,50"); const id = await salvarNovo("15:00");
  const a = await obter(id); assert.equal(a.valor, await centavos(exibido)); assert.equal(a.valor, 123450); assert.equal(a.servico, "Escova modelada");
  await ir(`#/atendimento/${id}`, "#vista dl.facts"); assert.match(await page.$eval("#vista", (e) => e.innerText), /R\$ 1\.234,50/);
  await ir(`#/atendimento/${id}/editar`, "#f-at #servico"); assert.equal(await valor(), "1234,50", "reabertura mostra o valor gravado"); assert.equal((await aviso()).visivel, false);
  resultado.P7 = { exibido, gravado: a.valor };
});

T("P8 regressão do encaixe: preço herdado, manual com aviso, pagamentos e gravação", async () => {
  await ir("#/atendimento/encaixe", "#f-enc #servico");
  await page.selectOption("#f-enc [name=cliente_id]", { index: 1 }); await page.fill("#f-enc #data", "2026-12-09");
  await servico("Corte feminino"); assert.equal(await valor(), "220,00"); await servico("Escova modelada"); assert.equal(await valor(), "90,00", "herdado acompanha o catálogo");
  assert.equal((await aviso()).visivel, false);
  await page.fill("#valor", "95,00"); await servico("Corte feminino"); assert.equal(await valor(), "95,00");
  assert.equal((await aviso()).texto, "Valor mantido: R$ 95,00 (alterado manualmente). Preço de tabela de «Corte feminino»: R$ 220,00.");
  const l = await page.$("#f-enc [data-pg]"); await (await l.$("[name=pg_forma]")).selectOption("Pix"); await (await l.$("[name=pg_valor]")).fill("30,00");
  const antes = await contagens(); await page.click("#f-enc button[type=submit]");
  await page.waitForSelector('.modal:has(h2:text-is("Observações do atendimento")) #md-campo', { timeout: 10000 }); await page.click(".modal [data-no]");
  await page.waitForFunction(() => /^#\/atendimento\/\d+$/.test(location.hash) && !document.querySelector(".modal") && document.querySelector("#vista dl.facts"));
  const id = +(await page.evaluate(() => location.hash.split("/").pop())), depois = await contagens();
  assert.deepEqual([depois.atendimentos - antes.atendimentos, depois.pagamentos - antes.pagamentos], [1, 1]);
  assert.deepEqual(await obter(id), { valor: 9500, recebido: 3000, saldo: 6500, status: "Parcial", servico: "Corte feminino", duracao: 60 });
  assert.deepEqual(await pagamentos(id), [["recebimento", 3000]]);
  // Pagamentos acima do valor continuam recusados pela camada de dados (sem gravar)
  await ir("#/atendimento/encaixe", "#f-enc #servico"); await page.selectOption("#f-enc [name=cliente_id]", { index: 1 }); await page.fill("#f-enc #data", "2026-12-09");
  await servico("Mechas com tratamento"); await servico("Escova modelada"); assert.equal(await valor(), "90,00");
  const l2 = await page.$("#f-enc [data-pg]"); await (await l2.$("[name=pg_forma]")).selectOption("Pix"); await (await l2.$("[name=pg_valor]")).fill("500,00");
  const antes2 = await contagens(); await page.click("#f-enc button[type=submit]"); await page.waitForSelector("#alertas .alert.erro", { timeout: 10000 });
  assert.match((await erroNaTela()).join(" "), /Os pagamentos somam mais que o valor do serviço\./); assert.deepEqual(await contagens(), antes2);
  resultado.P8 = await obter(id);
});

T("sem erros de JavaScript durante os cenários", async () => { assert.deepEqual(erros, []); });
