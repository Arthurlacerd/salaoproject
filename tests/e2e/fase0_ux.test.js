// 11.10.1 — Fase 0 da auditoria UX/UI. Regressão de dois defeitos, em Chromium:
//  C1: no celular (≤ 760 px) as tabelas responsivas viram cartões e TODOS os valores ficam dentro da área visível
//      (antes, a regra antiga `.table-wrap table { min-width: 560px }` empurrava os valores para fora, numa rolagem
//      interna que o teste responsivo da página não via). No desktop a tabela continua tabela, com cabeçalho.
//  AC1: no tema escuro, contraste ≥ 4,5:1 (WCAG 2.2 1.4.3) nos elementos que estavam reprovados: item ativo do menu
//      lateral e da barra inferior; selo de data e subtítulo do topo de Hoje; badges Confirmado e
//      Parcial. Também ficam protegidos o item ativo da folha "Mais" e a tag VIP (já passavam). No tema claro, os mesmos
//      elementos continuam ≥ 4,5:1.
//      11.12.0 (B8): o subtítulo do topo de Hoje saiu (H1: repetia os indicadores) — a verificação passa para a saudação
//      (h1), o outro texto do topo; no cartão, o selo de pagamento virou o texto junto do valor (H7, .appt-pg), que é
//      verificado em Hoje; o selo Parcial continua no painel Pagamento do detalhe do atendimento e é verificado lá.
// 11.11.0 — B7 (Fase 1, R1 e R2), nas SEIS tabelas (Clientes, Serviços, Recebimentos, Despesas, Usuários, Integridade):
//  - até 760 px continuam cartões (C1, agora também em 700 px); de 761 a 1099 px (tablet) a tabela continua tabela, com
//    Valor e ações dentro da área visível, nenhum conteúdo perdido e a sombra de rolagem só quando há conteúdo além da
//    borda (e só naquela direção); teclado alcança todas as ações; com tela de toque, alvos ≥ 24 px e livres;
//  - cortes: em 1099/1100 px o app passa de tablet para desktop sem regra dos dois lados; em 1280 px a tabela de
//    desktop não muda (margens e linha única de antes). Dados: tests/e2e/_tabelas_b7.js.
// Capturas em tests/e2e/saida/telas/ (fora do git) para revisão visual.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, SAIDA } from "./_ambiente.js";
import { TABELAS_B7, semearExtrasB7 } from "./_tabelas_b7.js";

let dir, srv, nav, ctx, page;
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);
const HOJE = "2026-12-10";

/** Dados que fazem aparecer todos os elementos verificados: um atendimento Confirmado e um Parcial hoje, uma cliente VIP
 *  (≥ R$ 1.000 recebidos), recebimentos no ano, uma despesa e um serviço. Gravados pelas funções do próprio app. */
async function semearFase0(p, hoje) {
  await p.evaluate(async (h) => {
    const Cli = await import("./js/data/clientes.js"), Ag = await import("./js/data/agenda.js"), Fin = await import("./js/data/financeiro.js"), Srv = await import("./js/data/servicos.js");
    await Srv.salvar({ nome: "Coloração completa", categoria: "Cabelo", duracao_min: 120, preco_centavos: 22000, ativo: true });
    const a = await Cli.salvar({ nome: "Ana Paula Ferreira Teste", telefone: "(11) 98877-1122" });
    const b = await Cli.salvar({ nome: "Beatriz Santos Teste", telefone: "(11) 97766-2233" });
    const novo = (cid, hora, valor) => Ag.salvar({ cliente_id: cid, data: h, horario_agendado: hora, duracao_min: 60, servico: "Coloração completa", valor_centavos: valor, forma_pagamento: "Pix" });
    const vip = await novo(a, "08:00", 120000); for (const s of ["Confirmado", "Em atendimento", "Realizado"]) await Ag.mudarStatus(vip, s);
    await Fin.registrarPagamento(vip, "recebimento", 120000, "Pix", h);
    const parcial = await novo(b, "10:00", 22000); for (const s of ["Confirmado", "Em atendimento", "Realizado"]) await Ag.mudarStatus(parcial, s);
    await Fin.registrarPagamento(parcial, "recebimento", 5000, "Crédito", h);
    const conf = await novo(b, "21:00", 9000); await Ag.mudarStatus(conf, "Confirmado");
    await Fin.salvarDespesa({ descricao: "Produtos de coloração", categoria: "Produtos e materiais", data: h, valor_centavos: 4800, forma_pagamento: "Pix" });
  }, hoje);
}
const tema = (t) => page.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
async function ir(rota, p = page) { // passa por uma rota neutra e marca o conteúdo: só vale a tela desenhada DEPOIS da navegação
  const page = p;
  await page.evaluate(() => { location.hash = "#/fase0-neutra"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.goto(srv.url + "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" }); // leitura sem transição
}

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); await page.clock.setFixedTime(new Date(HOJE + "T12:00:00-03:00"));
  await abrir(page, srv.url); await configurarAdmin(page); await semearFase0(page, HOJE); await semearExtrasB7(page);
  mkdirSync(path.join(SAIDA, "telas"), { recursive: true });
});
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });

// ----------------------------------------------------------------- C1 -----------------------------------------------
// 11.11.0 (B7): as seis tabelas da auditoria (antes eram cinco; entrou Integridade dos dados)
const TABELAS = TABELAS_B7.map((t) => t.rota);
/** Para cada tabela responsiva: rolagem interna do contêiner e células (rótulo + valor) fora da área visível. */
const medirTabelas = () => page.evaluate(() => [...document.querySelectorAll("#vista .table-wrap")].map((w) => {
  const t = w.querySelector("table.responsive-table"), cw = w.getBoundingClientRect(), vw = document.documentElement.clientWidth;
  const fora = t ? [...t.querySelectorAll("tbody td")].filter((td) => td.textContent.trim()).filter((td) => {
    const r = td.getBoundingClientRect(); return r.right > Math.min(cw.right, vw) + 1 || r.left < Math.max(cw.left, 0) - 1;
  }).map((td) => `${td.dataset.label || "ações"}="${td.textContent.trim().slice(0, 24)}"`) : [];
  return { responsiva: !!t, linhas: t ? t.querySelectorAll("tbody tr").length : 0, rolagemInterna: w.scrollWidth - w.clientWidth, cabecalhoVisivel: !!t && getComputedStyle(t.querySelector("thead")).display !== "none", fora };
}));

for (const largura of [320, 375, 390, 430, 699, 700, 760]) T(`C1 ${largura}px: valores das tabelas responsivas visíveis, sem rolagem interna`, async () => {
  await tema("claro"); await page.setViewportSize({ width: largura, height: 844 }); const falhas = [];
  for (const r of TABELAS) {
    await ir(r); const ts = await medirTabelas();
    assert.ok(ts.some((t) => t.responsiva && t.linhas > 0), `${r}: nenhuma tabela responsiva com linhas (dados de teste?)`);
    for (const t of ts.filter((x) => x.responsiva)) {
      if (t.rolagemInterna > 1) falhas.push(`${r}: rolagem interna de ${t.rolagemInterna}px`);
      if (t.fora.length) falhas.push(`${r}: fora da área visível: ${t.fora.slice(0, 4).join(", ")}`);
      if (t.cabecalhoVisivel) falhas.push(`${r}: cabeçalho da tabela visível no modo cartão`);
    }
    if (largura === 390) await page.screenshot({ path: path.join(SAIDA, "telas", `fase0-${largura}-${r.split("?")[0]}.png`), fullPage: true });
  }
  assert.deepEqual(falhas, []);
});
T("C1 1280px: no desktop a tabela continua tabela (cabeçalho visível)", async () => {
  await tema("claro"); await page.setViewportSize({ width: 1280, height: 900 });
  for (const r of TABELAS) { await ir(r); for (const t of (await medirTabelas()).filter((x) => x.responsiva)) {
    assert.equal(t.cabecalhoVisivel, true, `${r}: cabeçalho escondido no desktop`); } } // no desktop a rolagem própria da tabela larga continua permitida
});

// ----------------------------------------------------------------- AC1 ----------------------------------------------
/** Contraste WCAG entre a cor do texto e o primeiro fundo opaco (o próprio elemento ou um ancestral). Aceita rgb()/rgba()
 *  e color(srgb …), que é como o Chromium devolve cores vindas de color-mix(). */
const contrastes = (seletores) => page.evaluate((sels) => {
  const cor = (s) => { let m = s.match(/^rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { c: v.slice(0, 3).map((x) => x / 255), a: v[3] ?? 1 }; }
    m = s.match(/^color\(srgb ([^)]+)\)/); if (m) { const v = m[1].split(/[ /]+/).filter(Boolean).map(Number); return { c: v.slice(0, 3), a: v[3] ?? 1 }; } throw new Error("cor não reconhecida: " + s); };
  const lum = ({ c }) => c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const fundo = (e) => { for (let x = e; x; x = x.parentElement) { const b = cor(getComputedStyle(x).backgroundColor); if (b.a >= 0.99) return b; } return cor(getComputedStyle(document.documentElement).backgroundColor); };
  const out = {}; for (const s of sels) { const e = document.querySelector(s); if (!e) { out[s] = null; continue; }
    const a = lum(cor(getComputedStyle(e).color)), b = lum(fundo(e)); out[s] = Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100; }
  return out;
}, seletores);
const HOJE_SEL = [".dash-hero .eyebrow", ".dash-hero h1", ".badge-at-confirmado", ".appt-pg"];
const idParcial = () => page.evaluate(async () => (await (await import("./js/data/database.js")).ler("atendimentos")).find((a) => a.status_pagamento === "Parcial").id);
async function verificar(t, largura, rota, sels, extra) {
  await tema(t); await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 }); await ir(rota);
  if (extra) await extra();
  const r = await contrastes(sels), falhas = [];
  for (const [s, v] of Object.entries(r)) { if (v == null) falhas.push(`${s}: elemento não encontrado`); else if (v < 4.5) falhas.push(`${s}: ${v}:1`); }
  await page.screenshot({ path: path.join(SAIDA, "telas", `fase0-${t}-${largura}-${rota.replace(/\W+/g, "_")}.png`) });
  assert.deepEqual(falhas, [], `${t} ${largura}px #/${rota}: contraste abaixo de 4,5:1`);
}
for (const t of ["escuro", "claro"]) {
  T(`AC1 ${t} 1280px: menu lateral ativo, topo de Hoje e badges com contraste ≥ 4,5:1`, () => verificar(t, 1280, "hoje", [".sidebar .nav-link.active", ...HOJE_SEL]));
  T(`AC1 ${t} 390px: barra inferior ativa, topo de Hoje e badges com contraste ≥ 4,5:1`, () => verificar(t, 390, "hoje", [".bottom-nav .nav-link.active", ...HOJE_SEL]));
  T(`AC1 ${t} 390px: item ativo da folha "Mais" com contraste ≥ 4,5:1`, () => verificar(t, 390, "clientes", ["#folha-mais .sheet-grid .nav-link.active"], async () => { await page.click("#abrir-mais"); await page.waitForSelector("#folha-mais:not([hidden])"); }));
  T(`AC1 ${t} 1280px: tag VIP com contraste ≥ 4,5:1`, () => verificar(t, 1280, "clientes", [".tag-vip"]));
  T(`AC1 ${t} 1280px e 390px: selo Parcial (painel Pagamento) e pagamento do cartão no detalhe do atendimento com contraste ≥ 4,5:1`, async () => {
    const id = await idParcial();
    await verificar(t, 1280, `atendimento/${id}`, [".money-box .badge-pg-parcial", ".appt-pg"]);
    await verificar(t, 390, `atendimento/${id}`, [".money-box .badge-pg-parcial", ".appt-pg"]);
  });
}

// ----------------------------------------------------------------- B7 (R1 e R2) ---------------------------------------
/** Medição de cada tabela do B7 na tela atual: rolagem do contêiner, Valor e ações na área visível, sombras, marcas de
 *  rolagem e o texto de cada célula (para provar que nada some). */
const medirB7 = (t) => page.evaluate((t) => {
  const w = document.querySelector("#vista .table-wrap"), tb = w.querySelector("table"), p = w.parentElement, c = w.getBoundingClientRect();
  const dentro = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= c.left - 1 && r.right <= c.right + 1; };
  const linhas = [...tb.querySelectorAll("tbody tr")], th = [...tb.querySelectorAll("thead th")];
  const sombra = (ps) => getComputedStyle(p, ps).content !== "none" && getComputedStyle(p, ps).opacity === "1";
  return {
    tabela: getComputedStyle(tb.querySelector("thead")).display !== "none", rolagem: w.scrollWidth - w.clientWidth,
    cabecalho_valor: t.valor ? th.find((h) => h.classList.contains("col-valor"))?.textContent.trim() : null,
    valor: linhas.map((tr) => tr.querySelector("td.col-valor")).filter(Boolean).map((td) => dentro(td)),
    acoes: linhas.flatMap((tr) => [...(tr.querySelector("td.col-acoes")?.children || [])]).map((a) => [a.textContent.trim(), dentro(a)]),
    escondidas: [...tb.querySelectorAll("tbody td")].filter((td) => td.textContent.trim() && (getComputedStyle(td).display === "none" || getComputedStyle(td).visibility !== "visible" || td.getBoundingClientRect().width < 1)).length,
    texto: linhas.map((tr) => [...tr.children].filter((td) => !td.classList.contains("col-acoes")).map((td) => td.innerText.replace(/\s+/g, " ").trim()).join(" | ")), // ações: comparadas à parte
    esquerda: sombra("::before"), direita: sombra("::after"), foco: w.getAttribute("tabindex"), papel: w.getAttribute("role"),
    // célula de texto (pode quebrar no tablet); valores, datas e ações têm regra própria
    padding: getComputedStyle(tb.querySelector("tbody td:not(.num):not(.col-valor):not(.col-compacta):not(.col-acoes)")).paddingLeft,
    quebra: getComputedStyle(tb.querySelector("tbody td:not(.num):not(.col-valor):not(.col-compacta):not(.col-acoes)")).whiteSpace,
  };
}, t);
/** Texto de referência de cada tabela (desktop, 1280 px): o que a tela mostra em qualquer largura tem de ser o mesmo. */
const REFERENCIA = {};
async function referencia() {
  if (Object.keys(REFERENCIA).length) return REFERENCIA;
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const t of TABELAS_B7) { await ir(t.rota); const m = await medirB7(t); REFERENCIA[t.rota] = { texto: m.texto, acoes: m.acoes.map((a) => a[0]) }; }
  return REFERENCIA;
}
for (const tm of ["claro", "escuro"]) for (const largura of [761, 768, 900, 1024, 1099]) T(`B7 R1 ${tm} ${largura}px: nas seis tabelas, Valor e ações visíveis, nada perdido, sombra só com rolagem`, async () => {
  const ref = await referencia(); await tema(tm); await page.setViewportSize({ width: largura, height: 900 }); const falhas = [];
  for (const t of TABELAS_B7) {
    await ir(t.rota); const m = await medirB7(t), r = t.rota.split("?")[0];
    if (!m.tabela) falhas.push(`${r}: virou cartão (o cabeçalho sumiu)`);
    if (t.valor && m.cabecalho_valor !== t.valor) falhas.push(`${r}: coluna de valor "${m.cabecalho_valor}"`);
    if (t.valor && (!m.valor.length || m.valor.includes(false))) falhas.push(`${r}: Valor fora da área visível (${m.valor})`);
    if (t.acoes && !m.acoes.length) falhas.push(`${r}: nenhuma ação (dados de teste?)`);
    for (const [txt, ok] of m.acoes) if (!ok) falhas.push(`${r}: ação "${txt}" fora da área visível`);
    if (m.escondidas) falhas.push(`${r}: ${m.escondidas} célula(s) com conteúdo escondidas`);
    if (JSON.stringify(m.texto) !== JSON.stringify(ref[t.rota].texto)) falhas.push(`${r}: o texto das linhas difere do desktop`);
    if (JSON.stringify(m.acoes.map((a) => a[0])) !== JSON.stringify(ref[t.rota].acoes)) falhas.push(`${r}: ações diferentes do desktop`);
    // sombra coerente com a rolagem: sem rolagem, nenhuma; com rolagem, no início só a da direita
    if (m.rolagem <= 1 && (m.esquerda || m.direita || m.foco !== null)) falhas.push(`${r}: sombra/tabulação sem rolagem`);
    if (m.rolagem > 1 && (m.esquerda || !m.direita || m.foco !== "0")) falhas.push(`${r}: rolagem de ${m.rolagem}px sem a sombra da direita (ou com a da esquerda)`);
    if (m.padding !== "12px" || m.quebra !== "normal") falhas.push(`${r}: célula sem a compactação do tablet (${m.padding}, ${m.quebra})`);
    if (largura === 768) await page.screenshot({ path: path.join(SAIDA, "telas", `b7-${tm}-${largura}-${r}.png`), fullPage: true });
  }
  assert.deepEqual(falhas, []);
});

T("B7 R1 768px: sombra só na direção em que há mais conteúdo (início, meio, fim) e some quando a tabela cabe", async () => {
  await tema("claro"); await page.setViewportSize({ width: 768, height: 900 }); await ir("clientes");
  const t = TABELAS_B7[0], ler = async () => { await page.waitForTimeout(60); return medirB7(t); };
  assert.equal((await ler()).rolagem <= 1, true, "com os dados de teste a tabela cabe em 768 px");
  assert.deepEqual([(await ler()).esquerda, (await ler()).direita], [false, false]);
  // conteúdo longo sem ponto de quebra (ex.: um nome colado sem espaços) força a rolagem
  await page.$eval("#vista tbody td[data-label='Nome'] strong", (e) => { e.dataset.original = e.textContent; e.textContent = "Nome".repeat(60); });
  let m = await ler(); assert.ok(m.rolagem > 1, "a tabela passa a rolar");
  assert.deepEqual([m.esquerda, m.direita, m.foco, m.papel], [false, true, "0", "region"], "início: só a sombra da direita; contêiner focável");
  await page.$eval("#vista .table-wrap", (w) => { w.scrollLeft = (w.scrollWidth - w.clientWidth) / 2; }); m = await ler();
  assert.deepEqual([m.esquerda, m.direita], [true, true], "meio: as duas sombras");
  await page.$eval("#vista .table-wrap", (w) => { w.scrollLeft = w.scrollWidth; }); m = await ler();
  assert.deepEqual([m.esquerda, m.direita], [true, false], "fim: só a sombra da esquerda");
  // teclado: com o contêiner focado, a seta para a esquerda rola a tabela de volta
  await page.focus("#vista .table-wrap"); const x0 = await page.$eval("#vista .table-wrap", (w) => w.scrollLeft);
  for (let k = 0; k < 5; k++) await page.keyboard.press("ArrowLeft");
  const rolou = await page.waitForFunction((x) => document.querySelector("#vista .table-wrap").scrollLeft < x, x0, { timeout: 3000 }).then(() => true, () => false); // rolagem suave
  assert.ok(rolou, "seta do teclado rola o contêiner focado");
  // a sombra não recebe toque/clique: o ponto sob ela é a própria tabela
  const sob = await page.evaluate(() => { const p = document.querySelector("#vista .table-wrap").parentElement.getBoundingClientRect(), e = document.elementFromPoint(p.left + 6, p.top + p.height / 2); return !!e.closest(".table-wrap"); });
  assert.equal(sob, true, "a sombra não cobre o conteúdo para o toque/clique");
  await page.$eval("#vista tbody td[data-label='Nome'] strong", (e) => { e.textContent = e.dataset.original; }); m = await ler();
  assert.deepEqual([m.rolagem <= 1, m.esquerda, m.direita, m.foco], [true, false, false, null], "voltou a caber: sem sombra e fora da tabulação");
});

T("B7 R1 768px: Tab alcança todas as ações das tabelas e cada uma fica visível ao receber o foco", async () => {
  await tema("claro"); await page.setViewportSize({ width: 768, height: 900 }); const falhas = [];
  for (const t of TABELAS_B7.filter((x) => x.acoes)) {
    await ir(t.rota); const total = await page.$$eval("#vista .table-wrap td.col-acoes > *", (l) => l.length);
    await page.evaluate(() => { const v = document.querySelector("#vista"); v.setAttribute("tabindex", "-1"); v.focus(); });
    const vistos = [];
    for (let k = 0; k < 80 && vistos.length < total; k++) {
      await page.keyboard.press("Tab");
      const f = await page.evaluate(() => { const a = document.activeElement, w = document.querySelector("#vista .table-wrap"); if (!a.closest("td.col-acoes") || !w.contains(a)) return null;
        const r = a.getBoundingClientRect(), c = w.getBoundingClientRect(), cs = getComputedStyle(a);
        return { t: a.textContent.trim(), visivel: r.left >= c.left - 1 && r.right <= c.right + 1, foco: cs.outlineStyle !== "none" || cs.boxShadow !== "none" }; });
      if (f) vistos.push(f);
    }
    await page.evaluate(() => document.querySelector("#vista").removeAttribute("tabindex"));
    if (vistos.length !== total) falhas.push(`${t.rota}: Tab alcançou ${vistos.length} de ${total} ações`);
    for (const v of vistos) { if (!v.visivel) falhas.push(`${t.rota}: "${v.t}" fora da área visível ao receber o foco`); if (!v.foco) falhas.push(`${t.rota}: "${v.t}" sem indicador de foco`); }
  }
  assert.deepEqual(falhas, []);
});

T("B7 R1 teclado com rolagem (900 e 1280 px): cada link/botão focado com Tab fica inteiro dentro da área visível da tabela", async () => {
  // o Chromium não rola o contêiner quando o item focado está só PARCIALMENTE à vista; a tabela é alargada à força em
  // 40 px (menos que a largura de "Agendar" e dos nomes), então ao rolar para uma borda o item da outra fica cortado, não
  // sumido (nome na 1ª coluna e "Agendar" na última: o foco vai e volta entre as duas bordas)
  await tema("claro"); const falhas = [];
  for (const w of [900, 1280]) {
    await page.setViewportSize({ width: w, height: 900 }); await ir("clientes");
    await page.$eval("#vista .table-wrap", (c) => { c.firstElementChild.style.minWidth = (c.clientWidth + 40) + "px"; });
    await page.waitForFunction(() => document.querySelector("#vista .table-wrap").hasAttribute("data-rolagem-foco"), null, { timeout: 3000 });
    const total = await page.$$eval("#vista .table-wrap :is(a[href], button)", (l) => l.length);
    await page.evaluate(() => { const v = document.querySelector("#vista"); v.setAttribute("tabindex", "-1"); v.focus(); });
    const vistos = [];
    for (let k = 0; k < 80 && vistos.length < total; k++) {
      await page.keyboard.press("Tab");
      const f = await page.evaluate(() => { const a = document.activeElement, c = document.querySelector("#vista .table-wrap"); if (a === c || !c.contains(a)) return null;
        const r = a.getBoundingClientRect(), b = c.getBoundingClientRect(), esq = b.left + c.clientLeft, dir = esq + c.clientWidth;
        return { t: a.textContent.trim(), inteiro: r.left >= esq - 1 && r.right <= dir + 1, x: c.scrollLeft }; });
      if (f) vistos.push(f);
    }
    await page.evaluate(() => document.querySelector("#vista").removeAttribute("tabindex"));
    if (vistos.length !== total) falhas.push(`${w}px: Tab alcançou ${vistos.length} de ${total}`);
    for (const v of vistos) if (!v.inteiro) falhas.push(`${w}px: "${v.t}" parcialmente escondido ao receber o foco (scrollLeft ${v.x})`);
    if (!vistos.some((v) => v.x > 0) || !vistos.some((v) => v.x === 0)) falhas.push(`${w}px: o foco não levou a tabela às duas bordas`);
  }
  assert.deepEqual(falhas, []);
});

T("B7 R1 toque (768 e 1024 px): alvos das ações ≥ 24 px, nada cobrindo o toque, toque no link navega", async () => {
  const tctx = await nav.newContext({ viewport: { width: 768, height: 1024 }, hasTouch: true, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  const tp = await tctx.newPage(); await tp.clock.setFixedTime(new Date(HOJE + "T12:00:00-03:00"));
  try {
    await abrir(tp, srv.url); await configurarAdmin(tp); await semearFase0(tp, HOJE); await semearExtrasB7(tp); const falhas = [];
    assert.equal(await tp.evaluate(() => matchMedia("(pointer: coarse)").matches), true, "contexto com tela de toque");
    for (const w of [768, 1024]) { await tp.setViewportSize({ width: w, height: 1024 });
      for (const t of TABELAS_B7.filter((x) => x.acoes)) {
        await ir(t.rota, tp);
        const r = await tp.evaluate(() => [...document.querySelectorAll("#vista .table-wrap td.col-acoes > *")].map((a) => { a.scrollIntoView({ block: "center", inline: "nearest" }); const b = a.getBoundingClientRect(), topo = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          return { t: a.textContent.trim(), w: b.width, h: b.height, livre: a === topo || a.contains(topo) }; }));
        for (const a of r) { if (a.w < 24 || a.h < 24) falhas.push(`${w}px ${t.rota}: "${a.t}" ${Math.round(a.w)}×${Math.round(a.h)} px`); if (!a.livre) falhas.push(`${w}px ${t.rota}: "${a.t}" coberta`); }
      }
      await ir("clientes", tp); const link = tp.locator("#vista .table-wrap td.col-acoes a").first(), href = await link.getAttribute("href");
      await link.tap(); await tp.waitForFunction((h) => location.hash === h, href, { timeout: 5000 });
    }
    assert.deepEqual(falhas, []);
  } finally { await tctx.close(); }
});

T("B7 R2: 699/700, 760/761 e 1099/1100 px — cada lado do corte com as regras de um modo só", async () => {
  await tema("claro"); const ler = () => page.evaluate(() => {
    const cs = (s, p) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[p] : null; };
    return { barra: cs(".bottom-nav", "display"), lateral: cs(".sidebar", "display"), larguraLateral: Math.round(document.querySelector(".sidebar")?.getBoundingClientRect().width || 0),
      cartao: cs("#vista .responsive-table thead", "display") === "none", padding: cs("#vista .responsive-table tbody td", "paddingLeft"), quebra: cs("#vista .responsive-table tbody td", "whiteSpace") };
  });
  const em = async (w, rota = "clientes") => { await page.setViewportSize({ width: w, height: 900 }); await ir(rota); return ler(); };
  let a = await em(699), b = await em(700);
  assert.deepEqual([a.barra, a.lateral, a.cartao], ["grid", "none", true], "699: celular (barra inferior, cartões)");
  assert.deepEqual([b.barra, b.lateral, b.larguraLateral, b.cartao], ["none", "flex", 74, true], "700: tablet (trilho de 74 px), tabela ainda em cartões (Fase 0)");
  a = await em(760); b = await em(761);
  assert.deepEqual([a.larguraLateral, a.cartao], [74, true], "760: trilho e cartões");
  assert.deepEqual([b.larguraLateral, b.cartao, b.padding, b.quebra], [74, false, "12px", "normal"], "761: trilho e tabela compacta de tablet");
  a = await em(1099); b = await em(1100);
  assert.deepEqual([a.larguraLateral, a.cartao, a.padding], [74, false, "12px"], "1099: tablet");
  assert.deepEqual([b.larguraLateral, b.cartao, b.padding, b.quebra], [248, false, "24px", "nowrap"], "1100: desktop (menu lateral inteiro, tabela de desktop)");
  // 1100 px já é desktop: a regra de tablet da Agenda (4 colunas na semana) não vale mais lá (era "761–1100 px")
  const semana = async (w) => { await page.setViewportSize({ width: w, height: 900 }); await ir("agenda?modo=semana"); return page.$eval(".week-grid", (e) => getComputedStyle(e).gridTemplateColumns.split(" ").length); };
  assert.equal(await semana(730), 4, "730 px (tablet): semana em 4 colunas, como em 768 px");
  assert.equal(await semana(1099), 4, "1099 px (tablet): 4 colunas");
  assert.notEqual(await semana(1100), 4, "1100 px (desktop): sem a regra de tablet");
  assert.equal(await semana(699), 1, "699 px (celular): uma coluna");
});

T("B7 1280px: tabela de desktop preservada (margens, linha única) e sombra só onde já havia rolagem", async () => {
  await tema("claro"); await page.setViewportSize({ width: 1280, height: 900 }); const falhas = [];
  for (const t of TABELAS_B7) {
    await ir(t.rota); const m = await medirB7(t), r = t.rota.split("?")[0];
    if (!m.tabela || m.padding !== "24px" || m.quebra !== "nowrap") falhas.push(`${r}: tabela de desktop mudou (${m.padding}, ${m.quebra})`);
    if ((m.rolagem > 1) !== (m.direita || m.esquerda)) falhas.push(`${r}: sombra ${m.direita || m.esquerda} com rolagem de ${m.rolagem}px`);
  }
  assert.deepEqual(falhas, []);
});
