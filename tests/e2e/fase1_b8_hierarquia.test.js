// 11.12.0 — Fase 1 da auditoria UX/UI, bloco B8: hierarquia de Hoje e Agenda (H1, H2, H7, A1, A2), ações dos cartões
// (H3) e atalhos/botão + (G5). Critérios de aceitação, no Chromium, com o dia de tests/e2e/_dia_b8.js (relógio 10:40;
// um atendimento em cada situação e duas pendências de dias anteriores):
//  C1  Hoje em 390×844 e 1280×900: o Próximo atendimento e a Agenda do dia (título e o primeiro cartão: horário e
//      cliente) na primeira tela, antes dos indicadores; no celular, acima da barra inferior e da faixa do botão +.
//      Cada informação uma vez: sem o resumo do topo, sem os avisos que repetiam o Próximo e o cartão Clientes.
//  C2  Cartões (Hoje, Agenda, pendências e detalhe): no máximo duas ações à vista — a principal da situação e "Mais
//      ações" com as demais —, um selo (a situação) e o pagamento uma vez, como texto junto do valor.
//  C3  Nenhuma ação removida: para administrador, recepção e funcionário, as ações de cada cartão (à vista + "Mais
//      ações") contêm todas as da 11.11.0 (a main antes do B8, servida lado a lado com os mesmos dados); a única nova é
//      Consultar no realizado. Nenhum perfil tem Iniciar num Agendado.
//  C9  Ação principal por situação (decisão de produto): Agendado → Confirmar; Confirmado → Iniciar; Em atendimento →
//      Concluir; Realizado com saldo → Receber; Falta e Cancelado sem Receber; pendência → Foi realizado. Todas as ações
//      de cada cartão, nos três perfis (administração, recepção, funcionário), em Hoje, Agenda, pendências e detalhe.
//      O funcionário não inicia um Agendado pela tela: primeiro alguém com permissão confirma, depois ele inicia.
//  C4  "Mais ações": botão com aria-expanded; teclado (Enter abre, Tab entra, Escape fecha e devolve o foco); clique
//      fora fecha; um aberto por vez.
//  C5  Botão + no celular: nada da tela por baixo dele, do topo ao fim de cada tela (o conteúdo passa por trás de uma
//      faixa opaca); o fim de cada tela fica acima da faixa; a barra inferior continua inteira; o toque na faixa não
//      chega a um botão escondido; o botão e a faixa saem nos formulários e com um campo de texto em foco.
//  C6  Atalhos: no celular, fora da tela Hoje (o + tem os mesmos cinco); no tablet e no desktop, uma linha, sem palavra
//      partida e sem texto fora do atalho.
//  C7  Agenda: navegação de data antes das pendências (com aviso e "Ver pendências", o ícone na primeira linha do
//      texto); no celular, ← data → numa linha.
//  C8  Tema claro e escuro: contraste ≥ 4,5:1 nos textos novos; a faixa do + com a cor do fundo da página.
// Capturas em tests/e2e/saida/telas/ e medidas em tests/e2e/saida/fase1_b8_hierarquia.json (fora do git).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { semNavegador, versaoAtual, versaoGit, refExiste, servidor, navegador, abrir, configurarAdmin, entrarUI, limpar, gravarSaida, SAIDA } from "./_ambiente.js";
import { semearDiaB8, AGORA_B8 } from "./_dia_b8.js";

const REF_11_11 = "bb4e25ca31818baf1c2dc85e8258ba5fcf1eb2f3"; // 11.11.0: a main sobre a qual o B8 foi feito
const SENHA = "senha-de-teste-123"; // a mesma da administradora criada por configurarAdmin
let dir, srv, nav, ctx, page, ids; const resultado = {};
const T = (nome, fn, extra = {}) => test(nome, { skip: semNavegador, timeout: 300000, ...extra }, fn);

/** App aberto com a administradora, o dia do B8 e mais dois usuários (recepção e funcionário). */
async function preparar(p, url) {
  await p.clock.setFixedTime(new Date(AGORA_B8));
  await abrir(p, url); await configurarAdmin(p); const i = await semearDiaB8(p);
  await p.evaluate(async (s) => { const U = await import("./js/data/usuarios.js");
    await U.criar({ nome: "Joana Recepção", usuario: "recep", perfil: "recepcao", senha: s });
    await U.criar({ nome: "Bruna Funcionária", usuario: "func", perfil: "funcionario", senha: s }); }, SENHA);
  return i;
}
before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); ids = await preparar(page, srv.url);
  mkdirSync(path.join(SAIDA, "telas"), { recursive: true });
});
after(async () => { if (semNavegador) return; gravarSaida("fase1_b8_hierarquia.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

const tema = (t, p = page) => p.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
/** Passa por uma rota neutra e marca o conteúdo: só vale a tela desenhada DEPOIS da navegação. */
async function ir(rota, p = page) {
  await p.evaluate(() => { location.hash = "#/neutra-b8"; }); await p.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await p.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await p.evaluate((h) => { location.hash = h; }, "#/" + rota); await p.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await p.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
}
async function comoPerfil(usuario, p = page) {
  await p.evaluate(async () => (await import("./js/data/usuarios.js")).sair()); await entrarUI(p, usuario, SENHA);
}
const tela = (nome, p = page) => p.screenshot({ path: path.join(SAIDA, "telas", `fase1-b8-${nome}.png`) });
const situacoes = () => page.evaluate(async () => Object.fromEntries((await (await import("./js/data/database.js")).ler("atendimentos")).map((a) => [a.id, a.status_atendimento])));

// ----------------------------------------------------------------- C1 -----------------------------------------------
/** Posições na tela Hoje e o limite de baixo da área livre (a barra inferior e, no celular, a faixa do botão +). */
const medirHoje = () => page.evaluate(() => {
  const r = (e) => e.getBoundingClientRect(), vis = (e) => e && e.getClientRects().length > 0 && getComputedStyle(e).display !== "none";
  const nav = document.querySelector(".bottom-nav"), fab = document.querySelector(".fab"), faixa = getComputedStyle(document.body, "::after");
  const limite = Math.min(vis(nav) ? r(nav).top : innerHeight, vis(fab) && faixa.display !== "none" ? innerHeight - parseFloat(faixa.height) : innerHeight);
  const h2 = [...document.querySelectorAll("#vista h2")].find((x) => x.textContent.trim() === "Agenda de hoje"), agenda = h2.closest(".panel");
  const c = document.querySelector("#lista-hoje .appt"), prox = document.querySelector(".next-card"), met = document.querySelector(".dash-metrics");
  const txt = document.querySelector("#vista").innerText;
  return { limite: Math.round(limite), topo: Math.round(r(document.querySelector(".appbar")).bottom), proxTop: Math.round(r(prox).top), proxBottom: Math.round(r(prox).bottom),
    agendaTop: Math.round(r(agenda).top), h2Bottom: Math.round(r(h2).bottom), hora: c.querySelector(".appt-time strong").textContent, horaBottom: Math.round(r(c.querySelector(".appt-time strong")).bottom),
    clienteBottom: Math.round(r(c.querySelector(".appt-client")).bottom), cardBottom: Math.round(r(c).bottom), metTop: Math.round(r(met).top), metNaLateral: !!met.closest(".dash-side"),
    mainAntesDaLateral: !!(document.querySelector(".dash-main").compareDocumentPosition(document.querySelector(".dash-side")) & Node.DOCUMENT_POSITION_FOLLOWING),
    resumoTopo: document.querySelectorAll(".dash-hero p, .dash-hero .muted").length, avisos: [...document.querySelectorAll("#vista .insight")].map((i) => i.textContent.trim()),
    vezes: Object.fromEntries(["Próximo atendimento", "Recebido hoje", "Previsto", "Aniversários", "Ver valores a receber"].map((s) => [s, txt.split(new RegExp(s, "i")).length - 1])) };
});

T("C1 Hoje 390×844: Próximo atendimento e Agenda do dia (título, horário e cliente do 1º cartão) na primeira tela, antes dos indicadores", async () => {
  await tema("claro"); await page.setViewportSize({ width: 390, height: 844 }); await ir("hoje");
  const m = await medirHoje(); resultado.hoje390 = m; await tela("hoje-390");
  assert.ok(m.proxTop >= m.topo && m.proxBottom <= m.limite, `Próximo inteiro na primeira tela (${m.proxTop}–${m.proxBottom}, área livre até ${m.limite})`);
  assert.ok(m.h2Bottom <= m.limite, `título "Agenda de hoje" na primeira tela (${m.h2Bottom} ≤ ${m.limite})`);
  assert.ok(m.horaBottom <= m.limite && m.clienteBottom <= m.limite, `horário (${m.hora}) e cliente do 1º cartão na primeira tela (${m.horaBottom}/${m.clienteBottom} ≤ ${m.limite})`);
  assert.ok(m.proxTop < m.agendaTop && m.agendaTop < m.metTop, "ordem: Próximo, Agenda, indicadores");
  assert.equal(m.mainAntesDaLateral, true, "no código também: agenda antes do resumo (leitores de tela e ordem do Tab)");
  assert.equal(m.resumoTopo, 0, "o topo só tem data e saudação (o resumo repetia os indicadores)");
  assert.deepEqual(m.avisos, [], "às 10:40 nada está atrasado; os avisos que repetiam Próximo/Clientes saíram");
  assert.deepEqual(m.vezes, { "Próximo atendimento": 1, "Recebido hoje": 1, "Previsto": 1, "Aniversários": 1, "Ver valores a receber": 1 }, "cada informação uma vez");
});
T("C1 Hoje 1280×900: Próximo e o 1º cartão inteiro da Agenda do dia na primeira tela; indicadores na lateral", async () => {
  await tema("claro"); await page.setViewportSize({ width: 1280, height: 900 }); await ir("hoje");
  const m = await medirHoje(); resultado.hoje1280 = m; await tela("hoje-1280");
  assert.ok(m.proxBottom <= m.limite && m.h2Bottom <= m.limite, "Próximo e título da agenda na primeira tela");
  assert.ok(m.cardBottom <= m.limite, `o 1º cartão inteiro na primeira tela (${m.cardBottom} ≤ ${m.limite})`);
  assert.equal(m.metNaLateral, true, "indicadores na lateral"); assert.ok(m.metTop < m.limite, "e visíveis na primeira tela");
  assert.ok(m.proxTop < m.agendaTop, "Próximo acima da agenda");
});

// ----------------------------------------------------------------- C2 -----------------------------------------------
/** Ações, selos e pagamento de cada cartão da tela. */
const cartoes = (p = page) => p.evaluate(() => [...document.querySelectorAll("#vista .appt")].map((c) => {
  const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const todas = [...c.querySelectorAll(".appt-actions button, .appt-actions a")];
  return { id: +(c.querySelector(".appt-client").getAttribute("href").split("/").pop()),
    lugar: c.closest("[data-pendencias]") ? "pendencias" : c.closest("#lista-hoje") ? "hoje" : c.closest("#lista-ag") ? "agenda" : c.closest(".detail-grid") ? "detalhe" : "outro",
    visiveis: todas.filter(vis).map((e) => (e.matches("[data-mais]") ? "Mais ações" : e.textContent.trim())), principal: [...c.querySelectorAll(".appt-actions .act-primary")].map((e) => e.textContent.trim()),
    noMenu: [...c.querySelectorAll(".appt-more button, .appt-more a")].map((e) => e.textContent.trim()), total: todas.filter((e) => !e.matches("[data-mais]")).length,
    selos: [...c.querySelectorAll(".badge")].map((b) => b.className.replace("badge ", "") + ":" + b.textContent.trim()), pagamento: [...c.querySelectorAll(".appt-pg")].map((e) => e.textContent.replace(/\s+/g, " ").trim()) };
}));
/** Ação principal esperada (administrador), pela decisão de produto (veja C9). */
const PRINCIPAL = { falta: [], pago: [], parcial: ["Receber"], andamento: ["Concluir"], confirmado: ["Iniciar"], agendado: ["Confirmar"], cancelado: [], encaixe: ["Receber"], pendAgendado: ["Foi realizado"], pendConfirmado: ["Foi realizado"] };
// 11.13.0 (B9, G9): falta e cancelado não têm valor "a receber" (o Financeiro também não os conta).
const PAGAMENTO = { falta: [], pago: ["Pago"], parcial: ["Parcial · a receber R$ 170,00"], andamento: ["A receber R$ 90,00"], confirmado: ["A receber R$ 60,00"], agendado: ["A receber R$ 320,00"], cancelado: [], encaixe: ["A receber R$ 90,00"], pendAgendado: ["A receber R$ 220,00"], pendConfirmado: ["A receber R$ 90,00"] };

for (const largura of [390, 1280]) T(`C2 ${largura}px: no máximo duas ações à vista (a principal da situação e "Mais ações"), um selo e o pagamento uma vez`, async () => {
  await tema("claro"); await page.setViewportSize({ width: largura, height: largura < 700 ? 844 : 900 });
  const apelido = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v, k])), vistos = [], falhas = [];
  for (const rota of ["hoje", "agenda", ...Object.values(ids).map((i) => `atendimento/${i}`)]) {
    await ir(rota); for (const c of await cartoes()) vistos.push({ rota, ...c, apelido: apelido[c.id] });
  }
  for (const c of vistos) {
    const k = `${c.rota} ${c.lugar} ${c.apelido}`;
    if (c.visiveis.length > 2) falhas.push(`${k}: ${c.visiveis.length} ações à vista (${c.visiveis.join(", ")})`);
    // à vista: a principal (se houver) e, das demais, a única direto ou duas ou mais no "Mais ações" (tabela do B8: no
    // realizado sem saldo, Consultar e Editar ficam no menu mesmo sem ação principal)
    const resto = c.total - c.principal.length;
    if (resto >= 2 && (!c.visiveis.includes("Mais ações") || c.noMenu.length !== resto)) falhas.push(`${k}: ${resto} ações além da principal fora do "Mais ações" (${c.visiveis.join(", ")})`);
    if (resto <= 1 && c.visiveis.length !== c.total) falhas.push(`${k}: com ${c.total} ação(ões), todas deveriam estar à vista (${c.visiveis.join(", ")})`);
    if (JSON.stringify(c.principal) !== JSON.stringify(PRINCIPAL[c.apelido])) falhas.push(`${k}: principal ${JSON.stringify(c.principal)}, esperado ${JSON.stringify(PRINCIPAL[c.apelido])}`);
    if (c.selos.length !== 1 || !c.selos[0].startsWith("badge-at-")) falhas.push(`${k}: selos ${JSON.stringify(c.selos)} (esperado só o da situação)`);
    if (JSON.stringify(c.pagamento) !== JSON.stringify(PAGAMENTO[c.apelido])) falhas.push(`${k}: pagamento ${JSON.stringify(c.pagamento)}, esperado ${JSON.stringify(PAGAMENTO[c.apelido])}`);
  }
  resultado[`cartoes${largura}`] = vistos; await ir("agenda"); await tela(`agenda-${largura}`);
  assert.ok(vistos.filter((c) => c.rota === "hoje").length === 8 && vistos.filter((c) => c.lugar === "pendencias").length === 2, "cartões de Hoje e das pendências presentes");
  assert.deepEqual(falhas, []);
});

// ----------------------------------------------------------------- C3 -----------------------------------------------
/** Ações de cada cartão, à vista ou no "Mais ações": "status:<nova situação>" ou "link:<endereço>" (o rótulo vai junto). */
const acoesDosCartoes = (p) => p.evaluate(() => [...document.querySelectorAll("#vista .appt")].map((c) => ({
  id: +(c.querySelector(".appt-client").getAttribute("href").split("/").pop()),
  lugar: c.closest("[data-pendencias]") ? "pendencias" : c.closest("#lista-hoje") ? "hoje" : c.closest("#lista-ag") ? "agenda" : "detalhe",
  acoes: [...c.querySelectorAll(".appt-actions [data-status], .appt-actions a.act-btn")].map((e) => [e.dataset.status ? "status:" + e.dataset.status.split(":")[1] : "link:" + e.getAttribute("href"), e.textContent.trim()]) })));
async function coletarAcoes(p, i) {
  const out = {};
  for (const perfil of ["admin", "recep", "func"]) {
    await comoPerfil(perfil, p);
    for (const rota of ["hoje", "agenda", ...Object.values(i).map((x) => `atendimento/${x}`)]) { await ir(rota, p);
      for (const c of await acoesDosCartoes(p)) out[`${perfil}|${c.lugar}|${c.id}`] = c.acoes; }
  }
  await comoPerfil("admin", p); return out;
}
T("C3 nenhuma ação removida: cada cartão (admin, recepção, funcionário) tem todas as ações da 11.11.0; nova só Consultar no realizado; nenhum Iniciar num Agendado", async () => {
  const dAnt = versaoGit(REF_11_11), sAnt = await servidor(dAnt), cAnt = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  try {
    const pAnt = await cAnt.newPage(), iAnt = await preparar(pAnt, sAnt.url);
    assert.deepEqual(iAnt, ids, "mesmos dados (mesmos ids) nas duas versões");
    await page.setViewportSize({ width: 1280, height: 900 });
    const antes = await coletarAcoes(pAnt, iAnt), depois = await coletarAcoes(page, ids), st = await situacoes();
    const removidas = [], inesperadas = [], novas = [];
    for (const [k, lista] of Object.entries(antes)) {
      if (!depois[k]) { removidas.push(`${k}: cartão ausente`); continue; }
      const agora = new Set(depois[k].map(([c]) => c));
      for (const [chave, rotulo] of lista) if (!agora.has(chave)) removidas.push(`${k}: ${rotulo} (${chave})`);
    }
    for (const [k, lista] of Object.entries(depois)) {
      const [, lugar, id] = k.split("|"), eram = new Set((antes[k] || []).map(([c]) => c));
      for (const [chave, rotulo] of lista.filter(([c]) => !eram.has(c))) {
        const ok = chave === `link:#/atendimento/${id}` && rotulo === "Consultar" && st[id] === "Realizado" && lugar !== "detalhe";
        (ok ? novas : inesperadas).push(`${k}: ${rotulo} (${chave})`);
      }
    }
    resultado.acoes = { antes, depois, novas };
    assert.deepEqual(removidas, [], "ações da 11.11.0 que sumiram");
    assert.deepEqual(inesperadas, [], "ações novas fora das previstas");
    assert.ok(Object.keys(antes).length >= 60, `cartões comparados: ${Object.keys(antes).length}`);
    const iniciarAgendado = Object.entries(depois).filter(([k, l]) => st[k.split("|")[2]] === "Agendado" && l.some(([c]) => c === "status:Em atendimento")).map(([k]) => k);
    assert.deepEqual(iniciarAgendado, [], "Iniciar num Agendado (nenhum perfil: primeiro confirma)");
    assert.ok(novas.some((n) => n.startsWith(`admin|hoje|${ids.pago}: Consultar`)), "Consultar no realizado");
    // e o rótulo "Pagamento" virou "Receber" (mesmo endereço)
    assert.ok(antes[`admin|hoje|${ids.parcial}`].some(([c, r]) => c.endsWith("/pagamento") && r === "Pagamento") && depois[`admin|hoje|${ids.parcial}`].some(([c, r]) => c.endsWith("/pagamento") && r === "Receber"));
  } finally { await cAnt.close(); await sAnt.fechar(); limpar(dAnt); }
}, { skip: semNavegador || (!refExiste(REF_11_11) && "referência 11.11.0 ausente neste clone") });

// ----------------------------------------------------------------- C4 -----------------------------------------------
T("C4 \"Mais ações\": Enter abre (aria-expanded), Tab entra no grupo, Escape fecha e devolve o foco; clique fora fecha; um aberto por vez", async () => {
  await tema("claro"); await page.setViewportSize({ width: 1280, height: 900 }); await ir("agenda");
  const bA = page.locator(`#lista-ag .appt:has(.appt-client[href="#/atendimento/${ids.agendado}"]) [data-mais]`), bB = page.locator(`#lista-ag .appt:has(.appt-client[href="#/atendimento/${ids.confirmado}"]) [data-mais]`);
  assert.deepEqual([await bA.count(), await bB.count()], [1, 1], 'cartões Agendado e Confirmado com o botão "Mais ações"');
  const grupo = async (b) => page.locator("#" + (await b.getAttribute("aria-controls")));
  const gA = await grupo(bA), gB = await grupo(bB);
  assert.equal(await bA.getAttribute("aria-expanded"), "false"); assert.equal(await gA.isVisible(), false);
  assert.match(await bA.textContent(), /Mais ações — Eduarda Lima, 13:00/, "nome acessível diz de qual cartão é");
  await bA.focus(); await page.keyboard.press("Enter");
  assert.equal(await bA.getAttribute("aria-expanded"), "true"); assert.equal(await gA.isVisible(), true);
  assert.equal(await gA.getAttribute("role"), "group");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate((id) => !!document.activeElement.closest("#" + id), await bA.getAttribute("aria-controls")), true, "Tab vai para a 1ª ação do grupo");
  await page.keyboard.press("Escape");
  assert.equal(await bA.getAttribute("aria-expanded"), "false"); assert.equal(await gA.isVisible(), false);
  assert.equal(await page.evaluate(() => document.activeElement.matches("[data-mais]") && document.activeElement.getAttribute("aria-expanded")), "false", "foco de volta no botão");
  await bA.click(); await bB.click();
  assert.deepEqual([await gA.isVisible(), await gB.isVisible()], [false, true], "abrir outro fecha o primeiro");
  await page.click("#vista h1"); assert.equal(await gB.isVisible(), false, "clique fora fecha");
  await bB.click(); await bB.click(); assert.equal(await gB.isVisible(), false, "o próprio botão fecha");
  // Regressão (revisão do PR #23): clique FORA da raiz da tela (#vista) também fecha — o cabeçalho (botão de privacidade,
  // busca) fica fora dela. Clique dentro do grupo e na confirmação aberta por uma ação do grupo continuam sem fechar.
  const aberto = async () => [await bB.getAttribute("aria-expanded"), await gB.isVisible()];
  const priv = page.locator("#privacidade-btn"), privAntes = await priv.getAttribute("aria-pressed");
  await bB.click(); assert.deepEqual(await aberto(), ["true", true]);
  await priv.click(); assert.deepEqual(await aberto(), ["false", false], "clique no botão de privacidade (fora de #vista) fecha");
  await priv.click(); assert.equal(await priv.getAttribute("aria-pressed"), privAntes, "privacidade de volta como estava");
  await bB.click(); await page.click("#busca-global"); assert.deepEqual(await aberto(), ["false", false], "clique na busca do cabeçalho (fora de #vista) fecha");
  await page.keyboard.press("Escape"); await page.waitForSelector("#paleta", { state: "hidden" });
  await bB.click(); await page.mouse.click(5, 5); assert.deepEqual(await aberto(), ["false", false], "clique no canto da página (fora de #vista) fecha");
  await bB.click(); await gB.dispatchEvent("click"); assert.deepEqual(await aberto(), ["true", true], "clique dentro do grupo não fecha");
  await gB.locator('[data-status$=":Cancelado"]').click(); await page.waitForSelector(".modal-scrim [data-no]");
  await page.click(".modal-scrim [data-no]"); await page.waitForSelector(".modal-scrim", { state: "detached" });
  assert.deepEqual(await aberto(), ["true", true], "cancelar a confirmação de uma ação do grupo não fecha o grupo");
  assert.equal(await page.evaluate(() => document.activeElement.matches('[data-status$=":Cancelado"]')), true, "foco de volta na ação, visível");
  await page.keyboard.press("Escape"); assert.deepEqual(await aberto(), ["false", false], "Escape ainda fecha");
  assert.equal(await page.evaluate(() => document.activeElement.matches("[data-mais]")), true, "e devolve o foco ao botão");
});

// ----------------------------------------------------------------- C5 -----------------------------------------------
/** Com o botão + invisível, o que aparece nos pontos da área dele (grade 7 × 7), rolando a tela do topo ao fim.
 *  A rolagem é instantânea: o app rola suave (html { scroll-behavior: smooth }) quando não há redução de movimento. */
const sobOBotao = () => page.evaluate(async () => {
  const fab = document.querySelector(".fab"); if (!fab || getComputedStyle(fab).display === "none") return null;
  const f = fab.getBoundingClientRect(), faixa = getComputedStyle(document.body, "::after"), alt = parseFloat(faixa.height) || 0 /* sem faixa: "auto" */, topoFaixa = innerHeight - alt;
  const nav = document.querySelector(".bottom-nav").getBoundingClientRect(), max = document.documentElement.scrollHeight - innerHeight, achados = new Set(); let passos = 0;
  const quadro = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  fab.style.visibility = "hidden";
  try {
    for (let y = 0; ; y += 40) { scrollTo({ top: Math.min(y, max), behavior: "instant" }); await quadro(); passos++;
      if (Math.abs(scrollY - Math.min(y, max)) > 1) throw new Error(`rolagem não chegou a ${Math.min(y, max)} (está em ${scrollY})`);
      for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const e = document.elementFromPoint(f.left + 1 + (f.width - 2) * i / 6, f.top + 1 + (f.height - 2) * j / 6);
        if (e && e.closest("#vista")) achados.add(`${e.tagName.toLowerCase()}.${e.className}: ${e.textContent.trim().slice(0, 30)}`); }
      if (y >= max) break; }
  } finally { fab.style.visibility = ""; }
  scrollTo({ top: max, behavior: "instant" }); await quadro();
  const folhas = [...document.querySelectorAll("#vista *")].filter((e) => !e.children.length && e.getClientRects().length && getComputedStyle(e).position !== "absolute");
  const fundo = Math.max(...folhas.map((e) => e.getBoundingClientRect().bottom));
  const bordaNav = document.elementFromPoint(nav.left + nav.width / 2, nav.top + 1), toque = document.elementFromPoint(24, topoFaixa + 12);
  scrollTo({ top: 0, behavior: "instant" });
  return { passos, achados: [...achados], faixa: faixa.display, gradiente: faixa.backgroundImage, fundoPagina: getComputedStyle(document.body).backgroundColor,
    fabNaFaixa: f.top >= topoFaixa + 8 && f.bottom <= nav.top, fimAcimaDaFaixa: fundo <= topoFaixa + 1, fundo: Math.round(fundo), topoFaixa: Math.round(topoFaixa),
    navInteira: !!(bordaNav && bordaNav.closest(".bottom-nav")), toque: toque ? (toque.closest("#vista") ? "conteúdo" : toque.tagName.toLowerCase()) : null };
});
const ROTAS_FAB = () => ["hoje", "agenda", "atendimentos", "clientes", "financeiro", "servicos", "painel", `atendimento/${ids.parcial}`];
for (const [w, h] of [[390, 844], [320, 640]]) T(`C5 ${w}×${h}: nada da tela sob o botão +, do topo ao fim (8 telas, claro e escuro); fim acima da faixa; barra inteira; toque na faixa não atravessa`, async () => {
  await page.setViewportSize({ width: w, height: h }); const falhas = [], medidas = [];
  for (const t of ["claro", "escuro"]) { await tema(t);
    for (const rota of ROTAS_FAB()) { await ir(rota); const m = await sobOBotao(); medidas.push({ t, rota, ...m });
      if (!m) { falhas.push(`${t} ${rota}: sem botão +`); continue; }
      if (m.achados.length) falhas.push(`${t} ${rota}: sob o botão: ${m.achados.slice(0, 5).join(" | ")}`);
      if (m.faixa !== "block" || !m.fabNaFaixa) falhas.push(`${t} ${rota}: botão fora da faixa opaca`);
      // a faixa termina opaca na cor do fundo da página (até 8 px de transição no alto)
      if (!m.gradiente.includes(m.fundoPagina + " 8px")) falhas.push(`${t} ${rota}: faixa ${m.gradiente} × fundo ${m.fundoPagina}`);
      if (!m.fimAcimaDaFaixa) falhas.push(`${t} ${rota}: fim da tela em ${m.fundo}, faixa começa em ${m.topoFaixa}`);
      if (!m.navInteira) falhas.push(`${t} ${rota}: a faixa cobre a borda da barra inferior`);
      if (m.toque !== "body") falhas.push(`${t} ${rota}: toque na faixa chega a ${m.toque}`);
    }
    await ir("hoje"); await page.evaluate(() => scrollTo({ top: 700, behavior: "instant" })); await tela(`fab-${t}-${w}-rolado`);
  }
  resultado[`fab${w}`] = medidas; assert.deepEqual(falhas, []);
});
T("C5 390px: o botão + e a faixa saem nos formulários (cadastro, edição, pagamento, despesas, configurações) e com campo de texto em foco", async () => {
  await tema("claro"); await page.setViewportSize({ width: 390, height: 844 });
  const estado = () => page.evaluate(() => [getComputedStyle(document.querySelector(".fab")).display, getComputedStyle(document.body, "::after").display].join("/"));
  const falhas = [];
  for (const rota of ["atendimento/novo", `atendimento/${ids.agendado}/editar`, `atendimento/${ids.parcial}/pagamento`, "atendimento/encaixe", "cliente/novo", "servico/novo", "despesas", "usuarios", "minha-senha", "config"]) {
    await ir(rota); const e = await estado(); if (e !== "none/none") falhas.push(`${rota}: ${e}`);
  }
  await ir("clientes"); assert.equal(await estado(), "grid/block", "lista de clientes: botão + e faixa");
  await page.focus("#f-busca input:not([type=hidden])"); assert.equal(await estado(), "none/none", "campo de busca em foco: saem");
  await page.evaluate(() => document.activeElement.blur()); assert.equal(await estado(), "grid/block", "sem foco: voltam");
  await page.focus(".appbar .global-search input"); assert.equal(await estado(), "none/none", "busca global em foco: saem");
  await page.evaluate(() => document.activeElement.blur());
  assert.deepEqual(falhas, []);
});

// ----------------------------------------------------------------- C6 -----------------------------------------------
const linhaDeAtalhos = () => page.evaluate(() => {
  const row = document.querySelector("#vista .quick-actions"); if (!row) return null; const qs = [...row.querySelectorAll(".qa")], b = row.getBoundingClientRect();
  const partidas = []; for (const q of qs) { const tw = document.createTreeWalker(q, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) for (const m of n.textContent.matchAll(/\S{3,}/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      if (new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top / 4))).size > 1) partidas.push(m[0]); } }
  return { display: getComputedStyle(row).display, n: qs.length, hrefs: qs.map((q) => q.getAttribute("href")), tops: qs.map((q) => Math.round(q.getBoundingClientRect().top)), altura: Math.round(b.height),
    fora: qs.filter((q) => q.scrollWidth > q.clientWidth + 1 || q.getBoundingClientRect().right > b.right + 1).map((q) => q.textContent.trim()), partidas };
});
T("C6 atalhos: no celular saem da tela Hoje (o botão + abre os mesmos cinco); no tablet e no desktop, uma linha sem palavra partida", async () => {
  await tema("claro"); await page.setViewportSize({ width: 390, height: 844 }); await ir("hoje");
  const cel = await linhaDeAtalhos(); assert.ok(cel, "tela Hoje com a seção de atalhos"); assert.equal(cel.display, "none", "celular: sem os atalhos grandes");
  await page.click("#abrir-acoes"); await page.waitForSelector("#folha-acoes:not([hidden])");
  assert.deepEqual(await page.$$eval("#folha-acoes .qa", (l) => l.map((a) => a.getAttribute("href"))), cel.hrefs, "o + tem os mesmos atalhos");
  await page.keyboard.press("Escape"); await page.waitForSelector("#folha-acoes", { state: "hidden" });
  const falhas = [];
  for (const [w, h] of [[700, 900], [768, 1024], [1024, 768], [1100, 900], [1280, 900], [1600, 900]]) {
    await page.setViewportSize({ width: w, height: h }); await ir("hoje"); const m = await linhaDeAtalhos(); resultado[`atalhos${w}`] = m;
    if (!m) { falhas.push(`${w}: sem a seção de atalhos`); continue; }
    if (m.display === "none" || m.n !== 5) falhas.push(`${w}: ${m.n} atalhos, display ${m.display}`);
    if (Math.max(...m.tops) - Math.min(...m.tops) > 1) falhas.push(`${w}: atalhos em mais de uma linha (${m.tops})`);
    if (m.altura > 72) falhas.push(`${w}: linha com ${m.altura} px (compacta: ≤ 72)`);
    if (m.partidas.length || m.fora.length) falhas.push(`${w}: partidas ${m.partidas} · fora ${m.fora}`);
    if (JSON.stringify(m.hrefs) !== JSON.stringify(cel.hrefs)) falhas.push(`${w}: atalhos diferentes`);
    if (await page.$eval(".fab", (f) => getComputedStyle(f).display) !== "none") falhas.push(`${w}: botão + aparece fora do celular`);
    if (w === 768 || w === 1280) await tela(`atalhos-${w}`);
  }
  assert.deepEqual(falhas, []);
});

// ----------------------------------------------------------------- C7 -----------------------------------------------
const medirAgenda = () => page.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
  const nav = [...document.querySelectorAll(".agenda-date-nav > *")].filter((e) => e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect();
    return { el: e.matches(".text-link") ? "hoje" : e.matches("input") ? "data" : e.getAttribute("aria-label"), meio: Math.round(b.top + b.height / 2) }; });
  return { barra: r(".agenda-bar").top, barraAltura: Math.round(r(".agenda-bar").height), lista: r("#lista-ag").top, pend: r("[data-pendencias]").top, aviso: r(".agenda-aviso-pend")?.top ?? null,
    avisoTexto: document.querySelector(".agenda-aviso-pend")?.textContent.replace(/\s+/g, " ").trim() ?? "", nav,
    // o ícone do aviso na altura da primeira linha do texto (o <strong> abre a frase), e não numa linha só dele
    avisoIcone: (() => { const a = document.querySelector(".agenda-aviso-pend"); if (!a) return null; const i = a.querySelector(".ico").getBoundingClientRect(), s = a.querySelector("strong").getBoundingClientRect();
      return { meio: Math.round(i.top + i.height / 2), linha1: [Math.round(s.top), Math.round(s.bottom)], altura: Math.round(a.getBoundingClientRect().height) }; })() };
});
for (const [w, h] of [[390, 844], [1280, 900]]) T(`C7 Agenda ${w}px: data antes das pendências, aviso com "Ver pendências"${w < 700 ? ", ← data → numa linha" : ""}`, async () => {
  await tema("claro"); await page.setViewportSize({ width: w, height: h }); await ir("agenda");
  const m = await medirAgenda(); resultado[`agenda${w}`] = m;
  assert.ok(m.barra < m.aviso && m.aviso < m.lista && m.lista < m.pend, `ordem: data (${m.barra}), aviso (${m.aviso}), dia (${m.lista}), pendências (${m.pend})`);
  assert.match(m.avisoTexto, /^2 agendamentos de dias anteriores sem conclusão\. Ver pendências$/);
  assert.ok(m.avisoIcone.meio >= m.avisoIcone.linha1[0] && m.avisoIcone.meio <= m.avisoIcone.linha1[1], `ícone do aviso na primeira linha do texto: ${JSON.stringify(m.avisoIcone)}`);
  if (w < 700) {
    const linha = m.nav.filter((x) => x.el !== "hoje");
    assert.deepEqual(linha.map((x) => x.el), ["Anterior", "data", "Próximo"]);
    assert.ok(Math.max(...linha.map((x) => x.meio)) - Math.min(...linha.map((x) => x.meio)) <= 4, `← data → numa linha: ${JSON.stringify(m.nav)}`);
    assert.ok(m.barraAltura <= 220, `barra de data compacta: ${m.barraAltura} px (antes: 345)`);
  }
  await page.click("[data-ir-pendencias]");
  await page.waitForFunction(() => new Promise((r) => { const y = scrollY; setTimeout(() => r(scrollY === y && y > 0), 300); }), null, { timeout: 8000 }); // a rolagem suave terminou (300 ms parada)
  const foco = await page.evaluate(() => { const e = document.activeElement, b = e.getBoundingClientRect(), topo = document.querySelector(".appbar").getBoundingClientRect().bottom; return { pend: !!e.closest("[data-pendencias]") && e.tagName === "H2", top: b.top, topo, vh: innerHeight }; });
  assert.equal(foco.pend, true, "foco no título das pendências");
  assert.ok(foco.top >= foco.topo && foco.top < foco.vh / 2, `título visível abaixo do topo fixo (${Math.round(foco.top)}; topo ${Math.round(foco.topo)})`);
});

// ----------------------------------------------------------------- C8 -----------------------------------------------
const contrastes = (seletores) => page.evaluate((sels) => {
  const cor = (s) => { let m = s.match(/^rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { c: v.slice(0, 3).map((x) => x / 255), a: v[3] ?? 1 }; }
    m = s.match(/^color\(srgb ([^)]+)\)/); if (m) { const v = m[1].split(/[ /]+/).filter(Boolean).map(Number); return { c: v.slice(0, 3), a: v[3] ?? 1 }; } throw new Error("cor não reconhecida: " + s); };
  const lum = ({ c }) => c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const fundo = (e) => { for (let x = e; x; x = x.parentElement) { const b = cor(getComputedStyle(x).backgroundColor); if (b.a >= 0.99) return b; } return cor(getComputedStyle(document.documentElement).backgroundColor); };
  const out = {}; for (const s of sels) { const e = document.querySelector(s); if (!e) { out[s] = null; continue; }
    const a = lum(cor(getComputedStyle(e).color)), b = lum(fundo(e)); out[s] = Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100; }
  return out;
}, seletores);
const NOVOS = { agenda: [".agenda-aviso-pend strong", ".agenda-aviso-pend [data-ir-pendencias]", "#lista-ag .act-more", "#lista-ag .appt-pg", "#lista-ag .act-primary"],
  hoje: [".next-head .eyebrow", ".next-head .badge", ".next-info .muted", ".today-card .stat-note", ".today-card > .text-link", "#lista-hoje .appt-pg"] };
// também com o mouse em cima (o :hover geral do .text-link troca a cor do texto)
const COM_MOUSE = { agenda: [".agenda-aviso-pend [data-ir-pendencias]", "#lista-ag .act-more"], hoje: [".today-card > .text-link"] };
for (const t of ["claro", "escuro"]) for (const w of [390, 1280]) T(`C8 ${t} ${w}px: textos novos de Hoje e Agenda com contraste ≥ 4,5:1 (também com o mouse em cima)`, async () => {
  await tema(t); await page.setViewportSize({ width: w, height: w < 700 ? 844 : 900 }); const falhas = [];
  for (const [rota, sels] of Object.entries(NOVOS)) { await ir(rota); await page.mouse.move(0, 0); const r = await contrastes(sels); resultado[`contraste-${t}-${w}-${rota}`] = r;
    for (const [s, v] of Object.entries(r)) { if (v == null) falhas.push(`${rota} ${s}: não encontrado`); else if (v < 4.5) falhas.push(`${rota} ${s}: ${v}:1`); }
    if (w === 390) await tela(`${rota}-${t}-${w}`);
    for (const s of COM_MOUSE[rota]) { if (r[s] == null) continue; await page.hover(s); const v = (await contrastes([s]))[s]; if (!(v >= 4.5)) falhas.push(`${rota} ${s} com o mouse em cima: ${v}:1`); }
    await page.mouse.move(0, 0);
  }
  assert.deepEqual(falhas, []);
});

// ----------------------------------------------------------------- C9 -----------------------------------------------
/** Decisão de produto: [ação principal, todas as ações do cartão (à vista + "Mais ações"), na ordem da tela], por perfil.
 *  11.13.0 (B9, G10/H4): os rótulos ganharam verbo — "Editar ou remarcar", "Registrar falta", "Cancelar atendimento".
 *  Administração e recepção têm agenda.gravar e pagamentos.gravar; o funcionário, só agenda.andamento (inicia o que já
 *  está Confirmado e conclui; não confirma, não recebe, não edita). No detalhe do atendimento não há "Consultar". */
const ESPERADO = {
  gestao: {
    falta: ["", ["Editar ou remarcar"]],
    pago: ["", ["Consultar", "Editar ou remarcar"]],
    parcial: ["Receber", ["Receber", "Consultar", "Editar ou remarcar"]],
    andamento: ["Concluir", ["Concluir", "Receber", "Editar ou remarcar", "Registrar falta", "Cancelar atendimento"]],
    confirmado: ["Iniciar", ["Iniciar", "Receber", "Editar ou remarcar", "Registrar falta", "Cancelar atendimento"]],
    agendado: ["Confirmar", ["Confirmar", "Receber", "Editar ou remarcar", "Registrar falta", "Cancelar atendimento"]],
    cancelado: ["", ["Editar ou remarcar"]],
    encaixe: ["Receber", ["Receber", "Consultar", "Editar dados"]],
    pendAgendado: ["Foi realizado", ["Foi realizado", "Confirmar", "Receber", "Editar ou remarcar", "Registrar falta", "Cancelar atendimento"]],
    pendConfirmado: ["Foi realizado", ["Foi realizado", "Iniciar", "Receber", "Editar ou remarcar", "Registrar falta", "Cancelar atendimento"]],
  },
  func: {
    falta: ["", []], pago: ["", ["Consultar"]], parcial: ["", ["Consultar"]], andamento: ["Concluir", ["Concluir"]],
    confirmado: ["Iniciar", ["Iniciar"]], agendado: ["", []], cancelado: ["", []], encaixe: ["", ["Consultar"]],
    pendAgendado: ["", []], pendConfirmado: ["Iniciar", ["Iniciar"]],
  },
};
/** Para cada cartão da tela: principal (.act-primary), ações na ordem da tela, quantas à vista e quantas no menu. */
const acoesPorCartao = (p = page) => p.evaluate(() => [...document.querySelectorAll("#vista .appt")].map((c) => ({
  id: +(c.querySelector(".appt-client").getAttribute("href").split("/").pop()),
  lugar: c.closest("[data-pendencias]") ? "pendencias" : c.closest("#lista-hoje") ? "hoje" : c.closest("#lista-ag") ? "agenda" : c.closest(".detail-grid") ? "detalhe" : "outro",
  principal: [...c.querySelectorAll(".appt-actions .act-primary")].map((e) => e.textContent.trim()),
  acoes: [...c.querySelectorAll(".appt-actions [data-status], .appt-actions a.act-btn")].map((e) => e.textContent.trim()),
  visiveis: [...c.querySelectorAll(".appt-actions button, .appt-actions a")].filter((e) => e.getClientRects().length > 0).length,
  noMenu: c.querySelectorAll(".appt-more [data-status], .appt-more a").length, mais: !!c.querySelector("[data-mais]"),
  iniciar: [...c.querySelectorAll("[data-status]")].filter((e) => e.dataset.status.endsWith(":Em atendimento")).length })));
T("C9 ação principal por situação e todas as ações, nos três perfis: Agendado → Confirmar, Confirmado → Iniciar, Em atendimento → Concluir, Realizado com saldo → Receber, Falta e Cancelado sem Receber", async () => {
  await tema("claro"); await page.setViewportSize({ width: 1280, height: 900 });
  const apelido = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v, k])), falhas = [], vistos = {};
  for (const perfil of ["admin", "recep", "func"]) {
    await comoPerfil(perfil); vistos[perfil] = new Set();
    for (const rota of ["hoje", "agenda", ...Object.values(ids).map((i) => `atendimento/${i}`)]) {
      await ir(rota);
      for (const c of await acoesPorCartao()) {
        const ap = apelido[c.id], k = `${perfil} ${rota} ${c.lugar} ${ap}`; vistos[perfil].add(`${ap}|${c.lugar === "detalhe" ? "detalhe" : "lista"}`);
        const [pEsp, todas] = ESPERADO[perfil === "func" ? "func" : "gestao"][ap], aEsp = c.lugar === "detalhe" ? todas.filter((x) => x !== "Consultar") : todas;
        if (JSON.stringify(c.principal) !== JSON.stringify(pEsp ? [pEsp] : [])) falhas.push(`${k}: principal ${JSON.stringify(c.principal)}, esperado ${JSON.stringify(pEsp)}`);
        if (JSON.stringify(c.acoes) !== JSON.stringify(aEsp)) falhas.push(`${k}: ações ${JSON.stringify(c.acoes)}, esperado ${JSON.stringify(aEsp)}`);
        const resto = c.acoes.length - c.principal.length;
        if (resto >= 2 ? !(c.mais && c.noMenu === resto && c.visiveis === c.principal.length + 1) : c.mais || c.visiveis !== c.acoes.length)
          falhas.push(`${k}: à vista ${c.visiveis}, no menu ${c.noMenu} (principal ${c.principal.length}, demais ${resto})`);
        if ((ap === "agendado" || ap === "pendAgendado") && c.iniciar) falhas.push(`${k}: Iniciar num Agendado`);
      }
    }
    for (const ap of Object.keys(ids)) for (const onde of ["lista", "detalhe"]) if (!vistos[perfil].has(`${ap}|${onde}`)) falhas.push(`${perfil}: cartão ${ap} não visto (${onde})`);
  }
  await comoPerfil("admin");
  assert.deepEqual(falhas, []);
});
T("C9 funcionário: não inicia um Agendado pela tela; depois que a recepção confirma, Iniciar aparece e funciona", async () => {
  const c2 = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  try {
    const p = await c2.newPage(), i = await preparar(p, srv.url), id = i.agendado;
    const situacao = () => p.evaluate(async (x) => (await (await import("./js/data/database.js")).ler("atendimentos")).find((a) => a.id === x).status_atendimento, id);
    const doCartao = (sel) => p.$$eval(sel, (l) => l.map((e) => e.textContent.trim()));
    await comoPerfil("func", p);
    for (const rota of ["hoje", "agenda", `atendimento/${id}`]) {
      await ir(rota, p);
      assert.equal(await p.locator(`#vista .appt:has(.appt-client[href="#/atendimento/${id}"])`).count() > 0, true, `${rota}: cartão do Agendado na tela`);
      assert.deepEqual(await doCartao(`#vista [data-status^="${id}:"]`), [], `${rota}: funcionário sem ação de situação no Agendado (nem Iniciar, nem Confirmar)`);
    }
    await comoPerfil("recep", p); await ir("hoje", p);
    const confirmar = p.locator(`#lista-hoje [data-status="${id}:Confirmado"]`);
    assert.equal(await confirmar.getAttribute("class"), "act-btn act-primary", "recepção: Confirmar é a ação principal do Agendado");
    assert.deepEqual(await doCartao(`#lista-hoje [data-status="${id}:Em atendimento"]`), [], "recepção: sem Iniciar antes de confirmar");
    await confirmar.click(); await p.waitForSelector(`#lista-hoje [data-status="${id}:Em atendimento"]`);
    assert.equal(await situacao(), "Confirmado");
    await comoPerfil("func", p); await ir("hoje", p);
    const iniciar = p.locator(`#lista-hoje [data-status="${id}:Em atendimento"]`);
    assert.deepEqual([await iniciar.textContent(), await iniciar.getAttribute("class")], ["Iniciar", "act-btn act-primary"], "funcionário: Iniciar à vista depois de confirmado");
    await iniciar.click(); await p.waitForSelector(`#lista-hoje [data-status="${id}:Realizado"]`);
    assert.equal(await situacao(), "Em atendimento");
    assert.equal(await p.locator(`#lista-hoje [data-status="${id}:Realizado"]`).textContent(), "Concluir", "e depois Concluir");
  } finally { await c2.close(); }
});
