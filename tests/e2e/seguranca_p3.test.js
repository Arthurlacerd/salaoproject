// 11.13.1 — pendências P3 da revisão de segurança do B9 (PR #24), no Chromium:
//  S1  P3-01 plural(): com nome, serviço e descrição hostis (<img onerror>, <script>, <svg onload>) os diálogos e as telas
//      mostram o texto como texto; nenhuma marcação é criada e nenhum script roda. O aviso da Agenda continua com o número em negrito.
//  S2  P3-02/P3-03 diálogo de ação destrutiva (Excluir cliente, Excluir despesa, Cancelar atendimento): estilo de perigo, foco
//      inicial em "Voltar", Enter não executa a ação (nem de fora dos botões, nem por tecla repetida), Escape e "Voltar"
//      desistem sem mudar nada, e pelo teclado (Tab até o botão da ação + Enter) a ação ainda pode ser feita.
//  S3  P3-02 confirmação comum (Foi realizado): sem estilo de perigo, foco no botão da ação e Enter confirma; Escape desiste.
//  S4  P3-04 tela "Seus dados não foram encontrados": a quantidade vem do localStorage e só entra como número inteiro; um valor
//      com HTML, um objeto ou uma lista não abre a tela, não injeta nada e não derruba a abertura do app; a data hostil da marca continua escapada.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar } from "./_ambiente.js";
import { semearDiaB8, AGORA_B8, HOJE_B8 } from "./_dia_b8.js";

const HOSTIL = [`"><img src=x onerror="window.__xss=(window.__xss||0)+1">`, `<script>window.__xss=(window.__xss||0)+1</script>`, `'><svg onload="window.__xss=(window.__xss||0)+1">`];
let dir, srv, nav, ctx, page, ids, h;
const T = (nome, fn) => test(nome, { skip: semNavegador, timeout: 300000 }, fn);

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); await page.clock.setFixedTime(new Date(AGORA_B8));
  await abrir(page, srv.url); await configurarAdmin(page); ids = await semearDiaB8(page);
  h = await page.evaluate(async ([H, hoje]) => {
    const Cli = await import("./js/data/clientes.js"), Ag = await import("./js/data/agenda.js"), Fin = await import("./js/data/financeiro.js"), r = {};
    r.cSem = await Cli.salvar({ nome: "Sem atendimento " + H[0], telefone: "(11) 90000-0001" });   // exclusão permitida
    r.cCom = await Cli.salvar({ nome: "Com atendimento " + H[1], telefone: "(11) 90000-0002" });   // exclusão recusada
    r.aHost = await Ag.salvar({ cliente_id: r.cCom, data: hoje, horario_agendado: "16:00", duracao_min: 60, servico: "Serviço " + H[2], valor_centavos: 10000, forma_pagamento: "Pix" });
    await Fin.registrarPagamento(r.aHost, "recebimento", 4000, "Pix", hoje);
    r.cAg = await Cli.salvar({ nome: "Cliente do cancelamento", telefone: "(11) 90000-0003" });
    r.aCanc = await Ag.salvar({ cliente_id: r.cAg, data: hoje, horario_agendado: "18:00", duracao_min: 60, servico: "Escova modelada", valor_centavos: 9000, forma_pagamento: "Pix" });
    r.desp = await Fin.salvarDespesa({ descricao: "Despesa " + H[0], categoria: "Outras despesas", data: hoje, valor_centavos: 1234, forma_pagamento: "Pix" });
    return r;
  }, [HOSTIL, HOJE_B8]);
});
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });

async function ir(rota) {
  await page.evaluate(() => { location.hash = "#/neutra-p3"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.evaluate((x) => { location.hash = "#/" + x; }, rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
}
const xss = () => page.evaluate(() => window.__xss || 0);
const injetado = (sel = "body") => page.$$eval(`${sel} img[src="x"], ${sel} script, ${sel} [onerror], ${sel} [onload]`, (e) => e.length);
const dialogo = () => page.evaluate(() => { const m = document.querySelector(".modal"); if (!m) return null;
  return { titulo: m.querySelector("h2")?.textContent.trim(), corpo: [...m.querySelectorAll(":scope > p")].map((p) => p.textContent.trim()).join(" "), html: m.innerHTML,
    botoes: [...m.querySelectorAll(".modal-actions button")].map((b) => b.textContent.trim()), perigo: m.classList.contains("perigo"), foco: document.activeElement?.textContent.trim() ?? null, focoNoDialogo: m.contains(document.activeElement) }; });
const fechado = () => page.waitForFunction(() => !document.querySelector(".modal"));
const aberto = () => page.waitForSelector(".modal");
const cliente = (id) => page.evaluate(async (i) => (await (await import("./js/data/database.js")).ler("clientes")).find((c) => c.id === i) || null, id);
const atendimento = (id) => page.evaluate(async (i) => (await import("./js/data/agenda.js")).obter(i), id);
const despesa = (id) => page.evaluate(async (i) => (await (await import("./js/data/database.js")).ler("despesas")).find((d) => d.id === i) || null, id);

// ------------------------------------------------------------------------------------------------------------- S1 ----
T("S1 dados hostis: diálogos e telas mostram texto, sem injetar marcação nem rodar script", async () => {
  await ir(`cliente/${h.cSem}`); await page.click("#excluir-cli"); await aberto();
  let d = await dialogo(); assert.ok(d.corpo.includes(HOSTIL[0]), "o nome hostil aparece como texto"); assert.equal(await injetado(".modal"), 0); await page.click('.modal button:text-is("Voltar")'); await fechado();
  await ir(`cliente/${h.cCom}`); await page.click("#excluir-cli"); await aberto();
  d = await dialogo(); assert.ok(d.corpo.includes(HOSTIL[1]) && /1 atendimento registrado\./.test(d.corpo), d.corpo); assert.equal(await injetado(".modal"), 0); await page.click('.modal button:text-is("Fechar")'); await fechado();
  await ir("despesas"); await page.click(`[data-del="${h.desp}"]`); await aberto();
  d = await dialogo(); assert.ok(d.corpo.includes(HOSTIL[0]), "a descrição hostil aparece como texto"); assert.equal(await injetado(".modal"), 0); await page.click('.modal button:text-is("Voltar")'); await fechado();
  await ir("hoje"); await page.evaluate((s) => document.querySelector(s).click(), `[data-status="${h.aHost}:Cancelado"]`); await aberto();
  d = await dialogo(); assert.ok(d.corpo.includes(HOSTIL[1]) && /nada é estornado/.test(d.corpo), d.corpo); assert.equal(await injetado(".modal"), 0); await page.click('.modal button:text-is("Voltar")'); await fechado();
  for (const r of ["hoje", "agenda", "clientes", "painel", "financeiro", "financeiro?aba=pendencias", `atendimento/${h.aHost}`, `atendimento/${h.aHost}/pagamento`, "auditoria"]) { await ir(r); assert.equal(await injetado("#vista"), 0, `injeção em #/${r}`); }
  assert.equal(await xss(), 0, "nenhum script de dado rodou");
});

T("S1 o aviso de pendências da Agenda mantém o número em negrito (plural com destaque)", async () => {
  await ir("agenda"); const t = await page.$eval(".agenda-aviso-pend span", (s) => s.innerHTML);
  assert.match(t, /^<strong>2<\/strong> agendamentos de dias anteriores sem conclusão\./, t);
});

// ------------------------------------------------------------------------------------------------------------- S2 ----
/** Fluxo de teclado de um diálogo destrutivo: foco em "Voltar"; Enter fora dos botões e tecla repetida não fazem nada;
 *  Escape e "Voltar" desistem; Tab chega ao botão da ação e o Enter nele executa. */
async function fluxoPerigo({ nome, abrir, ok, intacto, executado }) {
  await abrir(); await aberto(); let d = await dialogo();
  assert.ok(d.perigo, `${nome}: estilo de perigo`); assert.equal(d.botoes[0], "Voltar", `${nome}: Voltar primeiro`); assert.equal(d.botoes[1], ok, `${nome}: botão da ação`);
  assert.equal(d.foco, "Voltar", `${nome}: o foco inicial é o Voltar, não a ação`); assert.ok(d.focoNoDialogo);
  // Enter vindo de fora dos botões e Enter repetido (tecla segurada) não confirmam
  await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
  await page.evaluate(() => document.querySelector(".modal [data-ok]").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true })));
  await page.waitForTimeout(200); assert.ok(await dialogo(), `${nome}: o diálogo continua aberto`); await intacto(`${nome}: Enter indevido`);
  // Enter no foco inicial = Voltar: fecha e nada muda
  await page.keyboard.press("Enter"); await fechado(); await intacto(`${nome}: Enter em Voltar`);
  // Escape desiste
  await abrir(); await aberto(); await page.keyboard.press("Escape"); await fechado(); await intacto(`${nome}: Escape`);
  // Tab e Shift+Tab percorrem os dois botões e voltam
  await abrir(); await aberto(); await page.keyboard.press("Tab"); assert.equal((await dialogo()).foco, ok, `${nome}: Tab vai à ação`);
  await page.keyboard.press("Tab"); assert.equal((await dialogo()).foco, "Voltar", `${nome}: Tab dá a volta`); await page.keyboard.press("Shift+Tab"); assert.equal((await dialogo()).foco, ok, `${nome}: Shift+Tab`);
  await intacto(`${nome}: só navegou`);
  // com o foco na ação, o Enter executa (teclado continua funcionando)
  await page.keyboard.press("Enter"); await fechado(); await executado(`${nome}: Enter na ação`);
}

T("S2 Excluir cliente: foco no Voltar, Enter não exclui, Tab + Enter exclui", async () => {
  await fluxoPerigo({ nome: "Excluir cliente", ok: "Excluir cliente",
    abrir: async () => { await ir(`cliente/${h.cSem}`); await page.click("#excluir-cli"); },
    intacto: async (m) => assert.ok(await cliente(h.cSem), m + " (a cliente existe)"),
    executado: async (m) => assert.equal(await cliente(h.cSem), null, m + " (a cliente foi excluída)") });
});
T("S2 Excluir despesa: foco no Voltar, Enter não exclui, Tab + Enter exclui", async () => {
  await fluxoPerigo({ nome: "Excluir despesa", ok: "Excluir despesa",
    abrir: async () => { await ir("despesas"); await page.click(`[data-del="${h.desp}"]`); },
    intacto: async (m) => assert.ok(await despesa(h.desp), m + " (a despesa existe)"),
    executado: async (m) => assert.equal(await despesa(h.desp), null, m + " (a despesa foi excluída)") });
});
T("S2 Cancelar atendimento: foco no Voltar, Enter não cancela, Tab + Enter cancela sem estornar", async () => {
  const antes = await atendimento(h.aHost);
  await fluxoPerigo({ nome: "Cancelar atendimento", ok: "Cancelar atendimento",
    abrir: async () => { await ir("hoje"); await page.evaluate((s) => document.querySelector(s).click(), `[data-status="${h.aHost}:Cancelado"]`); },
    intacto: async (m) => assert.equal((await atendimento(h.aHost)).status_atendimento, antes.status_atendimento, m + " (o status não mudou)"),
    executado: async (m) => { const a = await atendimento(h.aHost); assert.equal(a.status_atendimento, "Cancelado", m); assert.equal(a.valor_recebido_centavos, 4000, "o valor recebido continua (sem estorno)"); } });
});

// ------------------------------------------------------------------------------------------------------------- S3 ----
T("S3 confirmação comum (Foi realizado): sem perigo, foco na ação, Enter confirma; Escape desiste", async () => {
  const abrirDialogo = async (id) => { await ir("agenda"); await page.evaluate((s) => document.querySelector(s).click(), `[data-pendencias] [data-status="${id}:Realizado"]`); await aberto(); };
  await abrirDialogo(ids.pendConfirmado); let d = await dialogo();
  assert.equal(d.perigo, false); assert.deepEqual(d.botoes, ["Voltar", "Registrar como realizado"]); assert.equal(d.foco, "Registrar como realizado", "confirmação comum: o foco continua na ação");
  await page.keyboard.press("Escape"); await fechado(); assert.equal((await atendimento(ids.pendConfirmado)).status_atendimento, "Confirmado", "Escape não muda nada");
  await abrirDialogo(ids.pendAgendado); await page.keyboard.press("Enter"); await fechado();
  await page.waitForFunction(async (i) => (await (await import("./js/data/agenda.js")).obter(i)).status_atendimento === "Realizado", ids.pendAgendado, { timeout: 10000 });
  assert.equal((await atendimento(ids.pendAgendado)).status_atendimento, "Realizado", "Enter confirmou");
});

// ------------------------------------------------------------------------------------------------------------- S4 ----
T("S4 'Seus dados não foram encontrados': quantidade do localStorage só entra como número", async () => {
  const c2 = await nav.newContext({ viewport: { width: 1280, height: 900 } }), p2 = await c2.newPage(); const erros = []; p2.on("pageerror", (e) => erros.push(String(e)));
  await abrir(p2, srv.url);
  const tela = async (marca) => { await p2.evaluate((m) => { window.name = ""; localStorage.setItem("salao_marca", JSON.stringify(m)); }, marca); await p2.reload(); await p2.waitForSelector("#rest, form#f", { timeout: 15000 }); await p2.waitForTimeout(400);
    return p2.evaluate(() => ({ recuperacao: /Seus dados não foram encontrados/.test(document.body.innerText), texto: (document.body.innerText.match(/Este aparelho já tinha[^(]*/) || [""])[0].trim(),
      injetado: document.querySelectorAll('img[src="x"], script:not([src]), [onerror], [onload]').length, xss: window.__xss || 0 })); };
  assert.equal((await tela({ quando: "2026-11-20 10:00:00", clientes: 3 })).texto, "Este aparelho já tinha 3 clientes cadastradas");
  assert.equal((await tela({ quando: "2026-11-20 10:00:00", clientes: 1 })).texto, "Este aparelho já tinha 1 cliente cadastrada");
  assert.equal((await tela({ quando: "2026-11-20 10:00:00", clientes: "1" })).texto, "Este aparelho já tinha 1 cliente cadastrada", "texto numérico é mostrado como número");
  assert.equal((await tela({ quando: "2026-11-20 10:00:00", clientes: "2.9" })).texto, "Este aparelho já tinha 2 clientes cadastradas", "inteiro");
  for (const clientes of ["5" + HOSTIL[0], HOSTIL[1], { toString: 1 }, { valueOf: 1, toString: 2 }, ["1"], [1, HOSTIL[0]], 0, -4, "0.4", null]) { const r = await tela({ quando: "2026-11-20 10:00:00", clientes }); assert.equal(r.recuperacao, false, `valor não numérico não abre a tela: ${JSON.stringify(clientes)}`); assert.equal(r.injetado + r.xss, 0); }
  const q = await tela({ quando: HOSTIL[0], clientes: 3 }); assert.equal(q.recuperacao, true); assert.equal(q.injetado + q.xss, 0, "a data hostil da marca continua escapada");
  const o = await tela({ quando: { toString: 1 }, clientes: 3 }); assert.equal(o.recuperacao, true, "data fora do formato não derruba a tela"); assert.equal(o.injetado + o.xss, 0);
  assert.deepEqual(erros, []); await c2.close();
});
