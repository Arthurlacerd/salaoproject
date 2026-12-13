// 11.8.0 em Chromium — Agendamentos × Atendimentos e encaixe já concluído.
// Um registro só (mesmo id e histórico) passa de Agendamentos para Atendimentos ao iniciar; o encaixe nasce Realizado,
// origem "encaixe", horario_agendado = 00:00 só como marcador técnico e horários reais em inicio_real/fim_real.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, versaoGit, refExiste, servidor, navegador, abrir, configurarAdmin, semear, limpar } from "./_ambiente.js";
import { clicarNoMenu } from "./_cartoes.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn, extra = {}) => test(nome, { skip: semNavegador, timeout: 240000, ...extra }, fn);

async function aparelho() {
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage(), erros = [];
  page.on("pageerror", (e) => erros.push(e.message));
  await abrir(page, srv.url); await configurarAdmin(page); const ids = await semear(page);
  const hoje = await page.evaluate(async () => (await import("./js/data/database.js")).hoje());
  return { ctx, page, erros, ids, hoje };
}
const dia = (hoje, n) => { const d = new Date(hoje + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
/** Agendamento real (Ag.salvar), levado até a situação pedida. */
const agendar = (page, { data, hora, situacao = "Agendado", servico = "Corte" }) => page.evaluate(async ({ data, hora, situacao, servico }) => {
  const Ag = await import("./js/data/agenda.js"), D = await import("./js/data/database.js"), cid = (await D.ler("clientes"))[0].id;
  const id = await Ag.salvar({ cliente_id: cid, data, horario_agendado: hora, servico, valor_centavos: 6000, forma_pagamento: Ag.FORMAS[0] });
  const passos = { Agendado: [], Confirmado: ["Confirmado"], "Em atendimento": ["Confirmado", "Em atendimento"], Realizado: ["Confirmado", "Em atendimento", "Realizado"], Cancelado: ["Cancelado"], Falta: ["Falta"] }[situacao];
  for (const s of passos) await Ag.mudarStatus(id, s); return id;
}, { data, hora, situacao, servico });
const reg = (page, id) => page.evaluate(async (id) => (await import("./js/data/database.js")).obter("atendimentos", id), id);
const contar = (page, s) => page.evaluate(async (s) => (await import("./js/data/database.js")).contar(s), s);
const idsNaTela = (page, sel = "#vista") => page.$$eval(`${sel} .appt .appt-client`, (l) => l.map((a) => +a.getAttribute("href").split("/").pop()));
async function ir(page, h, sel = "#vista h1") { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForFunction((x) => location.hash === x, h); await page.waitForSelector(sel); await page.waitForTimeout(200); }
/** Encaixe pela TELA. pagamentos: [[forma, "valor"]]. Responde o modal de observações com `obs` (null = cancelar). */
async function encaixePelaTela(page, { nova = null, servico = "Escova", valor = "80,00", data, inicio = "", fim = "", pagamentos = [], obs = null }) {
  await ir(page, "#/atendimento/encaixe", "#f-enc");
  const maxes = await page.$$eval("#f-enc #data, #f-enc [name=pg_data]", (l) => l.map((i) => [i.getAttribute("max"), i.outerHTML.split(" max=").length - 1]));
  const hojeTela = await page.evaluate(async () => (await import("./js/ui/util.js")).hojeISO());
  assert.deepEqual(maxes, [[hojeTela, 1], [hojeTela, 1]], "serviço e recebimento do encaixe: um único max, igual a hoje");
  if (nova) { await page.click("#toggle-nova"); await page.fill("#f-enc [name=novo_nome]", nova[0]); await page.fill("#f-enc [name=novo_tel]", nova[1]); }
  else await page.selectOption("#f-enc [name=cliente_id]", { index: 1 });
  await page.fill("#f-enc #servico", servico); await page.fill("#f-enc #valor", valor); if (data) await page.fill("#f-enc #data", data);
  if (inicio) await page.fill("#f-enc [name=inicio_real]", inicio); if (fim) await page.fill("#f-enc [name=fim_real]", fim);
  for (let i = 0; i < pagamentos.length; i++) { if (i) await page.click("#mais-pg"); const l = (await page.$$("#f-enc [data-pg]"))[i];
    await (await l.$("[name=pg_forma]")).selectOption(pagamentos[i][0]); await (await l.$("[name=pg_valor]")).fill(pagamentos[i][1]); }
  await page.click("#f-enc button[type=submit]");
  const campo = await page.waitForSelector('.modal:has(h2:text-is("Observações do atendimento")) #md-campo', { timeout: 10000 });
  if (obs === null) await page.click(".modal [data-no]"); else { await campo.fill(obs); await page.click(".modal [data-ok]"); }
  await page.waitForFunction(() => /^#\/atendimento\/\d+$/.test(location.hash) && !document.querySelector(".modal") && document.querySelector("#vista dl.facts")); // tela do atendimento desenhada
  return +(await page.evaluate(() => location.hash.split("/").pop()));
}

T("abas separadas: Agendamentos só com compromissos (e pendências/histórico); Atendimentos só com em andamento e realizados", async () => {
  const { ctx, page, ids, hoje, erros } = await aparelho();
  const a = { hojeAg: await agendar(page, { data: hoje, hora: "09:00" }), hojeConf: await agendar(page, { data: hoje, hora: "10:00", situacao: "Confirmado" }),
    futuro: await agendar(page, { data: dia(hoje, 3), hora: "11:00" }), andamento: await agendar(page, { data: hoje, hora: "12:00", situacao: "Em atendimento" }),
    realizado: await agendar(page, { data: hoje, hora: "13:00", situacao: "Realizado" }), cancelado: await agendar(page, { data: hoje, hora: "14:00", situacao: "Cancelado" }),
    falta: await agendar(page, { data: hoje, hora: "15:00", situacao: "Falta" }), passado: await agendar(page, { data: dia(hoje, -5), hora: "09:00", situacao: "Confirmado" }) };
  const legado = await page.evaluate(async ({ hoje }) => { const D = await import("./js/data/database.js"), cid = (await D.ler("clientes"))[0].id; // situação antiga, sem origem
    return D.transacao(["atendimentos"], "readwrite", (t) => t.atendimentos.adicionar({ cliente_id: cid, data: hoje, horario_agendado: "16:00", duracao_min: 60, servico: "Legado", valor_centavos: 1000, valor_recebido_centavos: 0, forma_pagamento: "Pix", status_atendimento: "A classificar", status_pagamento: "Pendente", criado_em: "x" })); }, { hoje });
  // Agendamentos, dia de hoje: só compromissos (aguardando, confirmado, a classificar)
  await ir(page, "#/agenda", "#lista-ag");
  const lista = await idsNaTela(page, "#lista-ag");
  assert.deepEqual(lista.sort(), [a.hojeAg, a.hojeConf, legado].sort(), "hoje: só compromissos");
  assert.match(await page.textContent(".agenda-summary"), /aguardando confirmação/);
  // pendências: passado sem conclusão, A classificar e o agendamento do semear (20/11, passado)
  const pend = await idsNaTela(page, "[data-pendencias]");
  for (const id of [a.passado, legado, ids.aid]) assert.ok(pend.includes(id), `pendência ${id}`);
  for (const id of [a.hojeAg, a.futuro, a.realizado, a.andamento]) assert.ok(!pend.includes(id), `não é pendência ${id}`);
  // futuro aparece nos próximos dias (lista)
  await ir(page, `#/agenda?modo=lista&data=${hoje}`, "#lista-ag"); assert.ok((await idsNaTela(page, "#lista-ag")).includes(a.futuro));
  // histórico de cancelados e faltas consultável
  await ir(page, `#/agenda?data=${hoje}&situacao=Cancelado`, "#lista-ag"); assert.deepEqual(await idsNaTela(page, "#lista-ag"), [a.cancelado]);
  await ir(page, `#/agenda?data=${hoje}&situacao=Falta`, "#lista-ag"); assert.deepEqual(await idsNaTela(page, "#lista-ag"), [a.falta]);
  // Atendimentos
  await ir(page, "#/atendimentos", "[data-realizados]");
  assert.deepEqual(await idsNaTela(page, "[data-andamento]"), [a.andamento]); assert.deepEqual(await idsNaTela(page, "[data-realizados]"), [a.realizado]);
  for (const id of [a.hojeAg, a.futuro, a.cancelado, a.falta, a.passado, legado]) assert.ok(!(await idsNaTela(page)).includes(id), `fora de Atendimentos: ${id}`);
  assert.equal((await reg(page, legado)).status_atendimento, "A classificar", "nada classificado sozinho");
  assert.deepEqual(erros, []);
  await ctx.close();
});

T("transição: o MESMO registro passa de Agendamentos para Atendimentos ao iniciar e fica no histórico ao concluir", async () => {
  const { ctx, page, hoje } = await aparelho();
  const id = await agendar(page, { data: hoje, hora: "18:00" }), antes = await contar(page, "atendimentos");
  await ir(page, "#/agenda", "#lista-ag");
  // 11.12.0 (B8, H3): Confirmar é a ação à vista do Agendado; Iniciar só aparece depois de confirmado
  assert.equal(await page.locator(`[data-status="${id}:Em atendimento"]`).count(), 0, "sem Iniciar antes de confirmar");
  await page.click(`[data-status="${id}:Confirmado"].act-primary`); await page.waitForSelector(`[data-status="${id}:Em atendimento"].act-primary`);
  await page.click(`[data-status="${id}:Em atendimento"]`);
  await page.waitForFunction((i) => !document.querySelector(`#lista-ag [href="#/atendimento/${i}"]`), id);
  await ir(page, "#/atendimentos", "[data-andamento]"); assert.deepEqual(await idsNaTela(page, "[data-andamento]"), [id], "em andamento, mesmo id");
  await page.click(`[data-status="${id}:Realizado"]`); await page.waitForSelector(".modal #md-campo"); await page.click(".modal [data-no]");
  await page.waitForFunction((i) => [...document.querySelectorAll("[data-realizados] .appt-client")].some((a) => a.getAttribute("href") === `#/atendimento/${i}`), id);
  assert.equal(await contar(page, "atendimentos"), antes, "nenhum registro duplicado");
  const hist = await page.evaluate(async (id) => (await (await import("./js/data/database.js")).ler("auditoria")).filter((x) => x.entidade_id === id && x.acao === "status").map((x) => x.valor_novo), id);
  assert.deepEqual(hist, ["Confirmado", "Em atendimento", "Realizado"], "histórico do mesmo registro");
  assert.equal((await reg(page, id)).origem, "agendamento");
  await ctx.close();
});

T("encaixe pela tela: nasce Realizado com origem e marcador, horário real preservado, só o pagamento informado, observações depois; nenhum agendamento criado", async () => {
  const { ctx, page, hoje, erros } = await aparelho();
  const [antesAt, antesPg] = [await contar(page, "atendimentos"), await contar(page, "pagamentos")];
  const id = await encaixePelaTela(page, { nova: ["Cliente do Encaixe", "(11) 93333-8888"], servico: "Escova", valor: "80,00", inicio: "14:10", fim: "15:05", pagamentos: [["Pix", "30,00"]], obs: "Encaixe sem agendamento." });
  const r = await reg(page, id);
  assert.deepEqual([r.origem, r.horario_agendado, r.inicio_real, r.fim_real, r.status_atendimento, r.data], ["encaixe", "00:00", "14:10", "15:05", "Realizado", hoje], "marcador + horário real");
  assert.deepEqual([r.valor_centavos, r.valor_recebido_centavos, r.status_pagamento, r.observacoes, r.duracao_min], [8000, 3000, "Parcial", "Encaixe sem agendamento.", 55]);
  assert.equal(await contar(page, "atendimentos"), antesAt + 1, "um registro só (nenhum agendamento fictício)"); assert.equal(await contar(page, "pagamentos"), antesPg + 1, "só o pagamento informado");
  const texto = await page.textContent("#vista");
  assert.match(texto, /Encaixe \(atendimento sem agendamento\)/); assert.match(texto, /14:10–15:05/); assert.doesNotMatch(texto.replace(/14:10–15:05/g, ""), /\b00:00\b/, "nunca mostra o marcador como horário");
  // não aparece em Agendamentos (nem hoje, nem lista, nem pendências); aparece em Atendimentos (realizados, filtro origem)
  await ir(page, `#/agenda?modo=lista&data=${hoje}`); assert.ok(!(await idsNaTela(page)).includes(id));
  await ir(page, "#/atendimentos?origem=encaixe", "[data-realizados]"); assert.deepEqual(await idsNaTela(page, "[data-realizados]"), [id]);
  const card = await page.textContent(`[data-realizados] .appt:has(a[href="#/atendimento/${id}"]) .appt-time`); assert.match(card, /14:10/); assert.doesNotMatch(card, /00:00/);
  assert.deepEqual(erros, []);
  await ctx.close();
});

T("encaixe não bloqueia horários (conflito, livres) e não conta como compromisso; agendamento legítimo às 00:00 funciona normalmente", async () => {
  const { ctx, page, hoje } = await aparelho();
  const livresAntes = await page.evaluate(async (h) => (await import("./js/data/agenda.js")).livres(h, "00:00", "23:59"), hoje);
  const enc = await page.evaluate(async (h) => { const Ag = await import("./js/data/agenda.js"), D = await import("./js/data/database.js"), cid = (await D.ler("clientes"))[0].id;
    return Ag.registrarEncaixe({ cliente_id: cid, data: h, servico: "Escova", valor_centavos: 5000, inicio_real: "14:00", fim_real: "15:00" }); }, hoje);
  const r = await page.evaluate(async ({ h, enc }) => { const Ag = await import("./js/data/agenda.js");
    return { livres: await Ag.livres(h, "00:00", "23:59"), conflitoMarcador: await Ag.checarConflito(h, "00:00", 60), conflitoReal: await Ag.checarConflito(h, "14:00", 60), listaPrimeiro: (await Ag.listar({ de: h, ate: h }))[0]?.id ?? null, enc }; }, { h: hoje, enc });
  assert.deepEqual(r.livres, livresAntes, "horários livres iguais"); assert.equal(r.conflitoMarcador, null, "00:00 livre"); assert.equal(r.conflitoReal, null, "horário real não vira conflito de agenda");
  // agendamento legítimo às 00:00 e às 14:00 no mesmo dia: gravam, aparecem como compromisso e mantêm a regra de conflito entre agendamentos
  const meia = await agendar(page, { data: hoje, hora: "00:00", situacao: "Confirmado" }), duas = await agendar(page, { data: hoje, hora: "14:00" });
  const c = await page.evaluate(async (h) => { const Ag = await import("./js/data/agenda.js"); return [(await Ag.checarConflito(h, "00:30", 30))?.horario_agendado ?? null, (await Ag.checarConflito(h, "14:30", 30))?.horario_agendado ?? null]; }, hoje);
  assert.deepEqual(c, ["00:00", "14:00"], "conflito entre agendamentos continua valendo, inclusive às 00:00");
  assert.equal((await reg(page, meia)).origem, "agendamento");
  await ir(page, "#/agenda", "#lista-ag"); const lista = await idsNaTela(page, "#lista-ag");
  assert.ok(lista.includes(meia) && lista.includes(duas) && !lista.includes(enc), "00:00 legítimo é compromisso; encaixe não");
  assert.match(await page.textContent(`#lista-ag .appt:has(a[href="#/atendimento/${meia}"]) .appt-time`), /00:00/, "agendamento à meia-noite mostra 00:00");
  await ctx.close();
});

T("encaixe sem pagamento não cria recebimento; regras: data futura, término antes do início, remarcar encaixe e edição com versão", async () => {
  const { ctx, page, hoje } = await aparelho();
  const antesPg = await contar(page, "pagamentos");
  const id = await encaixePelaTela(page, { servico: "Manicure", valor: "40,00", data: dia(hoje, -2) });
  let r = await reg(page, id);
  assert.deepEqual([r.status_pagamento, r.valor_recebido_centavos, r.inicio_real, r.fim_real, r.data], ["Pendente", 0, null, null, dia(hoje, -2)]); assert.equal(await contar(page, "pagamentos"), antesPg, "nenhum recebimento artificial");
  assert.match(await page.textContent("#vista"), /Encaixe \(atendimento sem agendamento\)/);
  const e = await page.evaluate(async ({ id, futuro }) => { const Ag = await import("./js/data/agenda.js"), D = await import("./js/data/database.js"), C = await import("./js/data/concorrencia.js"), cid = (await D.ler("clientes"))[0].id;
    const tenta = async (fn) => { try { await fn(); return "gravou"; } catch (x) { return x.codigo || x.message; } };
    const a = await Ag.obter(id), v = C.versaoDoRegistro("atendimentos", a);
    return { futuro: await tenta(() => Ag.registrarEncaixe({ cliente_id: cid, data: futuro, servico: "X1", valor_centavos: 100 })),
      invertido: await tenta(() => Ag.registrarEncaixe({ cliente_id: cid, data: a.data, servico: "X1", valor_centavos: 100, inicio_real: "15:00", fim_real: "14:00" })),
      pagaMais: await tenta(() => Ag.registrarEncaixe({ cliente_id: cid, data: a.data, servico: "X1", valor_centavos: 100 }, { pagamentos: [{ valor_centavos: 200, forma: "Pix" }] })),
      pgFuturo: await tenta(() => Ag.registrarEncaixe({ cliente_id: cid, data: a.data, servico: "X1", valor_centavos: 100 }, { pagamentos: [{ valor_centavos: 50, forma: "Pix", data: futuro }] })),
      remarcar: await tenta(() => Ag.salvar({ ...a, horario_agendado: "10:00" }, 0, { versaoLida: v })),
      edita: await tenta(() => Ag.editarEncaixe({ id, cliente_id: a.cliente_id, data: a.data, servico: "Manicure e pedicure", valor_centavos: 6000, inicio_real: "08:00", fim_real: "09:00" }, { versaoLida: v })),
      conflito: await tenta(() => Ag.editarEncaixe({ id, cliente_id: a.cliente_id, data: a.data, servico: "Por cima", valor_centavos: 6000 }, { versaoLida: v })) }; }, { id, futuro: dia(hoje, 1) });
  assert.match(e.futuro, /não pode ser futura/); assert.match(e.invertido, /término precisa ser depois/); assert.match(e.pagaMais, /somam mais que o valor/);
  assert.match(e.pgFuturo, /data do recebimento não pode ser futura/);
  assert.match(e.remarcar, /é um encaixe: não é remarcado/); assert.equal(e.edita, "gravou"); assert.equal(e.conflito, "CONFLITO_EDICAO");
  r = await reg(page, id);
  assert.deepEqual([r.servico, r.valor_centavos, r.inicio_real, r.fim_real, r.horario_agendado, r.origem, r.status_atendimento], ["Manicure e pedicure", 6000, "08:00", "09:00", "00:00", "encaixe", "Realizado"], "edição não toca no marcador");
  await ctx.close();
});

T("pendência: decisão explícita «Foi realizado» (confirmação + observações); falta e cancelamento continuam consultáveis", async () => {
  const { ctx, page, hoje } = await aparelho();
  const p1 = await agendar(page, { data: dia(hoje, -3), hora: "10:00", situacao: "Confirmado" }), p2 = await agendar(page, { data: dia(hoje, -3), hora: "11:00" });
  await ir(page, "#/agenda", "[data-pendencias]");
  await page.click(`[data-pendencias] [data-status="${p1}:Realizado"]`); await page.waitForSelector('.modal:has(h2:text-is("Registrar como realizado?")) [data-ok]'); // 11.13.0 (B9, H4)
  assert.equal((await page.textContent(".modal [data-ok]")).trim(), "Registrar como realizado"); assert.equal((await page.textContent(".modal [data-no]")).trim(), "Voltar");
  assert.match(await page.textContent(".modal"), /não foi concluído no sistema/); await page.click(".modal [data-ok]");
  await page.waitForSelector('.modal:has(h2:text-is("Observações do atendimento")) #md-campo'); await page.fill(".modal #md-campo", "Realizado, registrado depois."); await page.click(".modal [data-ok]");
  await page.waitForFunction(() => !document.querySelector(".modal")); await page.waitForTimeout(300);
  let r = await reg(page, p1); assert.deepEqual([r.status_atendimento, r.observacoes], ["Realizado", "Realizado, registrado depois."]);
  // 11.12.0 (B8, H3): na pendência a ação à vista é «Foi realizado»; Falta continua, no "Mais ações" do cartão
  await clicarNoMenu(page, `[data-pendencias] [data-status="${p2}:Falta"]`); await page.waitForFunction((i) => !document.querySelector(`[data-pendencias] [data-status^="${i}:"]`), p2);
  assert.equal((await reg(page, p2)).status_atendimento, "Falta");
  await ir(page, `#/agenda?modo=lista&data=${dia(hoje, -3)}&situacao=Falta`, "#lista-ag"); assert.deepEqual(await idsNaTela(page, "#lista-ag"), [p2], "falta consultável");
  await ir(page, "#/atendimentos?situacao=realizados", "[data-realizados]"); assert.ok((await idsNaTela(page, "[data-realizados]")).includes(p1));
  await ctx.close();
});

T("filtros da aba Atendimentos pela tela, e pagamentos/estornos do encaixe pelo módulo financeiro", async () => {
  const { ctx, page, hoje } = await aparelho();
  const enc = await encaixePelaTela(page, { servico: "Hidratação Profunda", valor: "100,00", pagamentos: [["Dinheiro", "100,00"]] });
  const ag = await agendar(page, { data: hoje, hora: "19:00", situacao: "Realizado", servico: "Corte simples" });
  await ir(page, "#/atendimentos", "#f-filtro-at");
  await page.selectOption("#f-filtro-at [name=origem]", "encaixe"); await page.click("#f-filtro-at button[type=submit]");
  await page.waitForFunction(() => location.hash.includes("origem=encaixe")); await page.waitForSelector("[data-realizados]"); await page.waitForTimeout(200);
  assert.deepEqual(await idsNaTela(page, "[data-realizados]"), [enc]);
  await ir(page, "#/atendimentos?servico=hidratacao", "[data-realizados]"); assert.deepEqual(await idsNaTela(page, "[data-realizados]"), [enc], "serviço sem acento");
  await ir(page, "#/atendimentos?pagamento=Pago&situacao=realizados", "[data-realizados]"); assert.deepEqual(await idsNaTela(page, "[data-realizados]"), [enc]);
  assert.equal(await page.$("[data-andamento]"), null, "situação realizados esconde em andamento");
  await ir(page, "#/atendimentos?origem=agendamento&situacao=realizados", "[data-realizados]"); assert.ok((await idsNaTela(page, "[data-realizados]")).includes(ag));
  // estorno e novo recebimento no encaixe (módulo financeiro de sempre)
  const r = await page.evaluate(async ({ enc, hoje }) => { const F = await import("./js/data/financeiro.js"), D = await import("./js/data/database.js");
    await F.registrarPagamento(enc, "estorno", 2000, "Dinheiro", hoje); const a1 = await D.obter("atendimentos", enc);
    await F.registrarPagamento(enc, "recebimento", 2000, "Pix", hoje); const a2 = await D.obter("atendimentos", enc);
    return [[a1.valor_recebido_centavos, a1.status_pagamento], [a2.valor_recebido_centavos], (await F.pagamentosDe(enc)).length]; }, { enc, hoje });
  assert.deepEqual(r, [[8000, "Parcial"], [10000], 3], "regra financeira existente (statusPagamento) aplicada ao encaixe");
  await ctx.close();
});

// ---------- compatibilidade de backup (marcador 00:00): 11.8 → versões antigas, e antigas → 11.8 ----------
const ANTIGAS = [["11.7.0", process.env.SALAO_REF_11_7_0 || "afa1b5ce4f07e4d768075f6acc5db7963fd3092d"], ["11.3.0", "1e7acea9166443238cfe6ddb31108c3661dcd35b"]];
for (const [versao, ref] of ANTIGAS) {
  T(`backup da 11.8 com encaixe restaura na ${versao}: registro (marcador 00:00), horários reais, pagamentos, observações e ids preservados`, async () => {
    const { ctx, page } = await aparelho();
    const enc = await encaixePelaTela(page, { servico: "Escova", valor: "70,00", inicio: "10:15", fim: "11:00", pagamentos: [["Pix", "50,00"]], obs: "Observação do encaixe" });
    const texto = await page.evaluate(async () => (await import("./js/data/backup.js")).exportarTexto());
    const esperado = await page.evaluate(async () => { const D = await import("./js/data/database.js"); return { at: await D.ler("atendimentos"), pg: await D.ler("pagamentos") }; });
    await ctx.close();
    const dAnt = versaoGit(ref), s2 = await servidor(dAnt), c2 = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), p2 = await c2.newPage();
    try {
      await abrir(p2, s2.url); await configurarAdmin(p2);
      assert.equal(await p2.evaluate(() => globalThis.SALAO_VERSAO.versao), versao);
      const res = await p2.evaluate(async (texto) => { const R = await import("./js/data/restauracao.js"), rel = await R.analisarTexto(texto);
        if (!rel.ok) return { ok: false, erros: rel.erros }; await R.restaurar(rel, { prova: { usuario: "admin", senha: "senha-de-teste-123" } }); return { ok: true }; }, texto);
      assert.equal(res.ok, true, `a ${versao} aceita o backup: ${JSON.stringify(res.erros || "")}`);
      const depois = await p2.evaluate(async () => { const D = await import("./js/data/database.js"); return { at: await D.ler("atendimentos"), pg: await D.ler("pagamentos") }; });
      assert.deepEqual(depois.at, esperado.at, "atendimentos idênticos (inclusive origem, inicio_real, fim_real, observações e ids)");
      assert.deepEqual(depois.pg, esperado.pg, "pagamentos idênticos");
      const e = depois.at.find((x) => x.id === enc); assert.deepEqual([e.horario_agendado, e.origem, e.inicio_real, e.fim_real, e.status_atendimento], ["00:00", "encaixe", "10:15", "11:00", "Realizado"]);
    } finally { await c2.close(); await s2.fechar(); limpar(dAnt); }
  }, { skip: semNavegador || (!refExiste(ref) && `referência ${versao} ausente neste clone`) });
}

T("backup de versão anterior (sem origem) restaura na 11.8: registros antigos íntegros e lidos como agendamento", async () => {
  const ref = ANTIGAS[0][1]; if (!refExiste(ref)) return;
  const dAnt = versaoGit(ref), s1 = await servidor(dAnt), c1 = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), p1 = await c1.newPage();
  let texto, antes;
  try { await abrir(p1, s1.url); await configurarAdmin(p1); await semear(p1);
    await p1.evaluate(async () => { const Ag = await import("./js/data/agenda.js"), D = await import("./js/data/database.js"), a = (await D.ler("atendimentos"))[0];
      await Ag.mudarStatus(a.id, "Confirmado"); await Ag.mudarStatus(a.id, "Em atendimento"); await Ag.mudarStatus(a.id, "Realizado"); });
    texto = await p1.evaluate(async () => (await import("./js/data/backup.js")).exportarTexto());
    antes = await p1.evaluate(async () => (await (await import("./js/data/database.js")).ler("atendimentos")));
  } finally { await c1.close(); await s1.fechar(); limpar(dAnt); }
  assert.ok(antes.every((a) => !("origem" in a)), "a versão anterior não grava origem");
  const { ctx, page } = await aparelho();
  const res = await page.evaluate(async (texto) => { const R = await import("./js/data/restauracao.js"), rel = await R.analisarTexto(texto); if (!rel.ok) return rel.erros; await R.restaurar(rel, { prova: { usuario: "admin", senha: "senha-de-teste-123" } }); return "ok"; }, texto);
  assert.equal(res, "ok");
  await page.reload(); await page.waitForSelector('form#f input[name="senha"]'); await page.fill('input[name="usuario"]', "admin"); await page.fill('input[name="senha"]', "senha-de-teste-123"); await page.click('form#f button[type="submit"]'); await page.waitForSelector("#vista");
  const depois = await page.evaluate(async () => (await (await import("./js/data/database.js")).ler("atendimentos")));
  assert.deepEqual(depois, antes, "registros antigos intactos (nada convertido)");
  await ir(page, "#/atendimentos?situacao=realizados&de=2026-01-01", "[data-realizados]");
  assert.ok((await idsNaTela(page, "[data-realizados]")).includes(antes[0].id), "aparece em Atendimentos");
  assert.match(await page.textContent(`[data-realizados] .appt:has(a[href="#/atendimento/${antes[0].id}"])`), /10:00/, "mostra o horário planejado (agendamento)");
  await ctx.close();
}, { skip: semNavegador });
