// 11.13.0 — Fase 1 da auditoria UX/UI, bloco B9: linguagem e rótulos (G9, CP2, RC1, H6, G10, H4). Critérios de
// aceitação, no Chromium, com o dia de tests/e2e/_dia_b8.js (relógio 10/12/2026 10:40; um atendimento em cada situação,
// duas pendências de dias anteriores e uma despesa):
//  L1  Menu = título: em cada perfil (administração, recepção, funcionário), cada item do menu abre uma tela cujo título
//      (h1) é o nome do item; os atalhos (Hoje, botão + e paleta) dizem o nome da tela que abrem. Na linha compacta
//      de atalhos (700 a 1920 px), nenhum rótulo parte palavra ("agendamento" é mais larga que o antigo "atendimento").
//  L2  "Pendências" só na Agenda (agendamentos passados sem conclusão); "A receber" nos valores não pagos: Hoje,
//      Painel e Financeiro (aba e indicador), com o mesmo total e a mesma nota. As notas da versão (Sobre › Novidades
//      desta versão) descrevem esta mudança e citam a palavra de propósito; ficam fora da busca.
//  L3  "Registrar pagamento" (atalho de Hoje, botão + e paleta) abre direto a aba A receber; recepção e funcionário
//      continuam sem o atalho (permissão financeiro.ler, que não mudou).
//  L4  Nenhum "(s)" no texto visível de nenhuma tela (administração) nem nos diálogos.
//  L5  Plurais na tela com 0, 1 e vários: Painel, Agenda (aviso das pendências) e o indicador A receber.
//  L6  Diálogos: título e botão com o verbo da ação; "Voltar" desiste (nada muda), "Fechar" só nos avisos; os destrutivos
//      com destaque. Cancelar atendimento (com e sem valor recebido: nada é estornado), Foi realizado, Excluir cliente
//      (sem e com atendimentos), Excluir despesa e as observações depois de concluir ("Voltar" não desfaz a conclusão).
//      Formulários: "Sair sem salvar", nunca um "Cancelar" solto.
//  L7  Caixa: botões em caixa normal (sem text-transform); sobrancelhas em maiúsculas pela CSS, com o texto em caixa
//      normal no código (leitores de tela).
//  L8  Layout: 320, 390, 768 e 1280 px, tema claro e escuro — nenhuma tela com rolagem horizontal; títulos, botões dos
//      formulários, "Mais ações" e diálogos dentro da tela; o título "Hoje" e a saudação com contraste ≥ 4,5:1. Uma
//      faixa que rola na horizontal por desenho (as abas: .tabs com overflow-x desde antes do B9) precisa caber na tela;
//      o que está dentro dela se alcança rolando a faixa. A aba ativa "A receber" fica inteira à vista a partir de 390 px
//      (na 11.12.0, "Pendências (2)" já passava da borda em 390 px).
//  L9  Cartão de cancelado ou falta com valor recebido (ajuste do PR #24): diz "Recebido R$ X", também quando estava
//      quitado (antes dizia "Pago"); sem "a receber"; os valores e o histórico de pagamentos não mudam; fora do indicador
//      A receber. Normal quitado segue "Pago" e normal com saldo segue "Parcial · a receber R$ X".
// Capturas em tests/e2e/saida/telas/ e medidas em tests/e2e/saida/fase1_b9_linguagem.json (fora do git).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, entrarUI, limpar, gravarSaida, SAIDA } from "./_ambiente.js";
import { semearDiaB8, AGORA_B8, HOJE_B8 } from "./_dia_b8.js";

const SENHA = "senha-de-teste-123"; // a mesma da administradora criada por configurarAdmin
let dir, srv, nav, ctx, page, ids; const resultado = {};
const T = (nome, fn, extra = {}) => test(nome, { skip: semNavegador, timeout: 300000, ...extra }, fn);

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); await page.clock.setFixedTime(new Date(AGORA_B8));
  await abrir(page, srv.url); await configurarAdmin(page); ids = await semearDiaB8(page);
  await page.evaluate(async (s) => { const U = await import("./js/data/usuarios.js");
    await U.criar({ nome: "Joana Recepção", usuario: "recep", perfil: "recepcao", senha: s });
    await U.criar({ nome: "Bruna Funcionária", usuario: "func", perfil: "funcionario", senha: s }); }, SENHA);
  mkdirSync(path.join(SAIDA, "telas"), { recursive: true });
});
after(async () => { if (semNavegador) return; gravarSaida("fase1_b9_linguagem.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

const tema = (t) => page.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
/** Passa por uma rota neutra e marca o conteúdo: só vale a tela desenhada DEPOIS da navegação. */
async function ir(rota) {
  await page.evaluate(() => { location.hash = "#/neutra-b9"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.evaluate((h) => { location.hash = h; }, "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
}
async function comoPerfil(usuario) { await page.evaluate(async () => (await import("./js/data/usuarios.js")).sair()); await entrarUI(page, usuario, SENHA); }
const tela = (nome) => page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b9-${nome}.png`) });
const h1 = () => page.evaluate(() => document.querySelector("#vista h1")?.textContent.replace(/\s+/g, " ").trim() ?? null);
const db = (store) => page.evaluate(async (s) => (await (await import("./js/data/database.js")).ler(s)), store);
const atendimento = (id) => page.evaluate(async (i) => (await import("./js/data/agenda.js")).obter(i), id);
/** O diálogo aberto: título, texto, botões (na ordem) e se é de perigo. */
const dialogo = () => page.evaluate(() => { const m = document.querySelector(".modal"); if (!m) return null;
  return { titulo: m.querySelector("h2")?.textContent.trim(), corpo: [...m.querySelectorAll(":scope > p")].map((p) => p.textContent.trim()).join(" "),
    botoes: [...m.querySelectorAll(".modal-actions button")].map((b) => b.textContent.trim()), perigo: m.classList.contains("perigo") }; });
const fecharCom = async (como) => { if (como === "Escape") await page.keyboard.press("Escape"); else await page.click(`.modal .modal-actions button:text-is("${como}")`); await page.waitForFunction(() => !document.querySelector(".modal")); };
/** Clica numa ação de cartão (abre "Mais ações" antes, se a ação estiver lá). */
async function acaoDoCartao(sel) {
  const g = await page.$eval(sel, (b) => b.closest(".appt-more")?.id || "");
  if (g && (await page.getAttribute(`[aria-controls="${g}"]`, "aria-expanded")) !== "true") await page.click(`[aria-controls="${g}"]`);
  await page.click(sel);
}
const ROTAS_ADMIN = () => ["hoje", "agenda", "agenda?modo=semana", "agenda?modo=lista", "atendimentos", "atendimento/novo", "atendimento/encaixe", `atendimento/${ids.agendado}/editar`,
  `atendimento/${ids.encaixe}/encaixe`, `atendimento/${ids.parcial}`, `atendimento/${ids.cancelado}`, `atendimento/${ids.falta}`, `atendimento/${ids.parcial}/pagamento`, "clientes", "cliente/novo",
  "servicos", "servico/novo", "painel", "financeiro", "financeiro?aba=recebimentos", "financeiro?aba=pendencias", "despesas", "dados", "desfazer", "privacidade", "usuarios", "config",
  "minha-senha", "auditoria", "instalar", "integridade", "diagnostico", "manutencao", "sobre"];

// ----------------------------------------------------------------- L1 -----------------------------------------------
for (const perfil of ["admin", "recep", "func"]) T(`L1 ${perfil}: cada item do menu abre a tela com o mesmo nome no título`, async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); await tema("claro");
  if (perfil !== "admin") await comoPerfil(perfil);
  try {
    await ir("hoje");
    const menu = await page.$$eval(".side-nav .nav-link", (l) => l.map((a) => [a.querySelector(".nav-label").textContent.trim(), a.getAttribute("href"), a.getAttribute("aria-label"), a.getAttribute("title")]));
    const barra = await page.$$eval(".bottom-nav a.nav-link", (l) => l.map((a) => [a.querySelector(".nav-label").textContent.trim(), a.getAttribute("href")]));
    const vistos = [];
    for (const [rotulo, href, aria, dica] of menu) {
      assert.equal(aria, rotulo, `${href}: nome acessível = rótulo`); assert.equal(dica, rotulo, `${href}: dica = rótulo`);
      await ir(href.slice(2)); vistos.push([rotulo, await h1()]);
    }
    resultado[`menu-${perfil}`] = { menu, barra, vistos };
    assert.deepEqual(vistos.filter(([a, b]) => a !== b), [], "item do menu × título da tela");
    for (const [rotulo, href] of barra) assert.ok(menu.some(([r, h]) => r === rotulo && h === href), `barra inferior: ${rotulo} igual ao menu`);
    assert.ok(menu.length >= (perfil === "admin" ? 15 : 5), `itens no menu (${perfil}): ${menu.length}`);
  } finally { if (perfil !== "admin") await comoPerfil("admin"); }
});
T("L1 atalhos: o rótulo é o nome da tela que abre (Hoje, botão + e paleta são os mesmos cinco)", async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); await ir("hoje");
  const hoje = await page.$$eval(".atalhos-hoje .qa", (l) => l.map((a) => [a.textContent.trim(), a.getAttribute("href")]));
  const mais = await page.$$eval("#folha-acoes .qa", (l) => l.map((a) => [a.textContent.trim(), a.getAttribute("href")]));
  const paleta = await page.evaluate(() => window.__comandos.filter((c) => c.url && !c.rotulo.startsWith("Abrir ")).map((c) => [c.rotulo, c.url]));
  resultado.atalhos = { hoje, mais, paleta };
  assert.deepEqual(hoje.map(([r]) => r), ["Nova cliente", "Novo agendamento", "Nova despesa", "Novo serviço", "Registrar pagamento"]);
  assert.deepEqual(mais, hoje, "botão + = atalhos de Hoje"); assert.deepEqual(paleta, hoje, "paleta = atalhos de Hoje");
  const destino = {};
  for (const [r, href] of hoje) { await ir(href.slice(2));
    destino[r] = { h1: await h1(), secao: await page.evaluate(() => document.querySelector("#vista .form-section-title")?.textContent.trim() ?? null),
      aba: await page.evaluate(() => document.querySelector("nav.tabs a.active")?.textContent.trim() ?? null) }; }
  resultado.atalhosDestino = destino;
  assert.equal(destino["Nova cliente"].h1, "Nova cliente"); assert.equal(destino["Novo agendamento"].h1, "Novo agendamento"); assert.equal(destino["Novo serviço"].h1, "Novo serviço");
  assert.equal(destino["Nova despesa"].secao, "Nova despesa", "Nova despesa abre Despesas com o formulário Nova despesa");
  assert.match(destino["Registrar pagamento"].aba, /^A receber \(\d+\)$/);
  // o botão do topo e os cartões de cliente usam o verbo "Agendar" e levam ao mesmo formulário
  await ir("hoje"); assert.equal((await page.textContent(".header-new")).trim(), "Agendar"); assert.equal(await page.getAttribute(".header-new", "href"), "#/atendimento/novo");
});
T("L1 atalhos na linha compacta (700 a 1920 px): nenhum rótulo parte palavra nem sai do atalho (\"Novo agendamento\")", async () => {
  await tema("claro"); const falhas = [], medidas = {};
  for (const w of [700, 720, 740, 760, 768, 800, 900, 1000, 1024, 1099, 1100, 1150, 1200, 1280, 1440, 1600, 1920]) {
    await page.setViewportSize({ width: w, height: 900 }); await ir("hoje");
    const m = await page.evaluate(() => [...document.querySelectorAll(".atalhos-hoje > .qa > span:not(.ico-tile)")].map((s) => {
      const t = s.firstChild, partidas = []; let i = 0;
      if (t && t.nodeType === 3) for (const p of t.data.split(/(\s+)/)) { if (p.trim()) { const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + p.length);
        if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) partidas.push(p); } i += p.length; }
      const b = s.getBoundingClientRect(), q = s.parentElement.getBoundingClientRect();
      return { rotulo: s.textContent.trim(), partidas, fora: b.left < q.left - 1 || b.right > q.right + 1, fonte: getComputedStyle(s).fontSize }; }));
    medidas[w] = m; if (m.length !== 5) falhas.push(`${w}px: ${m.length} atalhos`);
    for (const x of m) { if (x.partidas.length) falhas.push(`${w}px: «${x.rotulo}» parte ${x.partidas.join(", ")}`); if (x.fora) falhas.push(`${w}px: «${x.rotulo}» sai do atalho`); }
  }
  resultado.atalhosLinha = medidas;
  assert.deepEqual(falhas, []);
});

// ----------------------------------------------------------------- L2 -----------------------------------------------
T("L2 \"Pendências\" só na Agenda; \"A receber\" em Hoje, Painel e Financeiro com o mesmo total", async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); const onde = [];
  // as notas da versão (Sobre › Novidades desta versão) contam o que mudou e citam a palavra de propósito: ficam fora
  const textoSemNotas = () => page.evaluate(() => {
    const notas = [...document.querySelectorAll("#vista section")].filter((s) => s.querySelector("h2")?.textContent.trim() === "Novidades desta versão");
    notas.forEach((s) => { s.style.display = "none"; }); const t = document.body.innerText; notas.forEach((s) => { s.style.display = ""; }); return t;
  });
  for (const rota of ROTAS_ADMIN()) { await ir(rota); if (/pendênci/i.test(await textoSemNotas())) onde.push(rota); }
  resultado.pendenciasEm = onde;
  assert.ok(onde.includes("agenda") && onde.every((r) => r.startsWith("agenda")), `a palavra aparece só na Agenda: ${onde.join(", ")}`);
  await ir("agenda"); assert.match(await page.textContent("[data-pendencias] h2"), /^Pendências — agendamentos passados sem conclusão$/);
  const pend = (await db("atendimentos")).filter((a) => ["Realizado", "A classificar"].includes(a.status_atendimento) && ["Pendente", "Parcial"].includes(a.status_pagamento) && a.valor_centavos > (a.valor_recebido_centavos || 0));
  const total = "R$ " + (pend.reduce((s, a) => s + a.valor_centavos - (a.valor_recebido_centavos || 0), 0) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
  const nota = `${pend.length} atendimento${pend.length === 1 ? "" : "s"}, todos os períodos`;
  const card = async (sel) => page.$$eval(sel, (l) => l.map((c) => ({ rotulo: c.querySelector(".stat-label")?.textContent.trim(), valor: c.querySelector("strong")?.textContent.trim(), nota: c.querySelector(".stat-note")?.textContent.trim(),
    link: c.querySelector("a") ? [c.querySelector("a").textContent.trim(), c.querySelector("a").getAttribute("href")] : null })).filter((x) => x.rotulo === "A receber"));
  await ir("hoje"); const hoje = await card(".dash-metrics .today-card");
  await ir("painel"); const painel = await card(".kpi");
  await ir("financeiro"); const fin = await card(".kpi");
  await ir("financeiro?aba=pendencias"); const aba = (await page.textContent("nav.tabs a.active")).trim(), linhas = await page.$$eval("#vista .mini-list li", (l) => l.length);
  resultado.aReceber = { hoje, painel, fin, aba, linhas, total, nota };
  assert.deepEqual(hoje, [{ rotulo: "A receber", valor: total, nota, link: ["Ver valores a receber", "#/financeiro?aba=pendencias"] }]);
  assert.deepEqual(painel, [{ rotulo: "A receber", valor: total, nota, link: null }]);
  assert.deepEqual(fin, [{ rotulo: "A receber", valor: total, nota, link: null }]);
  assert.equal(aba, `A receber (${pend.length})`); assert.equal(linhas, pend.length);
  // detalhe e pagamento: "A receber" (antes "Falta receber", que se confundia com a situação Falta)
  await ir(`atendimento/${ids.parcial}`); assert.deepEqual(await page.$$eval(".money-line > span", (l) => l.map((s) => s.textContent)), ["Valor", "Recebido", "A receber"]);
  await ir(`atendimento/${ids.parcial}/pagamento`); assert.match(await page.textContent(".page-heading .muted"), /· a receber R\$ 170,00$/);
  // falta e cancelado não têm valor a receber (o Financeiro também não os conta): nem no cartão, nem no detalhe
  for (const k of ["falta", "cancelado"]) { await ir(`atendimento/${ids[k]}`);
    assert.deepEqual(await page.$$eval(".money-line > span", (l) => l.map((s) => s.textContent)), ["Valor", "Recebido"], k);
    assert.equal(await page.$$eval(".appt-pg", (l) => l.map((e) => e.textContent).join("")), "", `${k}: sem "a receber" no cartão`); }
});

// ----------------------------------------------------------------- L3 -----------------------------------------------
T("L3 \"Registrar pagamento\" abre a aba A receber pelo atalho de Hoje, pelo botão + e pela paleta", async () => {
  const aba = async () => { await page.waitForFunction(() => location.hash === "#/financeiro?aba=pendencias" && document.querySelector("nav.tabs a.active"));
    return (await page.textContent("nav.tabs a.active")).trim(); };
  await page.setViewportSize({ width: 1280, height: 900 }); await ir("hoje");
  await page.click('.atalhos-hoje .qa:has-text("Registrar pagamento")'); assert.match(await aba(), /^A receber/);
  await page.setViewportSize({ width: 390, height: 844 }); await ir("hoje");
  await page.click("#abrir-acoes"); await page.click('#folha-acoes .qa:has-text("Registrar pagamento")'); assert.match(await aba(), /^A receber/);
  await page.setViewportSize({ width: 1280, height: 900 }); await ir("hoje");
  await page.keyboard.press("Control+k"); await page.fill("#paleta-entrada", "Registrar pagamento"); await page.waitForSelector("#paleta-lista li[data-n]");
  assert.equal((await page.textContent("#paleta-lista li[data-n] span")).trim(), "Registrar pagamento"); await page.keyboard.press("Enter"); assert.match(await aba(), /^A receber/);
  assert.ok((await page.$$("#vista [data-saldo]")).length > 0, "a lista mostra os valores a receber com Receber saldo");
});
for (const perfil of ["recep", "func"]) T(`L3 ${perfil}: sem o atalho Registrar pagamento (permissão inalterada) e sem acesso ao Financeiro`, async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); await comoPerfil(perfil);
  try {
    await ir("hoje"); const textos = await page.evaluate(() => [...document.querySelectorAll(".qa")].map((a) => a.textContent.trim()).concat((window.__comandos || []).map((c) => c.rotulo)));
    resultado[`atalhos-${perfil}`] = textos;
    assert.ok(!textos.includes("Registrar pagamento"), JSON.stringify(textos));
    assert.deepEqual([...new Set(textos.filter((t) => /^(Nova|Novo) /.test(t)))], perfil === "recep" ? ["Nova cliente", "Novo agendamento"] : []);
    await page.evaluate(() => { location.hash = "#/financeiro?aba=pendencias"; }); await page.waitForFunction(() => location.hash === "#/hoje");
  } finally { await comoPerfil("admin"); }
});

// ----------------------------------------------------------------- L4 -----------------------------------------------
T("L4 nenhum \"(s)\" no texto visível de nenhuma tela", async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); const achados = [];
  for (const rota of ROTAS_ADMIN()) { await ir(rota); const m = (await page.evaluate(() => document.body.innerText)).match(/.{0,30}\w\(s\).{0,10}/g); if (m) achados.push(`${rota}: ${m.join(" | ")}`); }
  assert.deepEqual(achados, []);
});

// ----------------------------------------------------------------- L5 -----------------------------------------------
T("L5 plurais na tela com 0, 1 e vários (Painel, Clientes e o aviso das pendências)", async () => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const notaAtend = async () => page.$eval(".kpi:has(.stat-label:text-is('Atendimentos')) .stat-note", (e) => e.textContent.trim());
  await ir("painel?p=hoje"); const varios = await notaAtend(); // 1 e vários na mesma nota
  await ir("painel?p=personalizado&de=2026-01-01&ate=2026-01-31"); const zero = await notaAtend();
  await ir("clientes"); const cliVarios = (await page.textContent(".page-heading .muted")).trim();
  await ir("clientes?q=Helena"); const cliUm = (await page.textContent(".page-heading .muted")).trim();
  await ir("clientes?q=Ninguém com este nome"); const cliZero = (await page.textContent(".page-heading .muted")).trim();
  await ir("agenda"); const avisoDois = (await page.innerText(".agenda-aviso-pend")).trim();
  resultado.plurais = { varios, zero, cliVarios, cliUm, cliZero, avisoDois };
  assert.equal(varios, "3 realizados · 1 cancelado · 1 falta");
  assert.equal(zero, "0 realizados · 0 cancelados · 0 faltas");
  assert.equal(cliVarios, "8 clientes"); assert.equal(cliUm, "1 cliente"); assert.equal(cliZero, "0 clientes");
  assert.equal(avisoDois, "2 agendamentos de dias anteriores sem conclusão. Ver pendências");
});

// ----------------------------------------------------------------- L6 -----------------------------------------------
T("L6 Cancelar atendimento: título e botões explícitos; Voltar e Escape não mudam nada; o valor já recebido continua (nada é estornado)", async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); await tema("claro");
  // um sinal de R$ 50,00 no agendamento (Edu, 13:00) — o texto deve avisar que ele continua registrado
  await page.evaluate(async ([id, h]) => (await import("./js/data/financeiro.js")).registrarPagamento(id, "recebimento", 5000, "Pix", h), [ids.agendado, HOJE_B8]);
  const sel = `#lista-hoje [data-status="${ids.agendado}:Cancelado"]`;
  for (const como of ["Voltar", "Escape"]) {
    await ir("hoje"); await acaoDoCartao(sel); await page.waitForSelector(".modal"); const d = await dialogo(); resultado[`cancelar-${como}`] = d;
    assert.deepEqual(d, { titulo: "Cancelar atendimento?", perigo: true, botoes: ["Voltar", "Cancelar atendimento"],
      corpo: "O atendimento de Eduarda Lima em 10/12/2026 às 13:00 ficará como Cancelado e o horário será liberado. O valor já recebido continua registrado; nada é estornado automaticamente." });
    if (como === "Voltar") await tela("dialogo-cancelar");
    await fecharCom(como); assert.equal((await atendimento(ids.agendado)).status_atendimento, "Agendado", `${como}: nada muda`);
  }
  await ir("hoje"); await acaoDoCartao(sel); await page.waitForSelector(".modal"); await fecharCom("Cancelar atendimento");
  await page.waitForFunction((id) => !document.querySelector(`[data-status="${id}:Cancelado"]`), ids.agendado);
  const a = await atendimento(ids.agendado);
  assert.deepEqual([a.status_atendimento, a.status_pagamento, a.valor_recebido_centavos], ["Cancelado", "Parcial", 5000], "cancelado, com o recebido intacto (nada estornado)");
  await ir(`atendimento/${ids.agendado}`);
  assert.equal(await page.$eval(".appt-pg", (e) => e.textContent.replace(/\s+/g, " ").trim()), "Recebido R$ 50,00", "o cartão mostra o que entrou, não um valor a receber");
  // e o Financeiro não passa a contar o cancelado como a receber
  await ir("financeiro?aba=pendencias"); assert.equal(await page.$(`#vista [data-saldo="${ids.agendado}"]`), null);
});
T("L6 Foi realizado: título e botão dizem a ação; Voltar não muda nada", async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); await ir("agenda");
  await page.click(`[data-pendencias] [data-status="${ids.pendAgendado}:Realizado"]`); await page.waitForSelector(".modal"); const d = await dialogo(); resultado.foiRealizado = d;
  assert.deepEqual(d, { titulo: "Registrar como realizado?", perigo: false, botoes: ["Voltar", "Registrar como realizado"],
    corpo: "O atendimento de Helena Prado em 08/12/2026 às 14:00 não foi concluído no sistema na data. Ele passa a constar como realizado." });
  await fecharCom("Voltar"); assert.equal((await atendimento(ids.pendAgendado)).status_atendimento, "Agendado");
});
T("L6 Excluir cliente: sem atendimentos, confirma com \"Excluir cliente\" (Voltar mantém); com atendimentos, avisa e não oferece a exclusão", async () => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const nova = await page.evaluate(async () => (await import("./js/data/clientes.js")).salvar({ nome: "Cliente Avulsa B9", telefone: "(11) 90000-0909" }));
  await ir(`cliente/${nova}`); await page.click("#excluir-cli"); await page.waitForSelector(".modal"); const d = await dialogo(); resultado.excluirCliente = d;
  assert.deepEqual(d, { titulo: "Excluir cliente?", perigo: true, botoes: ["Voltar", "Excluir cliente"], corpo: "Cliente Avulsa B9 será excluída do cadastro. Esta ação não pode ser desfeita." });
  await fecharCom("Voltar"); assert.ok((await db("clientes")).some((c) => c.id === nova), "Voltar: continua cadastrada");
  await page.click("#excluir-cli"); await page.waitForSelector(".modal"); await fecharCom("Excluir cliente"); await page.waitForFunction(() => location.hash === "#/clientes");
  assert.ok(!(await db("clientes")).some((c) => c.id === nova), "excluída");
  // com atendimentos: a regra de sempre (não exclui), dita antes, num aviso de um botão só
  const ana = (await db("clientes")).find((c) => c.nome.startsWith("Ana Paula")).id;
  await ir(`cliente/${ana}`); await page.click("#excluir-cli"); await page.waitForSelector(".modal"); const d2 = await dialogo(); resultado.excluirClienteComAtendimentos = d2;
  assert.deepEqual(d2, { titulo: "Esta cliente não pode ser excluída", perigo: false, botoes: ["Fechar"],
    corpo: "Ana Paula Ferreira de Albuquerque tem 1 atendimento registrado. Para preservar o histórico financeiro, clientes com atendimentos não podem ser excluídas." });
  await fecharCom("Fechar"); assert.ok((await db("clientes")).some((c) => c.id === ana));
  // a regra continua no núcleo (não depende da tela)
  const erro = await page.evaluate(async (id) => { try { await (await import("./js/data/clientes.js")).excluir(id); return null; } catch (e) { return e.message; } }, ana);
  assert.match(erro, /não pode ser excluída/);
});
T("L6 Excluir despesa: o diálogo diz qual despesa (descrição, valor e data); Voltar mantém", async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); await ir("despesas");
  await page.click("[data-del]"); await page.waitForSelector(".modal"); const d = await dialogo(); resultado.excluirDespesa = d;
  assert.deepEqual(d, { titulo: "Excluir despesa?", perigo: true, botoes: ["Voltar", "Excluir despesa"], corpo: "A despesa \"Produtos de coloração\" de R$ 48,00 (10/12/2026) será excluída. Esta ação não pode ser desfeita." });
  await fecharCom("Voltar"); assert.equal((await db("despesas")).length, 1, "Voltar: a despesa continua");
});
T("L6 Concluir → observações: o texto diz que o atendimento já está realizado; Voltar não desfaz a conclusão", async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); await ir("hoje");
  await page.click(`#lista-hoje [data-status="${ids.andamento}:Realizado"]`); await page.waitForSelector(".modal #md-campo"); const d = await dialogo(); resultado.observacoes = d;
  assert.deepEqual(d, { titulo: "Observações do atendimento", perigo: false, botoes: ["Voltar", "Salvar observações"], corpo: "O atendimento já está registrado como realizado. As observações são opcionais." });
  await fecharCom("Voltar"); assert.equal((await atendimento(ids.andamento)).status_atendimento, "Realizado", "continua realizado");
});
T("L6 formulários: \"Sair sem salvar\" (nunca um \"Cancelar\" solto); nenhum botão genérico \"Sim, continuar\"", async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); const saidas = {}, soltos = [];
  for (const rota of ["atendimento/novo", `atendimento/${ids.confirmado}/editar`, "atendimento/encaixe", "servico/novo", `despesas?editar=${(await db("despesas"))[0].id}`]) {
    await ir(rota); saidas[rota] = await page.$$eval("#vista .form-actions a.button", (l) => l.map((a) => [a.textContent.trim(), a.getAttribute("href")])); }
  for (const rota of ROTAS_ADMIN()) { await ir(rota);
    const t = await page.$$eval("#vista button, #vista a.button, #vista .act-btn", (l) => l.map((b) => b.textContent.replace(/\s+/g, " ").trim()).filter((x) => /^(Cancelar|Sim, continuar|OK)$/i.test(x)));
    if (t.length) soltos.push(`${rota}: ${t.join(", ")}`); }
  resultado.saidas = saidas;
  assert.deepEqual(saidas, { "atendimento/novo": [["Sair sem salvar", "#/agenda"]], [`atendimento/${ids.confirmado}/editar`]: [["Sair sem salvar", "#/agenda"]], "atendimento/encaixe": [["Sair sem salvar", "#/atendimentos"]],
    "servico/novo": [["Sair sem salvar", "#/servicos"]], [`despesas?editar=${(await db("despesas"))[0].id}`]: [["Sair sem salvar", "#/despesas"]] });
  assert.deepEqual(soltos, []);
});

// ----------------------------------------------------------------- L7 -----------------------------------------------
T("L7 caixa: botões em caixa normal; sobrancelhas em maiúsculas pela CSS (texto em caixa normal no código)", async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); const botoes = [], sobrancelhas = [];
  for (const rota of ["hoje", "agenda", "atendimento/novo", `atendimento/${ids.parcial}`, "clientes", "financeiro", "despesas", "dados", "config", "manutencao"]) {
    await ir(rota);
    botoes.push(...(await page.$$eval(".button", (l) => l.filter((b) => b.getClientRects().length).map((b) => [b.textContent.trim(), getComputedStyle(b).textTransform]))).map((x) => [rota, ...x]));
    sobrancelhas.push(...(await page.$$eval("#vista .eyebrow", (l) => l.map((e) => [e.textContent.trim(), e.innerText.trim(), getComputedStyle(e).textTransform]))).map((x) => [rota, ...x]));
  }
  resultado.caixa = { botoes: botoes.length, sobrancelhas };
  assert.deepEqual(botoes.filter((b) => b[2] !== "none"), [], "botões sem text-transform");
  assert.ok(botoes.length > 20, `botões conferidos: ${botoes.length}`);
  for (const [rota, texto, visto, tt] of sobrancelhas) {
    assert.equal(tt, "uppercase", `${rota}: ${texto}`); assert.equal(visto, texto.toUpperCase(), `${rota}: mostrada em maiúsculas`);
    assert.notEqual(texto, texto.toUpperCase(), `${rota}: "${texto}" em caixa normal no código`); }
  await ir("agenda?modo=semana"); assert.ok((await page.$$eval(".week-col header .eyebrow", (l) => l.map((e) => getComputedStyle(e).textTransform))).every((t) => t === "none"), "dias da semana como antes");
  await ir("hoje"); assert.equal(await page.$eval(".brand-caption", (e) => [e.textContent, getComputedStyle(e).textTransform].join("|")), "Gestão do salão|uppercase");
});

// ----------------------------------------------------------------- L8 -----------------------------------------------
const medirLayout = () => page.evaluate(() => {
  const vw = document.documentElement.clientWidth, fora = [], rolam = [];
  // dentro de uma faixa que rola na horizontal (overflow-x auto/scroll, conteúdo maior que a faixa), o item se alcança
  // rolando a faixa: quem precisa caber na tela é a faixa
  const faixa = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
    if (/^(auto|scroll)$/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return p; } return null; };
  const checar = (sel, nome) => document.querySelectorAll(sel).forEach((e) => { if (!e.getClientRects().length) return;
    const f = faixa(e), b = (f || e).getBoundingClientRect(), txt = e.textContent.replace(/\s+/g, " ").trim().slice(0, 40);
    if (f && !rolam.includes(nome)) rolam.push(nome);
    if (b.left < -1 || b.right > vw + 1) fora.push(`${nome}${f ? " (faixa com rolagem)" : ""}: «${txt}» ${Math.round(b.left)}–${Math.round(b.right)} (largura ${vw})`); });
  checar("#vista h1", "título"); checar("#vista .page-heading .eyebrow, .dash-hero .eyebrow", "sobrancelha"); checar("#vista .form-actions .button", "botão do formulário");
  checar("#vista .heading-actions .button", "botão do cabeçalho"); checar(".dash-greeting", "saudação"); checar("#vista .tabs a, #vista .segmented a", "aba");
  const ativa = document.querySelector("#vista .tabs a.active"), ba = ativa?.getBoundingClientRect(), bf = ativa?.parentElement.getBoundingClientRect();
  return { rolagem: document.documentElement.scrollWidth - vw, fora, rolam,
    abaAtiva: ativa ? { texto: ativa.textContent.trim(), inteira: ba.left >= bf.left - 1 && ba.right <= bf.right + 1 && ba.right <= vw + 1, de: Math.round(ba.left), ate: Math.round(ba.right) } : null };
});
for (const t of ["claro", "escuro"]) T(`L8 ${t}: 320, 390, 768 e 1280 px sem rolagem horizontal; títulos, botões, abas e o título Hoje dentro da tela`, async () => {
  await tema(t); const falhas = [], medidas = {};
  for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1280, 900]]) { await page.setViewportSize({ width: w, height: h });
    for (const rota of ROTAS_ADMIN()) { await ir(rota); const m = await medirLayout(); medidas[`${w}|${rota}`] = m;
      if (m.rolagem > 0) falhas.push(`${w}px ${rota}: rolagem horizontal de ${m.rolagem}px`); for (const f of m.fora) falhas.push(`${w}px ${rota}: ${f}`);
      // "Registrar pagamento" abre esta aba: o rótulo dela fica inteiro à vista a partir de 390 px
      if (rota === "financeiro?aba=pendencias" && w >= 390 && !m.abaAtiva?.inteira) falhas.push(`${w}px ${rota}: aba ativa cortada ${JSON.stringify(m.abaAtiva)}`); }
    await ir("hoje"); await tela(`hoje-${t}-${w}`);
  }
  resultado[`layout-${t}`] = Object.fromEntries(Object.entries(medidas).filter(([, m]) => m.rolagem || m.fora.length || m.rolam.length));
  assert.deepEqual(falhas, []);
}, { timeout: 900000 });
for (const t of ["claro", "escuro"]) T(`L8 ${t}: "Mais ações" e os diálogos cabem em 320 px; o título Hoje e a saudação com contraste ≥ 4,5:1`, async () => {
  await tema(t); await page.setViewportSize({ width: 320, height: 640 }); const falhas = [];
  // "Mais ações" do cartão Confirmado (o que tem mais itens) e do Em atendimento
  await ir("agenda");
  for (const k of ["confirmado"]) { const b = `#lista-ag .appt:has(.appt-client[href="#/atendimento/${ids[k]}"]) [data-mais]`;
    if (!(await page.$(b))) continue; await page.$eval(b, (e) => e.scrollIntoView({ block: "center" })); await page.click(b);
    const r = await page.$eval(b, (x) => { const c = x.closest(".appt").getBoundingClientRect(), g = document.getElementById(x.getAttribute("aria-controls"));
      return [...g.querySelectorAll("button, a")].map((i) => { const q = i.getBoundingClientRect(); return { t: i.textContent.trim(), dentro: q.left >= c.left - 1 && q.right <= c.right + 1 && i.scrollWidth <= i.clientWidth + 1 }; }); });
    resultado[`maisAcoes-${t}`] = r; for (const i of r) if (!i.dentro) falhas.push(`Mais ações: ${i.t} sai do cartão`);
    await tela(`mais-acoes-${t}-320`); await page.keyboard.press("Escape"); }
  // diálogos: botões dentro do diálogo e o diálogo dentro da tela
  const caber = async (nome) => { const r = await page.$eval(".modal", (m) => { const b = m.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    return { modal: b.left >= 0 && b.right <= vw, botoes: [...m.querySelectorAll(".modal-actions button")].every((x) => { const q = x.getBoundingClientRect(); return q.left >= b.left && q.right <= b.right && x.scrollWidth <= x.clientWidth + 1; }) }; });
    if (!r.modal || !r.botoes) falhas.push(`diálogo ${nome}: ${JSON.stringify(r)}`); };
  const centro = (sel) => page.$eval(sel, (e) => e.scrollIntoView({ block: "center" }));
  await ir("despesas"); await centro("[data-del]"); await page.click("[data-del]"); await page.waitForSelector(".modal"); await caber("excluir despesa"); await tela(`dialogo-despesa-${t}-320`); await fecharCom("Voltar");
  await ir("agenda"); await centro(`[data-pendencias] [data-status="${ids.pendConfirmado}:Realizado"]`); await page.click(`[data-pendencias] [data-status="${ids.pendConfirmado}:Realizado"]`); await page.waitForSelector(".modal"); await caber("foi realizado"); await fecharCom("Voltar");
  // contraste do topo da tela Hoje (o título "Hoje", a saudação e a data sobre o fundo do destaque)
  await page.setViewportSize({ width: 390, height: 844 }); await ir("hoje");
  const c = await page.evaluate(() => {
    const cor = (s) => { let m = s.match(/^rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { c: v.slice(0, 3).map((x) => x / 255), a: v[3] ?? 1 }; }
      m = s.match(/^color\(srgb ([^)]+)\)/); if (m) { const v = m[1].split(/[ /]+/).filter(Boolean).map(Number); return { c: v.slice(0, 3), a: v[3] ?? 1 }; } throw new Error("cor não reconhecida: " + s); };
    const lum = ({ c }) => c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const fundo = (e) => { for (let x = e; x; x = x.parentElement) { const b = cor(getComputedStyle(x).backgroundColor); if (b.a >= 0.99) return b; } return cor(getComputedStyle(document.documentElement).backgroundColor); };
    return Object.fromEntries([".dash-hero h1", ".dash-greeting", ".dash-hero .eyebrow"].map((s) => { const e = document.querySelector(s), a = lum(cor(getComputedStyle(e).color)), b = lum(fundo(e));
      return [s, Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100]; }));
  });
  resultado[`contraste-${t}`] = c; for (const [s, v] of Object.entries(c)) if (!(v >= 4.5)) falhas.push(`${s}: ${v}:1`);
  const topo = await page.evaluate(() => { const h = document.querySelector(".dash-hero h1").getBoundingClientRect(), g = document.querySelector(".dash-greeting").getBoundingClientRect(); return { h1: document.querySelector(".dash-hero h1").textContent, mesmaLinha: g.top < h.bottom && g.bottom > h.top }; });
  assert.equal(topo.h1, "Hoje"); assert.ok(topo.mesmaLinha, "em 390 px a saudação fica na linha do título (o topo não cresce)");
  await tela(`hoje-topo-${t}-390`);
  assert.deepEqual(falhas, []);
});

// ----------------------------------------------------------------- L9 -----------------------------------------------
// Ajuste do PR #24 (G9): cancelado ou falta vêm antes de "Pago" no texto de pagamento do cartão. Um atendimento quitado
// e depois cancelado (ou marcado como falta) mantém o valor recebido e o histórico; o cartão diz "Recebido R$ X", nunca
// "Pago" nem "a receber", e o valor não entra no indicador "A receber". Roda por último: acrescenta atendimentos ao dia, depois das 16:00 (livre de qualquer outro teste do arquivo).
T("L9 cartão de cancelado ou falta com valor recebido diz \"Recebido R$ X\" (mesmo quitado); normais seguem Pago e A receber; fora do indicador A receber", async () => {
  await page.setViewportSize({ width: 1280, height: 900 }); await tema("claro");
  const n = await page.evaluate(async (h) => {
    const Ag = await import("./js/data/agenda.js"), Fin = await import("./js/data/financeiro.js"), D = await import("./js/data/database.js");
    const cli = (await D.ler("clientes"))[0].id, o = {};
    const novo = (hora, valor) => Ag.salvar({ cliente_id: cli, data: h, horario_agendado: hora, duracao_min: 60, servico: "Corte feminino", valor_centavos: valor, forma_pagamento: "Pix" });
    const pagar = (id, v) => Fin.registrarPagamento(id, "recebimento", v, "Pix", h);
    o.cancInt = await novo("16:00", 22000); await pagar(o.cancInt, 22000); await Ag.mudarStatus(o.cancInt, "Cancelado");   // cancelado, pagamento integral
    o.cancParc = await novo("17:00", 22000); await pagar(o.cancParc, 5000); await Ag.mudarStatus(o.cancParc, "Cancelado"); // cancelado, pagamento parcial
    o.faltaInt = await novo("18:00", 9000); await pagar(o.faltaInt, 9000); await Ag.mudarStatus(o.faltaInt, "Falta");       // falta, pagamento integral
    o.faltaParc = await novo("19:00", 9000); await pagar(o.faltaParc, 3000); await Ag.mudarStatus(o.faltaParc, "Falta");    // falta, pagamento parcial
    o.normPago = await novo("20:00", 6000); for (const s of ["Confirmado", "Em atendimento", "Realizado"]) await Ag.mudarStatus(o.normPago, s); await pagar(o.normPago, 6000); // normal, quitado
    o.normSaldo = await novo("21:00", 12000); for (const s of ["Confirmado", "Em atendimento", "Realizado"]) await Ag.mudarStatus(o.normSaldo, s); await pagar(o.normSaldo, 2000); // normal, com saldo
    return o;
  }, HOJE_B8);
  const esperado = { cancInt: ["Recebido R$ 220,00", 22000, "Pago"], cancParc: ["Recebido R$ 50,00", 5000, "Parcial"], faltaInt: ["Recebido R$ 90,00", 9000, "Pago"],
    faltaParc: ["Recebido R$ 30,00", 3000, "Parcial"], normPago: ["Pago", 6000, "Pago"], normSaldo: ["Parcial · a receber R$ 100,00", 2000, "Parcial"] };
  const pagamentosAntes = (await db("pagamentos")).filter((p) => Object.values(n).includes(p.atendimento_id));
  // o dado: o valor recebido e a situação do pagamento ficam como estavam (nada é estornado nem recalculado para zero)
  for (const [k, [, recebido, st]] of Object.entries(esperado)) { const a = await atendimento(n[k]); assert.equal(a.valor_recebido_centavos, recebido, `${k}: recebido`); assert.equal(a.status_pagamento, st, `${k}: pagamento`); }
  assert.ok(!pagamentosAntes.some((p) => p.tipo === "estorno"), "nenhum estorno");
  const textoCartao = (id) => page.$$eval(`article.appt:has(a.appt-client[href="#/atendimento/${id}"]) .appt-pg`, (l) => l.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
  const lidos = {};
  // onde o cartão aparece: Hoje, o detalhe e, na Agenda, o filtro da situação (Cancelado e Falta são histórico consultável)
  const telas = (k) => ["hoje", `atendimento/${n[k]}`, ...(k.startsWith("canc") ? [`agenda?data=${HOJE_B8}&situacao=Cancelado`] : k.startsWith("falta") ? [`agenda?data=${HOJE_B8}&situacao=Falta`] : [])];
  for (const [k, [texto]] of Object.entries(esperado)) {
    for (const rota of telas(k)) {
      await ir(rota); const t = await textoCartao(n[k]); (lidos[k] ??= {})[rota] = t;
      assert.deepEqual(t, [texto], `${rota} › ${k}: texto de pagamento do cartão`);
      if (k.startsWith("canc") || k.startsWith("falta")) assert.ok(!/pago|a receber/i.test(t[0]), `${rota} › ${k}: nem "Pago" nem "a receber"`);
    }
  }
  resultado.l9 = { ids: n, esperado, lidos };
  // depois de desenhar as telas, os registros continuam iguais (só leitura)
  for (const [k, [, recebido, st]] of Object.entries(esperado)) { const a = await atendimento(n[k]); assert.equal(a.valor_recebido_centavos, recebido, `${k}: recebido depois`); assert.equal(a.status_pagamento, st, `${k}: pagamento depois`); }
  assert.deepEqual((await db("pagamentos")).filter((p) => Object.values(n).includes(p.atendimento_id)), pagamentosAntes, "histórico de pagamentos intacto");
  // A receber: só normais (realizado ou a classificar) com saldo — cancelado e falta nunca entram, nem quitados nem parciais
  const pend = (await db("atendimentos")).filter((a) => ["Realizado", "A classificar"].includes(a.status_atendimento) && ["Pendente", "Parcial"].includes(a.status_pagamento) && a.valor_centavos > (a.valor_recebido_centavos || 0));
  const idsPend = pend.map((a) => a.id);
  for (const k of ["cancInt", "cancParc", "faltaInt", "faltaParc", "normPago"]) assert.ok(!idsPend.includes(n[k]), `${k}: fora do A receber`);
  assert.ok(idsPend.includes(n.normSaldo), "normal com saldo: no A receber");
  const total = "R$ " + (pend.reduce((s, a) => s + a.valor_centavos - (a.valor_recebido_centavos || 0), 0) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
  await ir("financeiro?aba=pendencias");
  const hrefs = await page.$$eval("#vista .mini-list a[href^='#/atendimento/']", (l) => l.map((a) => +a.getAttribute("href").split("/")[2]));
  assert.deepEqual([...hrefs].sort((a, b) => a - b), [...idsPend].sort((a, b) => a - b), "a aba A receber lista exatamente os atendimentos com saldo");
  for (const k of ["cancInt", "cancParc", "faltaInt", "faltaParc"]) assert.ok(!hrefs.includes(n[k]), `${k}: fora da lista A receber`);
  assert.equal((await page.textContent("nav.tabs a.active")).trim(), `A receber (${pend.length})`);
  for (const rota of ["financeiro", "painel", "hoje"]) { await ir(rota);
    const v = await page.$$eval(".kpi, .dash-metrics .today-card", (l) => l.filter((c) => c.querySelector(".stat-label")?.textContent.trim() === "A receber").map((c) => c.querySelector("strong").textContent.trim()));
    assert.deepEqual(v, [total], `${rota}: indicador A receber = soma dos normais com saldo`); }
  await tela("l9-cartoes");
});
