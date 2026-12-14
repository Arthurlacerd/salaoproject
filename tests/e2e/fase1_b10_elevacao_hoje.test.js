// 11.14.0 — Fase 1 da auditoria UX/UI, bloco B10 (piloto na tela Hoje): elevação e poluição visual (G1, G4 e AC2 locais).
// Critérios de aceitação, no Chromium, com o dia de tests/e2e/_dia_b8.js (relógio 10/12/2026 10:40; um atendimento em cada
// situação, duas pendências de dias anteriores e uma despesa), em 320, 390, 768 e 1280 px, tema claro e escuro:
//  E1  Elevação: no máximo UM elemento com sombra md (ou maior) na Hoje — o cartão "Próximo atendimento" — na primeira tela
//      e na página toda, contando a casca visível (menu, cabeçalho, barra inferior, botão flutuante). Sem próximo
//      atendimento (dia vazio) fica no máximo o botão do estado vazio.
//  E2  Zero sombra em campos, chips, selos, rótulos (eyebrow), tiles de leitura, cartões de agendamento, contêineres e atalhos;
//      sombra sm só na ação principal dos cartões, em "Consultar", em "Agendar" e no botão flutuante.
//  E3  Nenhum texto abaixo de 12 px na Hoje (inclui a casca: barra inferior em 320 px).
//  E4  Sem rolagem horizontal; o botão flutuante não toca a barra inferior e não cobre a última ação da página.
//  E5  Hierarquia: o indicador "Atendimentos" é neutro (sem destaque por posição) e igual aos demais; as abas de pasta
//      e os contornos de DS11 continuam (aba do próximo em --accent; contorno do foco mais grosso que o dos contêineres);
//      o contorno do foco é reforçado no escuro (a sombra quase some contra o fundo).
//  E6  Foco, hover e :active: todo elemento focado pelo teclado na Hoje tem anel ou contorno visível; a busca mantém o anel
//      de foco; hover dos atalhos e de "Mais ações" sobe 1 px com sombra sm (nunca md); os indicadores não "levantam".
//  E7  As demais telas não mudam: nenhuma delas tem a classe tela-hoje no <body>; a casca volta ao que era ao sair da Hoje (sombras sm no
//      cabeçalho, md nos painéis, barra inferior e botão flutuante como antes), nos dois temas.
//  E8  Funcionalidade: o texto da tela e o número de links, botões e campos são os mesmos com e sem o piloto (a classe do
//      <body> é o único acréscimo; o HTML da tela não muda).
//  E9  Ciclo de vida do escopo: a classe tela-hoje do <body> existe só com a Hoje desenhada; some ao navegar para qualquer outra
//      tela, depois de erro de desenho, ao redirecionar, ao encerrar a sessão e nas telas de entrada; nunca fica residual.
//  E11 :active prevalece sobre :hover nas ações dos cartões e nos atalhos: com o ponteiro sobre o botão, hover = sombra sm e sobe 1 px; pressionado = sem sombra e desce 2 px (estilo
//      calculado); ao soltar, o hover volta ao normal. A ação principal e os atalhos seguem o mesmo contrato.
//  E10 Falha na MONTAGEM da casca (montar(), antes do desenho da rota) enquanto a Hoje está ativa — ao ir para outra tela e ao
//      redesenhar a própria Hoje, falhando antes e depois de a casca ser trocada: a classe não fica, o erro é registrado e mostrado,
//      e a navegação seguinte funciona; a classe só volta quando a Hoje é desenhada com sucesso.
// As sombras são medidas em TODAS as ocorrências visíveis de cada elemento crítico (não só na primeira), em três estados:
// normal (ponteiro fora, sem foco), hover (uma ocorrência por vez) e foco (teclado, uma ocorrência por vez).
// Capturas em tests/e2e/saida/telas/ e medidas em tests/e2e/saida/fase1_b10_elevacao_hoje.json (fora do git).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, gravarSaida, SAIDA } from "./_ambiente.js";
import { semearDiaB8, AGORA_B8 } from "./_dia_b8.js";

const VP = { 320: 700, 390: 844, 768: 1024, 1280: 900 };
let dir, srv, nav, ctx, page; const resultado = {};
const T = (nome, fn, extra = {}) => test(nome, { skip: semNavegador, timeout: 300000, ...extra }, fn);

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); await page.clock.setFixedTime(new Date(AGORA_B8));
  await abrir(page, srv.url); await configurarAdmin(page); await semearDiaB8(page);
  mkdirSync(path.join(SAIDA, "telas"), { recursive: true });
});
after(async () => { if (semNavegador) return; gravarSaida("fase1_b10_elevacao_hoje.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

const tema = (p, t) => p.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
const HOJE = "body.tela-hoje #vista > .dash-hero"; // a Hoje desenhada E o escopo ligado pelo roteador
async function ir(p, rota, espera = "#vista > *:not(.skeleton):not([data-anterior])") {
  await p.evaluate(() => { location.hash = "#/neutra-b10"; }); await p.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await p.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await p.evaluate((h) => { location.hash = h; }, "#/" + rota); await p.waitForSelector(espera, { timeout: 15000 });
  await p.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}" });
  await p.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur();
    // leitor de sombra usado pelas medidas: maior deslocamento (x/y) e maior espalhamento entre as sombras da lista (vírgulas fora de parênteses)
    window.__sb = (bs) => { if (!bs || bs === "none") return { off: 0, esp: 0 }; const partes = []; let d = 0, a = ""; for (const ch of bs) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { partes.push(a); a = ""; } else a += ch; } partes.push(a);
      let off = 0, esp = 0; for (const t of partes) { const n = [...t.matchAll(/(-?[\d.]+)px/g)].map((m) => +m[1]); if (n.length >= 2) off = Math.max(off, Math.abs(n[0]), Math.abs(n[1])); if (n.length >= 4) esp = Math.max(esp, n[3]); } return { off, esp }; };
    window.__vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; }; });
  await p.mouse.move(0, 0);
}
/** Mede a tela aberta: sombras por tamanho e por papel, textos pequenos, rolagem horizontal. Roda no navegador. */
const medir = (p, vh) => p.evaluate((vh) => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const cls = (e) => e.tagName.toLowerCase() + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".") : "");
  const md = [], pequenos = [];
  for (const e of document.querySelectorAll("body *")) {
    if (!vis(e)) continue; const s = getComputedStyle(e), r = e.getBoundingClientRect();
    if (window.__sb(s.boxShadow).off >= 4) md.push({ el: cls(e), naTela: r.bottom > 0 && r.top < vh });
    const f = parseFloat(s.fontSize);
    if (f > 0 && f < 12 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) pequenos.push(cls(e) + " " + f);
  }
  return { md, pequenos, sobra: document.documentElement.scrollWidth - innerWidth };
}, vh);
/** Sombras (deslocamento em px; 0 = nenhuma) de TODAS as ocorrências visíveis de cada seletor, no estado normal: { seletor: { n, valores: [únicos, ordenados] } }. */
const sombras = (p, seletores) => p.evaluate((sel) => Object.fromEntries(sel.map((q) => {
  const todos = [...document.querySelectorAll(q)].filter(window.__vis), v = todos.map((e) => ({ e, o: window.__sb(getComputedStyle(e).boxShadow).off }));
  const valores = [...new Set(v.map((x) => x.o))].sort((a, b) => a - b); return [q, { n: todos.length, valores }];
})), seletores);
/** Todas as ocorrências visíveis de cada seletor têm exatamente a sombra esperada (e, se obrigatório, existe ao menos uma). */
function todasIguais(res, esperado, rotulo, obrigatorios = []) {
  for (const [q, v] of Object.entries(esperado)) { const r = res[q]; if (r.n === 0) { assert.ok(!obrigatorios.includes(q), `${rotulo}: ${q} não apareceu`); continue; }
    assert.deepEqual(r.valores, [v], `${rotulo}: ${q} (${r.n} ocorrências) tem sombras ${JSON.stringify(r.valores)}, esperado só ${v}`); }
}
/** Varredura da página toda, estado normal: todo elemento visível com sombra de deslocamento está na lista permitida (a ação principal e o botão flutuante; o foco é o próximo atendimento). */
const forasDaLista = (p, permitidos) => p.evaluate((ok) => [...document.querySelectorAll("body *")].filter((e) => window.__vis(e) && window.__sb(getComputedStyle(e).boxShadow).off > 0 && !e.matches(ok))
  .map((e) => e.tagName.toLowerCase() + (typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).join(".") : "") + "=" + window.__sb(getComputedStyle(e).boxShadow).off), permitidos);
/** Hover em cada ocorrência visível (uma por vez, rolando até ela): { seletor: [valores únicos do próprio elemento sob o ponteiro] }. O ponteiro volta ao canto no fim. */
async function sombrasHover(p, seletores) {
  const out = {};
  for (const q of seletores) { const loc = p.locator(q), n = await loc.count(), vals = new Set();
    for (let i = 0; i < n; i++) { const h = await loc.nth(i).elementHandle(); if (!(await h.evaluate((e) => window.__vis(e)))) continue;
      await h.scrollIntoViewIfNeeded(); await h.hover(); vals.add(await h.evaluate((e) => ({ s: window.__sb(getComputedStyle(e).boxShadow).off, ok: e.matches(":hover") })).then((r) => (r.ok ? r.s : "sem-hover"))); }
    out[q] = [...vals].sort(); await p.mouse.move(0, 0); }
  return out;
}
/** Foco por teclado (Tab até dar a volta): { por: { seletor: [{ off, esp, contorno }] }, todos: [todo elemento focado, com sombra e contorno], cobertura: { seletor: { visitados, visiveis } } }.
 *  A cobertura compara quantos elementos DISTINTOS de cada seletor receberam foco com quantos existem visíveis — uma ocorrência esquecida pelo Tab é falha, não silêncio. */
async function estadosFoco(p, seletores) {
  const por = Object.fromEntries(seletores.map((q) => [q, []])), todos = [];
  await p.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll("[data-b10-foco]").forEach((e) => e.removeAttribute("data-b10-foco")); document.activeElement && document.activeElement.blur(); }); await p.focus("body");
  let primeiro = null;
  for (let i = 0; i < 200; i++) { await p.keyboard.press("Tab");
    const f = await p.evaluate((sels) => { const e = document.activeElement; if (!e || e === document.body || !e.matches(":focus-visible")) return null; const s = getComputedStyle(e), b = window.__sb(s.boxShadow), jaVisto = e.hasAttribute("data-b10-foco"); e.setAttribute("data-b10-foco", "1");
      return { jaVisto, el: e.tagName.toLowerCase() + "." + String(e.className).split(" ")[0] + " " + (e.textContent || "").trim().slice(0, 18), q: sels.find((q) => e.matches(q)) || null, off: b.off, esp: b.esp, contorno: s.outlineStyle !== "none" ? parseFloat(s.outlineWidth) : 0 }; }, seletores);
    if (!f) continue; if (f.jaVisto) break; primeiro = primeiro || f.el; todos.push({ el: f.el, off: f.off, esp: f.esp, contorno: f.contorno }); if (f.q) por[f.q].push({ off: f.off, esp: f.esp, contorno: f.contorno }); }
  const cobertura = await p.evaluate((sels) => Object.fromEntries(sels.map((q) => { const v = [...document.querySelectorAll(q)].filter(window.__vis); return [q, { visitados: v.filter((e) => e.hasAttribute("data-b10-foco")).length, visiveis: v.length }]; })), seletores);
  await p.evaluate(() => document.querySelectorAll("[data-b10-foco]").forEach((e) => e.removeAttribute("data-b10-foco")));
  return { por, todos, cobertura };
}
/** Hover em TODOS os elementos interativos visíveis da página (links, botões, campos), um por vez: devolve os que passam de sm no hover ou nos quais o hover não pegou (`fora`) e os que passam de sm mas estão na exceção documentada `permitidoMd` (`excecoes`). */
async function hoverGeral(p, permitidoMd = "") {
  await p.evaluate(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); }); // o "Pular para o conteúdo" só some sem foco (senão cobre o topo)
  const loc = p.locator("a[href], button, input, select, textarea, summary"), n = await loc.count(), fora = [], excecoes = []; let medidos = 0;
  for (let i = 0; i < n; i++) { const h = await loc.nth(i).elementHandle(); if (!(await h.evaluate((e) => window.__vis(e) && e.getBoundingClientRect().width > 4 && !e.matches(".skip-link")))) continue; // exceção única: o link "Pular para o conteúdo" fica fora da tela sem foco (o foco dele entra na varredura de foco)
    await h.scrollIntoViewIfNeeded(); try { await h.hover({ timeout: 3000 }); } catch (e) { fora.push({ inalcancavel: await h.evaluate((x) => x.outerHTML.slice(0, 160) + " " + JSON.stringify(x.getBoundingClientRect())), motivo: String(e.message).split("\n").slice(-3).join(" ") }); continue; } medidos++;
    const r = await h.evaluate((e, ok) => ({ el: e.tagName.toLowerCase() + "." + String(e.className).split(" ")[0] + " " + (e.textContent || "").trim().slice(0, 18), off: window.__sb(getComputedStyle(e).boxShadow).off, hover: e.matches(":hover"), permitido: !!ok && e.matches(ok) }), permitidoMd);
    if (r.off > 2.5 && r.permitido && r.hover) excecoes.push(r); else if (!r.hover || r.off > 2.5) fora.push(r); }
  await p.mouse.move(0, 0); return { medidos, fora, excecoes };
}

for (const t of ["claro", "escuro"]) for (const w of Object.keys(VP)) {
  T(`E1–E5 · Hoje · ${t} · ${w} px: um md, nada de sombra nos de leitura, 12 px, sem rolagem, FAB livre, hierarquia`, async () => {
    await tema(page, t); await page.setViewportSize({ width: +w, height: VP[w] }); await ir(page, "hoje", HOJE);
    const m = await medir(page, VP[w]);
    // E1
    assert.deepEqual(m.md.map((x) => x.el), ["section.panel.next-card"], `${t}/${w}: o único md é o próximo atendimento (${JSON.stringify(m.md)})`);
    // E3 e E4
    assert.deepEqual(m.pequenos, [], `${t}/${w}: texto abaixo de 12 px`); assert.equal(m.sobra, 0, `${t}/${w}: rolagem horizontal`);
    // E2: zero sombra, em TODAS as ocorrências visíveis, nos elementos de leitura, contêineres, campos, atalhos e casca (estado normal)
    const rot = `${t}/${w}`;
    const zero = await sombras(page, [".dash-hero", ".quick-actions .qa", ".dash-main > .panel:not(.next-card)", ".today-card", ".dash-side > .panel", ".mini-stats > div", ".ico-tile",
      ".eyebrow", ".badge", ".chip", ".tag", ".stat-label", ".stat-note", ".appt", ".act-btn:not(.act-primary)", ".progress", "input", "select", "textarea", ".brand-mark", ".net-pill", ".profile-chip", ".appbar .icon-button",
      ".global-search input", ".bottom-nav", ".bottom-nav .nav-link", ".sidebar .nav-link", ".sidebar .nav-link.active"]);
    todasIguais(zero, Object.fromEntries(Object.keys(zero).map((q) => [q, 0])), rot, [".dash-hero", ...(+w >= 768 ? [".quick-actions .qa"] : []), ".today-card", ".appt", ".eyebrow", ".badge", ".global-search input", ".ico-tile", ".mini-stats > div"]);
    // níveis esperados em todas as ocorrências: foco = md; ação principal, "Agendar", botão flutuante = sm
    const nivel = await sombras(page, [".next-card", ".next-card .act-primary", ".appt .act-primary", ".act-primary", ".fab", ".header-new"]);
    todasIguais(nivel, { ".next-card": 4, ".next-card .act-primary": 2.5, ".appt .act-primary": 2.5, ".act-primary": 2.5, ".fab": 2.5, ".header-new": 2.5 }, rot, [".next-card", ".next-card .act-primary", ".act-primary"]);
    // varredura da página inteira: nenhum outro elemento visível tem sombra com deslocamento além do cartão do foco e das ações principais (e do botão flutuante, quando houver)
    assert.deepEqual(await forasDaLista(page, ".next-card, .act-primary, .fab, .header-new"), [], `${rot}: elementos com sombra fora da lista permitida`);
    // E4: o botão flutuante (só no celular) não toca a barra inferior nem cobre a última ação
    const fab = await page.evaluate(() => { const f = document.querySelector(".fab"), n = document.querySelector(".bottom-nav"); if (!f || getComputedStyle(f).display === "none") return null;
      const a = f.getBoundingClientRect(), b = n.getBoundingClientRect(); return { toca: !(a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right) }; });
    if (+w <= 390) { assert.ok(fab, `${t}/${w}: botão flutuante presente`); assert.equal(fab.toca, false, "o botão flutuante não toca a barra inferior"); }
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(100);
    const coberto = await page.evaluate(() => { const f = document.querySelector(".fab"); if (!f || getComputedStyle(f).display === "none") return null; const fr = f.getBoundingClientRect();
      return [...document.querySelectorAll("#vista a, #vista button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && !(r.right <= fr.left || r.left >= fr.right || r.bottom <= fr.top || r.top >= fr.bottom); }).map((e) => e.textContent.trim().slice(0, 20)); });
    if (coberto) assert.deepEqual(coberto, [], `${t}/${w}: o botão flutuante cobre ${coberto}`);
    // E5: hierarquia
    const h = await page.evaluate(() => { const bg = (q) => getComputedStyle(document.querySelector(q)).backgroundColor, cor = (q) => getComputedStyle(document.querySelector(q)).color, bw = (q) => parseFloat(getComputedStyle(document.querySelector(q)).borderTopWidth);
      const cards = [...document.querySelectorAll(".dash-metrics .today-card")];
      return { fundos: cards.map((c) => getComputedStyle(c).backgroundColor), numeros: cards.map((c) => getComputedStyle(c.querySelector("strong")).color), rotulos: cards.map((c) => getComputedStyle(c.querySelector(".stat-label")).color),
        abaProx: getComputedStyle(document.querySelector(".next-card"), "::before").backgroundColor, abaInd: getComputedStyle(document.querySelector(".today-card"), "::before").backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(),
        focoBorda: bw(".next-card"), contBorda: bw(".today-card"), focoCor: getComputedStyle(document.querySelector(".next-card")).borderTopColor, contCor: getComputedStyle(document.querySelector(".today-card")).borderTopColor, eyebrowFundo: bg(".next-card .eyebrow"), eyebrowCor: cor(".next-card .eyebrow") }; });
    assert.equal(new Set(h.fundos).size, 1, `${t}/${w}: os indicadores têm o mesmo fundo (nenhum em destaque por posição)`);
    assert.equal(new Set(h.numeros).size, 1); assert.equal(new Set(h.rotulos).size, 1);
    assert.notEqual(h.abaProx, h.abaInd, "a aba do próximo (accent) se distingue da dos indicadores (areia)");
    assert.ok(Math.round(h.focoBorda) >= Math.round(h.contBorda), "o foco tem contorno pelo menos tão grosso quanto o dos contêineres");
    if (t === "escuro") assert.notEqual(h.focoCor, h.contCor, "no escuro o foco tem contorno na cor de destaque");
    assert.equal(h.eyebrowFundo, "rgba(0, 0, 0, 0)", "o eyebrow do próximo é só contorno");
    resultado[`${t}-${w}`] = { md: m.md, pequenos: m.pequenos, zero, nivel, h };
    await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b10-hoje-${t}-${w}.png`) });
  });
}

T("E6 · estados normal, hover e foco, em todas as ocorrências (1280, 768, 390 e 320 px, claro e escuro)", async () => {
  for (const w of [1280, 768, 390, 320]) for (const t of ["claro", "escuro"]) {
    await tema(page, t); await page.setViewportSize({ width: w, height: VP[w] }); await ir(page, "hoje", HOJE); const rot = `${t}/${w}`;
    // NORMAL: já coberto em E1–E5 para tudo; aqui só o registro dos valores de cada elemento interativo
    const normal = await sombras(page, [".quick-actions .qa", ".appt .act-more", ".act-btn:not(.act-primary)", ".act-primary", ".today-card", ".appt", ".next-card", ".dash-hero"]);
    // HOVER, ocorrência por ocorrência: atalhos e botões de ação sobem com sombra sm (nunca md); contêineres, indicadores e linhas não levantam; o foco continua md
    const hov = await sombrasHover(page, [".quick-actions .qa", ".act-btn:not(.act-primary)", ".act-primary", ".today-card", ".appt", ".dash-hero", ".dash-main > .panel:not(.next-card)", ".dash-side > .panel", ".next-card"]);
    const temQa = normal[".quick-actions .qa"].n > 0; // os atalhos só existem a partir de 768 px (no celular o botão flutuante os substitui)
    assert.deepEqual(hov[".quick-actions .qa"], temQa ? [2.5] : [], `${rot}: hover de cada atalho = sm`); assert.deepEqual(hov[".act-btn:not(.act-primary)"], [2.5], `${rot}: hover de cada ação (inclui "Mais ações") = sm`);
    assert.deepEqual(hov[".act-primary"], [2.5], `${rot}: hover da ação principal continua sm`);
    for (const q of [".today-card", ".appt", ".dash-hero", ".dash-main > .panel:not(.next-card)", ".dash-side > .panel"]) assert.deepEqual(hov[q], [0], `${rot}: ${q} não levanta no hover`);
    assert.deepEqual(hov[".next-card"], [4], `${rot}: o foco mantém md no hover`);
    // o hover DIFERE do normal onde deve (atalhos e ações: 0 → sm) e não difere onde não deve
    if (temQa) { assert.deepEqual(normal[".quick-actions .qa"].valores, [0]); assert.notDeepEqual(hov[".quick-actions .qa"], normal[".quick-actions .qa"].valores, `${rot}: hover do atalho igual ao normal`); }
    assert.deepEqual(hov[".today-card"], normal[".today-card"].valores); assert.deepEqual(hov[".appt"], normal[".appt"].valores);
    // movimento: o indicador não sobe no hover
    await page.hover(".today-card"); const ind = await page.evaluate(() => getComputedStyle(document.querySelector(".today-card:hover")).transform);
    assert.ok(ind === "none" || ind === "matrix(1, 0, 0, 1, 0, 0)", `${rot}: o indicador não levanta (${ind})`); await page.mouse.move(0, 0);
    // FOCO por teclado, ocorrência por ocorrência (Tab até dar a volta): cobertura completa; nenhum elemento ganha sombra md; atalhos e ações mostram contorno; a ação principal segue sm
    const SEL_FOCO = [".global-search input", ".quick-actions .qa", ".act-btn:not(.act-primary)", ".act-primary"];
    const { por: foco, todos, cobertura } = await estadosFoco(page, SEL_FOCO);
    const presentes = SEL_FOCO.filter((q) => cobertura[q].visiveis > 0); assert.ok(presentes.includes(".act-primary") && presentes.includes(".act-btn:not(.act-primary)"), `${rot}: as ações dos cartões não apareceram`);
    for (const q of presentes) { assert.equal(cobertura[q].visitados, cobertura[q].visiveis, `${rot}: o Tab não passou por todas as ocorrências de ${q} (${JSON.stringify(cobertura[q])})`); }
    // varredura geral: TODO elemento que recebeu foco (não só os listados). Exceção única e documentada: a BUSCA focada mantém o anel de 3 px MAIS a sombra de campo do DS11 (md, igual à 11.13.1) só durante a digitação.
    assert.ok(todos.length >= 10, `${rot}: o Tab passou por poucos elementos (${todos.length})`);
    for (const f of todos) assert.ok(f.off <= (/^input\.?/.test(f.el) && f.esp === 3 ? 4 : 2.5), `${rot}: foco em ${f.el} produz sombra ${f.off} (acima do permitido)`);
    assert.ok(foco[".global-search input"].every((f) => f.esp === 3), `${rot}: a busca mantém o anel de 3 px no foco (${JSON.stringify(foco[".global-search input"])})`);
    for (const q of presentes.filter((q) => q !== ".global-search input")) { assert.ok(foco[q].length >= 1, `${rot}: o teclado não chegou em ${q}`);
      assert.ok(foco[q].every((f) => f.off <= 2.5 && (f.contorno >= 2 || f.esp >= 2)), `${rot}: ${q} sem contorno/anel no foco ou com sombra acima de sm (${JSON.stringify(foco[q])})`); }
    // hover geral: todo elemento interativo visível, um por vez (a única sombra acima de sm permitida no hover é a do próprio cartão do foco, que nem é interativo)
    // Exceção documentada e restrita (fora do escopo do B10, registrada no changelog): o hover do botão "Agendar" do cabeçalho (.header-new) usa o hover padrão de .button do DS11 (md, igual à 11.13.1); em repouso ele é sm.
    const hg = await hoverGeral(page, ".header-new"); assert.ok(hg.medidos >= 25, `${rot}: hover geral mediu poucos elementos (${hg.medidos})`); assert.deepEqual(hg.fora, [], `${rot}: elementos com sombra acima de sm no hover (ou hover que não pegou)`);
    assert.ok(hg.excecoes.length <= 1 && hg.excecoes.every((x) => /^a\.button Agendar/.test(x.el) && x.off === 4), `${rot}: a única exceção de hover md é o "Agendar" do cabeçalho, em md exato (${JSON.stringify(hg.excecoes)})`);
    // leitor: a busca no repouso não tem sombra; no foco tem anel (o estado muda)
    if (cobertura[".global-search input"].visiveis > 0) { await page.focus(".global-search input"); const busca = await page.evaluate(() => window.__sb(getComputedStyle(document.activeElement).boxShadow)); assert.equal(busca.esp, 3, `${rot}: foco da busca`); assert.equal(busca.off, 4, `${rot}: foco da busca = anel + sombra de campo (exceção documentada)`);
    await page.evaluate(() => document.activeElement.blur()); assert.equal(await page.evaluate(() => window.__sb(getComputedStyle(document.querySelector(".global-search input")).boxShadow).esp), 0, `${rot}: repouso da busca sem anel`); }
    // teclado: todo elemento focado tem anel ou contorno
    await page.focus("body"); const semFoco = [];
    for (let i = 0; i < 70; i++) { await page.keyboard.press("Tab");
      const f = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body || !e.matches(":focus-visible")) return null; const s = getComputedStyle(e);
        return { el: e.tagName.toLowerCase() + "." + String(e.className).split(" ")[0] + " " + (e.textContent || "").trim().slice(0, 18), ok: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || /0px 0px 0px [2-9]px/.test(s.boxShadow) || s.borderTopColor !== s.backgroundColor }; });
      if (f && !f.ok) semFoco.push(f.el); }
    assert.deepEqual(semFoco, [], `${rot}: elementos sem indicação de foco`);
    resultado[`estados-${t}-${w}`] = { normal, hover: hov, hoverGeral: { medidos: hg.medidos, excecoes: hg.excecoes }, focoGeral: { elementos: todos.length }, cobertura, foco: Object.fromEntries(Object.entries(foco).map(([q, l]) => [q, { n: l.length, valores: [...new Set(l.map((f) => JSON.stringify(f)))] }])) };
  }
});

T("E1 · dia vazio (sem atendimentos): no máximo um md, nada abaixo de 12 px", async () => {
  const c = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  const p = await c.newPage(); await p.clock.setFixedTime(new Date(AGORA_B8)); await abrir(p, srv.url); await configurarAdmin(p);
  for (const t of ["claro", "escuro"]) { await tema(p, t); await ir(p, "hoje", HOJE); const m = await medir(p, 844);
    assert.equal(await p.evaluate(() => !!document.querySelector(".next-card")), false, "sem próximo atendimento");
    assert.ok(m.md.length <= 1, `${t}: no máximo um md, mesmo sem próximo atendimento (${JSON.stringify(m.md)})`);
    // exceção documentada e restrita: o único md possível sem próximo atendimento é o botão do estado vazio (.button padrão do DS11, igual à 11.13.1)
    if (m.md.length === 1) assert.equal(await p.evaluate(() => [...document.querySelectorAll(".empty-state .button")].filter(window.__vis).some((e) => window.__sb(getComputedStyle(e).boxShadow).off >= 4)), true, `${t}: o md do dia vazio tem de ser o botão do estado vazio (${JSON.stringify(m.md)})`);
    assert.deepEqual(await forasDaLista(p, ".next-card, .act-primary, .fab, .header-new, .empty-state .button"), [], `${t}: dia vazio: elementos com sombra fora da lista permitida`); assert.deepEqual(m.pequenos, []); assert.equal(m.sobra, 0); }
  await c.close();
});

T("E7 · as demais telas não mudam: sem a classe tela-hoje no <body>; casca e painéis como antes, nos dois temas", async () => {
  const rotas = ["agenda", "agenda?modo=semana", "agenda?modo=lista", "atendimentos", "atendimento/novo", "atendimento/encaixe", "clientes", "cliente/novo", "servicos", "servico/novo", "painel", "financeiro",
    "financeiro?aba=pendencias", "despesas", "dados", "desfazer", "privacidade", "usuarios", "config", "minha-senha", "auditoria", "instalar", "integridade", "diagnostico", "manutencao", "sobre"];
  // valores medidos na 11.13.1 (main), antes do piloto: casca sm no cabeçalho, md nos painéis, md no botão flutuante, 6 px na barra inferior
  const ESPERADO = { 1280: { ".brand-mark": 2.5, ".net-pill": 2.5, ".profile-chip": 2.5, ".global-search input": 2.5, ".sidebar .nav-link.active": 2.5 },
    390: { ".brand-mark": 2.5, ".net-pill": 2.5, ".profile-chip": 2.5, ".global-search input": 2.5, ".bottom-nav": 6, ".bottom-nav .nav-link.active": 2.5, ".fab": 4 } };
  for (const t of ["claro", "escuro"]) for (const w of [1280, 390]) {
    await tema(page, t); await page.setViewportSize({ width: w, height: VP[w] });
    for (const r of rotas) { await ir(page, r); const marca = await page.evaluate(() => ({ corpo: document.body.classList.contains("tela-hoje"), classes: document.body.className, hero: !!document.querySelector(".dash-hero") }));
      assert.deepEqual(marca, { corpo: false, classes: "", hero: false }, `${t}/${w}/${r}: o escopo da Hoje (ou classe residual) aparece fora dela`);
      todasIguais(await sombras(page, Object.keys(ESPERADO[w])), ESPERADO[w], `${t}/${w}/${r}`); }
    await ir(page, "agenda"); todasIguais(await sombras(page, [".panel"]), { ".panel": 4 }, `${t}/${w}: Agenda`);
    // sair da Hoje devolve a casca: Hoje → Painel
    await ir(page, "hoje", HOJE); todasIguais(await sombras(page, [".net-pill"]), { ".net-pill": 0 }, `${t}/${w}: na Hoje`, [".net-pill"]); assert.equal(await page.evaluate(() => document.body.classList.contains("tela-hoje")), true);
    await ir(page, "painel"); todasIguais(await sombras(page, [".net-pill"]), { ".net-pill": 2.5 }, `${t}/${w}: a casca não voltou ao sair da Hoje`, [".net-pill"]);
  }
});

T("E8 · mesmo texto e mesmos controles com e sem o piloto", async () => {
  await tema(page, "claro"); await page.setViewportSize({ width: 1280, height: 900 }); await ir(page, "hoje", HOJE);
  const com = await page.evaluate(() => ({ texto: document.querySelector("#vista").innerText.replace(/\s+/g, " ").trim(), controles: document.querySelectorAll("#vista a, #vista button, #vista input, #vista select").length }));
  const sem = await page.evaluate(() => { document.body.classList.remove("tela-hoje"); // a classe do <body> é o único acréscimo: sem ela o piloto não vale
    return { texto: document.querySelector("#vista").innerText.replace(/\s+/g, " ").trim(), controles: document.querySelectorAll("#vista a, #vista button, #vista input, #vista select").length, md: [...document.querySelectorAll("body *")].filter((e) => { const m = getComputedStyle(e).boxShadow.match(/(-?[\d.]+)px (-?[\d.]+)px/); return m && Math.max(Math.abs(+m[1]), Math.abs(+m[2])) >= 4; }).length }; });
  assert.equal(com.texto.replace(/\s+/g, " "), sem.texto.replace(/\s+/g, " ")); assert.equal(com.controles, sem.controles);
  assert.ok(sem.md > 1, "sem a classe a tela volta ao desenho anterior (vários md): o escopo é só a classe");
});

T("E9 · ciclo de vida do escopo: a classe tela-hoje do <body> não fica residual (navegação, erro, redirecionamento, sessão)", async () => {
  const corpo = (p) => p.evaluate(() => ({ marca: document.body.classList.contains("tela-hoje"), classes: document.body.className }));
  await tema(page, "claro"); await page.setViewportSize({ width: 1280, height: 900 });
  // 1. Hoje liga; cada outra tela desliga; voltar à Hoje liga de novo; várias idas e vindas
  await ir(page, "hoje", HOJE); assert.deepEqual(await corpo(page), { marca: true, classes: "tela-hoje" });
  for (const r of ["agenda", "clientes", "painel", "config", "rota-que-nao-existe"]) { await ir(page, r); assert.deepEqual(await corpo(page), { marca: false, classes: "" }, `Hoje → ${r}: classe residual`);
    await ir(page, "hoje", HOJE); assert.deepEqual(await corpo(page), { marca: true, classes: "tela-hoje" }, `${r} → Hoje: o escopo não ligou`); }
  // 2. Atualizar a própria Hoje (redesenho no lugar) mantém ligado; navegação rápida (duas rotas seguidas) termina no estado da última
  await page.evaluate(() => window.dispatchEvent(new HashChangeEvent("hashchange"))); await page.waitForSelector(HOJE); assert.equal((await corpo(page)).marca, true);
  await page.evaluate(() => { location.hash = "#/agenda"; location.hash = "#/hoje"; }); await page.waitForSelector(HOJE); await page.waitForTimeout(400); assert.deepEqual(await corpo(page), { marca: true, classes: "tela-hoje" }, "agenda → hoje em sequência: termina na Hoje");
  await page.evaluate(() => { location.hash = "#/hoje"; location.hash = "#/agenda"; }); await page.waitForSelector("#vista > *:not(.skeleton):not(.dash-hero)"); await page.waitForTimeout(400);
  assert.deepEqual(await corpo(page), { marca: false, classes: "" }, "hoje → agenda em sequência: termina na Agenda, sem escopo");
  // 3. Erro durante o desenho (depois de o HTML entrar): o roteador cai no alerta de erro e o escopo desliga — na própria Hoje e ao ir da Hoje para outra tela; depois do reparo a Hoje liga de novo
  await ir(page, "hoje", HOJE);
  await page.evaluate(() => { window.__graf = window.desenharGraficos; window.desenharGraficos = () => { throw new Error("falha simulada de desenho"); }; });
  await page.evaluate(() => window.dispatchEvent(new HashChangeEvent("hashchange"))); await page.waitForSelector("#vista .alert.erro", { timeout: 15000 });
  assert.deepEqual(await corpo(page), { marca: false, classes: "" }, "erro de desenho da Hoje: o escopo precisa desligar");
  await page.evaluate(() => { window.desenharGraficos = window.__graf; });
  await ir(page, "hoje", HOJE); assert.equal((await corpo(page)).marca, true, "depois do reparo a Hoje liga de novo");
  await page.evaluate(() => { window.desenharGraficos = () => { throw new Error("falha simulada de desenho"); }; });
  await page.evaluate(() => { location.hash = "#/clientes"; }); await page.waitForSelector("#vista .alert.erro", { timeout: 15000 }); assert.deepEqual(await corpo(page), { marca: false, classes: "" }, "Hoje → erro em Clientes");
  await page.evaluate(() => { window.desenharGraficos = window.__graf; });
  // 4. Rota inexistente (404) e destino sem permissão não deixam o escopo ligado
  await ir(page, "hoje", HOJE); await page.evaluate(() => { location.hash = "#/nao-existe-b10"; }); await page.waitForSelector("#vista .empty-state"); assert.deepEqual(await corpo(page), { marca: false, classes: "" }, "Hoje → 404");
  // 5. Redirecionamento: rota sem permissão volta para a Hoje (a classe liga só quando a Hoje é desenhada); a raiz (#/) também termina na Hoje
  await page.evaluate(() => { location.hash = "#/"; }); await page.waitForSelector(HOJE); assert.deepEqual(await corpo(page), { marca: true, classes: "tela-hoje" }, "#/ → Hoje");
  // 6. Sessão: encerrar na Hoje leva à tela de entrada sem o escopo (o <body> inteiro é trocado); entrar de novo religa só na Hoje
  const c = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" }); const p = await c.newPage();
  await p.clock.setFixedTime(new Date(AGORA_B8)); await abrir(p, srv.url); await configurarAdmin(p); await ir(p, "hoje", HOJE); assert.equal((await corpo(p)).marca, true);
  await p.evaluate(async () => { (await import("./js/data/usuarios.js")).sair(); window.dispatchEvent(new HashChangeEvent("hashchange")); }); await p.waitForSelector(".login-card", { timeout: 15000 });
  assert.deepEqual(await corpo(p), { marca: false, classes: "" }, "sessão encerrada na Hoje: a tela de entrada não pode ter o escopo");
  assert.equal(await p.evaluate(() => !!document.querySelector(".dash-hero")), false);
  await c.close();
});

T("E10 · falha na montagem da casca com a Hoje ativa: sem classe residual, erro controlado e registrado, recuperação", async () => {
  const c = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" }); const p = await c.newPage();
  const erros = []; p.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
  await p.clock.setFixedTime(new Date(AGORA_B8)); await abrir(p, srv.url); await configurarAdmin(p); await semearDiaB8(p);
  const corpo = () => p.evaluate(() => ({ marca: document.body.classList.contains("tela-hoje"), classes: document.body.className }));
  const SEM = { marca: false, classes: "" }, ON = { marca: true, classes: "tela-hoje" };
  // Falhas simuladas dentro de montar(): "antes" = a casca ainda é a da tela anterior (falha ao aplicar o tema); "depois" = a casca nova já foi posta e a montagem falha em seguida.
  const quebrar = (quando) => p.evaluate((q) => { window.__quebrado = true;
    if (q === "antes") { const o = document.documentElement.setAttribute; window.__restaurar = () => { delete document.documentElement.setAttribute; };
      document.documentElement.setAttribute = function (n, v) { if (n === "data-theme") throw new Error("falha simulada na montagem (antes)"); return o.call(this, n, v); }; }
    else { const d = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML"); window.__restaurar = () => { delete document.body.innerHTML; };
      Object.defineProperty(document.body, "innerHTML", { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); if (String(v).includes('id="vista"')) throw new Error("falha simulada na montagem (depois)"); } }); } }, quando);
  const consertar = () => p.evaluate(() => { window.__restaurar && window.__restaurar(); window.__quebrado = false; });
  const hojeOk = async () => { await p.evaluate(() => { location.hash = "#/neutra-b10"; }); await p.waitForSelector("#vista .empty-state"); await p.evaluate(() => { location.hash = "#/hoje"; }); await p.waitForSelector(HOJE); };
  for (const quando of ["antes", "depois"]) {
    // 1. Hoje ativa → outra tela, com a montagem falhando
    await hojeOk(); assert.deepEqual(await corpo(), ON); const antes = erros.length; await quebrar(quando);
    await p.evaluate(() => { location.hash = "#/agenda"; }); await p.waitForSelector("#vista .alert.erro", { timeout: 15000 });
    assert.deepEqual(await corpo(), SEM, `${quando}: Hoje → Agenda com montagem falhando: classe residual`);
    assert.match(await p.textContent("#vista .alert.erro"), new RegExp(`falha simulada na montagem \\(${quando}\\)`), "erro controlado visível"); assert.ok(erros.length > antes, `${quando}: o erro precisa ser registrado (console.error)`);
    assert.equal(await p.evaluate(() => !!document.querySelector(".dash-hero")), false, "a Hoje não pode continuar desenhada com o escopo desligado e conteúdo velho");
    // 2. a navegação seguinte funciona normalmente, depois do reparo; a classe fica fora numa tela comum
    await consertar(); await p.evaluate(() => { location.hash = "#/clientes"; }); await p.waitForSelector("#vista > *:not(.skeleton):not(.alert.erro)", { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector("#vista .alert.erro"));
    assert.deepEqual(await corpo(), SEM, `${quando}: depois do reparo, Clientes sem escopo`); assert.equal(await p.evaluate(() => !!document.querySelector("#vista .alert.erro")), false);
    // 3. a classe volta SÓ quando a Hoje é desenhada com sucesso
    await p.evaluate(() => { location.hash = "#/hoje"; }); await p.waitForSelector(HOJE); assert.deepEqual(await corpo(), ON, `${quando}: a Hoje voltou a ligar o escopo`);
    // 4. a própria Hoje (redesenho no lugar) com a montagem falhando
    const antes2 = erros.length; await quebrar(quando); await p.evaluate(() => window.dispatchEvent(new HashChangeEvent("hashchange"))); await p.waitForSelector("#vista .alert.erro", { timeout: 15000 });
    assert.deepEqual(await corpo(), SEM, `${quando}: redesenho da Hoje com montagem falhando: classe residual`); assert.ok(erros.length > antes2, `${quando}: erro registrado`);
    await consertar(); await p.evaluate(() => window.dispatchEvent(new HashChangeEvent("hashchange"))); await p.waitForSelector(HOJE); assert.deepEqual(await corpo(), ON, `${quando}: recuperou na própria Hoje`);
  }
  await c.close();
});

T("E11 · :active prevalece sobre :hover (ação secundária, ação principal e atalho), nos dois temas", async () => {
  const estilo = (sel) => page.evaluate((q) => { const e = [...document.querySelectorAll(q)].find(window.__vis); const c = getComputedStyle(e), m = c.transform.match(/matrix\(([^)]+)\)/), n = m ? m[1].split(",").map(Number) : [1, 0, 0, 1, 0, 0];
    return { hover: e.matches(":hover"), ativo: e.matches(":active"), sombra: window.__sb(c.boxShadow).off, tx: n[4], ty: n[5] }; }, sel);
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const t of ["claro", "escuro"]) {
    await tema(page, t); await ir(page, "hoje", HOJE);
    // o clique do teste não pode abrir menus nem navegar: só o estado do ponteiro importa
    await page.evaluate(() => window.addEventListener("click", (e) => { if (e.target.closest(".act-btn, .qa")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true));
    for (const [rotulo, sel] of [["ação secundária", ".appt .act-btn:not(.act-primary)"], ["ação principal", ".appt .act-primary"], ["atalho", ".quick-actions .qa"]]) {
      const loc = page.locator(sel).first(); await loc.scrollIntoViewIfNeeded();
      const repouso = await estilo(sel); assert.deepEqual([repouso.hover, repouso.ativo, repouso.tx, repouso.ty], [false, false, 0, 0], `${t}/${rotulo}: repouso`);
      await loc.hover(); const hover = await estilo(sel);
      assert.equal(hover.hover, true, `${t}/${rotulo}: hover não pegou`); assert.equal(hover.ativo, false);
      assert.deepEqual([hover.sombra, hover.tx, hover.ty], [2.5, -1, -1], `${t}/${rotulo}: hover = sombra sm e sobe 1 px (${JSON.stringify(hover)})`);
      await page.mouse.down(); const ativo = await estilo(sel);   // pressionado, ponteiro ainda sobre o botão (hover E active ao mesmo tempo)
      assert.deepEqual([ativo.hover, ativo.ativo], [true, true], `${t}/${rotulo}: pressionado com o ponteiro sobre o botão`);
      assert.deepEqual([ativo.sombra, ativo.tx, ativo.ty], [0, 2, 2], `${t}/${rotulo}: pressionado = sem sombra e desce 2 px, não o hover (${JSON.stringify(ativo)})`);
      await page.mouse.up(); const solto = await estilo(sel);
      assert.deepEqual([solto.hover, solto.ativo], [true, false], `${t}/${rotulo}: solto`); assert.deepEqual([solto.sombra, solto.tx, solto.ty], [2.5, -1, -1], `${t}/${rotulo}: ao soltar o hover volta ao normal (${JSON.stringify(solto)})`);
      await page.mouse.move(0, 0); const fora = await estilo(sel); assert.deepEqual([fora.tx, fora.ty], [0, 0], `${t}/${rotulo}: fora do botão volta ao repouso`);
    }
    // foco por teclado preservado nas ações secundárias: o contorno de foco continua (sem depender do hover/active)
    await page.focus(".appt .act-btn:not(.act-primary)"); await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab");
    const foco = await page.evaluate(() => { const e = document.activeElement, c = getComputedStyle(e); return { ok: e.matches(".act-btn:not(.act-primary):focus-visible"), contorno: c.outlineStyle !== "none" ? parseFloat(c.outlineWidth) : 0, sombra: window.__sb(c.boxShadow).off }; });
    assert.deepEqual([foco.ok, foco.contorno >= 2, foco.sombra], [true, true, 0], `${t}: foco por teclado da ação secundária (${JSON.stringify(foco)})`);
    await page.evaluate(() => document.activeElement.blur());
  }
});
